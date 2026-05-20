from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from passlib.context import CryptContext

# Import your local modules
from app import models, schemas
from app.database import get_db

router = APIRouter(tags=["Admin Management"])

# UPDATED: Using argon2 instead of bcrypt to support long passwords automatically
pwd_context = CryptContext(schemes=["argon2"], deprecated="auto")

# --- GET ALL USERS ---
@router.get("/users", response_model=List[schemas.UserResponse])
def get_users(db: Session = Depends(get_db)):
    try:
        # Exclude 'client' role to keep this restricted to staff
        users = db.query(models.User).filter(models.User.role != "client").all()
        return users
    except Exception as e:
        print(f"Fetch Error: {e}")
        raise HTTPException(status_code=500, detail="Could not fetch users")

# --- CREATE NEW USER ---
@router.post("/users", response_model=schemas.UserResponse)
async def create_user(user_data: dict, db: Session = Depends(get_db)):
    try:
        email = user_data.get('email')
        password = user_data.get('password')
        name = user_data.get('name')

        if not email or not password or not name:
            raise HTTPException(status_code=400, detail="Name, Email, and Password are required")

        # Check if user exists
        existing_user = db.query(models.User).filter(models.User.email == email).first()
        if existing_user:
            raise HTTPException(status_code=400, detail="Email already registered")

        # Hash with Argon2 (No 72-byte limit, much easier)
        hashed_pwd = pwd_context.hash(password)

        new_user = models.User(
            name=name,
            email=email,
            phone=user_data.get('phone') or "",
            location=user_data.get('location') or "Remote",
            hashed_password=hashed_pwd,
            role=user_data.get('role', 'operator'),
            is_active=True
        )

        db.add(new_user)
        db.commit()
        db.refresh(new_user)

        # ── DEFERRED IMPORT TO PREVENT CIRCULAR LOOPS ─────────────────────
        # Importing inside the scope of the creation function protects application startup modules.
        from app.routers.auth import dispatch_welcome_email

        # Asynchronously route the onboarding details using the user's unhashed password input
        await dispatch_welcome_email(
            recipient_email=email,
            recipient_name=name,
            plain_password=password
        )

        return new_user

    except HTTPException as he:
        raise he
    except Exception as e:
        db.rollback()
        print(f"!!! DATABASE ERROR: {str(e)}") 
        raise HTTPException(status_code=500, detail="Internal Server Error during user creation")

# --- UPDATE USER ROLE ---
@router.put("/users/{user_id}")
def update_user_role(user_id: int, role_data: dict, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    new_role = role_data.get("role")
    if not new_role:
        raise HTTPException(status_code=400, detail="Role data missing")

    user.role = new_role
    db.commit()
    db.refresh(user)
    return {"message": "Role updated successfully", "user": user.email, "new_role": user.role}

# --- DELETE USER ---
@router.delete("/users/{user_id}")
def delete_user(user_id: int, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    try:
        db.delete(user)
        db.commit()
        return {"message": f"User {user_id} removed from system"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail="Deletion failed")