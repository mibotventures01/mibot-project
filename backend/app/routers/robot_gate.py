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

    # 1. Verify incoming string key matches registered activation code
    assignment = db.query(RobotAssignment).filter(
        RobotAssignment.robot_id        == rid,
        RobotAssignment.activation_code == code,
    ).first()

    if not assignment:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, 
            detail="Invalid Robot ID or System Security Activation Key Reference"
        )

    # ── FIX: LOOK UP DYNAMIC ALLOCATION VIA THE ASSIGNMENT PROPERTIES ──
    # This securely steps from string identity down to actual mapped database references
    allocation = db.query(models.AIAllocation).filter(
        models.AIAllocation.robot_id == rid
    ).first()

    # Fallback to query by relation if needed
    if not allocation:
        # Cross check if there is an assignment linking the robot object name
        robot_obj = db.query(models.Robot).filter(models.Robot.name == rid).first()
        if robot_obj:
            allocation = db.query(models.AIAllocation).filter(
                models.AIAllocation.robot_id == str(robot_obj.id)
            ).first()

    weights_url_path = "static/models/weights.pt"
    script_download_url = None
    vlm_model_tag = None
    base_url = str(request.base_url).rstrip("/")

    if allocation:
        target_model_id = getattr(allocation, 'anomaly_model_id', None) or getattr(allocation, 'model_id', None)

        if target_model_id:
            anomaly_model = db.query(models.AIModel).filter(models.AIModel.id == target_model_id).first()
            if anomaly_model:
                if anomaly_model.file_path and anomaly_model.file_path != "REMOTE":
                    filename = os.path.basename(anomaly_model.file_path)
                    weights_url_path = f"static/models/{filename}"
                
                if anomaly_model.class_labels:
                    script_filename = os.path.basename(anomaly_model.class_labels)
                    script_download_url = f"{base_url}/uploads/scripts/{script_filename}"

        if hasattr(allocation, 'vlm_model_id') and allocation.vlm_model_id:
            vlm_model = db.query(models.AIModel).filter(models.AIModel.id == allocation.vlm_model_id).first()
            if vlm_model:
                vlm_model_tag = getattr(vlm_model, 'tags', None)

    # Update state matrices 
    assignment.is_activated    = True
    assignment.dataset_status  = "active"
    
    # Force state update on the core Robot profile table row so the dashboard turns green instantly
    robot_profile = db.query(models.Robot).filter(models.Robot.id == assignment.robot_id).first()
    if robot_profile:
        robot_profile.is_online = True
        robot_profile.status = "Active"

    db.commit()

    print(f"GATE: System Edge Module Core Frame [{rid}] matched and verified successfully.")

    return {
        "status": "success",
        "robot_id": rid,
        "token": "MI_SECURE_TOKEN_2026",
        "config": {
            "telemetry_channel": rid,
            "weights_url": f"{base_url}/{weights_url_path}",
            "anomaly_script_url": script_download_url, 
            "vlm_model": vlm_model_tag
        }
    }