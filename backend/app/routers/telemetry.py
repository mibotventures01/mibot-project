from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Depends
from sqlalchemy.orm import Session
from typing import Dict, List
from datetime import datetime

from app import models
from app.database import get_db

command_queue: Dict[str, str] = {}


class ConnectionManager:
    def __init__(self):
        self.active_connections: Dict[str, List[WebSocket]] = {}

    async def connect(self, websocket: WebSocket, robot_id: str):
        await websocket.accept()
        rid = robot_id.strip()
        self.active_connections.setdefault(rid, []).append(websocket)
        print(f"📡 CORE: Live link established for [{rid}]")

    def disconnect(self, websocket: WebSocket, robot_id: str):
        rid = robot_id.strip()
        conns = self.active_connections.get(rid, [])
        if websocket in conns:
            conns.remove(websocket)
        if not conns:
            self.active_connections.pop(rid, None)

    async def broadcast(self, robot_id: str, message: dict):
        rid = robot_id.strip()
        for ws in list(self.active_connections.get(rid, [])):
            try:
                await ws.send_json(message)
            except Exception:
                pass


manager = ConnectionManager()
router  = APIRouter(prefix="/api/telemetry", tags=["Telemetry"])


async def mark_stale_robots_offline(db: Session):
    """Mark robots as offline if they haven't posted telemetry in 30 seconds."""
    from datetime import datetime, timedelta
    cutoff = datetime.utcnow() - timedelta(seconds=30)
    stale = db.query(models.Robot).filter(
        models.Robot.is_online == True,
        models.Robot.last_seen < cutoff,
    ).all()
    for robot in stale:
        robot.is_online = False
        print(f"OFFLINE: {robot.id} — no heartbeat since {robot.last_seen}")
    if stale:
        db.commit()


@router.websocket("/ws/{robot_id}")
async def websocket_endpoint(websocket: WebSocket, robot_id: str):
    if not robot_id or robot_id in ("undefined", "null"):
        await websocket.close(code=1008)
        return

    await manager.connect(websocket, robot_id)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket, robot_id)


@router.post("/log")
async def log_telemetry(data: dict, db: Session = Depends(get_db)):
    # Clean up stale robots on every heartbeat (lightweight, runs async)
    await mark_stale_robots_offline(db)

    rid = str(data.get("robot_id", "")).strip().upper()
    if not rid:
        return {"status": "error", "message": "No robot_id"}

    now = datetime.utcnow()

    # Update robot record — set is_online True and last_seen
    robot = db.query(models.Robot).filter(models.Robot.id == rid).first()
    if robot:
        robot.is_online = True
        robot.last_seen = now
        # Only set Active if robot has an assigned client
        # Unassigned robots stay Inactive even while transmitting
        if robot.client_id is not None:
            robot.status = "Active"
        if data.get("battery") is not None:
            robot.battery = int(data["battery"])
        db.commit()
        db.refresh(robot)
        print(f"✅ DB: {rid} online | client={robot.client_id} | batt={robot.battery}% cams={data.get('cams',0)}")
    else:
        print(f"⚠️  DB: Robot [{rid}] not in robots table — telemetry accepted but no record updated.")

    # Broadcast full real telemetry to all dashboard WS clients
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
    rid = robot_id.strip()
    cmd = command_queue.pop(rid, "IDLE")
    return {"command": cmd}


@router.post("/command")
async def send_command(payload: dict):
    rid = str(payload.get("robot_id", "")).strip()
    cmd = payload.get("command", "").strip().upper()
    if not rid:
        return {"status": "error", "message": "Invalid robot_id"}
    command_queue[rid] = cmd
    print(f"CMD_QUEUED: [{cmd}] → {rid}")
    return {"status": "success", "target": rid, "command": cmd}