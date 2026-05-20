from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator
from typing import List, Optional
from datetime import datetime

# --- ROBOT SCHEMAS ---
class RobotBase(BaseModel):
    name: str
    category: str
    model: str
    jetson_model: str
    ram: int
    storage: Optional[str] = None

class RobotCreate(RobotBase):
    id: Optional[str] = None

class RobotOut(RobotBase):
    id:         str
    robot_code: str
    status:     str
    battery:    float
    image_url:  Optional[str] = None
    client_id:  Optional[int] = None
    is_online:  bool          = False   # ← ADDED — was missing, caused filter to always exclude
    last_seen:  Optional[datetime] = None  # ← ADDED — needed for stale detection
    model_config = ConfigDict(from_attributes=True)

# --- AUTH & USER SCHEMAS ---
class Token(BaseModel):
    access_token: str
    token_type: str

class UserBase(BaseModel):
    email: EmailStr
    name: Optional[str] = None
    organization: Optional[str] = None
    role: str = "client"

class UserCreate(UserBase):
    password: str

class UserResponse(UserBase):
    id: int
    model_config = ConfigDict(from_attributes=True)

# --- CLIENT SCHEMAS ---
class ClientCreate(BaseModel):
    name:             str           = Field(..., example="Industrial Solutions Ltd")
    location:         str           = Field(..., example="Chennai, India")
    contact_person:   str           = Field(..., example="Rajesh Kumar")
    phone:            Optional[str] = Field(None, example="+91 9876543210")
    email:            EmailStr
    password:         str           = Field(..., min_length=6)
    confirm_password: str           = Field(..., min_length=6)

    @field_validator('confirm_password')
    @classmethod
    def passwords_match(cls, v, info):
        if 'password' in info.data and v != info.data['password']:
            raise ValueError('Passwords do not match')
        return v

class ClientUpdate(BaseModel):
    name:           Optional[str]      = None
    location:       Optional[str]      = None
    contact_person: Optional[str]      = None
    phone:          Optional[str]      = None
    email:          Optional[EmailStr] = None

class ClientResponse(BaseModel):
    id:             int
    name:           str
    location:       str
    contact_person: str
    phone:          Optional[str] = None
    email:          str
    model_config = ConfigDict(from_attributes=True)

# --- ANOMALY SCHEMAS ---
class AnomalyBase(BaseModel):
    robot_id:    str
    type:        str
    severity:    str
    description: str
    image_url:   Optional[str] = None

class AnomalyCreate(AnomalyBase):
    client_id: Optional[str] = None

class AnomalyOut(AnomalyBase):
    id:        int
    timestamp: datetime
    model_config = ConfigDict(from_attributes=True)

# --- ADMIN USER SCHEMAS ---
class UserCreate(BaseModel):
    name:     str
    email:    EmailStr
    password: str
    role:     str
    phone:    Optional[str] = None
    location: Optional[str] = None

class UserResponse(BaseModel):
    id:        int
    name:      str
    email:     str
    role:      str
    phone:     Optional[str]
    location:  Optional[str]
    is_active: bool

    class Config:
        from_attributes = True

# --- ALLOCATION SCHEMAS ---
class AssignmentOut(BaseModel):
    id:             int
    robot_id:       str
    client_id:      int
    activation_code: str
    dataset_status: str

    class Config:
        from_attributes = True

# --- AI MODEL SCHEMAS ---
class AIModelBase(BaseModel):
    name: str
    version: str
    tags: Optional[str] = None
    class_labels: Optional[str] = None  # The script/labels list
    client_id: Optional[str] = None
    robot_id: Optional[str] = None
    is_active: bool = True

class AIModelCreate(AIModelBase):
    pass

class AIModelOut(AIModelBase):
    id:        int
    file_path: str
    file_type: str
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)

# --- AI ALLOCATION SCHEMAS ---
class AIAllocationCreate(BaseModel):
    robot_id:  str
    model_id:  int
    client_id: int

class AIAllocationOut(BaseModel):
    id:        int
    robot_id:  str
    model_id:  int
    client_id: int
    status:    str
    model:     Optional[AIModelOut] = None

    class Config:
        from_attributes = True