import uuid
import shutil
import os
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.orm import Session
from typing import List
from app.database import get_db
from app import models, schemas
from app.models_extension import RobotAssignment

router = APIRouter(prefix="/robots", tags=["robots"])

UPLOAD_DIR = "static/robot_photos"
os.makedirs(UPLOAD_DIR, exist_ok=True)


@router.get("/", response_model=List[schemas.RobotOut])
@router.get("", response_model=List[schemas.RobotOut])
def list_robots(db: Session = Depends(get_db)):
    try:
        return db.query(models.Robot).all()
    except Exception as e:
        print(f"DATABASE ERROR: {e}")
        raise HTTPException(status_code=500, detail=f"Database error: {e}")


@router.post("/", response_model=schemas.RobotOut)
@router.post("", response_model=schemas.RobotOut)
def create_robot(robot: schemas.RobotCreate, db: Session = Depends(get_db)):
    robot_data = robot.model_dump()
    unique_sync_code = f"MIBOT-{uuid.uuid4().hex[:8].upper()}"

    if not robot_data.get("id") or str(robot_data.get("id")).strip() == "":
        robot_data["id"] = f"ROB-{uuid.uuid4().hex[:8].upper()}"

    existing = db.query(models.Robot).filter(models.Robot.id == robot_data["id"]).first()
    if existing:
        raise HTTPException(status_code=400, detail="Robot with this Serial Number already exists")

    db_robot = models.Robot(**robot_data, robot_code=unique_sync_code, status="Inactive", battery=100.0)
    try:
        db.add(db_robot)
        db.commit()
        db.refresh(db_robot)
        return db_robot
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail="Could not save robot details.")


@router.post("/{robot_id}/upload-photo")
async def upload_photo(robot_id: str, file: UploadFile = File(...), db: Session = Depends(get_db)):
    db_robot = db.query(models.Robot).filter(models.Robot.id == robot_id).first()
    if not db_robot:
        raise HTTPException(status_code=404, detail="Robot not found")

    ext       = os.path.splitext(file.filename)[1]
    file_path = os.path.join(UPLOAD_DIR, f"{robot_id}{ext}")
    with open(file_path, "wb") as buf:
        shutil.copyfileobj(file.file, buf)

    db_robot.image_url = f"/{UPLOAD_DIR}/{robot_id}{ext}"
    db.commit()
    return {"image_url": db_robot.image_url}


@router.put("/{robot_id}", response_model=schemas.RobotOut)
def update_robot(robot_id: str, robot_update: schemas.RobotCreate, db: Session = Depends(get_db)):
    db_robot = db.query(models.Robot).filter(models.Robot.id == robot_id).first()
    if not db_robot:
        raise HTTPException(status_code=404, detail="Robot not found")

    update_data = robot_update.model_dump()
    update_data.pop("id", None)
    for key, value in update_data.items():
        setattr(db_robot, key, value)

    db.commit()
    db.refresh(db_robot)
    return db_robot


@router.delete("/{robot_id}")
def delete_robot(robot_id: str, db: Session = Depends(get_db)):
    db_robot = db.query(models.Robot).filter(models.Robot.id == robot_id).first()
    if not db_robot:
        raise HTTPException(status_code=404, detail="Robot not found")

    try:
        # Clean FK children before deleting robot
        db.query(RobotAssignment).filter(
            RobotAssignment.robot_id == robot_id
        ).delete(synchronize_session=False)

        db.query(models.AIAllocation).filter(
            models.AIAllocation.robot_id == robot_id
        ).delete(synchronize_session=False)

        db.flush()
        db.delete(db_robot)
        db.commit()
        return {"message": "Robot deleted successfully"}

    except Exception as e:
        db.rollback()
        print(f"Delete robot error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/available")
def get_available_robots(db: Session = Depends(get_db)):
    """Returns unassigned robots for the allocation dropdown."""
    return db.query(models.Robot).filter(models.Robot.client_id == None).all()