from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
from dotenv import load_dotenv
# app/database.py example
import os
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
SQLALCHEMY_DATABASE_URL = f"sqlite:///{os.path.join(BASE_DIR, '../sql_app.db')}"

load_dotenv()

# Database Connection
SQLALCHEMY_DATABASE_URL = "mysql+pymysql://root:0126@localhost:3306/miris_db"

engine = create_engine(SQLALCHEMY_DATABASE_URL)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

# This is the "Shared Secret" for all routers to talk to the DB
# app/database.py
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()