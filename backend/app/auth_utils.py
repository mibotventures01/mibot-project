import os
from datetime import datetime, timedelta
from typing import Optional
from jose import jwt
from dotenv import load_dotenv
from passlib.context import CryptContext

load_dotenv()

# Configuration
SECRET_KEY = os.getenv("SECRET_KEY", "your-fallback-secret-key")
ALGORITHM = "HS256"

# Setup Passlib to handle both Argon2 and Bcrypt
# 'argon2' is first, so new passwords will be hashed with Argon2
pwd_context = CryptContext(schemes=["argon2", "bcrypt"], deprecated="auto")

def get_password_hash(password: str) -> str:
    """Hashes a plain text password using Argon2."""
    return pwd_context.hash(password)

def verify_password(plain_password: str, hashed_password: str) -> bool:
    """
    Verifies a plain text password against a hashed password.
    Automatically detects if the hash is Argon2 or Bcrypt.
    """
    try:
        if not hashed_password:
            return False
        # Passlib handles the prefix check ($argon2id$ vs $2b$) internally
        return pwd_context.verify(plain_password, hashed_password)
    except Exception as e:
        print(f"AUTH ERROR: {e}")
        return False

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    """Generates a JWT token for the user session."""
    to_encode = data.copy()
    expire = datetime.utcnow() + (expires_delta or timedelta(minutes=60))
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)