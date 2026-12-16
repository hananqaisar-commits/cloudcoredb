from typing import Literal
from pydantic import BaseModel, Field

class serverStatus(BaseModel):
    status:Literal["active", "maintenance", "offline"]

class serverCapacity(BaseModel):
    cpu:int = Field(gt=0)
    ram_gb:int = Field(gt=0)
    disk_gb:int = Field(gt=0)
