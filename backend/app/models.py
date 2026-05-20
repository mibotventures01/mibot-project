from sqlalchemy import Column, Integer, String, Float, ForeignKey, DateTime, Boolean, func, Text
from sqlalchemy.orm import relationship
from app.database import Base
import enum

# NOTE: Do NOT import models_extension or models_safety here — circular imports


class UserRole(enum.Enum):
    ADMIN  = "admin"
    CLIENT = "client"


class User(Base):
    __tablename__ = "users"
    id              = Column(Integer, primary_key=True, index=True)
    name            = Column(String(255), nullable=False)
    email           = Column(String(255), unique=True, index=True, nullable=False)
    phone           = Column(String(20),  nullable=True)
    location        = Column(String(255), nullable=True)
    hashed_password = Column(String(255), nullable=False)
    role            = Column(String(50),  default="operator")
    is_active       = Column(Boolean,     default=True)

    def __repr__(self):
        return f"<User(name={self.name}, role={self.role})>"


class Robot(Base):
    __tablename__ = "robots"

    id             = Column(String(50),  primary_key=True, index=True)
    name           = Column(String(100), nullable=False)
    category       = Column(String(100))
    model          = Column(String(100))
    jetson_model   = Column(String(100))
    ram            = Column(Integer)
    storage        = Column(String(50))
    status         = Column(String(50),  default="Inactive")
    battery        = Column(Float,       default=100.0)
    image_url      = Column(String(500), nullable=True)
    robot_code     = Column(String(100), unique=True)
    is_online      = Column(Boolean,     default=False)
    last_cam_count = Column(Integer,     default=0)
    last_seen      = Column(DateTime,    nullable=True)

    # Foreign Key (matches Client.id type)
    client_id      = Column(Integer, ForeignKey("clients.id", ondelete="CASCADE"), nullable=True)

    # Relationship back to Client (Fixes the Mapper Error)
    client = relationship("Client", back_populates="robots")


class Location(Base):
    __tablename__ = "locations"
    id      = Column(Integer,     primary_key=True, index=True)
    name    = Column(String(100))
    address = Column(String(255))


class AIModel(Base):
    __tablename__ = "ai_models"

    id           = Column(Integer, primary_key=True, index=True)
    name         = Column(String(255))
    version      = Column(String(50))
    file_path    = Column(String(255))
    file_type    = Column(String(20))
    class_labels = Column(Text, nullable=True) # Added this
    client_id    = Column(String(100), nullable=True)
    robot_id     = Column(String(100), nullable=True)
    tags         = Column(String(255), nullable=True)
    is_active    = Column(Boolean, default=True)
    created_at   = Column(DateTime, server_default=func.now())
    def __repr__(self):
        return f"<AIModel(name={self.name}, version={self.version}, robot={self.robot_id})>"


class AIAllocation(Base):
    __tablename__ = "ai_allocations"
    id         = Column(Integer,    primary_key=True, index=True)
    robot_id   = Column(String(100), index=True)
    model_id   = Column(Integer,    ForeignKey("ai_models.id"))
    client_id  = Column(Integer,    ForeignKey("clients.id"))
    status     = Column(String(50), default="active")
    created_at = Column(DateTime,   default=func.now())
    model      = relationship("AIModel")


class Anomaly(Base):
    __tablename__ = "anomalies"

    id          = Column(Integer,     primary_key=True, index=True)
    robot_id    = Column(String(100)) # ID of the robot that reported it
    
    # Foreign Key (Ensure this is Integer to match Client.id)
    client_id   = Column(Integer, ForeignKey("clients.id", ondelete="CASCADE"), nullable=True)
    
    type        = Column(String(100), nullable=True)
    model_id    = Column(Integer,     ForeignKey("ai_models.id"), nullable=True)
    description = Column(String(500))
    severity    = Column(String(20))
    image_url   = Column(String(500), nullable=True)
    timestamp   = Column(DateTime(timezone=True), server_default=func.now())

    # Relationship back to Client (Fixes the Mapper Error)
    client = relationship("Client", back_populates="anomalies")


class Client(Base):
    __tablename__ = "clients"

    id             = Column(Integer,     primary_key=True, index=True)
    name           = Column(String(255), nullable=False)
    location       = Column(String(255))
    contact_person = Column(String(100))
    phone          = Column(String(20),  nullable=True)
    user_id        = Column(Integer,     ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    created_at     = Column(DateTime,    default=func.now())
    is_active      = Column(Boolean,     default=True)

    # ── CASCADE RELATIONSHIPS ────────────────────────────────────────────────
    # Deleting a Client will now automatically delete these related records:

    safety_officers = relationship(
        "SafetyOfficer", 
        back_populates="client", 
        cascade="all, delete-orphan"
    )

    robots = relationship(
        "Robot", 
        back_populates="client", 
        cascade="all, delete-orphan"
    )

    anomalies = relationship(
        "Anomaly", 
        back_populates="client", 
        cascade="all, delete-orphan"
    )