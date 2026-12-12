from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.schemas.catalog import CategoryOut, GameOut, PaginatedServicesOut, ServiceDetailOut
from app.services.catalog_service import CatalogService

router = APIRouter(prefix="/catalog", tags=["Catalog"])

@router.get("/games", response_model=list[GameOut])
async def list_games(response: Response, db: AsyncSession = Depends(get_db)):
    response.headers["Cache-Control"] = "public, s-maxage=300, stale-while-revalidate=600"
    return await CatalogService(db).list_games()

@router.get("/categories", response_model=list[CategoryOut])
async def list_categories(
    response: Response,
    game_slug: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    response.headers["Cache-Control"] = "public, s-maxage=120, stale-while-revalidate=300"
    return await CatalogService(db).list_categories(game_slug=game_slug)

@router.get("/services", response_model=PaginatedServicesOut)
async def list_services(
    response: Response,
    game_slug: str | None = Query(default=None),
    category_slug: str | None = Query(default=None),
    pricing_model: str | None = Query(default=None),
    search: str | None = Query(default=None, max_length=100),
    sort: str = Query(default="popular", pattern="^(popular|rating|newest|price_asc)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    response.headers["Cache-Control"] = "public, s-maxage=10, stale-while-revalidate=30"
    return await CatalogService(db).list_services(
        game_slug=game_slug,
        category_slug=category_slug,
        pricing_model=pricing_model,
        search=search,
        sort=sort,
        page=page,
        page_size=page_size,
    )

@router.get("/services/{slug}", response_model=ServiceDetailOut)
async def get_service_detail(slug: str, db: AsyncSession = Depends(get_db)):
    return await CatalogService(db).get_service_detail(slug)
