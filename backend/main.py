"""
VaastuDesk Backend — Application Entry Point
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.api.routes import webhook, leads, properties, auth

app = FastAPI(
    title="VaastuDesk CRM API",
    description="Real Estate Lead & Inquiry CRM for Indian Brokers",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

# ── CORS ────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routers ─────────────────────────────────────────────────
app.include_router(webhook.router,    prefix="/webhook", tags=["WhatsApp Webhook"])
app.include_router(leads.router,      prefix="/api",     tags=["Leads"])
app.include_router(properties.router, prefix="/api",     tags=["Properties"])
app.include_router(auth.router,       prefix="/api",     tags=["Broker Auth & Profile"])


@app.get("/", tags=["Health"])
async def root() -> dict[str, str]:
    return {"status": "ok", "app": "VaastuDesk CRM API", "version": "1.0.0"}


@app.get("/health", tags=["Health"])
async def health() -> dict[str, str]:
    return {"status": "healthy"}