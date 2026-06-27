"""Health check — CC-23 (US6.3): deployed service answers GET /api/health."""
import os
from fastapi import APIRouter

router = APIRouter(prefix="/api", tags=["health"])


@router.get("/health")
def health():
    return {
        "status": "ok",
        "version": "0.1.0",
        "environment": os.environ.get("ENVIRONMENT", "dev"),
    }
