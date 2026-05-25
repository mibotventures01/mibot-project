from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from typing import Dict, List
import json

router = APIRouter(prefix="/api/remote", tags=["Remote Access"])

# ── Connection Registries ─────────────────────────────────────────────────────
# Track active links: robot_id (str) → WebSocket connection instance
agent_connections: Dict[str, WebSocket] = {}

# Track viewer dashboard clients: robot_id (str) → List of open browser sockets
viewer_connections: Dict[str, List[WebSocket]] = {}


# ── Robot Agent Endpoint (Jetson screen_agent.py connects here) ───────────────

@router.websocket("/agent/{robot_id}")
async def agent_endpoint(websocket: WebSocket, robot_id: str):
    """
    The Jetson Screen Agent hooks here to pipe display blocks upwards as binary,
    and process incoming JSON keyboard/mouse events forwarded from web clients.
    """
    rid = robot_id.strip().upper()
    await websocket.accept()
    agent_connections[rid] = websocket
    print(f"🖥️  REMOTE MATRIX: Jetson Node Agent online and registered [{rid}]")

    # If browser clients are already waiting in the lobby, tell the agent to start capturing frames immediately
    if rid in viewer_connections and viewer_connections[rid]:
        try:
            await websocket.send_text(json.dumps({"event": "viewer_joined"}))
        except Exception:
            pass

    try:
        while True:
            # Clean Starlette event wrappers bypass low-level ASGI opcode drops
            data = await websocket.receive()
            
            # Case A: Forward binary screenshot frame data down to dashboard viewers
            if "bytes" in data:
                viewers = viewer_connections.get(rid, [])
                if viewers:
                    # FIX: Removed OS-dependent client_state validation check to achieve cross-platform safety
                    dead_viewers = []
                    for vws in viewers:
                        try:
                            await vws.send_bytes(data["bytes"])
                        except Exception:
                            dead_viewers.append(vws)
                    
                    # Clean out any dead sockets caught during broadcast
                    for dead in dead_viewers:
                        if dead in viewers:
                            viewers.remove(dead)

            # Case B: Handle text parameter logs or handshake notification loops
            elif "text" in data:
                viewers = viewer_connections.get(rid, [])
                for vws in viewers:
                    try:
                        await vws.send_text(data["text"])
                    except Exception:
                        pass

    except WebSocketDisconnect:
        print(f"🖥️  REMOTE MATRIX: Jetson Node clean-exit disconnected [{rid}]")
    except Exception as e:
        print(f"🖥️  REMOTE MATRIX: Unexpected error on Jetson pipeline link [{rid}] — {e}")
    finally:
        if agent_connections.get(rid) == websocket:
            agent_connections.pop(rid, None)
        print(f"🖥️  REMOTE MATRIX: Clean registry eviction completed for Jetson [{rid}]")


# ── Browser Viewer Endpoint (Dashboard web view connects here) ───────────────

@router.websocket("/view/{robot_id}")
async def viewer_endpoint(websocket: WebSocket, robot_id: str):
    """
    Browser connects here to receive binary image arrays and emit client keyboard/mouse inputs.
    """
    rid = robot_id.strip().upper()
    await websocket.accept()

    if rid not in viewer_connections:
        viewer_connections[rid] = []
    viewer_connections[rid].append(websocket)
    print(f"👁️  REMOTE MONITOR: Browser viewer linked to tracking grid [{rid}]")

    # Check if the targeted Jetson screen agent is currently online
    agent = agent_connections.get(rid)
    if agent:
        try:
            await agent.send_text(json.dumps({"event": "viewer_joined"}))
            await websocket.send_text(json.dumps({"status": "ready"}))
        except Exception:
            pass
    else:
        try:
            await websocket.send_text(json.dumps({"status": "waiting_for_agent"}))
        except Exception:
            pass

    try:
        while True:
            # Capture keyboard/mouse input events sent from the React client UI layer
            input_event_text = await websocket.receive_text()
            
            # Forward input coordinates down to the running edge agent process
            agent = agent_connections.get(rid)
            if agent:
                try:
                    await agent.send_text(input_event_text)
                except Exception:
                    pass

    except WebSocketDisconnect:
        print(f"👁️  REMOTE MONITOR: Browser web view terminated session cleanly from [{rid}]")
    except Exception as e:
        print(f"👁️  REMOTE MONITOR: Pipeline warning encountered on browser stream window [{rid}] — {e}")
    finally:
        viewers = viewer_connections.get(rid, [])
        if websocket in viewers:
            viewers.remove(websocket)
        
        # If all dashboard viewers disconnect, notify the Jetson screen agent to halt capture processes and save resources
        if not viewers and rid in agent_connections:
            try:
                await agent_connections[rid].send_text(json.dumps({"event": "all_viewers_left"}))
            except Exception:
                pass


# ── REST API Channel: Check if Agent is Online ───────────────────────────────

@router.get("/status/{robot_id}")
async def agent_status(robot_id: str):
    rid = robot_id.strip().upper()
    return {
        "robot_id": rid,
        "agent_online": rid in agent_connections,
        "viewers": len(viewer_connections.get(rid, [])),
    }