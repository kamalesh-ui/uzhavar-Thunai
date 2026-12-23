from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    app_env: str = "development"
    frontend_url: str = "http://localhost:5173"
    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    gemini_api_key: str = ""
    data_gov_in_api_key: str = ""
    whisper_model_size: str = "small"

    class Config:
        env_file = ".env"
        extra = "ignore"


settings = Settings()
