from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.auth import get_current_user
from app.config import settings
from app.rate_limit import SimpleRateLimitMiddleware
from app.routers import admin, agents, equipment, market_prices, marketplace, profit, verification, voice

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
