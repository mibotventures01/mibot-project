import secrets
import string
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
from app.database import get_db
from app import models, models_extension

router = APIRouter(
    prefix="/api/allocations",
    tags=["Allocations"]
)


def generate_activation_code(length=8):
    chars = string.ascii_uppercase + string.digits
    return f"MIBOT-{''.join(secrets.choice(chars) for _ in range(length))}"


@router.get("/client/{client_id}")
async def get_client_fleet(client_id: int, db: Session = Depends(get_db)):
    results = db.query(models_extension.RobotAssignment, models.Robot).join(
        models.Robot, models_extension.RobotAssignment.robot_id == models.Robot.id
    ).filter(models_extension.RobotAssignment.client_id == client_id).all()

    return {
        "assignments": [
            {
                "id":               assoc.id,
                "activation_code":  assoc.activation_code,
                "dataset_status":   assoc.dataset_status,
                "robot": {
                    "id":           rob.id,
                    "robot_id":     rob.id,
                    "name":         rob.name,
                    "model":        rob.model,
                    "ram":          rob.ram,
                    "storage":      rob.storage,
                    "battery":      rob.battery,
                    "jetson_model": rob.jetson_model,
                    "category":     rob.category,
                }
            }
            for assoc, rob in results
        ]
    }


@router.post("/assign")
async def assign_robot_to_client(
    client_id: int, robot_id: str, db: Session = Depends(get_db)
):
    robot = db.query(models.Robot).filter(models.Robot.id == robot_id).first()
    if not robot:
        raise HTTPException(status_code=404, detail="Robot not found")
    if robot.client_id is not None:
        raise HTTPException(status_code=400, detail="Robot is already assigned to another client")

    new_assignment = models_extension.RobotAssignment(
        client_id=client_id,
        robot_id=robot_id,
        activation_code=generate_activation_code(),
        dataset_status="downloading",
    )
    robot.client_id = client_id
    robot.status    = "Active"

    try:
        db.add(new_assignment)
        db.commit()
        db.refresh(new_assignment)
        return {
            "status":           "success",
            "id":               new_assignment.id,
            "robot_id":         new_assignment.robot_id,
            "activation_code":  new_assignment.activation_code,
            "dataset_status":   new_assignment.dataset_status,
        }
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to record assignment")


@router.patch("/{assignment_id}/sync-complete")
async def mark_sync_complete(assignment_id: int, db: Session = Depends(get_db)):
    assignment = db.query(models_extension.RobotAssignment).filter(
        models_extension.RobotAssignment.id == assignment_id
    ).first()
    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found")
    assignment.dataset_status = "connected"
    db.commit()
    return {"message": "Sync complete", "status": "connected"}


@router.delete("/{assignment_id}")
async def delete_robot_assignment(assignment_id: int, db: Session = Depends(get_db)):
    """
    Unassigns a robot from a client.
    Also cleans up ALL related records so nothing ghost-lingers:
      - ai_allocations for this robot
      - alert_logs that reference anomalies from this robot (optional, kept for audit)
    """
    assignment = db.query(models_extension.RobotAssignment).filter(
        models_extension.RobotAssignment.id == assignment_id
    ).first()
    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment record not found")

    robot_id  = assignment.robot_id
    client_id = assignment.client_id

    try:
        # 1. Delete AI allocations for this robot — this is the missing step
        #    that caused allocations to persist after robot removal
        db.query(models.AIAllocation).filter(
            models.AIAllocation.robot_id  == robot_id,
            models.AIAllocation.client_id == client_id,
        ).delete(synchronize_session=False)

        # 2. Reset robot — unlink from client, mark Inactive, clear online flag
        robot = db.query(models.Robot).filter(models.Robot.id == robot_id).first()
        if robot:
            robot.client_id = None
            robot.status    = "Inactive"
            robot.is_online = False

        # 3. Delete the assignment record itself
        db.delete(assignment)
        db.commit()

        return {"message": "Robot unassigned and all allocations cleared"}

    except Exception as e:
        db.rollback()
        print(f"Unassign error: {e}")
        raise HTTPException(status_code=500, detail=str(e))