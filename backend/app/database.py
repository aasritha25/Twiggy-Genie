"""SQLAlchemy database engine, session factory, and declarative base."""

from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.config import get_settings

settings = get_settings()

connect_args = {}
db_url = settings.database_url
if db_url.startswith("postgres://"):
    db_url = db_url.replace("postgres://", "postgresql://", 1)

if db_url.startswith("sqlite"):
    connect_args = {"check_same_thread": False}

engine = create_engine(
    db_url,
    connect_args=connect_args,
    pool_pre_ping=True,
)

# Enable foreign keys on SQLite connections
if db_url.startswith("sqlite"):
    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    """Base class for all ORM models."""


def get_db():
    """FastAPI dependency yielding a database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def ensure_schema_columns() -> None:
    """Idempotently add newly introduced columns to existing SQLite/Postgres tables."""
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    migrations = [
        ("order_confirmations", "budget_paise", "INTEGER"),
        ("order_confirmations", "budget_override_approved", "BOOLEAN NOT NULL DEFAULT FALSE"),
        ("chat_sessions", "active_budget_paise", "INTEGER"),
        ("restaurants", "data_source", "VARCHAR(24) NOT NULL DEFAULT 'official'"),
        ("dishes", "data_source", "VARCHAR(24) NOT NULL DEFAULT 'official'"),
    ]
    with engine.begin() as conn:
        for table, col, ddl in migrations:
            if table not in tables:
                continue
            existing = {c["name"] for c in inspector.get_columns(table)}
            if col not in existing:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col} {ddl}"))
        if "restaurants" in tables:
            conn.execute(text("UPDATE restaurants SET data_source = 'supplemental' WHERE id > 'R120' AND data_source = 'official'"))
        if "dishes" in tables:
            conn.execute(text("UPDATE dishes SET data_source = 'supplemental' WHERE id > 'D3000' AND data_source = 'official'"))
