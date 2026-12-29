from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables / .env."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    crm_base_url: str = "http://localhost:8080"
    google_api_key: str = ""
    llm_model: str = "gemini-3.5-flash-lite"
    jwt_secret: str = ""
    database_url: str = ""
    cors_origins: str = "http://localhost:3000,http://localhost:5173,http://localhost:8081"
    crm_timeout_seconds: float = 15.0

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
