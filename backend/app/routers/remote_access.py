"""
remote_access.py  —  FastAPI router
Streams robot desktop screenshots to the browser via WebSocket.
Receives mouse/keyboard events from the browser and forwards them to the robot agent.

Architecture:
  Browser  <──WS──>  FastAPI  <──WS──>  Robot Agent (screen_agent.py)
"""

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from typing import Dict, List
import json

router = APIRouter(prefix="/api/remote", tags=["Remote Access"])

# ── Connection Registries ─────────────────────────────────────────────────────

# Keeps track of active connections: robot_id → WebSocket object
agent_connections: Dict[str, WebSocket] = {}

# Keeps track of connected dashboard instances: robot_id → List of browser WebSockets
viewer_connections: Dict[str, List[WebSocket]] = {}


# ── Robot Agent Endpoint (screen_agent.py connects here) ─────────────────────

@router.websocket("/agent/{robot_id}")
async def agent_endpoint(websocket: WebSocket, robot_id: str):
    """
    The robot agent connects here to:
    - SEND:    JPEG frames as binary  (screen stream → browsers)
    - RECEIVE: JSON control events    (mouse/keyboard from browsers → robot)
    """
    rid = robot_id.strip().upper()
    await websocket.accept()
    agent_connections[rid] = websocket
    print(f"🖥️  REMOTE: Agent connected [{rid}]")

    try:
        while True:
            # Safe frame receiver catch pipeline block
            msg = await websocket.receive()

            if msg["type"] == "websocket.receive":
                # --- Handle Binary Media Frames (Screen Share) ---
                if msg.get("bytes"):
                    viewers = viewer_connections.get(rid, [])
                    dead_viewers = []
                    
                    for vws in viewers:
                        try:
                            await vws.send_bytes(msg["bytes"])
                        except Exception:
                            dead_viewers.append(vws)
                    
                    # Clean out dropped browser windows immediately
                    for dead in dead_viewers:
                        if dead in viewers:
                            viewers.remove(dead)

                # --- Handle Text Payloads (Status Updates) ---
                elif msg.get("text"):
                    viewers = viewer_connections.get(rid, [])
                    for vws in viewers:
                        try:
                            await vws.send_text(msg["text"])
                        except Exception:
                            pass

    except WebSocketDisconnect:
        print(f"🖥️  REMOTE: Agent clean exit disconnection observed [{rid}]")
    except RuntimeError:
        print(f"🖥️  REMOTE: Agent connection drop caught via runtime handler [{rid}]")
    except Exception as e:
        print(f"🖥️  REMOTE: Unexpected error tracking agent pipeline [{rid}] — {e}")
    finally:
        # Safely evict the agent session key out of our active lookup dictionary registry
        agent_connections.pop(rid, None)
        print(f"🖥️  REMOTE: Registry scrub complete for Agent [{rid}]")


# ── Browser Viewer Endpoint (Dashboard web view connects here) ───────────────

@router.websocket("/view/{robot_id}")
async def viewer_endpoint(websocket: WebSocket, robot_id: str):
    """
    Browser connects here to:
    - RECEIVE: JPEG frames as binary  (rendered as <img> in React)
    - SEND:    JSON control events    (forwarded to robot agent)
    """
    rid = robot_id.strip().upper()
    await websocket.accept()

    if rid not in viewer_connections:
        viewer_connections[rid] = []
    viewer_connections[rid].append(websocket)
    print(f"👁️  REMOTE: Viewer connected to dashboard monitor [{rid}]")

    # Notify the active Jetson unit that a browser viewer has connected to start streaming
    agent = agent_connections.get(rid)
    if agent:
        try:
            await agent.send_text(json.dumps({"event": "viewer_joined"}))
        except Exception:
            pass
    else:
        try:
            await websocket.send_text(json.dumps({"status": "waiting_for_agent"}))
        except Exception:
            pass

    try:
        while True:
            # Capture keyboard/mouse input events sent as text lines from your React dashboard UI view
            data = await websocket.receive_text()
            
            # Forward the incoming keyboard/mouse inputs directly down to the robot agent loop
            agent = agent_connections.get(rid)
            if agent:
                try:
                    await agent.send_text(data)
                except Exception:
                    pass
                    
    except WebSocketDisconnect:
        print(f"👁️  REMOTE: Dashboard viewer disconnected from [{rid}]")
    except Exception as e:
        print(f"👁️  REMOTE: Error tracking viewer pipeline [{rid}] — {e}")
    finally:
        viewers = viewer_connections.get(rid, [])
        if websocket in viewers:
            viewers.remove(websocket)


# ── REST API Channel: Check if Agent is Online ───────────────────────────────

@router.get("/status/{robot_id}")
async def agent_status(robot_id: str):
    rid = robot_id.strip().upper()
    return {
        "robot_id":     rid,
        "agent_online": rid in agent_connections,
        "viewers":      len(viewer_connections.get(rid, [])),
    }