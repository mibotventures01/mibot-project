"""
models_safety.py — Safety officers, alert configs, alert logs, and client email settings.
"""

from sqlalchemy import Column, Integer, String, ForeignKey, DateTime, Boolean, Text
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.database import Base
import enum


class AlertChannel(str, enum.Enum):
    EMAIL    = "email"
    SMS      = "sms"
    WHATSAPP = "whatsapp"


class ClientEmailConfig(Base):
    """
    Per-client SMTP configuration.
    Each client configures their own outgoing email settings.
    """
    __tablename__ = "client_email_configs"

    id           = Column(Integer, primary_key=True, index=True)
    client_id    = Column(Integer, ForeignKey("clients.id", ondelete="CASCADE"), unique=True, nullable=False)

    # SMTP settings
    smtp_host    = Column(String(255), nullable=True)   # smtp.gmail.com / smtp.office365.com
    smtp_port    = Column(Integer,     default=587)
    smtp_user    = Column(String(255), nullable=True)   # sender email
    smtp_pass    = Column(String(500), nullable=True)   # app password (stored encrypted ideally)
    sender_name  = Column(String(255), default="Safety Alert")
    use_tls      = Column(Boolean,     default=True)

    # Twilio (SMS + WhatsApp) — optional
    twilio_sid   = Column(String(255), nullable=True)
    twilio_token = Column(String(255), nullable=True)
    twilio_from  = Column(String(50),  nullable=True)   # +1415xxxxxxx
    twilio_wa_from = Column(String(50), nullable=True)  # whatsapp:+14155238886

    created_at   = Column(DateTime, server_default=func.now())
    updated_at   = Column(DateTime, server_default=func.now(), onupdate=func.now())

    client       = relationship("Client", foreign_keys=[client_id])


class SafetyOfficer(Base):
    __tablename__ = "safety_officers"

    id             = Column(Integer, primary_key=True, index=True)
    client_id      = Column(Integer, ForeignKey("clients.id", ondelete="CASCADE"), nullable=False)
    name           = Column(String(255), nullable=False)
    role           = Column(String(100), default="Safety Officer")
    email          = Column(String(255), nullable=True)
    phone          = Column(String(30),  nullable=True)
    whatsapp       = Column(String(30),  nullable=True)
    is_active      = Column(Boolean, default=True)
    created_at     = Column(DateTime, server_default=func.now())

    alert_email    = Column(Boolean, default=True)
    alert_sms      = Column(Boolean, default=False)
    alert_whatsapp = Column(Boolean, default=False)
    min_severity   = Column(String(20), default="Low")

    client         = relationship("Client", back_populates="safety_officers")
    alert_logs     = relationship("AlertLog", back_populates="officer")


class AlertLog(Base):
    __tablename__ = "alert_logs"

    id           = Column(Integer, primary_key=True, index=True)
    anomaly_id   = Column(Integer, ForeignKey("anomalies.id"), nullable=True)
    robot_id     = Column(String(50),  nullable=False)
    client_id    = Column(Integer,     nullable=False)
    officer_id   = Column(Integer, ForeignKey("safety_officers.id"), nullable=True)
    channel      = Column(String(20),  nullable=False)
    recipient    = Column(String(255), nullable=False)
    subject      = Column(String(500), nullable=True)
    message      = Column(Text,        nullable=True)
    status       = Column(String(20),  default="sent")
    error_detail = Column(Text,        nullable=True)
    sent_at      = Column(DateTime,    server_default=func.now())

    officer      = relationship("SafetyOfficer", back_populates="alert_logs")
    anomaly      = relationship("Anomaly")