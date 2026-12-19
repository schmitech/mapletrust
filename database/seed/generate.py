"""Deterministic synthetic dataset generator.

The same SEED_VALUE and SEED_ANCHOR_DATE always produce the same customers,
accounts, transactions, statements, payees, payments, notifications and
tickets (identifiers included). Password hashes are salted and therefore
differ between runs; they are not part of the business dataset.

Only business data is generated. Authentication history, audit logs and
sessions are never seeded: they are produced exclusively by real activity.
"""

import random
import secrets
import unicodedata
import uuid
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta
from decimal import Decimal

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import (
    Account,
    Branch,
    Customer,
    CustomerPayee,
    Faq,
    Notification,
    Payee,
    Payment,
    Product,
    SupportTicket,
    TicketMessage,
    Transaction,
    Transfer,
    User,
)
from app.security.passwords import hash_password
from app.services.accounts import LOCAL_TZ, local_today
from app.services.documents import build_statement
from app.services.payments import add_months
from seed import data

CENT = Decimal("0.01")
DEMO_CUSTOMERS = 2
AREA_CODES = {"ON": ["416", "613", "905", "519"], "QC": ["514", "418"], "BC": ["604", "250"], "AB": ["403", "780"],
              "MB": ["204"], "SK": ["306"], "NS": ["902"], "NB": ["506"], "NL": ["709"], "PE": ["902"]}
DEMO_PAYEES = ["Borealis Hydro", "Maplewave Wireless", "TrueNorth Fibre Internet", "Summit Home Insurance",
               "Oakridge Property Management"]


def _ascii(s: str) -> str:
    return unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower().replace(" ", "")


def customer_email(first: str, last: str) -> str:
    return f"{_ascii(first)}.{_ascii(last)}@example.com"


@dataclass
class Ctx:
    rng: random.Random
    anchor: date
    window_start: date
    txns: list[Transaction] = field(default_factory=list)
    transfers: list[Transfer] = field(default_factory=list)
    payments: list[Payment] = field(default_factory=list)
    payment_txn: dict[uuid.UUID, uuid.UUID] = field(default_factory=dict)

    def uid(self) -> uuid.UUID:
        return uuid.UUID(int=self.rng.getrandbits(128), version=4)

    def ref(self, prefix: str) -> str:
        return f"{prefix}-{self.rng.getrandbits(40):010X}"

    def money(self, lo: float, hi: float) -> Decimal:
        return Decimal(str(round(self.rng.uniform(lo, hi), 2))).quantize(CENT)

    def at(self, d: date, lo_hour: int = 7, hi_hour: int = 22) -> datetime:
        t = time(self.rng.randint(lo_hour, hi_hour - 1), self.rng.randint(0, 59), self.rng.randint(0, 59))
        return datetime.combine(d, t, LOCAL_TZ)

    def random_day(self) -> date:
        return self.window_start + timedelta(days=self.rng.randint(1, (self.anchor - self.window_start).days - 1))


def _post(ctx: Ctx, acct: Account, amount: Decimal, when: datetime, category: str, description: str, channel: str,
          merchant: str | None = None, transfer_id=None, payment_id=None) -> Transaction:
    acct.balance = (acct.balance + amount).quantize(CENT)
    t = Transaction(id=ctx.uid(), account_id=acct.id, posted_at=when, amount=amount, balance_after=acct.balance,
                    category=category, description=description[:140], merchant=merchant, reference=ctx.ref("TXN"),
                    channel=channel, transfer_id=transfer_id, payment_id=payment_id, created_at=when)
    ctx.txns.append(t)
    return t


def _available(acct: Account) -> Decimal:
    return (acct.credit_limit or Decimal(0)) + acct.balance if acct.account_type == "credit" else acct.balance


def _mask(n: str) -> str:
    return f"••••{n[-4:]}"


