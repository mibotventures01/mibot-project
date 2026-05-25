"""
alerts.py — Safety alerts router.
Now uses per-client SMTP config instead of global .env settings.
"""

import os
import asyncio
import smtplib
import logging
import base64
import urllib.request
from email.mime.multipart import MIMEMultipart
from email.mime.text       import MIMEText
from email.mime.image      import MIMEImage
from datetime              import datetime
from typing                import List, Optional

from fastapi                import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlalchemy.orm         import Session
from pydantic               import BaseModel

from app.database           import get_db
from app                    import models
from app.models_safety      import SafetyOfficer, AlertLog, ClientEmailConfig

logger = logging.getLogger("mibot.alerts")
router = APIRouter(prefix="/api/alerts", tags=["Safety Alerts"])


# ── Schemas ───────────────────────────────────────────────────────────────────

class OfficerCreate(BaseModel):
    client_id:      int
    name:           str
    role:           str        = "Safety Officer"
    email:          Optional[str] = None
    phone:          Optional[str] = None
    whatsapp:       Optional[str] = None
    alert_email:    bool       = True
    alert_sms:      bool       = False
    alert_whatsapp: bool       = False
    min_severity:   str        = "Low"

class OfficerOut(OfficerCreate):
    id:        int
    is_active: bool
    class Config:
        from_attributes = True

class EmailConfigIn(BaseModel):
    smtp_host:      Optional[str] = None
    smtp_port:      int           = 587
    smtp_user:      Optional[str] = None
    smtp_pass:      Optional[str] = None
    sender_name:    str           = "Safety Alert"
    use_tls:        bool          = True
    twilio_sid:     Optional[str] = None
    twilio_token:   Optional[str] = None
    twilio_from:    Optional[str] = None
    twilio_wa_from: Optional[str] = None

class EmailConfigOut(EmailConfigIn):
    id:        int
    client_id: int
    smtp_pass: Optional[str] = None  
    class Config:
        from_attributes = True

class ManualAlertRequest(BaseModel):
    client_id:   int
    robot_id:    str
    anomaly_id:  Optional[int] = None
    severity:    str           = "High"
    type:        str           = "Manual Alert"
    description: str
    image_url:   Optional[str] = None

class ResolutionRequest(BaseModel):
    message: str
    image_base64: Optional[str] = None


# ── Email config CRUD ─────────────────────────────────────────────────────────

@router.get("/email-config/{client_id}", response_model=EmailConfigOut)
def get_email_config(client_id: int, db: Session = Depends(get_db)):
    cfg = db.query(ClientEmailConfig).filter(
        ClientEmailConfig.client_id == client_id
    ).first()
    if not cfg:
        raise HTTPException(404, "No email config found")
    return cfg

@router.post("/email-config", response_model=EmailConfigOut)
def save_email_config(data: EmailConfigIn, client_id: int, db: Session = Depends(get_db)):
    cfg = db.query(ClientEmailConfig).filter(
        ClientEmailConfig.client_id == client_id
    ).first()
    if cfg:
        for k, v in data.model_dump().items():
            if k == "smtp_pass" and not v:
                continue  
            setattr(cfg, k, v)
    else:
        cfg = ClientEmailConfig(client_id=client_id, **data.model_dump())
        db.add(cfg)
    db.commit()
    db.refresh(cfg)
    cfg.smtp_pass = None  
    return cfg

@router.post("/email-config/test/{client_id}")
async def test_email_config(client_id: int, test_recipient: str, db: Session = Depends(get_db)):
    """Send a test email using the client's configured SMTP."""
    cfg = db.query(ClientEmailConfig).filter(
        ClientEmailConfig.client_id == client_id
    ).first()
    
    if not cfg or not cfg.smtp_host:
        print(f"❌ DEBUG: No database config found for client ID {client_id}!")  
        raise HTTPException(400, f"Email parameters not configured in DB for client {client_id}")
        
    try:
        await _send_smtp(
            cfg=cfg,
            to_email=test_recipient,
            subject="MiBOT Test Alert",
            html="<p>✅ Your MiBOT alert email is configured correctly.</p>",
            plain="MiBOT alert email configured correctly.",
            image_data=None,
        )
        return {"status": "sent", "to": test_recipient}
    except Exception as e:
        print(f"❌ DEBUG SMTP CRASH: {str(e)}")  
        raise HTTPException(400, f"SMTP Handshake Error: {str(e)}")


