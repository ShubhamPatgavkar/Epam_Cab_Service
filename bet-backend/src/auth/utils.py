"""Authentication utilities (bcrypt hashing)."""
import bcrypt

# bcrypt has a 72-byte password limit; truncate to avoid ValueError
_MAX_PASSWORD_BYTES = 72


def _to_bytes(password: str) -> bytes:
    pwd = password.encode("utf-8")
    return pwd[: _MAX_PASSWORD_BYTES] if len(pwd) > _MAX_PASSWORD_BYTES else pwd


def hash_password(password: str) -> str:
    """Hash a password with bcrypt. Returns a string suitable for storage."""
    return bcrypt.hashpw(_to_bytes(password), bcrypt.gensalt()).decode("ascii")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a password against a bcrypt hash."""
    if not hashed_password:
        return False
    try:
        return bcrypt.checkpw(
            _to_bytes(plain_password), hashed_password.encode("ascii")
        )
    except (ValueError, TypeError):
        return False
