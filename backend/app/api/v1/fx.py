from fastapi import APIRouter, Query, Response

from app.services.fx_service import fx_manager

router = APIRouter(prefix="/fx", tags=["Exchange Rates"])

@router.get("/rates")
async def get_exchange_rates(response: Response, force: bool = Query(default=False)):
    if not force:
        response.headers["Cache-Control"] = "public, s-maxage=3600, stale-while-revalidate=43200"
    return await fx_manager.get_rates(force=force)
