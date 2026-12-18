from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    category_api_url: str = "https://goldapi.socioledger.com/api/public/category/list/online"
    company_api_url: str = "https://goldapi.socioledger.com/api/public/company/online"
    designs_api_url: str = "https://goldapi.socioledger.com/api/public/designs/list/online"
    category_api_method: str = "POST"
    company_api_method: str = "GET"
    designs_api_method: str = "POST"
    category_api_body: str = "{}"
    designs_api_body: str = "{}"
    api_timeout_seconds: float = 25
    database_url: str = "sqlite:///./socioledger.db"
    frontend_origin: str = "http://localhost:5173"
    admin_passcode: str = "admin123"
    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""
    model_config = SettingsConfigDict(env_file=".env", extra="ignore", case_sensitive=False)

settings = Settings()
