"""Application configuration loaded from environment variables."""

from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Centralized configuration for Twiggy Genie backend."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Database
    database_url: str = "sqlite:///./twiggy_genie.db"

    # Security / JWT
    jwt_secret_key: str = "dev-insecure-jwt-secret-change-in-production-32chars"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 1440

    # Confirmation state machine
    confirmation_secret_key: str = "dev-insecure-confirm-secret-change-in-production"
    confirmation_ttl_seconds: int = 300
    high_value_threshold_paise: int = 200000  # ₹2,000.00 in paise

    # Gemini AI
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"

    # Firebase Admin
    firebase_project_id: str = ""
    firebase_service_account_path: str = ""
    firebase_service_account_json: str = ""

    # Google Maps
    google_maps_api_key: str = ""

    # Email OTP (Brevo API, SMTP, or Resend API)
    brevo_api_key: str = ""
    resend_api_key: str = ""
    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    email_from: str = ""
    email_otp_ttl_seconds: int = 300
    email_otp_cooldown_seconds: int = 30

    # Server & CORS
    environment: str = "development"
    frontend_url: str = ""
    allowed_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174,http://localhost:5175,http://127.0.0.1:5175"
    rate_limit_per_minute: int = 120

    # Order simulator
    order_simulator_enabled: bool = True
    order_step_interval_seconds: int = 15

    # Dataset path
    dataset_dir: str = "../1797832421911-twiggy_genie_v1/twiggy_genie_v1"

    @property
    def cors_origins(self) -> List[str]:
        origins = [o.strip().rstrip("/") for o in self.allowed_origins.split(",") if o.strip()]
        if self.frontend_url.strip():
            fe = self.frontend_url.strip().rstrip("/")
            if fe not in origins:
                origins.append(fe)
        return origins


@lru_cache
def get_settings() -> Settings:
    return Settings()
