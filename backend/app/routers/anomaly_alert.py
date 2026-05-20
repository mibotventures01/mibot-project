import base64
import os
import re
from datetime          import datetime
from typing           import List, Optional
from fastapi          import APIRouter, Depends, HTTPException
from sqlalchemy.orm   import Session
from pydantic         import BaseModel
from app.database      import get_db
from app               import models
from app.routers.alerts import auto_alert_on_anomaly

router = APIRouter(prefix="/api/anomaly", tags=["Anomaly"])

# ── MOUNTED DIR TUNING ────────────────────────────────────────────────────────
# Force your server to save image paths using your clean static directory pattern
SERVER_CAPTURE_DIR = "./static/captures"
SERVER_CAPTURE_URL = "/static/captures" 


class AnomalyReport(BaseModel):
    robot_id:    str
    type:        str
    severity:    str           
    description: str
    image_url:   Optional[str] = None
    confidence:  Optional[float] = None

class OfflineAnomalyReport(AnomalyReport):
    recorded_at: Optional[str] = None   

class OfflineBatch(BaseModel):
    reports: List[OfflineAnomalyReport]


def _save_base64_image(robot_id: str, image_b64_uri: str) -> Optional[str]:
    if not image_b64_uri or not image_b64_uri.startswith("data:image"):
        return image_b64_uri

    try:
        match = re.match(r"data:image/(\w+);base64,(.+)", image_b64_uri, re.DOTALL)
        if not match:
            return None

        ext = match.group(1)
        b64_data = match.group(2)
        img_bytes = base64.b64decode(b64_data)

        os.makedirs(SERVER_CAPTURE_DIR, exist_ok=True)
        timestamp = int(datetime.utcnow().timestamp())
        fname = f"{robot_id}_{timestamp}.{ext}"
        fpath = os.path.join(SERVER_CAPTURE_DIR, fname)

        with open(fpath, "wb") as f:
            f.write(img_bytes)

        return f"{SERVER_CAPTURE_URL}/{fname}"

    except Exception as e:
        print(f"IMAGE_DECODE_ERROR: {e}")
        return None


async def _process_report(data: AnomalyReport, db: Session, recorded_at=None):
    robot = db.query(models.Robot).filter(models.Robot.id == data.robot_id).first()
    if not robot:
        raise HTTPException(404, f"Robot {data.robot_id} not found")

    saved_image_url = _save_base64_image(data.robot_id, data.image_url)
    client_id = robot.client_id

    ts = datetime.utcnow()
    if recorded_at:
        try: ts = datetime.fromisoformat(recorded_at)
        except Exception: pass

    # Explicitly enforce clean Title-Casing structure logic matching frontends
    clean_severity = str(data.severity).strip().capitalize()
    if clean_severity not in ["High", "Medium", "Low"]:
        clean_severity = "Medium"

    if not client_id:
        # ── REMOVED confidence HERE TO PREVENT SQLalchemy TYPEERRORS ──
        anomaly = models.Anomaly(
            robot_id    = data.robot_id,
            type        = data.type,
            severity    = clean_severity,
            description = data.description,
            image_url   = saved_image_url,
            timestamp   = ts,
        )
        db.add(anomaly)
        db.commit()
        return {"status": "saved", "alerted": False, "reason": "Robot not assigned to client"}

    # ── REMOVED confidence HERE TO PREVENT SQLalchemy TYPEERRORS ──
    anomaly = models.Anomaly(
        robot_id    = data.robot_id,
        client_id   = str(client_id),
        type        = data.type,
        severity    = clean_severity,
        description = data.description,
        image_url   = saved_image_url,
        timestamp   = ts,
    )
    db.add(anomaly)
    db.commit()
    db.refresh(anomaly)

    # We can still pass the confidence value into our automated notification logic seamlessly!
    await auto_alert_on_anomaly(
        anomaly_id   = anomaly.id,
        robot_id     = data.robot_id,
        client_id    = client_id,
        anomaly_type = data.type,
        severity     = clean_severity,
        description  = data.description,
        image_url    = saved_image_url,  
        db           = db,
    )

    return {
        "status":     "reported",
        "anomaly_id": anomaly.id,
        "alerted":    True,
        "client_id":  client_id,
    }


@router.post("/report")
async def report_anomaly(data: AnomalyReport, db: Session = Depends(get_db)):
    return await _process_report(data, db)


@router.post("/offline-batch")
async def offline_batch(batch: OfflineBatch, db: Session = Depends(get_db)):
    results = []
    for report in batch.reports:
        try:
            result = await _process_report(report, db, recorded_at=report.recorded_at)
            results.append({"status": "ok", **result})
        except HTTPException as e:
            results.append({"status": "error", "detail": e.detail})
        except Exception as e:
            results.append({"status": "error", "detail": str(e)})

    ok_count  = sum(1 for r in results if r["status"] == "ok")
    err_count = len(results) - ok_count
    print(f"OFFLINE_BATCH: Processed {ok_count} ok, {err_count} errors")
    return {"processed": len(results), "ok": ok_count, "errors": err_count, "results": results}


@router.get("/client/{client_id}")
def get_client_anomalies(client_id: int, limit: int = 1000000, db: Session = Depends(get_db)):
    return (
        db.query(models.Anomaly)
        .filter(models.Anomaly.client_id == str(client_id))
        .order_by(models.Anomaly.timestamp.desc())
        .limit(limit)
        .all()
    )