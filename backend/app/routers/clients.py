from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from ..database import get_db
from .. import models, schemas, auth_utils

router = APIRouter(prefix="/clients", tags=["Clients"])

@router.post("/register")
async def register_client(client_data: schemas.ClientCreate, db: Session = Depends(get_db)):
    """
    Registers a new user and client profile inside the database, 
    then dispatches a rich HTML welcome email with their credentials.
    """
    existing_user = db.query(models.User).filter(models.User.email == client_data.email).first()
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")

    new_user = models.User(
        name             = client_data.name,
        email            = client_data.email,
        phone            = client_data.phone,
        location         = client_data.location,
        hashed_password  = auth_utils.get_password_hash(client_data.password),
        role             = "client",
        is_active        = True, 
    )
    try:
        db.add(new_user)
        db.commit()
        db.refresh(new_user)

        new_client = models.Client(
            name           = client_data.name,
            location       = client_data.location,
            contact_person = client_data.contact_person,
            phone          = client_data.phone,
            user_id        = new_user.id,
            is_active      = True,
        )
        db.add(new_client)
        db.commit()

        # ── DEFERRED IMPORT TO PREVENT CIRCULAR LOOPS ─────────────────────
        # Importing inside the execution block avoids module collision anomalies.
        from app.routers.auth import dispatch_welcome_email

        # Asynchronously dispatch user credentials over secure transport channel
        await dispatch_welcome_email(
            recipient_email=client_data.email,
            recipient_name=client_data.name,
            plain_password=client_data.password
        )

        return {"message": "Client registered successfully and onboarding email dispatched."}

    except Exception as e:
        db.rollback()
        print(f"Registration Error: {e}")
        raise HTTPException(status_code=500, detail="Failed to create client records")


@router.get("/")
def list_clients(show_inactive: bool = False, db: Session = Depends(get_db)):
    """
    Fetches clients. By default, only shows active ones. 
    Set show_inactive=True to see everyone.
    """
    try:
        query = db.query(
            models.Client.id,
            models.Client.name,
            models.Client.location,
            models.Client.contact_person,
            models.Client.phone,
            models.Client.is_active,
            models.User.email,
        ).join(models.User, models.Client.user_id == models.User.id)

        # If we don't want to see inactive clients, apply the filter
        if not show_inactive:
            query = query.filter(models.Client.is_active == True)

        results = query.all()

        return {
            "clients": [
                {
                    "id":             r.id,
                    "name":           r.name,
                    "location":       r.location,
                    "contact_person": r.contact_person,
                    "phone":          r.phone,
                    "email":          r.email,
                    "is_active":      r.is_active
                }
                for r in results
            ]
        }
    except Exception as e:
        print(f"List clients error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/{client_id}/reactivate")
def reactivate_client(client_id: int, db: Session = Depends(get_db)):
    """Brings a soft-deleted client back to life."""
    client = db.query(models.Client).filter(models.Client.id == client_id).first()
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    try:
        client.is_active = True
        # Also reactivate the login user
        if client.user_id:
            db.query(models.User).filter(models.User.id == client.user_id).update({"is_active": True})
        
        db.commit()
        return {"message": "Client reactivated successfully."}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Reactivation failed: {str(e)}")


@router.delete("/{client_id}/soft")
def soft_delete_client(client_id: int, db: Session = Depends(get_db)):
    client = db.query(models.Client).filter(models.Client.id == client_id).first()
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    try:
        client.is_active = False
        if client.user_id:
            db.query(models.User).filter(models.User.id == client.user_id).update({"is_active": False})
        
        db.commit()
        return {"message": "Client deactivated and access denied."}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Soft delete failed: {str(e)}")


@router.delete("/{client_id}/hard")
def hard_delete_client(client_id: int, db: Session = Depends(get_db)):
    client = db.query(models.Client).filter(models.Client.id == client_id).first()
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")

    try:
        from app.models_safety import SafetyOfficer, AlertLog
        from app.models_extension import RobotAssignment

        # Detach robots and clear assignments
        db.query(models.Robot).filter(
            models.Robot.client_id == client_id
        ).update({"client_id": None, "status": "Inactive"}, synchronize_session=False)

        db.query(RobotAssignment).filter(
            RobotAssignment.client_id == client_id
        ).delete(synchronize_session=False)

        db.query(models.AIAllocation).filter(
            models.AIAllocation.client_id == client_id
        ).delete(synchronize_session=False)

        db.flush()

        # Delete safety officers and logs
        officers = db.query(SafetyOfficer).filter(SafetyOfficer.client_id == client_id).all()
        for officer in officers:
            db.query(AlertLog).filter(AlertLog.officer_id == officer.id).delete(synchronize_session=False)
            db.delete(officer)
        
        db.flush()

        user_id = client.user_id
        db.delete(client)
        db.flush()

        if user_id:
            user = db.query(models.User).filter(models.User.id == user_id).first()
            if user:
                db.delete(user)

        db.commit()
        return {"message": "Client and all data permanently erased."}

    except Exception as e:
        db.rollback()
        print(f"Hard delete error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/dashboard/{client_id}")
def get_dashboard(client_id: int, db: Session = Depends(get_db)):
    client = db.query(models.Client).filter(models.Client.id == client_id).first()
    if not client or not client.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, 
            detail="Access Denied: Account is deactivated."
        )
    return {"status": "success", "message": "Welcome to your dashboard"}


@router.put("/{client_id}")
def update_client(client_id: int, client_data: schemas.ClientUpdate, db: Session = Depends(get_db)):
    db_client = db.query(models.Client).filter(models.Client.id == client_id).first()
    if not db_client:
        raise HTTPException(status_code=404, detail="Client not found")

    if client_data.name is not None:
        db_client.name = client_data.name
    if client_data.location is not None:
        db_client.location = client_data.location
    if client_data.contact_person is not None:
        db_client.contact_person = client_data.contact_person
    if client_data.phone is not None:
        db_client.phone = client_data.phone

    try:
        db.commit()
        return {"message": "Client updated successfully"}
    except Exception as e:
        db.rollback()
        print(f"Update client error: {e}")
        raise HTTPException(status_code=500, detail=str(e))