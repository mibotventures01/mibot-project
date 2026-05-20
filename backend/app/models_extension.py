from sqlalchemy import Column, Integer, String, ForeignKey, Boolean, DateTime, func
from sqlalchemy.orm import relationship
from app.database import Base


class RobotAssignment(Base):
    __tablename__ = "robot_assignments"

    id              = Column(Integer, primary_key=True, index=True)
    client_id       = Column(Integer, ForeignKey("clients.id", ondelete="CASCADE"))
    robot_id        = Column(String(50), ForeignKey("robots.id", ondelete="CASCADE"))
    activation_code = Column(String(100), unique=True, index=True)
    is_activated    = Column(Boolean, default=False)
    dataset_status  = Column(String(50), default="idle")
    created_at      = Column(DateTime, server_default=func.now())

    # Explicit foreign_keys avoids SQLAlchemy ambiguity warnings
    # when Client has multiple relationships (safety_officers, etc.)
    client = relationship("Client", foreign_keys=[client_id])
    robot  = relationship("Robot",  foreign_keys=[robot_id])