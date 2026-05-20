from sqlalchemy.orm import Session
from app import models, schemas, auth_utils

# --- USER / CLIENT CRUD ---

def get_user_by_email(db: Session, email: str):
    """Retrieves a single user by their email address."""
    return db.query(models.User).filter(models.User.email == email).first()

def get_clients(db: Session):
    """Retrieves all users with the 'client' or 'operator' role."""
    return db.query(models.User).all()

def create_user(db: Session, user: schemas.UserCreate):
    """Hashes the plain-text password and saves a new user to the database."""
    hashed_password = auth_utils.get_password_hash(user.password)
    
    db_user = models.User(
        email=user.email,
        hashed_password=hashed_password,
        name=user.name,
        organization=user.organization,
        role=user.role
    )
    
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user

# --- ROBOT CRUD ---

def get_robots(db: Session, skip: int = 0, limit: int = 100):
    """Retrieves a list of robots with pagination support."""
    return db.query(models.Robot).offset(skip).limit(limit).all()

def get_robots_by_location(db: Session, location_id: int):
    """Filters robots based on their specific location ID."""
    return db.query(models.Robot).filter(models.Robot.location_id == location_id).all()

def create_robot(db: Session, robot: schemas.RobotCreate):
    """
    Creates a new robot using the ID provided by the frontend.
    Matches the schema: id, name, category, model, jetson_model, ram, storage.
    """
    db_robot = models.Robot(
        id=robot.id,              # Using the custom ID from React (e.g., 'ROB-01')
        name=robot.name,
        category=robot.category,
        model=robot.model,
        jetson_model=robot.jetson_model,
        ram=robot.ram,
        storage=robot.storage,
        status=robot.status,      # Defaults to 'Available' in schema
        battery=robot.battery     # Defaults to 100 in schema
    )
    db.add(db_robot)
    try:
        db.commit()
        db.refresh(db_robot)
    except Exception as e:
        db.rollback()
        raise e
    return db_robot 

# --- ANOMALY LOGGING ---

def log_anomaly(db: Session, robot_id: str, description: str):
    """Records a new robot anomaly in the logs. robot_id is now a string."""
    new_anomaly = models.Anomaly(robot_id=robot_id, description=description)
    db.add(new_anomaly)
    db.commit()
    db.refresh(new_anomaly)
    return new_anomaly