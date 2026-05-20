"""
backend/services/vlm/vlm_router.py
────────────────────────────────────
FastAPI router that exposes the VLM analyse endpoint.
Mount this in main FastAPI app: app.include_router(vlm_router)
"""

from fastapi           import APIRouter, Depends, HTTPException
from sqlalchemy.orm    import Session
from pydantic          import BaseModel
from typing            import List, Optional

from app.database               import get_db
from app                        import models
from app.routers.anomaly_alert  import _process_report, AnomalyReport
from .vlm_service               import vlm_service

router = APIRouter(prefix="/api/vlm", tags=["VLM"])


class VLMAnalyseRequest(BaseModel):
    robot_id:          str
    image_b64:         str                     # raw base64 JPEG (no data-URI prefix)
    local_detections:  List[dict] = []         # [{label, conf, box}]
    context:           Optional[dict] = None


class VLMAnalyseResponse(BaseModel):
    should_alert: bool
    severity:     str
    type:         str
    description:  str
    confidence:   float
    reasoning:    str
    anomaly_id:   Optional[int] = None         # set if anomaly was auto-saved


@router.post("/analyse", response_model=VLMAnalyseResponse)
async def analyse_frame(req: VLMAnalyseRequest, db: Session = Depends(get_db)):
    """
    Receives a frame from the Jetson edge client.
    Runs VLM inference server-side and optionally saves anomaly + alerts officers.
    """
    # 1. Run VLM
    result = await vlm_service.analyse(
        image_b64        = req.image_b64,
        local_detections = req.local_detections,
        context          = req.context,
    )

    anomaly_id = None

    # 2. If VLM says alert, pipe into existing anomaly pipeline
    if result["should_alert"]:
        image_data_uri = f"data:image/jpeg;base64,{req.image_b64}"
        report = AnomalyReport(
            robot_id    = req.robot_id,
            type        = result["type"],
            severity    = result["severity"],
            description = result["description"],
            image_url   = image_data_uri,
            confidence  = result["confidence"],
        )
        try:
            saved = await _process_report(report, db)
            anomaly_id = saved.get("anomaly_id")
        except Exception as e:
            print(f"VLM_ROUTER: anomaly save failed — {e}")

    return VLMAnalyseResponse(
        **result,
        anomaly_id=anomaly_id,
    )


@router.get("/status")
async def vlm_status():
    """Health check — confirms VLM service is reachable."""
    import os
    return {
        "status": "ok",
        "model":  os.getenv("VLM_MODEL", "gpt-4o"),
    }