import contextvars
import json
import logging
import re
from datetime import datetime, timezone
from typing import Any

request_id_ctx: contextvars.ContextVar[str] = contextvars.ContextVar("request_id", default="-")

SENSITIVE_KEYS = {
    "password",
    "new_password",
    "old_password",
    "password_hash",
    "token",
    "access_token",
    "refresh_token",
    "authorization",
    "cookie",
    "set-cookie",
    "credentials",
    "credentials_encrypted",
    "game_login",
    "game_password",
    "secret",
    "stripe-signature",
    "card_number",
    "cvv",
}

CARD_PAN_RE = re.compile(r"\b(?:\d[ -]*?){13,19}\b")

def mask_sensitive_data(value: Any) -> Any:
    if isinstance(value, dict):
        sanitized: dict[str, Any] = {}
        for k, v in value.items():
            if str(k).lower() in SENSITIVE_KEYS:
                sanitized[k] = "***REDACTED***"
            else:
                sanitized[k] = mask_sensitive_data(v)
        return sanitized
    if isinstance(value, list):
        return [mask_sensitive_data(item) for item in value]
    if isinstance(value, str):
        return CARD_PAN_RE.sub("***CARD_REDACTED***", value)
    return value

class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "request_id": request_id_ctx.get(),
            "message": CARD_PAN_RE.sub("***CARD_REDACTED***", record.getMessage()),
        }
        extra_data = getattr(record, "extra_data", None)
        if extra_data is not None:
            payload["data"] = mask_sensitive_data(extra_data)
        if record.exc_info:
            payload["exception_type"] = str(record.exc_info[0].__name__) if record.exc_info[0] else "Error"
        return json.dumps(payload, ensure_ascii=False)

def configure_logging() -> logging.Logger:
    root = logging.getLogger("gametrade")
    if not root.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(JsonFormatter())
        root.addHandler(handler)
    root.setLevel(logging.INFO)
    root.propagate = False
    return root

logger = configure_logging()
