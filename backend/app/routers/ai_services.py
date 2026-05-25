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
    tags: Optional[str] = Form(None),
    file: UploadFile = File(...),              # Neural weights model topology (.pt)
    script_file: UploadFile = File(...),        # Pipeline processing script (.py)
    db: Session = Depends(database.get_db)
):
    """
    Initializes a new runtime model deployment block containing a binary weight mapping bundle
    and its matching orchestration script wrapper file.
    """
    upload_dir = "uploads/models"
    script_dir = "uploads/scripts"
    os.makedirs(upload_dir, exist_ok=True)
    os.makedirs(script_dir, exist_ok=True)

    # Validate file type constraints
    file_ext = file.filename.split(".")[-1]
    script_ext = script_file.filename.split(".")[-1]

    if script_ext != "py":
        raise HTTPException(status_code=400, detail="Deployment configuration rejected: Processing logic layer must be a valid .py module.")

    # Format isolated names inside internal tracking layers
    weight_file_name = f"{uuid4().hex}.{file_ext}"
    weight_path = os.path.join(upload_dir, weight_file_name)

    script_file_name = f"config_{uuid4().hex}.py"
    script_path = os.path.join(script_dir, script_file_name)

    try:
        # Write binaries to disk arrays
        with open(weight_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)

        with open(script_path, "wb") as buffer:
            shutil.copyfileobj(script_file.file, buffer)

        # Repurposing 'class_labels' schema string attribute to host architecture python paths safely
        new_model = models.AIModel(
            name=name,
            version=version,
            class_labels=script_path, 
            tags=tags,
            file_path=weight_path,
            file_type=file_ext
        )
        
        db.add(new_model)
        db.commit()
        db.refresh(new_model)
        
        return {
            "message": "Dynamic runtime core cluster initialization execution completed successfully", 
            "id": new_model.id
        }

    except Exception as e:
        db.rollback()
        if os.path.exists(weight_path): os.remove(weight_path)
        if os.path.exists(script_path): os.remove(script_path)
        raise HTTPException(status_code=500, detail=f"Hardware architecture module generation breakdown: {str(e)}")


@router.put("/models/{model_id}")
async def update_ai_model(
    model_id: int,
    name: str = Form(...),
    version: str = Form(...),
    tags: Optional[str] = Form(None),
    file: Optional[UploadFile] = File(None),         # Optional network weights layer replacement configuration
    script_file: Optional[UploadFile] = File(None),  # Optional code execution layer replacement configuration
    db: Session = Depends(database.get_db)
):
    """
    Updates active engine references. Allows updating metadata fields, isolated code modules, 
    or core network parameters independently.
    """
    db_model = db.query(models.AIModel).filter(models.AIModel.id == model_id).first()
    if not db_model:
        raise HTTPException(status_code=404, detail="Model core context identifier token missing.")

    db_model.name = name
    db_model.version = version
    db_model.tags = tags
    
    # Process isolated pipeline script replacement if provided
    if script_file:
        script_ext = script_file.filename.split(".")[-1]
        if script_ext != "py":
            raise HTTPException(status_code=400, detail="Update error: Target script module replacement package must have a valid .py extension.")
        
        script_dir = "uploads/scripts"
        os.makedirs(script_dir, exist_ok=True)
        
        # Purge existing execution module
        if db_model.class_labels and os.path.exists(db_model.class_labels):
            try: os.remove(db_model.class_labels)
            except Exception: pass
            
        new_script_name = f"config_{uuid4().hex}.py"
        new_script_path = os.path.join(script_dir, new_script_name)
        
        with open(new_script_path, "wb") as buffer:
            shutil.copyfileobj(script_file.file, buffer)
            
        db_model.class_labels = new_script_path

    # Process isolated model weights block replacement if provided
    if file:
        file_ext = file.filename.split(".")[-1]
        upload_dir = "uploads/models"
        os.makedirs(upload_dir, exist_ok=True)
        
        # Purge legacy layer profile targets
        if db_model.file_path and os.path.exists(db_model.file_path):
            try: os.remove(db_model.file_path)
            except Exception: pass
            
        new_weight_name = f"{uuid4().hex}.{file_ext}"
        new_weight_path = os.path.join(upload_dir, new_weight_name)
        
        with open(new_weight_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
            
        db_model.file_path = new_weight_path
        db_model.file_type = file_ext
        
    try:
        db.commit()
        return {"message": "Dynamic runtime core array elements successfully overwritten and mapped."}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/models/{model_id}")
def delete_ai_model(model_id: int, db: Session = Depends(database.get_db)):
    """
    Safely tears down model records by clearing dependencies first.
    Wipes referencing allocation links to prevent foreign key errors, 
    and removes binary layers/scripts from local storage disks.
    """
    # 1. Fetch the target model context record
    db_model = db.query(models.AIModel).filter(models.AIModel.id == model_id).first()
    if not db_model:
        raise HTTPException(status_code=404, detail="Requested engine target not found in registry databases.")
    
    try:
        # 2. Intercept and break related active hardware linkages
        # This completely resolves the IntegrityError (1451) constraint block
        db.query(models.AIAllocation).filter(
            models.AIAllocation.model_id == model_id
        ).delete(synchronize_session=False)
        
        # 3. Purge physical neural parameters weights profile from disk array
        if db_model.file_path and os.path.exists(db_model.file_path):
            try: 
                os.remove(db_model.file_path)
            except Exception as e:
                print(f"[Cleanup Warning] Failed to erase weights file binary: {e}")
                
        # 4. Purge physical pipeline execution Python configuration script from disk array
        if db_model.class_labels and os.path.exists(db_model.class_labels):
            try: 
                os.remove(db_model.class_labels)
            except Exception as e:
                print(f"[Cleanup Warning] Failed to erase configuration script file: {e}")
                
        # 5. Safe processing deletion commit phase
        db.delete(db_model)
        db.commit()
        
        return {"message": "Core blueprint deployment and associated active allocation configurations cleanly purged."}

    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=500, 
            detail=f"Transactional error during deletion teardown phase: {str(e)}"
        )  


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
    """Endpoint for edge hardware installations to register logged safety violations."""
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
        return {"message": "Anomaly logged successfully", "id": new_anomaly.id}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


