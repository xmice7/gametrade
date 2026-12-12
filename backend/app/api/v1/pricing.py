from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.schemas.pricing import PriceBreakdownOut, PriceCalculateRequest
from app.services.pricing_engine import PricingEngine

router = APIRouter(prefix="/pricing", tags=["Pricing Engine"])

@router.post("/calculate", response_model=PriceBreakdownOut)
async def calculate_price(payload: PriceCalculateRequest, db: AsyncSession = Depends(get_db)):
    computed = await PricingEngine(db).calculate(payload)
    return computed.breakdown
