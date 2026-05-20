import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from dotenv import load_dotenv


# Import database and models
from app import models, models_extension, models_safety, database
from app.database import engine

# Import routers
from app.routers import (
    auth, robots, clients, ai_services, 
    admin, allocations, telemetry, robot_gate
)
from app.routers.remote_access import router as remote_access_router
from app.routers.alerts import router as alerts_router
from app.routers.anomaly_alert import router as anomaly_router
from app.services.vlm.vlm_router import router as vlm_router

load_dotenv()

# Create database tables
models.Base.metadata.create_all(bind=engine)

app = FastAPI(title="MiBOT API")

# ── CORS Setup ───────────────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:8000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Directory & Assets Setup ──────────────────────────────────────────────────
PATHS = [
    "static/anomalies", 
    "static/robot_photos", 
    "uploads/models", 
    "static/captures",
    "mibot_assets/captures"
]

for path in PATHS:
    os.makedirs(path, exist_ok=True)

# ── Static File Mounting ──────────────────────────────────────────────────────
app.mount("/static/models", StaticFiles(directory="uploads/models"), name="models")
app.mount("/static", StaticFiles(directory="static"), name="static")
app.mount("/mibot_assets", StaticFiles(directory="mibot_assets"), name="mibot_assets")

# ── Route Registration ────────────────────────────────────────────────────────

# Fix 1: Basic API Routes
app.include_router(auth.router, prefix="/api")
app.include_router(robots.router, prefix="/api")
app.include_router(clients.router, prefix="/api")
app.include_router(ai_services.router, prefix="/api")
app.include_router(admin.router, prefix="/api/admin")

# Fix 2: The Robot Gate (Removed prefix="/api" here because it's already in the router file)
# If your robot_gate.py has: APIRouter(prefix="/api/robot-gate")
# Then just include it directly:
app.include_router(robot_gate.router) 

# Other Routers
app.include_router(allocations.router)
app.include_router(telemetry.router)
app.include_router(remote_access_router)
app.include_router(alerts_router)
app.include_router(anomaly_router)
app.include_router(vlm_router) # add after existing include_router() calls

@app.get("/")
def health():
    return {
        "status": "MiBOT System Online",
        "version": "1.0.0",
        "environment": "Development",
    }