# ── Safety officer CRUD ───────────────────────────────────────────────────────

@router.post("/officers", response_model=OfficerOut)
def create_officer(data: OfficerCreate, db: Session = Depends(get_db)):
    officer = SafetyOfficer(**data.model_dump())
    db.add(officer)
    db.commit()
    db.refresh(officer)
    return officer

@router.get("/officers/{client_id}", response_model=List[OfficerOut])
def get_officers(client_id: int, db: Session = Depends(get_db)):
    return db.query(SafetyOfficer).filter(
        SafetyOfficer.client_id == client_id,
        SafetyOfficer.is_active == True
    ).all()

@router.put("/officers/{officer_id}", response_model=OfficerOut)
def update_officer(officer_id: int, data: OfficerCreate, db: Session = Depends(get_db)):
    officer = db.query(SafetyOfficer).filter(SafetyOfficer.id == officer_id).first()
    if not officer:
        raise HTTPException(404, "Officer not found")
    for k, v in data.model_dump().items():
        setattr(officer, k, v)
    db.commit()
    db.refresh(officer)
    return officer

@router.delete("/officers/{officer_id}")
def delete_officer(officer_id: int, db: Session = Depends(get_db)):
    officer = db.query(SafetyOfficer).filter(SafetyOfficer.id == officer_id).first()
    if not officer:
        raise HTTPException(404, "Officer not found")
    officer.is_active = False
    db.commit()
    return {"status": "deactivated"}


# ── Alert logs ────────────────────────────────────────────────────────────────

@router.get("/logs/{client_id}")
def get_alert_logs(client_id: int, limit: int = 500, db: Session = Depends(get_db)):
    return db.query(AlertLog).filter(
        AlertLog.client_id == client_id
    ).order_by(AlertLog.sent_at.desc()).limit(limit).all()


# ── Manual alert trigger ──────────────────────────────────────────────────────

@router.post("/trigger")
async def trigger_manual_alert(
    req: ManualAlertRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db)
):
    officers = db.query(SafetyOfficer).filter(
        SafetyOfficer.client_id == req.client_id,
        SafetyOfficer.is_active == True
    ).all()
    if not officers:
        raise HTTPException(400, "No active safety officers configured")

    severity_order = {"Low": 1, "Medium": 2, "High": 3}
    req_level      = severity_order.get(req.severity, 1)
    cfg            = db.query(ClientEmailConfig).filter(
        ClientEmailConfig.client_id == req.client_id
    ).first()

    image_data = _fetch_image_bytes(req.image_url)

    dispatched = 0
    for officer in officers:
        if req_level < severity_order.get(officer.min_severity, 1):
            continue
        background_tasks.add_task(
            dispatch_alert,
            officer=officer, cfg=cfg,
            robot_id=req.robot_id, client_id=req.client_id,
            anomaly_id=req.anomaly_id, anomaly_type=req.type,
            severity=req.severity, description=req.description,
            image_url=req.image_url, image_data=image_data, db=db,
        )
        dispatched += 1

    return {"status": "dispatched", "officers_notified": dispatched}


# ── Internal: auto-alert from anomaly pipeline ────────────────────────────────

async def auto_alert_on_anomaly(
    anomaly_id: int, robot_id: str, client_id: int,
    anomaly_type: str, severity: str, description: str,
    image_url: Optional[str], db: Session,
):
    officers = db.query(SafetyOfficer).filter(
        SafetyOfficer.client_id == client_id,
        SafetyOfficer.is_active == True
    ).all()
    cfg = db.query(ClientEmailConfig).filter(
        ClientEmailConfig.client_id == client_id
    ).first()

    severity_order = {"Low": 1, "Medium": 2, "High": 3}
    req_level      = severity_order.get(severity, 1)

    image_data = _fetch_image_bytes(image_url)

    for officer in officers:
        if req_level < severity_order.get(officer.min_severity, 1):
            continue
        await dispatch_alert(
            officer=officer, cfg=cfg,
            robot_id=robot_id, client_id=client_id,
            anomaly_id=anomaly_id, anomaly_type=anomaly_type,
            severity=severity, description=description,
            image_url=image_url, image_data=image_data, db=db,
        )


