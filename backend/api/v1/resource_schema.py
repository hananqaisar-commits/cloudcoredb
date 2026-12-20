from pydantic import BaseModel, Field


class allocateVm(BaseModel):
    user_id: int | None = None
    project_id: int = Field(gt=0)
    name: str = Field(min_length=1, max_length=50)
    flavor_id: int = Field(gt=0)
    image_id: int = Field(gt=0)
    region_id: int = Field(gt=0)
    coupon_code: str | None = Field(default=None, max_length=30)


class updateVm(BaseModel):
    user_id: int | None = None
    name: str = Field(min_length=1, max_length=50)
    flavor_id: int = Field(gt=0)
    image_id: int = Field(gt=0)
    region_id: int = Field(gt=0)


class createProject(BaseModel):
    name: str = Field(min_length=1, max_length=50)
