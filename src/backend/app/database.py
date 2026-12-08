from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from app.config import settings

# Деякі хмарні платформи видають префікс postgres://, який SQLAlchemy 2.0 вимагає замінити на postgresql://
database_url = settings.DATABASE_URL
if database_url.startswith("postgres://"):
    database_url = database_url.replace("postgres://", "postgresql://", 1)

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