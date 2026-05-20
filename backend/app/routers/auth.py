import os
import random
import string
from datetime import datetime, timedelta
from typing import Dict
from email.message import EmailMessage
import aiosmtplib

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from pydantic import BaseModel, EmailStr, Field

# Existing Application Imports
from app import models, database
from app.auth_utils import verify_password, create_access_token, get_password_hash

router = APIRouter(prefix="/auth", tags=["auth"])

# Temporary in-memory map to store verification OTP data states.
# (For multi-worker production configurations, migrate this to a Redis cache instance)
OTP_STORAGE_MAP: Dict[str, dict] = {}

# ── RECOVERY API SCHEMAS ───────────────────────────────────────────────────
class ForgotPasswordRequest(BaseModel):
    email: EmailStr

class VerifyOtpRequest(BaseModel):
    email: EmailStr
    otp: str = Field(..., min_length=6, max_length=6)

class ResetPasswordRequest(BaseModel):
    email: EmailStr
    otp: str
    new_password: str = Field(..., min_length=6)

# ── HELPER UTILITIES ────────────────────────────────────────────────────────
def generate_secure_otp() -> str:
    """Generates a 6-digit numeric string."""
    return "".join(random.choices(string.digits, k=6))

async def dispatch_recovery_email(recipient_email: str, token_code: str):
    """
    Asynchronously delivers a secure, premium responsive HTML password recovery token 
    utilizing a non-blocking SMTP transport channel customized for Hostinger (Port 465 SSL).
    """
    # 1. Pull server coordinates safely from system environment variables
    SMTP_HOST = os.getenv("SMTP_HOST", "smtp.hostinger.com")
    SMTP_PORT = int(os.getenv("SMTP_PORT", 465))
    SMTP_USER = os.getenv("SMTP_USER", "ajith@mi-bot.com")
    SMTP_PASS = os.getenv("SMTP_PASSWORD", "AJIT@mi#2025")
    
    EMAIL_FROM = os.getenv("EMAIL_FROM", SMTP_USER)
    if EMAIL_FROM != SMTP_USER:
        EMAIL_FROM = SMTP_USER

    # 2. Assemble email data structures cleanly
    msg = EmailMessage()
    msg["From"] = f"MiBOT Security <{EMAIL_FROM}>"
    msg["To"] = recipient_email
    msg["Subject"] = f"🔒 Security Verification Code: {token_code}"

    # 3. Create the Plain-Text Fallback Version for email clients with strict privacy filters
    text_fallback = f"""
    MiBOT SECURITY VERIFICATION
    
    Hello,
    
    We received a request to verify your identity on the MiBOT Robot Management Solution Portal.
    Your single-use 6-digit confirmation security token code is: {token_code}
    
    This token remains valid for exactly 10 minutes.
    
    If you did not make this request, please safely ignore this message.
    
    Regards,
    MiBOT Infrastructure Operations Team
    """
    msg.set_content(text_fallback)

    # 4. Create the Rich, Enterprise-Grade HTML Template Card
    html_template = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>MiBOT Security Verification</title>
    </head>
    <body style="margin: 0; padding: 0; background-color: #f4f6f8; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
        <table align="center" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 540px; margin: 40px auto; background-color: #ffffff; border-radius: 20px; overflow: hidden; box-shadow: 0 10px 25px rgba(0, 0, 0, 0.04); border: 1px solid #e1e8ed;">
            
            <tr>
                <td style="padding: 32px 40px; background: linear-gradient(135deg, #4b0082 0%, #00a8cc 100%); text-align: left;">
                    <div style="font-size: 18px; font-weight: 900; color: #ffffff; letter-spacing: 0.15em; text-transform: uppercase; border: 1.5px dashed rgba(255, 255, 255, 0.4); display: inline-block; padding: 6px 20px; border-radius: 8px;">
                        MiBOT
                    </div>
                </td>
            </tr>
            
            <tr>
                <td style="padding: 44px 40px 32px 40px;">
                    <h2 style="margin: 0 0 16px 0; color: #1a2b49; font-size: 24px; font-weight: 800; letter-spacing: -0.02em;">
                        Verification Code
                    </h2>
                    <p style="margin: 0 0 28px 0; color: #5c6f84; font-size: 15px; line-height: 1.6; font-weight: 500;">
                        We received an authorization update request regarding your account credentials on the <strong>Industrial Robotics Portal Access Control</strong> suite. Please use the verification token sequence generated below to authenticate your action sequence.
                    </p>
                    
                    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 16px; margin: 28px 0;">
                        <tr>
                            <td style="padding: 28px 24px; text-align: center;">
                                <div style="font-size: 11px; font-weight: 800; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.15em; margin-bottom: 12px;">
                                    Secure Authentication OTP
                                </div>
                                <div style="font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace; font-size: 40px; font-weight: 800; color: #4b0082; letter-spacing: 14px; padding-left: 14px; margin: 0; line-height: 1;">
                                    {token_code}
                                </div>
                            </td>
                        </tr>
                    </table>
                    
                    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 36px;">
                        <tr>
                            <td style="font-size: 13px; color: #64748b; line-height: 1.5; font-weight: 500;">
                                <span style="margin-right: 6px;">⏳</span> This cryptographic token parameters remain active for precisely <strong style="color: #0f172a;">10 minutes</strong> before triggering terminal system invalidation.
                            </td>
                        </tr>
                    </table>
                    
                    <hr style="border: none; border-top: 1px solid #f1f5f9; margin: 0 0 24px 0;">
                    
                    <p style="margin: 0; color: #94a3b8; font-size: 12px; line-height: 1.6; font-weight: 500;">
                        🔒 <strong>Automated System Notice:</strong> If you did not trigger this profile adjustment verification sequence, your information remains fully protected. You may safely disregard this notification.
                    </p>
                </td>
            </tr>
            
            <tr>
                <td style="padding: 0 40px 44px 40px; text-align: left;">
                    <p style="margin: 0; font-size: 13px; color: #334155; font-weight: 700;">
                        Regards,
                    </p>
                    <p style="margin: 4px 0 0 0; font-size: 12px; color: #64748b; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; line-height: 1;">
                        MiBOT Infrastructure Operations Team
                    </p>
                </td>
            </tr>
        </table>
    </body>
    </html>
    """
    msg.add_alternative(html_template, subtype='html')

    try:
        # 5. Ship secure connection handshake using implicit SSL required by Hostinger
        await aiosmtplib.send(
            msg,
            hostname=SMTP_HOST,
            port=SMTP_PORT,
            username=SMTP_USER,
            password=SMTP_PASS,
            use_tls=True,
            timeout=10
        )
        print(f"✅ Professional HTML recovery email dispatched smoothly to: {recipient_email}")
    except Exception as smtp_error:
        print(f"❌ CRITICAL MAIL SUBSYSTEM FAILURE: {smtp_error}")

async def dispatch_welcome_email(recipient_email: str, recipient_name: str, plain_password: str):
    """
    Asynchronously delivers an onboarding welcome email containing system credentials 
    and a production access link to newly registered client portals.
    """
    SMTP_HOST = os.getenv("SMTP_HOST", "smtp.hostinger.com")
    SMTP_PORT = int(os.getenv("SMTP_PORT", 465))
    SMTP_USER = os.getenv("SMTP_USER", "ajith@mi-bot.com")
    SMTP_PASS = os.getenv("SMTP_PASSWORD", "AJIT@mi#2025")
    LOGIN_URL = os.getenv("LOGIN_URL", "http://localhost:5173")
    
    EMAIL_FROM = os.getenv("EMAIL_FROM", SMTP_USER)
    if EMAIL_FROM != SMTP_USER:
        EMAIL_FROM = SMTP_USER

    msg = EmailMessage()
    msg["From"] = f"MiBOT Operations <{EMAIL_FROM}>"
    msg["To"] = recipient_email
    msg["Subject"] = "🚀 Welcome to MiBOT - Your Portal Credentials"

    text_fallback = f"""
    Welcome to MiBOT, {recipient_name}!
    
    Your organization portal profile has been activated successfully.
    
    Access Link: {LOGIN_URL}
    Username: {recipient_email}
    Password: {plain_password}
    """
    msg.set_content(text_fallback)

    html_template = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
    </head>
    <body style="margin: 0; padding: 0; background-color: #f4f6f8; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;">
        <table align="center" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 560px; margin: 40px auto; background-color: #ffffff; border-radius: 24px; overflow: hidden; box-shadow: 0 12px 30px rgba(15, 23, 42, 0.04); border: 1px solid #e2e8f0;">
            <tr>
                <td style="padding: 36px 44px; background: linear-gradient(135deg, #4b0082 0%, #00a8cc 100%);">
                    <div style="font-size: 18px; font-weight: 900; color: #ffffff; letter-spacing: 0.15em; text-transform: uppercase; border: 1.5px dashed rgba(255, 255, 255, 0.4); display: inline-block; padding: 6px 20px; border-radius: 8px;">MiBOT</div>
                </td>
            </tr>
            <tr>
                <td style="padding: 44px 44px 32px 44px;">
                    <h2 style="margin: 0 0 12px 0; color: #1e293b; font-size: 24px; font-weight: 800;">Welcome to the Team, {recipient_name}!</h2>
                    <p style="margin: 0 0 24px 0; color: #64748b; font-size: 15px; line-height: 1.6;">Your organizational profile has been securely authorized on the Portal.</p>
                    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 16px; margin: 24px 0; font-size: 14px; color: #334155;">
                        <tr>
                            <td style="padding: 20px 24px; border-bottom: 1px solid #e2e8f0;">
                                <strong style="color: #64748b; display: block; font-size: 11px; text-transform: uppercase; margin-bottom: 4px;">Portal Login URL</strong>
                                <a href="{LOGIN_URL}" style="color: #00a8cc; font-weight: 600; text-decoration: none;">{LOGIN_URL}</a>
                            </td>
                        </tr>
                        <tr>
                            <td style="padding: 20px 24px; border-bottom: 1px solid #e2e8f0;">
                                <strong style="color: #64748b; display: block; font-size: 11px; text-transform: uppercase; margin-bottom: 4px;">Username</strong>
                                <span style="font-family: monospace; font-weight: 700;">{recipient_email}</span>
                            </td>
                        </tr>
                        <tr>
                            <td style="padding: 20px 24px;">
                                <strong style="color: #64748b; display: block; font-size: 11px; text-transform: uppercase; margin-bottom: 4px;">Temporary Password</strong>
                                <span style="font-family: monospace; font-weight: 700; color: #4b0082; background-color: #f1f5f9; padding: 2px 8px; border-radius: 4px;">{plain_password}</span>
                            </td>
                        </tr>
                    </table>
                    <table width="100%" border="0" cellpadding="0" cellspacing="0" style="margin: 32px 0 24px 0; text-align: center;">
                        <tr>
                            <td>
                                <a href="{LOGIN_URL}" style="background: linear-gradient(135deg, #4b0082 0%, #00a8cc 100%); color: #ffffff; text-decoration: none; font-weight: 700; padding: 14px 36px; border-radius: 12px; display: inline-block;">Access Control Dashboard</a>
                            </td>
                        </tr>
                    </table>
                </td>
            </tr>
        </table>
    </body>
    </html>
    """
    msg.add_alternative(html_template, subtype='html')

    try:
        await aiosmtplib.send(msg, hostname=SMTP_HOST, port=SMTP_PORT, username=SMTP_USER, password=SMTP_PASS, use_tls=True, timeout=10)
        print(f"🚀 Welcome email dispatched to: {recipient_email}")
    except Exception as e:
        print(f"❌ REGISTER NOTIFICATION FAILURE: {e}")


