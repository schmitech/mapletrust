import uuid

from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.api.serializers import statement_out
from app.core.database import get_db
from app.schemas.banking import StatementOut
from app.security.dependencies import AuthContext, require_customer
from app.services import documents as svc
from app.services.audit import record_audit

router = APIRouter(prefix="/documents", tags=["Documents"])


@router.get("", response_model=list[StatementOut], summary="List the customer's statements")
def list_documents(account_id: uuid.UUID | None = None, year: int | None = Query(None, ge=2000, le=2100),
                   auth: AuthContext = Depends(require_customer), db: Session = Depends(get_db)):
    return [statement_out(s) for s in svc.list_statements(db, auth.customer, account_id, year)]


@router.get("/{document_id}", response_model=StatementOut)
def get_document(document_id: uuid.UUID, auth: AuthContext = Depends(require_customer), db: Session = Depends(get_db)):
    return statement_out(svc.get_owned_statement(db, auth.customer, document_id))


def _pdf(document_id: uuid.UUID, auth: AuthContext, db: Session, disposition: str) -> Response:
    st = svc.get_owned_statement(db, auth.customer, document_id)
    pdf = svc.render_statement_pdf(db, st)
    record_audit(db, actor_user_id=auth.user.id, actor_role="customer",
                 action="document.downloaded" if disposition == "attachment" else "document.previewed",
                 resource_type="statement", resource_id=st.id, details={"document_number": st.document_number})
    db.commit()
    headers = {"Content-Disposition": f'{disposition}; filename="{st.document_number}.pdf"'}
    if disposition == "inline":
        # Allow the banking application (same origin) to embed the preview.
        # The PDF itself is the document; Chrome's built-in viewer needs plugin access.
        headers["Content-Security-Policy"] = "frame-ancestors 'self'"
        headers["X-Frame-Options"] = "SAMEORIGIN"
    return Response(pdf, media_type="application/pdf", headers=headers)


@router.get("/{document_id}/download", response_class=Response, responses={200: {"content": {"application/pdf": {}}}})
def download(document_id: uuid.UUID, auth: AuthContext = Depends(require_customer), db: Session = Depends(get_db)):
    return _pdf(document_id, auth, db, "attachment")


@router.get("/{document_id}/preview", response_class=Response, responses={200: {"content": {"application/pdf": {}}}})
def preview(document_id: uuid.UUID, auth: AuthContext = Depends(require_customer), db: Session = Depends(get_db)):
    return _pdf(document_id, auth, db, "inline")
