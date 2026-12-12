from typing import Any
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

_LIBPQ_ONLY_PARAMS = {"sslmode", "channel_binding", "sslrootcert", "sslcert", "sslkey"}
_MANAGED_SSL_HOSTS = (".neon.tech", ".supabase.co", ".supabase.com", ".render.com")

def prepare_async_database_config(raw_url: str) -> tuple[str, dict[str, Any]]:
    url = raw_url.strip()
    if url.startswith("postgres://"):
        url = "postgresql+asyncpg://" + url[len("postgres://") :]
    elif url.startswith("postgresql://"):
        url = "postgresql+asyncpg://" + url[len("postgresql://") :]

    parsed = urlsplit(url)
    query_pairs = parse_qsl(parsed.query, keep_blank_values=True)

    sslmode_value: str | None = None
    filtered_pairs: list[tuple[str, str]] = []
    for key, val in query_pairs:
        lowered = key.lower()
        if lowered == "sslmode":
            sslmode_value = val.lower()
        if lowered in _LIBPQ_ONLY_PARAMS:
            continue
        filtered_pairs.append((key, val))

    hostname = (parsed.hostname or "").lower()
    requires_ssl = (
        (sslmode_value is not None and sslmode_value != "disable")
        or any(hostname.endswith(suffix) for suffix in _MANAGED_SSL_HOSTS)
    )

    connect_args: dict[str, Any] = {}
    if requires_ssl:
        connect_args["ssl"] = True
    if "-pooler." in hostname or parsed.port == 6543:
        connect_args["statement_cache_size"] = 0

    clean_url = urlunsplit(
        (parsed.scheme, parsed.netloc, parsed.path, urlencode(filtered_pairs), parsed.fragment)
    )
    return clean_url, connect_args
