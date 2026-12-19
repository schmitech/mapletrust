from decimal import Decimal
from typing import Annotated, Generic, TypeVar

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

T = TypeVar("T")

# Monetary amounts are exchanged as decimal strings (e.g. "1250.00") to avoid
# floating-point rounding. Inputs accept numbers or strings.
PositiveAmount = Annotated[Decimal, Field(gt=0, le=Decimal("100000.00"), max_digits=12, decimal_places=2)]

ShortText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=140)]


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Page(BaseModel, Generic[T]):
    items: list[T]
    page: int
    page_size: int
    total: int
    pages: int


class Message(BaseModel):
    message: str


class StrictInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