# ── EXISTING LOGIN ROUTE ────────────────────────────────────────────────────
@router.post("/login")
def login(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(database.get_db)):
    # 1. Master admin bypass (Environment Variables)
    MASTER_EMAIL = os.getenv("INITIAL_ADMIN_EMAIL")
    MASTER_PASSWORD = os.getenv("INITIAL_ADMIN_PASSWORD")

    if form_data.username == MASTER_EMAIL and form_data.password == MASTER_PASSWORD:
        access_token = create_access_token(data={"sub": MASTER_EMAIL, "role": "superadmin"})
        return {
            "access_token": access_token,
            "token_type": "bearer",
            "user_data": {
                "id": 0,
                "email": MASTER_EMAIL,
                "role": "superadmin",
                "name": "Master Admin",
                "organization": "MiBOT Ventures",
                "client_id": None,
            }
        }
    
    # 2. Standard Database User lookup
    user = db.query(models.User).filter(models.User.email == form_data.username).first()

    # 3. Verify existence and password hash
    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # 4. Handle Client-specific data
    client_id = None
    if user.role == "client":
        client = db.query(models.Client).filter(models.Client.user_id == user.id).first()
        if client:
            client_id = client.id

    # 5. Generate session token
    access_token = create_access_token(data={"sub": user.email, "role": user.role})

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user_data": {
            "id": user.id,
            "email": user.email,
            "role": user.role,
            "name": user.name,
            "organization": getattr(user, 'organization', 'MiBOT Ventures'),
            "client_id": client_id,
        }
    }


