from datetime import date
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field


class updatePrice(BaseModel):
    admin_id: int = Field(gt=0)
    item_type: Literal["vm", "volume"]
    flavor_id: int | None = None
    volume_type: str | None = None
    region_id: int = Field(gt=0)
    purchase_type: str | None = None
    price: Decimal = Field(gt=0)


class createCoupon(BaseModel):
    admin_id: int = Field(gt=0)
    code: str = Field(min_length=1, max_length=30)
    percent: int = Field(ge=1, le=100)
    expires_date: date
    max_uses: int = Field(gt=0)


class applyCoupon(BaseModel):
    user_id: int = Field(gt=0)
    code: str = Field(min_length=1, max_length=30)


class addPaymentMethod(BaseModel):
    user_id: int = Field(gt=0)
    method_type: Literal["card", "bank_transfer", "wallet"]
    last_four: str = Field(pattern=r"^[0-9]{4}$")
    make_default: bool = False


class defaultPaymentMethod(BaseModel):
    user_id: int = Field(gt=0)


class payInvoice(BaseModel):
    user_id: int = Field(gt=0)
    method_id: int = Field(gt=0)


class generateInvoice(BaseModel):
    project_id: int = Field(gt=0)
    period_start: date


class generateMonthlyInvoices(BaseModel):
    period_start: date