# ── Image download helper ─────────────────────────────────────────────────────

def _fetch_image_bytes(image_url: Optional[str]) -> Optional[bytes]:
    if not image_url:
        return None

    try:
        if image_url.startswith("/mibot_assets") or image_url.startswith("/static"):
            # Ensure local asset paths map to the real disk folder directory matching app contexts
            local_path = image_url.lstrip("/")
            if os.path.exists(local_path):
                with open(local_path, "rb") as f:
                    return f.read()
            logger.warning(f"Local asset file not found on disk storage paths: {local_path}")
            return None

        if image_url.startswith("data:image"):
            _, b64data = image_url.split(",", 1)
            return base64.b64decode(b64data)

        if image_url.startswith("http"):
            req = urllib.request.Request(
                image_url,
                headers={"User-Agent": "MiBOT-AlertSystem/1.0"},
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                return resp.read()

    except Exception as e:
        logger.error(f"Failed to fetch image bytes for {image_url}: {e}")
    
    return None


def _guess_mime_type(image_url: Optional[str]) -> str:
    if not image_url:
        return "image/jpeg"
    if image_url.startswith("data:image/"):
        try:
            return image_url.split(";")[0].split(":")[1]
        except Exception:
            return "image/jpeg"
    url_lower = image_url.lower()
    if url_lower.endswith(".png"):
        return "image/png"
    if url_lower.endswith(".gif"):
        return "image/gif"
    if url_lower.endswith(".webp"):
        return "image/webp"
    return "image/jpeg"


# ── Core dispatch ─────────────────────────────────────────────────────────────

async def dispatch_alert(
    officer, cfg, robot_id, client_id, anomaly_id,
    anomaly_type, severity, description, image_url, image_data, db,
):
    timestamp = datetime.utcnow().strftime("%Y-%m-%d %H:%M:%S UTC")
    subject   = f"[{severity.upper()} ALERT] {anomaly_type} — Robot {robot_id}"
    
    resolve_url = f"https://qairosolution.com/safety?anomaly={anomaly_id}"

    plain = (
        f"MiBOT SAFETY ALERT\n\n"
        f"Type: {anomaly_type}\nSeverity: {severity}\n"
        f"Robot: {robot_id}\nTime: {timestamp}\nDetails: {description}\n"
        f"Resolve: {resolve_url}\n"
    )
    if image_url:
        plain += f"Image: {image_url}\n"

    sev_color = '#dc2626' if severity == 'High' else '#d97706' if severity == 'Medium' else '#2563eb'

    if image_data:
        img_tag = '<img src="cid:anomaly_image" style="margin-top:20px;width:100%;max-width:560px;border-radius:8px;display:block" alt="Anomaly capture" />'
    elif image_url:
        img_tag = f'<img src="{image_url}" style="margin-top:20px;width:100%;border-radius:8px" alt="Anomaly capture" />'
    else:
        img_tag = ''

    html = f"""
    <div style="font-family:sans-serif;max-width:600px;margin:auto;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden">
      <div style="background:{sev_color};padding:24px 32px">
        <h1 style="color:white;margin:0;font-size:20px">⚠️ {severity.upper()} SAFETY ALERT</h1>
        <p style="color:rgba(255,255,255,0.85);margin:6px 0 0;font-size:13px">{anomaly_type} — {robot_id}</p>
      </div>
      <div style="padding:32px">
        <table style="width:100%;font-size:14px">
          <tr><td style="padding:6px 0;color:#6b7280;width:120px">Robot</td><td style="font-weight:700">{robot_id}</td></tr>
          <tr><td style="padding:6px 0;color:#6b7280">Type</td><td style="font-weight:700">{anomaly_type}</td></tr>
          <tr><td style="padding:6px 0;color:#6b7280">Severity</td><td style="font-weight:700;color:{sev_color}">{severity}</td></tr>
          <tr><td style="padding:6px 0;color:#6b7280">Time</td><td>{timestamp}</td></tr>
          <tr><td style="padding:6px 0;color:#6b7280;vertical-align:top">Details</td><td>{description}</td></tr>
        </table>
        
        {img_tag}

        <div style="margin-top: 25px; padding-top: 20px; border-top: 1px solid #e5e7eb; text-align: center;">
            <p style="font-size: 12px; color: #6b7280; margin-bottom: 15px;">Safety Officer action is required for this incident.</p>
            <a href="{resolve_url}" 
               style="background: #059669; color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 14px; display: inline-block;">
                RESOLVE ISSUE & LOG ACTION
            </a>
        </div>
      </div>
    </div>"""

    sms_text = f"[MiBOT {severity}] {anomaly_type} | {robot_id} | {description[:60]}... | Action: {resolve_url}"
    if image_url and not image_url.startswith("data:"):
        sms_text += f" | View Image: {image_url}"

    if officer.alert_email and officer.email:
        await _send_email_alert(
            officer, cfg, subject, html, plain,
            robot_id, client_id, anomaly_id,
            image_data=image_data, image_url=image_url, db=db,
        )
    
    if officer.alert_sms and officer.phone:
        await _send_sms_alert(officer, cfg, sms_text, robot_id, client_id, anomaly_id, db)
    
    if officer.alert_whatsapp and officer.whatsapp:
        await _send_whatsapp_alert(officer, cfg, sms_text, robot_id, client_id, anomaly_id, db)


# ── SMTP sender ───────────────────────────────────────────────────────────────

async def _send_smtp(
    cfg: ClientEmailConfig,
    to_email: str,
    subject: str,
    html: str,
    plain: str,
    image_data: Optional[bytes],
    image_url: Optional[str] = None,
):
    def _send():
        if image_data:
            outer = MIMEMultipart("related")
            outer["Subject"] = subject
            outer["From"]    = f"{cfg.sender_name} <{cfg.smtp_user}>"
            outer["To"]      = to_email

            alt = MIMEMultipart("alternative")
            alt.attach(MIMEText(plain, "plain"))
            alt.attach(MIMEText(html,  "html"))
            outer.attach(alt)

            mime_type = _guess_mime_type(image_url)
            subtype   = mime_type.split("/")[1]
            img_part  = MIMEImage(image_data, _subtype=subtype)
            img_part.add_header("Content-ID",          "<anomaly_image>")
            img_part.add_header("Content-Disposition", "inline", filename=f"anomaly.{subtype}")
            outer.attach(img_part)

            msg = outer
        else:
            msg = MIMEMultipart("alternative")
            msg["Subject"] = subject
            msg["From"]    = f"{cfg.sender_name} <{cfg.smtp_user}>"
            msg["To"]      = to_email
            msg.attach(MIMEText(plain, "plain"))
            msg.attach(MIMEText(html,  "html"))

        if int(cfg.smtp_port) == 465:
            with smtplib.SMTP_SSL(cfg.smtp_host, cfg.smtp_port, timeout=15) as s:
                s.login(cfg.smtp_user, cfg.smtp_pass)
                s.sendmail(cfg.smtp_user, to_email, msg.as_string())
        else:
            with smtplib.SMTP(cfg.smtp_host, cfg.smtp_port, timeout=15) as s:
                s.ehlo()
                if cfg.use_tls:
                    s.starttls()
                s.login(cfg.smtp_user, cfg.smtp_pass)
                s.sendmail(cfg.smtp_user, to_email, msg.as_string())

    # ✅ FIXED INDENTATION: Moved these lines out of the inner synchronous '_send' scope 
    # so the asynchronous running loop executes the function on a worker thread pool.
    loop = asyncio.get_running_loop()
    await loop.run_in_executor(None, _send)


async def _send_email_alert(officer, cfg, subject, html, plain, robot_id, client_id, anomaly_id, image_data, image_url, db):
    status = "sent"
    error = None
    try:
        if not cfg or not cfg.smtp_host or not cfg.smtp_user or not cfg.smtp_pass:
            raise Exception("SMTP config fields are incomplete")

        await _send_smtp(
            cfg=cfg,
            to_email=officer.email,
            subject=subject,
            html=html,
            plain=plain,
            image_data=image_data,
            image_url=image_url
        )
        logger.info(f"EMAIL sent cleanly to {officer.email}")
    except Exception as e:
        status = "failed"
        error = str(e)
        logger.error(f"EMAIL failed for {officer.email}: {e}")

    _log_alert(db, "email", officer, robot_id, client_id, anomaly_id, subject, plain, status, error)


async def _send_sms_alert(officer, cfg, text, robot_id, client_id, anomaly_id, db):
    status = "sent"
    error  = None
    try:
        if cfg and cfg.twilio_sid:
            from twilio.rest import Client as TC
            def _t():
                TC(cfg.twilio_sid, cfg.twilio_token).messages.create(
                    body=text, from_=cfg.twilio_from, to=officer.phone)
            loop = asyncio.get_running_loop()
            await loop.run_in_executor(None, _t)
        else:
            gsm_port = os.getenv("GSM_PORT")
            if not gsm_port:
                raise Exception("No Twilio and no GSM_PORT configured")
            import serial, time as _time
            def _gsm():
                with serial.Serial(gsm_port, int(os.getenv("GSM_BAUD", "115200")), timeout=5) as ser:
                    def cmd(c, w=0.5):
                        ser.write((c + "\r\n").encode()); _time.sleep(w)
                    cmd("AT"); cmd("AT+CMGF=1"); cmd(f'AT+CMGS="{officer.phone}"', 1.0)
                    ser.write((text + chr(26)).encode()); _time.sleep(3)
            loop = asyncio.get_running_loop()
            await loop.run_in_executor(None, _gsm)
    except Exception as e:
        status = "failed"
        error = str(e)
    _log_alert(db, "sms", officer, robot_id, client_id, anomaly_id, None, text, status, error)


async def _send_whatsapp_alert(officer, cfg, text, robot_id, client_id, anomaly_id, db):
    status = "sent"
    error = None
    try:
        if not cfg or not cfg.twilio_sid:
            raise Exception("Twilio credentials not configured")
        from twilio.rest import Client as TC
        def _t():
            TC(cfg.twilio_sid, cfg.twilio_token).messages.create(
                body=text,
                from_=cfg.twilio_wa_from or "whatsapp:+14155238886",
                to=f"whatsapp:{officer.whatsapp}")
        loop = asyncio.get_running_loop()
        await loop.run_in_executor(None, _t)
    except Exception as e:
        status = "failed"
        error = str(e)
    _log_alert(db, "whatsapp", officer, robot_id, client_id, anomaly_id, None, text, status, error)


def _log_alert(db, channel, officer, robot_id, client_id, anomaly_id, subject, message, status, error):
    """Safely logs alert outcomes without throwing keyword schema crashes."""
    try:
        recipient = {"email": officer.email, "phone": officer.phone, "whatsapp": officer.whatsapp}.get(channel, "")
        
        log_args = {
            "anomaly_id": anomaly_id,
            "robot_id": robot_id,
            "client_id": client_id,
            "officer_id": officer.id,
            "channel": channel,
            "recipient": recipient,
            "subject": subject,
            "message": message,
            "status": status,
            "sent_at": datetime.utcnow()
        }
        
        if hasattr(AlertLog, 'error_message'):
            log_args['error_message'] = error
        elif hasattr(AlertLog, 'error_detail'):
            log_args['error_detail'] = error
            
        log_entry = AlertLog(**log_args)
        db.add(log_entry)
        db.commit()
    except Exception as e:
        logger.error(f"Fallback logger completely failed to commit: {e}")


@router.post("/resolve/{anomaly_id}")
async def resolve_anomaly(anomaly_id: int, req: ResolutionRequest, db: Session = Depends(get_db)):
    from app.models import Anomaly 
    
    anomaly = db.query(Anomaly).filter(Anomaly.id == anomaly_id).first()
    if not anomaly:
        raise HTTPException(status_code=404, detail="Anomaly not found")

    anomaly.status = "resolved"
    anomaly.resolution_message = req.message
    anomaly.resolved_at = datetime.utcnow()
    
    db.commit()
    return {"status": "success", "message": f"Anomaly {anomaly_id} resolved"}