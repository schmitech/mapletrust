from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.errors import AppError, conflict
from app.security.passwords import verify_password
from app.models import User
from app.schemas.banking import CommunicationPreferences, ProfileOut, ProfileUpdate, SecurityPreferences
from app.security.dependencies import AuthContext, require_customer
from app.services.audit import record_audit
from app.services.notifications import notify

router = APIRouter(prefix="/profile", tags=["Profiles"])


def _out(auth: AuthContext) -> ProfileOut:
    c, u = auth.customer, auth.user
    return ProfileOut(
        customer_number=c.customer_number, first_name=c.first_name, last_name=c.last_name, email=u.email,
        phone=c.phone, date_of_birth=c.date_of_birth, address_line1=c.address_line1, address_line2=c.address_line2,
        city=c.city, province=c.province, postal_code=c.postal_code, customer_since=c.customer_since,
        communication_preferences=c.communication_preferences or {}, security_preferences=c.security_preferences or {},
        last_login_at=u.last_login_at, password_changed_at=u.password_changed_at,
    )


@router.get("", response_model=ProfileOut)
def get_profile(auth: AuthContext = Depends(require_customer)):
    return _out(auth)


@router.patch("", response_model=ProfileOut, summary="Update contact details and mailing address")
def update_profile(body: ProfileUpdate, auth: AuthContext = Depends(require_customer), db: Session = Depends(get_db)):
    changes = body.model_dump(exclude_unset=True)
    current_password = changes.pop("current_password", None)
    if "email" in changes and changes["email"] != auth.user.email:
        if not current_password or not verify_password(auth.user.password_hash, current_password):
            raise AppError(400, "invalid_current_password", "Enter your current password to change your email address.")
        taken = db.scalar(select(User.id).where(func.lower(User.email) == changes["email"], User.id != auth.user.id))
        if taken:
            raise conflict("That email address is already in use.", "email_in_use")
        auth.user.email = changes.pop("email")
        changed_fields = ["email"]
    else:
        changes.pop("email", None)
        changed_fields = []
    for key, value in changes.items():
        if key in ("address_line1", "city", "province", "postal_code", "phone") and value is None:
            continue
        setattr(auth.customer, key, value)
        changed_fields.append(key)
    record_audit(db, actor_user_id=auth.user.id, actor_role="customer", action="profile.updated",
                 resource_type="customer", resource_id=auth.customer.id, details={"fields": changed_fields})
    if changed_fields:
        notify(db, auth.customer.id, "security", "Profile details updated",
               f"The following details were changed: {', '.join(f.replace('_', ' ') for f in changed_fields)}.")
    db.commit()
    return _out(auth)


@router.put("/communication-preferences", response_model=ProfileOut)
def update_comm(body: CommunicationPreferences, auth: AuthContext = Depends(require_customer),
                db: Session = Depends(get_db)):
    auth.customer.communication_preferences = body.model_dump()
    record_audit(db, actor_user_id=auth.user.id, actor_role="customer", action="profile.communication_preferences_updated",
                 resource_type="customer", resource_id=auth.customer.id, details=body.model_dump())
    db.commit()
    return _out(auth)


@router.put("/security-preferences", response_model=ProfileOut)
def update_security(body: SecurityPreferences, auth: AuthContext = Depends(require_customer),
                    db: Session = Depends(get_db)):
    auth.customer.security_preferences = body.model_dump()
    record_audit(db, actor_user_id=auth.user.id, actor_role="customer", action="profile.security_preferences_updated",
                 resource_type="customer", resource_id=auth.customer.id, details=body.model_dump())
    db.commit()
    return _out(auth)
