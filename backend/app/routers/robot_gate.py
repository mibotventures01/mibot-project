import os
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session
from app import models, database
from app.models_extension import RobotAssignment

router = APIRouter(prefix="/api/robot-gate", tags=["Robot Gate"])

@router.post("/activate")
def activate_robot(request: Request, payload: dict, db: Session = Depends(database.get_db)):
    rid  = str(payload.get("robot_id", "")).strip()
    code = str(payload.get("code",     "")).strip()

    if not rid or not code:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, 
            detail="robot_id and code are required"
        )

    # 1. Verify Assignment & Security Key
    assignment = db.query(RobotAssignment).filter(
        RobotAssignment.robot_id        == rid,
        RobotAssignment.activation_code == code,
    ).first()

    if not assignment:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, 
            detail="Invalid Robot ID or Security Key"
        )

    # 2. Fetch AI Allocation (Safe property extraction)
    weights_url_path = "static/models/weights.pt"
    custom_script = ""
    vlm_model_tag = None
    
    allocation = db.query(models.AIAllocation).filter(
        models.AIAllocation.robot_id == rid
    ).first()

    if allocation:
        # ── FIXED LAYER: Dynamic attribute check matching your DB schema ──
        # If your table uses 'anomaly_model_id', read that. Otherwise fallback to standard 'model_id'.
        target_model_id = None
        if hasattr(allocation, 'anomaly_model_id'):
            target_model_id = allocation.anomaly_model_id
        elif hasattr(allocation, 'model_id'):
            target_model_id = allocation.model_id

        # --- Handle Anomaly/YOLO Model Slot ---
        if target_model_id:
            anomaly_model = db.query(models.AIModel).filter(
                models.AIModel.id == target_model_id
            ).first()
            
            if anomaly_model:
                if anomaly_model.file_path and anomaly_model.file_path != "REMOTE":
                    filename = os.path.basename(anomaly_model.file_path)
                    weights_url_path = f"static/models/{filename}"
                
                custom_script = anomaly_model.class_labels or ""

        # --- Handle VLM Model Slot (Safe check if attribute exists) ---
        if hasattr(allocation, 'vlm_model_id') and allocation.vlm_model_id:
            vlm_model = db.query(models.AIModel).filter(
                models.AIModel.id == allocation.vlm_model_id
            ).first()
            
            if vlm_model:
                vlm_model_tag = getattr(vlm_model, 'tags', None)

    # 3. Update Robot Status
    assignment.is_activated    = True
    assignment.dataset_status  = "active"
    db.commit()

    base_url = str(request.base_url).rstrip("/")
    print(f"GATE: Robot [{rid}] authenticated successfully.")

    # 4. Return Full Configuration Package
    return {
        "status": "success",
        "robot_id": rid,
        "token": "MI_SECURE_TOKEN_2026",
        "config": {
            "telemetry_channel": rid,
            "weights_url": f"{base_url}/{weights_url_path}",
            "anomaly_script": custom_script,
            "vlm_model": vlm_model_tag
        }
    }