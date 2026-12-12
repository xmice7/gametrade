import os
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.core.exceptions import (
    AppError,
    app_error_handler,
    http_exception_handler,
    unhandled_exception_handler,
    validation_exception_handler,
)
from app.core.logging import logger, request_id_ctx
from app.jobs.expiry_job import start_expiry_worker, stop_expiry_worker
from app.services.fx_service import start_fx_worker, stop_fx_worker
from app.api.v1 import auth as auth_router
from app.api.v1 import users as users_router
from app.api.v1 import catalog as catalog_router
from app.api.v1 import pricing as pricing_router
from app.api.v1 import orders as orders_router
from app.api.v1 import messages as messages_router
from app.api.v1 import reviews as reviews_router
from app.api.v1 import payments as payments_router
from app.api.v1 import admin as admin_router
from app.api.v1 import lots as lots_router
from app.api.v1 import fx as fx_router

@asynccontextmanager
async def lifespan(app_instance: FastAPI):
    logger.info("GameTrade API starting up")
    expiry_task = None
    fx_task = None
    is_serverless = bool(os.environ.get("VERCEL") or os.environ.get("AWS_LAMBDA_FUNCTION_NAME"))
    if not getattr(app_instance.state, "disable_background_jobs", False) and not is_serverless:
        expiry_task = start_expiry_worker()
        fx_task = start_fx_worker()
    try:
        yield
    finally:
        await stop_fx_worker(fx_task)
        await stop_expiry_worker(expiry_task)
        logger.info("GameTrade API shutting down")

def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="GameTrade API",
        description="API інформаційної системи купівлі та продажу віртуальних ігрових активів і послуг.",
        version="1.0.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def request_context_and_security_headers(request: Request, call_next):
        req_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        token = request_id_ctx.set(req_id)
        start = time.perf_counter()
        try:
            response = await call_next(request)
        finally:
            elapsed_ms = round((time.perf_counter() - start) * 1000, 2)
            logger.info(
                "HTTP request",
                extra={
                    "extra_data": {
                        "method": request.method,
                        "path": request.url.path,
                        "elapsed_ms": elapsed_ms,
                    }
                },
            )
            request_id_ctx.reset(token)

        response.headers["X-Request-ID"] = req_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        return response

    app.add_exception_handler(AppError, app_error_handler)
    app.add_exception_handler(HTTPException, http_exception_handler)
    app.add_exception_handler(RequestValidationError, validation_exception_handler)
    app.add_exception_handler(Exception, unhandled_exception_handler)

    @app.get("/health", tags=["System"])
    async def healthcheck():
        return {"status": "ok", "service": settings.APP_NAME}

    api_prefix = "/api/v1"
    app.include_router(auth_router.router, prefix=api_prefix)
    app.include_router(users_router.router, prefix=api_prefix)
    app.include_router(catalog_router.router, prefix=api_prefix)
    app.include_router(pricing_router.router, prefix=api_prefix)
    app.include_router(orders_router.router, prefix=api_prefix)
    app.include_router(messages_router.router, prefix=api_prefix)
    app.include_router(reviews_router.router, prefix=api_prefix)
    app.include_router(payments_router.router, prefix=api_prefix)
    app.include_router(admin_router.router, prefix=api_prefix)
    app.include_router(lots_router.router, prefix=api_prefix)
    app.include_router(fx_router.router, prefix=api_prefix)

    return app

app = create_app()
