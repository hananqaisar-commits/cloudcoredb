from pydantic import BaseModel, EmailStr, Field

class createUser(BaseModel):
    first_name:str = Field(min_length=1,max_length=32)
    middle_name:str | None = Field(default=None,max_length=32)
    last_name:str = Field(min_length=1,max_length=32)
    user_name:str = Field(min_length=1,max_length=32)
    password:str = Field(min_length=8)
    age:int= Field(gt=0)
    email:EmailStr
