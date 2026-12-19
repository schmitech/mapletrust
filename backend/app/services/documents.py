"""Monthly statements: computed from ledger records and rendered to PDF."""

import io
import uuid
from datetime import date, datetime, time, timedelta
from decimal import Decimal

from reportlab.lib import colors
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Account, Customer, Statement, Transaction
from app.security.dependencies import ensure_owned
from app.services.accounts import LOCAL_TZ

NAVY = colors.HexColor("#0B2545")
EMERALD = colors.HexColor("#0F7B5F")
GREY = colors.HexColor("#F3F5F8")


def period_bounds(period_start: date, period_end: date) -> tuple[datetime, datetime]:
    return (
        datetime.combine(period_start, time.min, LOCAL_TZ),
        datetime.combine(period_end + timedelta(days=1), time.min, LOCAL_TZ),
    )


def period_transactions(db: Session, account_id: uuid.UUID, start: date, end: date) -> list[Transaction]:
    lo, hi = period_bounds(start, end)
    return list(
        db.scalars(
            select(Transaction)
            .where(Transaction.account_id == account_id, Transaction.posted_at >= lo, Transaction.posted_at < hi)
            .order_by(Transaction.posted_at, Transaction.sequence)
        )
    )


def build_statement(db: Session, account: Account, start: date, end: date, document_number: str) -> Statement:
    """Compute a statement's figures from the ledger."""
    txns = period_transactions(db, account.id, start, end)
    lo, _ = period_bounds(start, end)
    prior = db.scalar(
        select(Transaction.balance_after)
        .where(Transaction.account_id == account.id, Transaction.posted_at < lo)
        .order_by(Transaction.posted_at.desc(), Transaction.sequence.desc())
        .limit(1)
    )
    opening = prior if prior is not None else Decimal("0.00")
    credits = sum((t.amount for t in txns if t.amount > 0), Decimal("0.00"))
    debits = sum((-t.amount for t in txns if t.amount < 0), Decimal("0.00"))
    closing = txns[-1].balance_after if txns else opening
    return Statement(
        document_number=document_number,
        account_id=account.id,
        period_start=start,
        period_end=end,
        opening_balance=opening,
        closing_balance=closing,
        total_credits=credits,
        total_debits=debits,
        transaction_count=len(txns),
    )


def list_statements(
    db: Session, customer: Customer, account_id: uuid.UUID | None, year: int | None
) -> list[Statement]:
    stmt = (
        select(Statement)
        .join(Account, Account.id == Statement.account_id)
        .where(Account.customer_id == customer.id)
    )
    if account_id:
        stmt = stmt.where(Statement.account_id == account_id)
    if year:
        stmt = stmt.where(func.extract("year", Statement.period_start) == year)
    return list(db.scalars(stmt.order_by(Statement.period_start.desc(), Account.account_type)))


def get_owned_statement(db: Session, customer: Customer, statement_id: uuid.UUID) -> Statement:
    st = db.get(Statement, statement_id)
    owned = st is not None and st.account.customer_id == customer.id
    return ensure_owned(st, owned, "Document")


def _money(v: Decimal) -> str:
    sign = "-" if v < 0 else ""
    return f"{sign}${abs(v):,.2f}"


def render_statement_pdf(db: Session, st: Statement) -> bytes:
    account = st.account
    customer = account.customer
    txns = period_transactions(db, account.id, st.period_start, st.period_end)

    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf, pagesize=LETTER, leftMargin=0.7 * inch, rightMargin=0.7 * inch,
        topMargin=0.6 * inch, bottomMargin=0.6 * inch,
        title=f"MapleTrust statement {st.document_number}", author="MapleTrust Financial (Demo)",
    )
    styles = getSampleStyleSheet()
    h = ParagraphStyle("h", parent=styles["Heading1"], textColor=NAVY, fontSize=16, spaceAfter=2)
    small = ParagraphStyle("s", parent=styles["Normal"], fontSize=8.5, textColor=colors.HexColor("#4A5568"))
    normal = ParagraphStyle("n", parent=styles["Normal"], fontSize=9.5)

    story = [
        Paragraph("MapleTrust Financial", h),
        Paragraph("Banking with confidence. &nbsp;·&nbsp; DEMO ENVIRONMENT — SYNTHETIC DATA, NOT A REAL STATEMENT", small),
        Spacer(1, 14),
    ]
    addr = [customer.full_name, customer.address_line1]
    if customer.address_line2:
        addr.append(customer.address_line2)
    addr.append(f"{customer.city}, {customer.province} {customer.postal_code}")
    meta = [
        ["Statement", st.document_number],
        ["Account", f"{account.product_name} ••••{account.account_number[-4:]}"],
        ["Period", f"{st.period_start:%B %-d, %Y} – {st.period_end:%B %-d, %Y}"],
        ["Customer no.", customer.customer_number],
    ]
    top = Table(
        [[Paragraph("<br/>".join(addr), normal), Table(meta, colWidths=[1.1 * inch, 2.4 * inch])]],
        colWidths=[3.4 * inch, 3.6 * inch],
    )
    top.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP")]))
    story += [top, Spacer(1, 16)]

    summary = Table(
        [
            ["Opening balance", "Deposits & credits", "Withdrawals & debits", "Closing balance"],
            [_money(st.opening_balance), _money(st.total_credits), _money(st.total_debits), _money(st.closing_balance)],
        ],
        colWidths=[1.75 * inch] * 4,
    )
    summary.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), NAVY),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("FONTNAME", (0, 1), (-1, 1), "Helvetica-Bold"),
                ("BACKGROUND", (0, 1), (-1, 1), GREY),
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story += [summary, Spacer(1, 16)]

    rows = [["Date", "Description", "Withdrawals", "Deposits", "Balance"]]
    rows.append([st.period_start.strftime("%b %d"), "Opening balance", "", "", _money(st.opening_balance)])
    for t in txns:
        rows.append(
            [
                t.posted_at.astimezone(LOCAL_TZ).strftime("%b %d"),
                Paragraph(t.description, small),
                _money(-t.amount) if t.amount < 0 else "",
                _money(t.amount) if t.amount > 0 else "",
                _money(t.balance_after),
            ]
        )
    if not txns:
        rows.append(["", "No transactions this period", "", "", ""])
    table = Table(rows, colWidths=[0.7 * inch, 3.3 * inch, 1.0 * inch, 1.0 * inch, 1.0 * inch], repeatRows=1)
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), EMERALD),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("ALIGN", (2, 0), (-1, -1), "RIGHT"),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, GREY]),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LINEBELOW", (0, -1), (-1, -1), 0.5, NAVY),
            ]
        )
    )
    story += [table, Spacer(1, 18)]
    story.append(
        Paragraph(
            f"{st.transaction_count} transactions. Amounts in Canadian dollars. This document was generated "
            "from sandbox ledger records for demonstration purposes and has no financial value.",
            small,
        )
    )
    doc.build(story)
    return buf.getvalue()
