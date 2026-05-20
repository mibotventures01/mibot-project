import os
import shutil
from uuid import uuid4
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.orm import Session, joinedload
from pydantic import BaseModel

from .. import models, database, schemas

router = APIRouter(prefix="/anomalies", tags=["AI Services"])

# ── AI Model Management ───────────────────────────────────────────────────────

@router.get("/models")
def get_all_models(db: Session = Depends(database.get_db)):
    """Fetch all AI models ordered by most recent."""
    return db.query(models.AIModel).order_by(models.AIModel.created_at.desc()).all()


@router.post("/models/upload")
async def upload_ai_model(
    name: str = Form(...),
    version: str = Form(...),
    class_labels: Optional[str] = Form(None),
    tags: Optional[str] = Form(None),
    file: UploadFile = File(...),
    db: Session = Depends(database.get_db)
):
    """
    Uploads a new AI Model. 
    Note: client_id and robot_id are omitted from the form to be handled 
    via backend auth context or assigned later via 'allocate'.
    """
    upload_dir = "uploads/models"
    os.makedirs(upload_dir, exist_ok=True)

    # Generate a unique filename to prevent conflicts
    file_ext = file.filename.split(".")[-1]
    file_name = f"{uuid4().hex}.{file_ext}"
    file_path = os.path.join(upload_dir, file_name)

    try:
        # 1. Save the physical file
        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)

        # 2. Save record to Database
        new_model = models.AIModel(
            name=name,
            version=version,
            class_labels=class_labels,
            tags=tags,
            file_path=file_path,
            file_type=file_ext
        )
        
        db.add(new_model)
        db.commit()
        db.refresh(new_model)
        
        return {
            "message": "Model deployed successfully", 
            "id": new_model.id
        }

    except Exception as e:
        db.rollback()
        # Clean up the file if the database entry fails
        if os.path.exists(file_path):
            os.remove(file_path)
        raise HTTPException(status_code=500, detail=f"Deployment error: {str(e)}")


@router.put("/models/{model_id}")
async def update_ai_model(
    model_id: int,
    name: str = Form(...),
    version: str = Form(...),
    class_labels: Optional[str] = Form(None),
    tags: Optional[str] = Form(None),
    db: Session = Depends(database.get_db)
):
    """Updates metadata for an existing model using Form Data."""
    db_model = db.query(models.AIModel).filter(models.AIModel.id == model_id).first()
    if not db_model:
        raise HTTPException(status_code=404, detail="Model not found")

    db_model.name = name
    db_model.version = version
    db_model.class_labels = class_labels
    db_model.tags = tags
    
    try:
        db.commit()
        return {"message": "Updated successfully"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/models/{model_id}")
def delete_ai_model(model_id: int, db: Session = Depends(database.get_db)):
    """Deletes the model record and the associated physical file."""
    db_model = db.query(models.AIModel).filter(models.AIModel.id == model_id).first()
    if not db_model:
        raise HTTPException(status_code=404, detail="Model not found")
    
    # Remove physical file from disk
    if db_model.file_path and os.path.exists(db_model.file_path):
        os.remove(db_model.file_path)
        
    db.delete(db_model)
    db.commit()
    return {"message": "Model and weights purged from system"}


# ── Anomaly Logging ───────────────────────────────────────────────────────────

@router.post("/upload")
async def log_anomaly_event(
    robot_id: str = Form(...),
    type: str = Form(...),
    severity: str = Form(...),
    description: str = Form(...),
    image: UploadFile = File(None),
    db: Session = Depends(database.get_db)
):
    """Endpoint for robots to report detected anomalies."""
    anomaly_dir = "static/anomalies"
    os.makedirs(anomaly_dir, exist_ok=True)

    image_url = None
    if image:
        file_ext = image.filename.split(".")[-1]
        file_name = f"anomaly_{uuid4().hex[:8]}.{file_ext}"
        file_path = os.path.join(anomaly_dir, file_name)
        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(image.file, buffer)
        image_url = f"/static/anomalies/{file_name}"

    new_anomaly = models.Anomaly(
        robot_id=robot_id, 
        type=type,
        severity=severity, 
        description=description, 
        image_url=image_url
    )
    
    try:
        db.add(new_anomaly)
        db.commit()
        db.refresh(new_anomaly)
        return {"message": "Anomaly logged", "id": new_anomaly.id}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


# ── AI Allocation (Linking Models to Robots) ──────────────────────────────────

@router.get("/allocations/client/{client_id}")
def get_client_ai_allocations(client_id: int, db: Session = Depends(database.get_db)):
    """
    Fetches all AI models allocated to a specific client's robots.
    This matches the frontend call: /api/anomalies/allocations/client/{client_id}
    """
    try:
        allocations = db.query(models.AIAllocation)\
            .options(joinedload(models.AIAllocation.model))\
            .filter(models.AIAllocation.client_id == client_id)\
            .all()
        return allocations
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/allocate")
def allocate_model_to_robot(
    allocation: schemas.AIAllocationCreate,
    db: Session = Depends(database.get_db)
):
    """Links a specific AI model to a robot unit."""
    existing = db.query(models.AIAllocation).filter(
        models.AIAllocation.robot_id == allocation.robot_id,
        models.AIAllocation.model_id == allocation.model_id
    ).first()
    
    if existing:
        raise HTTPException(status_code=400, detail="Model already allocated to this unit.")

    new_alloc = models.AIAllocation(
        robot_id=allocation.robot_id,
        model_id=allocation.model_id,
        client_id=allocation.client_id,
        status="active"
    )
    
    try:
        db.add(new_alloc)
        db.commit()
        return {"message": "AI deployed to hardware"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/allocations/{allocation_id}")
def delete_ai_deployment(allocation_id: int, db: Session = Depends(database.get_db)):
    """Severs the link between a model and a robot."""
    deployment = db.query(models.AIAllocation).filter(
        models.AIAllocation.id == allocation_id
    ).first()
    
    if not deployment:
        raise HTTPException(status_code=404, detail="AI deployment not found")
        
    try:
        db.delete(deployment)
        db.commit()
        return {"message": "Neural link severed"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))