def _generate_activity(ctx: Ctx, customer: Customer, accts: dict[str, Account], payees: list[CustomerPayee],
                       payee_by_id: dict, demo: bool) -> None:
    rng = ctx.rng
    events: list[tuple[datetime, int, callable]] = []
    seq = 0

    def add(when: datetime, fn) -> None:
        nonlocal seq
        seq += 1
        events.append((when, seq, fn))

    chq, sav, crd = accts["chequing"], accts.get("savings"), accts.get("credit")
    start_dt = datetime.combine(ctx.window_start, time(0, 0, 1), LOCAL_TZ)

    # Opening balances brought forward at the start of the window.
    openings = {"chequing": ctx.money(1500, 6000), "savings": ctx.money(3000, 40000), "credit": -ctx.money(150, 1500)}
    for kind, acct in accts.items():
        amt = openings[kind]
        add(start_dt, lambda w, a=acct, m=amt: _post(ctx, a, m, w, "Opening Balance", "Balance brought forward",
                                                     "deposit"))

    # Payroll.
    employer = rng.choice(data.EMPLOYERS)
    if demo:
        first_friday = ctx.window_start + timedelta(days=(4 - ctx.window_start.weekday()) % 7)
        pay = ctx.money(1650, 1850)
        d = first_friday
        while d < ctx.anchor:
            add(ctx.at(d, 6, 8), lambda w: _post(ctx, chq, pay, w, "Income", f"Payroll deposit — {employer}",
                                                 "deposit", employer))
            d += timedelta(days=14)
    else:
        pay = ctx.money(2600, 4800)
        d = date(ctx.window_start.year, ctx.window_start.month, 15)
        if d <= ctx.window_start:
            d = add_months(d, 1)
        while d < ctx.anchor:
            add(ctx.at(d, 6, 8), lambda w: _post(ctx, chq, pay, w, "Income", f"Payroll deposit — {employer}",
                                                 "deposit", employer))
            d = add_months(d, 1)

    # Bill payments (linked to completed Payment records).
    def bill(when: datetime, cp: CustomerPayee, fixed: Decimal | None = None):
        payee = payee_by_id[cp.payee_id]
        amount = fixed or ctx.money(*data.BILL_RANGES[payee.category])
        d = when.date()
        if amount > _available(chq):
            return
        pid = ctx.uid()
        t = _post(ctx, chq, -amount, when, "Bills & Utilities",
                  f"Bill payment — {payee.name} ({_mask(cp.account_reference)})", "bill_payment", payee.name,
                  payment_id=pid)
        ctx.payments.append(Payment(
            id=pid, reference=ctx.ref("PAY"), customer_id=customer.id, from_account_id=chq.id,
            customer_payee_id=cp.id, amount=amount, frequency="once", scheduled_date=d, status="completed",
            processed_at=when, created_at=when - timedelta(days=rng.randint(0, 5)),
        ))
        ctx.payment_txn[pid] = t.id

    housing = next(cp for cp in payees if payee_by_id[cp.payee_id].category == "Housing")
    others = [cp for cp in payees if cp is not housing]
    monthly_pay = pay * (Decimal("2.1667") if demo else 1)
    rent = (monthly_pay * Decimal(str(round(rng.uniform(0.32, 0.42), 2)))).quantize(Decimal("1"))
    for m in range(12):
        month_start = add_months(ctx.window_start.replace(day=1), m + 1)
        if month_start < ctx.anchor:
            add(ctx.at(month_start, 8, 11), lambda w, r=rent: bill(w, housing, r))
        if demo:
            for cp in others[:2]:
                d = month_start + timedelta(days=rng.randint(4, 24))
                if d < ctx.anchor:
                    add(ctx.at(d, 8, 20), lambda w, cp=cp: bill(w, cp))

    # Internal transfers (chequing -> savings, chequing -> credit card).
    def transfer(when: datetime, src: Account, dst: Account, planned: Decimal, label: str):
        amount = planned
        if dst.account_type == "credit":
            amount = min(planned, -dst.balance)
        if amount <= 0 or amount > _available(src):
            return
        tr = Transfer(id=ctx.uid(), reference=ctx.ref("TRF"), customer_id=customer.id, from_account_id=src.id,
                      to_account_id=dst.id, amount=amount, description=label, status="completed", created_at=when)
        ctx.transfers.append(tr)
        category = "Credit Card Payment" if dst.account_type == "credit" else "Transfer"
        _post(ctx, src, -amount, when, category, f"Transfer to {_mask(dst.account_number)} — {label}", "transfer",
              transfer_id=tr.id)
        _post(ctx, dst, amount, when, category, f"Transfer from {_mask(src.account_number)} — {label}", "transfer",
              transfer_id=tr.id)

    if sav:
        for m in (range(12) if demo else rng.sample(range(12), 2)):
            d = add_months(ctx.window_start.replace(day=1), m + 1) + timedelta(days=rng.randint(0, 6))
            if d < ctx.anchor:
                amt = ctx.money(200, 600) if demo else ctx.money(2500, 7000)
                add(ctx.at(d, 9, 21), lambda w, a=amt: transfer(w, chq, sav, a, "Monthly savings"))
        # Interest
        for m in (range(12) if demo else rng.sample(range(12), 2)):
            d = add_months(ctx.window_start.replace(day=1), m + 1) - timedelta(days=1)
            if ctx.window_start < d < ctx.anchor:
                def interest(w):
                    amt = (sav.balance * (sav.interest_rate or Decimal("2.85")) / 1200).quantize(CENT)
                    if amt > 0:
                        _post(ctx, sav, amt, w, "Fees & Interest", "Interest earned", "interest")
                add(ctx.at(d, 23, 24), interest)
    if crd:
        for m in (range(12) if demo else rng.sample(range(12), 2)):
            d = add_months(ctx.window_start.replace(day=1), m + 1) + timedelta(days=rng.randint(18, 25))
            if d < ctx.anchor:
                amt = ctx.money(300, 1500)
                add(ctx.at(d, 9, 21), lambda w, a=amt: transfer(w, chq, crd, a, "Credit card payment"))

    # Card and debit purchases.
    def purchase(when: datetime, acct: Account):
        category = rng.choices(list(data.MERCHANTS), weights=[30, 22, 15, 12, 9, 7, 3])[0]
        merchant = rng.choice(data.MERCHANTS[category])
        amount = ctx.money(*data.AMOUNT_RANGES[category])
        if amount > _available(acct):
            return
        channel = "pos" if rng.random() < 0.75 else "online"
        _post(ctx, acct, -amount, when, category, merchant.upper() + (" — ONLINE" if channel == "online" else ""),
              channel, merchant)

    for acct, n in ((chq, 35 if demo else 3), (crd, 25 if demo else 3)):
        if acct is None:
            continue
        for _ in range(n):
            d = ctx.random_day()
            add(ctx.at(d), lambda w, a=acct: purchase(w, a))
    if demo:
        for _ in range(6):
            d = ctx.random_day()
            add(ctx.at(d), lambda w: _post(ctx, chq, -Decimal(rng.choice([40, 60, 100, 200])), w, "Cash",
                                           "ATM withdrawal", "pos", "MapleTrust ATM")
                if _available(chq) > 200 else None)

    # Replay events chronologically so balances never go negative and
    # balance_after reflects true running balances.
    for when, _, fn in sorted(events, key=lambda e: (e[0], e[1])):
        fn(when)


