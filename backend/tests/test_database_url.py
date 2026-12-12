from app.core.database_url import prepare_async_database_config

def test_neon_pooled_url_normalization():
    raw = (
        "postgresql://neondb_owner:secret123@"
        "ep-cool-moon-a2abc123-pooler.eu-central-1.aws.neon.tech"
        "/neondb?sslmode=require&channel_binding=require"
    )
    clean_url, connect_args = prepare_async_database_config(raw)

    assert clean_url == (
        "postgresql+asyncpg://neondb_owner:secret123@"
        "ep-cool-moon-a2abc123-pooler.eu-central-1.aws.neon.tech/neondb"
    )
    assert connect_args == {"ssl": True, "statement_cache_size": 0}

def test_legacy_postgres_scheme_conversion():
    raw = "postgres://user:pass@db.example.supabase.co:6543/postgres?sslmode=require&application_name=gt"
    clean_url, connect_args = prepare_async_database_config(raw)

    assert clean_url == "postgresql+asyncpg://user:pass@db.example.supabase.co:6543/postgres?application_name=gt"
    assert connect_args == {"ssl": True, "statement_cache_size": 0}

def test_local_asyncpg_url_stays_unchanged():
    raw = "postgresql+asyncpg://gametrade:gametrade_dev@127.0.0.1:5432/gametrade"
    clean_url, connect_args = prepare_async_database_config(raw)

    assert clean_url == raw
    assert connect_args == {}
