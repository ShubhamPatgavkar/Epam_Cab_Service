"""Global application configuration."""
from pydantic import AliasChoices, Field, computed_field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings."""
    # App info
    app_name: str = "EPAM Cab Booking System"
    app_version: str = "1.0.0-mvp"
    debug: bool = True
    api_v1_prefix: str = "/api/v1"

    # Database
    database_url: str = "sqlite:///./cab_booking.db"

    # Server
    server_host: str = "0.0.0.0"
    server_port: int = 8000

    # SSO Configuration
    sso_provider: str = "epam"  # Could be 'epam', 'auth0', etc.
    sso_client_id: str = ""
    sso_client_secret: str = ""
    sso_redirect_uri: str = "http://localhost:8000/api/v1/auth/sso/callback"

    # JWT Configuration
    jwt_secret_key: str = "your-secret-key-change-in-production"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 30

    # OTP (passwordless email login)
    otp_expire_minutes: int = 10
    otp_length: int = 6
    otp_rate_limit_minutes: int = 1
    # Dev only: set DEV_OTP_BYPASS=true to enable /user/dev-login (email-only, no OTP). Must be False in production.
    dev_otp_bypass: bool = False

    # Email Configuration (GMAIL_USER / GMAIL_APP_CODE override SMTP_* when set)
    email_provider: str = "smtp"  # 'smtp' or 'sendgrid'
    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = 465
    smtp_user: str = ""
    smtp_password: str = ""
    gmail_user: str = ""  # GMAIL_USER – overrides smtp_user when set
    gmail_app_code: str = Field(
        "",
        validation_alias=AliasChoices("GMAIL_APP_CODE", "GMAIL_APP_PASSWORD"),
    )  # Gmail app password for SMTP
    sendgrid_api_key: str = ""
    email_from: str = "noreply@epam-cab-booking.com"

    # System defaults
    default_booking_window_hours: int = 14
    default_notification_minutes: int = 30
    default_cancellation_minutes: int = 30

    # API Documentation
    enable_docs: bool = True  # Set to False in production to disable Swagger/ReDoc

    # Booking flush / backup
    backup_dir: str = "./data"

    # SonarQube (for scripts/sonar-with-coverage.bat; not used by app runtime)
    sonar_token: str = ""
    sonar_host_url: str = ""
    sonar_project_key: str = ""

    @computed_field
    @property
    def effective_smtp_user(self) -> str:
        """GMAIL_USER or SMTP_USER for sending mail."""
        return self.gmail_user or self.smtp_user

    @computed_field
    @property
    def effective_smtp_password(self) -> str:
        """GMAIL_APP_CODE / GMAIL_APP_PASSWORD or SMTP_PASSWORD."""
        return self.gmail_app_code or self.smtp_password

    model_config = SettingsConfigDict(env_file=".env", case_sensitive=False)


settings = Settings()