def seed_database(db: Session, seed: int | None = None, anchor: date | None = None) -> dict[str, int]:
    settings = get_settings()
    seed = seed if seed is not None else settings.seed_value
    if anchor is None:
        anchor = date.fromisoformat(settings.seed_anchor_date) if settings.seed_anchor_date else local_today()
    demo_customer_pw = settings.demo_customer_password.get_secret_value()
    demo_admin_pw = settings.demo_admin_password.get_secret_value()
    if not demo_customer_pw or not demo_admin_pw:
        raise RuntimeError("DEMO_CUSTOMER_PASSWORD and DEMO_ADMIN_PASSWORD must be set (run 'make setup').")

    rng = random.Random(seed)
    ctx = Ctx(rng=rng, anchor=anchor, window_start=anchor - timedelta(days=365))
    now_dt = datetime.combine(anchor, time(0, 0), LOCAL_TZ)

    # ---------------------------------------------------------------- content
    for i, (transit, name, address, city, prov, postal) in enumerate(data.BRANCHES):
        db.add(Branch(
            id=ctx.uid(), transit_number=transit, name=name, address=address, city=city, province=prov,
            postal_code=postal, phone=f"({rng.choice(AREA_CODES[prov])}) 555-01{i:02d}",
            hours={"Monday–Wednesday": "9:30 a.m. – 5:00 p.m.", "Thursday–Friday": "9:30 a.m. – 7:00 p.m.",
                   "Saturday": "9:00 a.m. – 3:00 p.m." if i % 3 else "Closed", "Sunday": "Closed"},
            services=data.BRANCH_SERVICES[i % len(data.BRANCH_SERVICES)],
        ))
    for i, (slug, cat, name, summary, features, fee, rate, rate_label) in enumerate(data.PRODUCTS):
        db.add(Product(id=ctx.uid(), slug=slug, category=cat, name=name, summary=summary, features=features,
                       monthly_fee=Decimal(fee) if fee else None, rate=Decimal(rate) if rate else None,
                       rate_label=rate_label, sort_order=i))
    for i, (topic, q, a) in enumerate(data.FAQS):
        db.add(Faq(id=ctx.uid(), topic=topic, question=q, answer=a, sort_order=i))
    payees = []
    for name, cat, length in data.PAYEES:
        p = Payee(id=ctx.uid(), name=name, category=cat, account_number_length=length,
                  account_number_hint=f"{length}-digit account number from your bill")
        payees.append(p)
        db.add(p)
    payee_by_id = {p.id: p for p in payees}

    # ----------------------------------------------------------------- admins
    admins = []
    for first, last, email in (("Jordan", "Ellis", "jordan.ellis@mapletrust.example"),
                               ("Samira", "Chen", "samira.chen@mapletrust.example")):
        u = User(id=ctx.uid(), email=email, password_hash=hash_password(demo_admin_pw), role="admin",
                 status="active", display_name=f"{first} {last}", created_at=now_dt - timedelta(days=400))
        admins.append(u)
        db.add(u)

    # -------------------------------------------------------------- customers
    customers: list[Customer] = []
    accounts_by_customer: dict[uuid.UUID, dict[str, Account]] = {}
    payees_by_customer: dict[uuid.UUID, list[CustomerPayee]] = {}
    transits = [b[0] for b in data.BRANCHES]
    chequing_products = [p for p in data.PRODUCTS if p[1] == "chequing"]
    savings_products = [p for p in data.PRODUCTS if p[1] == "savings"]
    credit_products = [p for p in data.PRODUCTS if p[1] == "credit"]
    pending_payees: list[CustomerPayee] = []

    for i in range(50):
        demo = i < DEMO_CUSTOMERS
        first, last = data.FIRST_NAMES[i], data.LAST_NAMES[i]
        city, prov, letter = rng.choice(data.CITIES)
        since = date(rng.randint(2008, anchor.year - 2), rng.randint(1, 12), rng.randint(1, 28))
        password = demo_customer_pw if demo else secrets.token_urlsafe(24)
        user = User(id=ctx.uid(), email=customer_email(first, last), password_hash=hash_password(password),
                    role="customer", status="active", display_name=f"{first} {last}",
                    created_at=datetime.combine(since, time(12), LOCAL_TZ))
        db.add(user)
        L = "ABCEGHJKLMNPRSTVWXYZ"
        c = Customer(
            id=ctx.uid(), user_id=user.id, customer_number=f"C{rng.randint(10_000_000, 99_999_999)}",
            first_name=first, last_name=last,
            date_of_birth=date(rng.randint(1952, 2003), rng.randint(1, 12), rng.randint(1, 28)),
            phone=f"({rng.choice(AREA_CODES[prov])}) 555-01{rng.randint(0, 99):02d}",
            address_line1=f"{rng.randint(12, 9800)} {rng.choice(data.STREET_NAMES)}",
            address_line2=f"Unit {rng.randint(101, 2405)}" if rng.random() < 0.3 else None,
            city=city, province=prov,
            postal_code=f"{letter}{rng.randint(0, 9)}{rng.choice(L)} {rng.randint(0, 9)}{rng.choice(L)}{rng.randint(0, 9)}",
            status="active", customer_since=since,
            communication_preferences={"email_notifications": True, "sms_notifications": rng.random() < 0.4,
                                       "paper_statements": rng.random() < 0.15, "marketing_messages": rng.random() < 0.3},
            security_preferences={"login_alerts": True, "transfer_alerts": True,
                                  "large_transaction_alerts": rng.random() < 0.7},
            created_at=user.created_at,
        )
        db.add(c)
        customers.append(c)

        accts: dict[str, Account] = {}
        kinds = ["chequing"] + (["savings"] if i < 40 else []) + (["credit"] if i < 30 else [])
        for kind in kinds:
            if kind == "chequing":
                prod = chequing_products[0] if demo else rng.choice(chequing_products)
            elif kind == "savings":
                prod = savings_products[0] if demo else rng.choice(savings_products)
            else:
                prod = credit_products[0] if demo else rng.choice(credit_products)
            opened = since + timedelta(days=rng.randint(0, 400))
            opened = min(opened, ctx.window_start - timedelta(days=1))
            a = Account(
                id=ctx.uid(), customer_id=c.id,
                account_number=f"{rng.choice(transits)}-{rng.randint(1_000_000, 9_999_999)}",
                account_type=kind, product_name=prod[2], currency="CAD", balance=Decimal("0.00"),
                credit_limit=Decimal(rng.choice([5000, 7500, 10000, 15000])) if kind == "credit" else None,
                interest_rate=Decimal(prod[6]) if prod[6] else None, status="active", opened_on=opened,
                created_at=datetime.combine(opened, time(10), LOCAL_TZ),
            )
            accts[kind] = a
            db.add(a)
        accounts_by_customer[c.id] = accts

        chosen = ([p for p in payees if p.name in DEMO_PAYEES] if demo
                  else rng.sample([p for p in payees if p.category != "Housing"], rng.randint(1, 3))
                  + [rng.choice([p for p in payees if p.category == "Housing"])])
        cps = []
        for p in chosen:
            cp = CustomerPayee(id=ctx.uid(), customer_id=c.id, payee_id=p.id,
                               account_reference="".join(str(rng.randint(0, 9)) for _ in range(p.account_number_length)),
                               nickname=None, status="active", created_at=datetime.combine(since, time(9), LOCAL_TZ))
            cps.append(cp)
            pending_payees.append(cp)
        payees_by_customer[c.id] = cps
    db.flush()
    db.add_all(pending_payees)
    db.flush()

    # ------------------------------------------------------------ activity
    for i, c in enumerate(customers):
        _generate_activity(ctx, c, accounts_by_customer[c.id], payees_by_customer[c.id], payee_by_id,
                           demo=i < DEMO_CUSTOMERS)

    db.add_all(ctx.transfers)
    db.add_all(ctx.payments)
    db.flush()
    for t in sorted(ctx.txns, key=lambda t: t.posted_at):
        db.add(t)
    db.flush()
    for p in ctx.payments:
        p.transaction_id = ctx.payment_txn[p.id]
    db.flush()

    # ---------------------------------------------------------- statements
    first_of_month = anchor.replace(day=1)
    periods = []
    end = first_of_month - timedelta(days=1)
    for _ in range(2):
        periods.append((end.replace(day=1), end))
        end = end.replace(day=1) - timedelta(days=1)
    statements = 0
    for i, c in enumerate(customers):
        for kind, acct in accounts_by_customer[c.id].items():
            if kind != "chequing" and i >= DEMO_CUSTOMERS:
                continue
            for start, stop in periods:
                st = build_statement(db, acct, start, stop, f"STM-{start:%Y%m}-{rng.randint(100000, 999999)}")
                st.id = ctx.uid()
                st.generated_at = datetime.combine(stop + timedelta(days=2), time(6), LOCAL_TZ)
                db.add(st)
                statements += 1

    # ------------------------------------------------- scheduled payments
    scheduled = 0
    plan = [(0, 5), (1, 5)] + [(i, 1) for i in range(DEMO_CUSTOMERS, 42)]
    for idx, n in plan:
        c = customers[idx]
        chq = accounts_by_customer[c.id]["chequing"]
        cps = payees_by_customer[c.id]
        for k in range(n):
            cp = cps[k % len(cps)]
            payee = payee_by_id[cp.payee_id]
            freq = "monthly" if (k % 2 == 0 and idx < DEMO_CUSTOMERS) or rng.random() < 0.3 else "once"
            db.add(Payment(
                id=ctx.uid(), reference=ctx.ref("PAY"), customer_id=c.id, from_account_id=chq.id,
                customer_payee_id=cp.id, amount=ctx.money(*data.BILL_RANGES[payee.category]),
                frequency=freq, scheduled_date=anchor + timedelta(days=rng.randint(2, 45)),
                end_date=add_months(anchor, 12) if freq == "monthly" else None, status="scheduled",
                created_at=now_dt - timedelta(days=rng.randint(1, 20)),
            ))
            scheduled += 1

    # -------------------------------------------------------- notifications
    notif_plan = [(0, 12), (1, 12)] + [(DEMO_CUSTOMERS + j % 48, 1) for j in range(76)]
    notifications = 0
    for idx, n in notif_plan:
        c = customers[idx]
        accts = accounts_by_customer[c.id]
        for _ in range(n):
            cat, title, body = rng.choice(data.NOTIFICATION_TEMPLATES)
            acct = rng.choice(list(accts.values()))
            created = now_dt - timedelta(days=rng.randint(0, 30), hours=rng.randint(0, 23), minutes=rng.randint(0, 59))
            cp = payees_by_customer[c.id][0]
            body = body.format(month=(anchor.replace(day=1) - timedelta(days=1)).strftime("%B"),
                               account=f"{acct.product_name} {_mask(acct.account_number)}",
                               amount=f"${ctx.money(40, 900):,.2f}", payee=payee_by_id[cp.payee_id].name,
                               date=(anchor + timedelta(days=rng.randint(2, 20))).strftime("%B %-d"))
            read = created < now_dt - timedelta(days=5) and rng.random() < 0.8
            db.add(Notification(id=ctx.uid(), customer_id=c.id, category=cat, title=title, body=body,
                                read_at=created + timedelta(hours=3) if read else None, created_at=created))
            notifications += 1

    # ---------------------------------------------------------------- tickets
    ticket_plan = [0, 0, 0, 1, 1, 1] + [DEMO_CUSTOMERS + (j * 7) % 48 for j in range(24)]
    statuses = ["open", "in_progress", "awaiting_customer", "resolved", "closed"]
    for j, idx in enumerate(ticket_plan):
        c = customers[idx]
        user_id = c.user_id
        category, subject, question, answer = data.TICKET_TEMPLATES[j % len(data.TICKET_TEMPLATES)]
        created = now_dt - timedelta(days=rng.randint(1, 60), hours=rng.randint(0, 12))
        status = statuses[j % len(statuses)]
        admin = admins[j % 2]
        t = SupportTicket(id=ctx.uid(), reference=f"MT-{rng.randint(100000, 999999)}", customer_id=c.id,
                          subject=subject, category=category, status=status,
                          priority=rng.choice(["low", "normal", "normal", "high"]),
                          assigned_admin_id=admin.id if status != "open" else None, created_at=created,
                          updated_at=created)
        db.add(t)
        msgs = [TicketMessage(id=ctx.uid(), ticket_id=t.id, author_user_id=user_id, author_role="customer",
                              author_name=c.full_name, body=question, created_at=created)]
        if status != "open":
            reply_at = created + timedelta(hours=rng.randint(2, 30))
            msgs.append(TicketMessage(id=ctx.uid(), ticket_id=t.id, author_user_id=admin.id, author_role="admin",
                                      author_name=admin.display_name, body=answer, created_at=reply_at))
            t.updated_at = reply_at
            if status in ("in_progress", "resolved", "closed") and rng.random() < 0.6:
                follow = reply_at + timedelta(hours=rng.randint(1, 20))
                msgs.append(TicketMessage(id=ctx.uid(), ticket_id=t.id, author_user_id=user_id,
                                          author_role="customer", author_name=c.full_name,
                                          body="Thank you, that answers my question.", created_at=follow))
                t.updated_at = follow
        db.add_all(msgs)

    db.commit()
    counts = defaultdict(int)
    counts.update(
        customers=len(customers), accounts=sum(len(a) for a in accounts_by_customer.values()),
        transactions=len(ctx.txns), statements=statements, tickets=len(ticket_plan), payees=len(payees),
        scheduled_payments=scheduled, notifications=notifications, administrators=len(admins),
        transfers=len(ctx.transfers), completed_payments=len(ctx.payments),
    )
    return dict(counts)