# ── NEW PASSWORD RECOVERY ENDPOINTS ─────────────────────────────────────────

@router.post("/forgot-password", status_code=status.HTTP_200_OK)
async def request_forgot_password_otp(payload: ForgotPasswordRequest, db: Session = Depends(database.get_db)):
    email_key = payload.email.lower().strip()
    
    # Verify user exists in database before issuing an email
    user = db.query(models.User).filter(models.User.email == email_key).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, 
            detail="No active system account found matching that email address."
        )

    generated_token = generate_secure_otp()
    
    # Store token details with a 10-minute expiration window
    OTP_STORAGE_MAP[email_key] = {
        "otp": generated_token,
        "expires_at": datetime.utcnow() + timedelta(minutes=10),
        "verified": False
    }
    
    # Correctly awaiting the async email delivery function
    await dispatch_recovery_email(email_key, generated_token)
    return {"detail": "Verification authorization OTP dispatched successfully."}


@router.post("/verify-otp", status_code=status.HTTP_200_OK)
async def verify_identity_otp(payload: VerifyOtpRequest):
    email_key = payload.email.lower().strip()
    record = OTP_STORAGE_MAP.get(email_key)
    
    if not record:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No active password recovery requests found for this account.")
        
    if datetime.utcnow() > record["expires_at"]:
        OTP_STORAGE_MAP.pop(email_key, None)
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Verification token has expired.")
        
    if record["otp"] != payload.otp:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid code verification signature.")
        
    record["verified"] = True
    return {"detail": "Identity confirmation successful. Proceeding to update stage."}


@router.post("/reset-password", status_code=status.HTTP_200_OK)
async def reset_identity_password(payload: ResetPasswordRequest, db: Session = Depends(database.get_db)):
    email_key = payload.email.lower().strip()
    record = OTP_STORAGE_MAP.get(email_key)
    
    if not record or not record["verified"] or record["otp"] != payload.otp:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Unauthorized workflow modification sequence intercepted.")
        
    if datetime.utcnow() > record["expires_at"]:
        OTP_STORAGE_MAP.pop(email_key, None)
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Session validity timestamp timeout encountered.")

    user = db.query(models.User).filter(models.User.email == email_key).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User account no longer exists.")

    # Hash user password cleanly using Argon2 via auth_utils pipeline
    user.hashed_password = get_password_hash(payload.new_password)
    db.commit()
    
    # Clean up token storage cache entry map entirely 
    OTP_STORAGE_MAP.pop(email_key, None)
    return {"detail": "Account authorization profile updated successfully."}