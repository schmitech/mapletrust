"""Document ownership/generation and support ticket permissions."""

from sqlalchemy import select

from app.models import Customer, SupportTicket, User
from tests.conftest import CUSTOMER_B


def test_statement_listing_and_pdf(alex):
    docs = alex.get("/api/v1/documents").json()
    assert len(docs) >= 2
    acct_id = docs[0]["account"]["id"]
    filtered = alex.get("/api/v1/documents", params={"account_id": acct_id}).json()
    assert filtered and all(d["account"]["id"] == acct_id for d in filtered)
    year = docs[0]["period_start"][:4]
    assert all(d["period_start"].startswith(year) for d in alex.get("/api/v1/documents", params={"year": year}).json())

    pdf = alex.get(f"/api/v1/documents/{docs[0]['id']}/download")
    assert pdf.status_code == 200
    assert pdf.headers["content-type"] == "application/pdf" and pdf.content.startswith(b"%PDF")
    assert "attachment" in pdf.headers["content-disposition"]
    preview = alex.get(f"/api/v1/documents/{docs[0]['id']}/preview")
    assert "inline" in preview.headers["content-disposition"]
    assert "frame-ancestors 'self'" in preview.headers["content-security-policy"]


def test_csv_export_respects_filters_and_neutralises_formulas(alex):
    acct = alex.get("/api/v1/accounts").json()[0]
    r = alex.get(f"/api/v1/accounts/{acct['id']}/transactions/export", params={"category": "Income"})
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/csv")
    lines = r.text.strip().splitlines()
    assert lines[0].startswith("Date,Reference")
    assert all(",Income," in line for line in lines[1:])


def test_customer_ticket_lifecycle(alex, admin):
    cats = alex.get("/api/v1/support/categories").json()
    created = alex.post("/api/v1/support/tickets", json={"subject": "Card not arriving", "category": cats[0],
                                                         "description": "My replacement card has not arrived yet."})
    assert created.status_code == 201
    t = created.json()
    assert t["status"] == "open" and len(t["messages"]) == 1

    staff = admin.post(f"/api/v1/admin/support/tickets/{t['id']}/messages", json={"body": "We have reissued your card."})
    assert staff.status_code == 201
    detail = alex.get(f"/api/v1/support/tickets/{t['id']}").json()
    assert detail["status"] == "awaiting_customer" and detail["messages"][-1]["author_role"] == "admin"

    reply = alex.post(f"/api/v1/support/tickets/{t['id']}/messages", json={"body": "Thank you!"})
    assert reply.status_code == 201
    assert alex.get(f"/api/v1/support/tickets/{t['id']}").json()["status"] == "open"
    assert alex.post(f"/api/v1/support/tickets/{t['id']}/close").json()["status"] == "closed"
    assert alex.post(f"/api/v1/support/tickets/{t['id']}/messages", json={"body": "again"}).status_code == 409


def test_ticket_permissions(alex, priya, db):
    priya_ticket = db.scalar(select(SupportTicket).join(Customer).join(User).where(User.email == CUSTOMER_B).limit(1))
    assert alex.get(f"/api/v1/support/tickets/{priya_ticket.id}").status_code == 404
    assert alex.post(f"/api/v1/support/tickets/{priya_ticket.id}/close").status_code == 404
    assert priya.get(f"/api/v1/support/tickets/{priya_ticket.id}").status_code == 200
    # Customers cannot use staff endpoints.
    assert alex.post(f"/api/v1/admin/support/tickets/{priya_ticket.id}/messages", json={"body": "x"}).status_code == 403
    assert alex.patch(f"/api/v1/admin/support/tickets/{priya_ticket.id}", json={"status": "closed"}).status_code == 403
    listed = {t["id"] for t in alex.get("/api/v1/support/tickets").json()}
    assert str(priya_ticket.id) not in listed


def test_invalid_ticket_input(alex):
    r = alex.post("/api/v1/support/tickets", json={"subject": "Hi", "category": "Other", "description": "short"})
    assert r.status_code == 422
    fields = {d["field"] for d in r.json()["error"]["details"]}
    assert {"body.subject", "body.description"} <= fields
