import re
from fastapi import Depends, FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
from app.auth import get_current_user, get_supabase_admin
from app.config import settings
from app.rate_limit import SimpleRateLimitMiddleware
from app.routers import admin, agents, equipment, market_prices, marketplace, notifications, profit, schemes, verification, voice

app = FastAPI(
    title="Uzhavar Thunai API",
    description="AI-Powered Smart Agricultural Assistance Platform",
    version="0.3.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        settings.frontend_url,
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.add_middleware(SimpleRateLimitMiddleware, max_requests=60, window_seconds=60)
app.include_router(admin.router)
app.include_router(notifications.router)
app.include_router(schemes.router)
app.include_router(marketplace.router)
app.include_router(market_prices.router)
app.include_router(profit.router)
app.include_router(equipment.router)
app.include_router(agents.router)
app.include_router(voice.router)
app.include_router(verification.router)


@app.get("/health")
async def health_check():
    return {
        "status": "ok",
        "service": "uzhavar-thunai-api",
        "environment": settings.app_env,
    }


@app.get("/api/auth/me")
async def get_me(current_user: dict = Depends(get_current_user)):
    return current_user


@app.get("/api/auth/check-phone")
async def check_phone_available(phone: str = Query(..., min_length=10, max_length=15)):
    """Normalize an Indian mobile number and check if it is already registered."""
    digits = re.sub(r"\D", "", phone)
    if digits.startswith("91") and len(digits) == 12:
        digits = digits[2:]
    if not re.fullmatch(r"[6-9]\d{9}", digits):
        return {"valid": False, "available": False, "normalized": digits}

    client = get_supabase_admin()
    resp = (
        client.table("profiles")
        .select("id")
        .in_("phone", [digits, f"+91{digits}", f"91{digits}"])
        .limit(1)
        .execute()
    )
    return {
        "valid": True,
        "available": len(resp.data or []) == 0,
        "normalized": digits,
    }
