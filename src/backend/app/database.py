from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from app.config import settings


def normalize_database_url(url: str) -> str:
    """Деякі хмарні платформи видають префікс postgres://, який SQLAlchemy 2.0 вимагає замінити на postgresql://."""
    if url.startswith("postgres://"):
        return url.replace("postgres://", "postgresql://", 1)
    return url


database_url = normalize_database_url(settings.DATABASE_URL)

# Локальний фолбек на SQLite потребує check_same_thread=False для роботи з FastAPI
is_sqlite = database_url.startswith("sqlite")
connect_args = {"check_same_thread": False} if is_sqlite else {}

# pool_pre_ping=True перевіряє з'єднання перед запитом (захист від розривів хмарної БД Neon.tech, NFR-3)
engine = create_engine(
    database_url,
    connect_args=connect_args,
    pool_pre_ping=True,
)

# Фабрика сесій для обробки HTTP-запитів
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db():
    """Надає сесію БД для кожного запиту FastAPI та гарантовано закриває її після завершення."""
    db: Session = SessionLocal()
    try:
        yield db
    finally:
        db.close()