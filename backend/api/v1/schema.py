from pydantic import BaseModel, EmailStr, Field

class createUser(BaseModel):
    first_name:str = Field(min_length=1,max_length=32)
    middle_name:str | None = Field(default=None,max_length=32)
    last_name:str = Field(min_length=1,max_length=32)
    user_name:str = Field(min_length=1,max_length=32)
    password:str = Field(min_length=8)
    age:int= Field(gt=0)
    email:EmailStr

class loginUser(BaseModel):
    email:EmailStr
    password:str = Field(min_length=8)

class updateUser(BaseModel):
    first_name:str | None = Field(default=None,min_length=1,max_length=26)
    middle_name:str | None = Field(default=None,max_length=26)
    last_name:str | None = Field(default=None,min_length=1,max_length=26)

class assignRole(BaseModel):
    role_id:int = Field(gt=0)

class changePassword(BaseModel):
    current_password:str = Field(min_length=8)
    new_password:str = Field(min_length=8)

class changePasswordByEmail(changePassword):
    email:EmailStr

class resetPasswordByEmail(BaseModel):
    email:EmailStr
    new_password:str = Field(min_length=8)
