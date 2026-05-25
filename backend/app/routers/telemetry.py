from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Depends
from sqlalchemy.orm import Session
from typing import Dict, List
import asyncio
from datetime import datetime

from app import models
from app.database import get_db
from app.models_extension import RobotAssignment

command_queue: Dict[str, str] = {}

class ConnectionManager:
    def __init__(self):
        self.active_connections: Dict[str, List[WebSocket]] = {}

    async def connect(self, websocket: WebSocket, robot_id: str):
        # Explicitly accept the socket before performing registry tasks
        await websocket.accept()
        rid = robot_id.strip().upper()
        self.active_connections.setdefault(rid, []).append(websocket)
        print(f"📡 TELEMETRY CORE: Secure WebSocket link established for [{rid}]")

    def disconnect(self, websocket: WebSocket, robot_id: str):
        rid = robot_id.strip().upper()
        conns = self.active_connections.get(rid, [])
        if websocket in conns:
            conns.remove(websocket)
        if not conns:
            self.active_connections.pop(rid, None)

    async def broadcast(self, robot_id: str, message: dict):
        rid = robot_id.strip().upper()
        for ws in list(self.active_connections.get(rid, [])):
            try:
                await ws.send_json(message)
            except Exception:
                pass

manager = ConnectionManager()
router  = APIRouter(prefix="/api/telemetry", tags=["Telemetry"])

# ── ULTIMATE WEBSOCKET LOOP PROTECTION FIXED ──
@router.websocket("/ws/{robot_id}")
async def websocket_endpoint(websocket: WebSocket, robot_id: str):
    if not robot_id or robot_id in ("undefined", "null", "NaN"):
        return

    rid_clean = robot_id.strip().upper()
    await manager.connect(websocket, rid_clean)
    
    try:
        while True:
            # Non-blocking async sleep acts as a reliable keep-alive mechanism
            # preventing the server from closing the connection due to idle timeouts
            await asyncio.sleep(1.0)
            
            # Send a silent ping frame to verify the client socket is still active
            try:
                await websocket.send_json({"ping": True})
            except Exception:
                break
    except WebSocketDisconnect:
        pass
    finally:
        manager.disconnect(websocket, rid_clean)
        print(f"🔌 TELEMETRY CORE: Connection cleanly closed for [{rid_clean}]")


@router.post("/log")
async def log_telemetry(data: dict, db: Session = Depends(get_db)):
    rid = str(data.get("robot_id", "")).strip().upper()
    if not rid:
        return {"status": "error", "message": "No robot_id specified"}

    now = datetime.utcnow()

    # Look up dynamic identities matching database models
    assignment = db.query(RobotAssignment).filter(RobotAssignment.robot_id == rid).first()
    target_id = assignment.robot_id if assignment else (int(rid) if rid.isdigit() else None)

    robot = None
    if target_id is not None:
        robot = db.query(models.Robot).filter(models.Robot.id == target_id).first()

    if robot:
        robot.is_online = True
        robot.last_seen = now
        if robot.client_id is not None:
            robot.status = "Active"
        if data.get("battery") is not None:
            robot.battery = int(data["battery"])
        db.commit()

    # Broadcast structured telemetry payloads down to dashboard views
    await manager.broadcast(rid, {
        "robot_id": rid,
        "active":   data.get("active",  False),
        "battery":  data.get("battery", 0),
        "temp":     data.get("temp",    0),
        "cams":     data.get("cams",    0),
        "is_online": True,
        "last_seen": now.isoformat(),
    })

    return {"status": "success", "robot_id": rid}


@router.get("/get-command/{robot_id}")
async def get_command(robot_id: str):
    rid = str(robot_id).strip().upper()
    cmd = command_queue.pop(rid, "IDLE")
    return {"command": cmd}


@router.post("/command")
async def send_command(payload: dict, db: Session = Depends(get_db)):
    raw_id = str(payload.get("robot_id", "")).strip()
    cmd = str(payload.get("command", "")).strip().upper()
    
    if not raw_id:
        return {"status": "error", "message": "Invalid target parameters"}

    target_string_id = raw_id.upper()
    if raw_id.isdigit():
        robot_row = db.query(models.Robot).filter(models.Robot.id == int(raw_id)).first()
        if robot_row:
            assignment = db.query(RobotAssignment).filter(RobotAssignment.robot_id == robot_row.id).first()
            if assignment:
                target_string_id = assignment.robot_id
            else:
                target_string_id = robot_row.name or raw_id

    command_queue[target_string_id] = cmd
    print(f"📥 CONTROL CMD ENQUEUED: [{cmd}] placed in slot for -> {target_string_id}")
    return {"status": "success", "target": target_string_id, "command": cmd}