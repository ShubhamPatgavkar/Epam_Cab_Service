"""OTP generation, send (SMTP), and verify. Accepts any config with smtp_* attributes."""
from __future__ import annotations

import logging
import secrets
import smtplib
from email.message import EmailMessage
from typing import Any

logger = logging.getLogger(__name__)


def generate_otp(length: int = 6) -> str:
    """Use cryptographically secure RNG for OTPs (security-sensitive)."""
    return "".join(secrets.choice("0123456789") for _ in range(length))


def send_otp(settings: Any, to_email: str, otp: str) -> bool:
    """Send OTP to email. Returns True on success.
    settings must have smtp_host, smtp_port, and either effective_smtp_user/smtp_user
    and effective_smtp_password/smtp_pass/smtp_password (e.g. src.config.settings).
    """
    smtp_user = (
        getattr(settings, "effective_smtp_user", None)
        or getattr(settings, "smtp_user", None)
        or ""
    )
    smtp_pass = (
        getattr(settings, "effective_smtp_password", None)
        or getattr(settings, "smtp_pass", None)
        or getattr(settings, "smtp_password", None)
        or ""
    )
    if not smtp_pass or not smtp_user:
        return False
    try:
        server = smtplib.SMTP(settings.smtp_host, settings.smtp_port)
        server.starttls()
        server.login(smtp_user, smtp_pass)
        msg = EmailMessage()
        msg["Subject"] = "OTP Verification"
        msg["From"] = smtp_user
        msg["To"] = to_email
        msg.set_content(f"Your OTP is {otp}")
        server.send_message(msg)
        server.quit()
        return True
    except (smtplib.SMTPException, OSError) as e:
        logger.debug("send_otp failed: %s", e)
        return False
    except Exception as e:
        logger.debug("send_otp failed: %s", e)
        return False


def verify_otp(user_input: str, expected_otp: str) -> bool:
    return user_input.strip() == expected_otp