# ── AI Allocation (Linking Models to Robots) ──────────────────────────────────

# Insert or replace this endpoint block cleanly inside app/routers/ai_services.py

@router.get("/allocations/client/{client_id}")
def get_client_ai_allocations(client_id: int, db: Session = Depends(database.get_db)):
    """
    Fetches all active AI model allocation instances linked to a specific client profile.
    Uses eager relationship joins to include complete nested configuration models metadata.
    """
    try:
        allocations = db.query(models.AIAllocation)\
            .options(joinedload(models.AIAllocation.model))\
            .filter(models.AIAllocation.client_id == client_id)\
            .all()
        return allocations
    except Exception as e:
        raise HTTPException(
            status_code=500, 
            detail=f"Failed to query model matrix allocation profiles matching client footprint: {str(e)}"
        )


@router.post("/allocate")
def allocate_model_to_robot(
    allocation: schemas.AIAllocationCreate,
    db: Session = Depends(database.get_db)
):
    """Maps dynamic asset pipeline configurations directly down to specific operating units."""
    existing = db.query(models.AIAllocation).filter(
        models.AIAllocation.robot_id == allocation.robot_id,
        models.AIAllocation.model_id == allocation.model_id
    ).first()
    
    if existing:
        raise HTTPException(status_code=400, detail="Model allocation configuration is already active for this unit.")

    new_alloc = models.AIAllocation(
        robot_id=allocation.robot_id,
        model_id=allocation.model_id,
        client_id=allocation.client_id,
        status="active"
    )
    
    try:
        db.add(new_alloc)
        db.commit()
        return {"message": "AI configuration deployed and bound to unit hardware layer"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/allocations/{allocation_id}")
def delete_ai_deployment(allocation_id: int, db: Session = Depends(database.get_db)):
    """Severs active neural execution link properties assigned to target machinery deployments."""
    deployment = db.query(models.AIAllocation).filter(
        models.AIAllocation.id == allocation_id
    ).first()
    
    if not deployment:
        raise HTTPException(status_code=404, detail="AI deployment configuration map context not found")
        
    try:
        db.delete(deployment)
        db.commit()
        return {"message": "Neural processing link severed successfully"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))