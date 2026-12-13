from fastapi import APIRouter, HTTPException
from backend.api.v1.schema import createUser
from backend.services.iam_services import register_user

router=APIRouter(
    prefix="/api/v1/iam",
    tags=["IAM"]
)
@router.post("/createUser",status_code=201)
def create_user(user:createUser):
    is_created=register_user(user)
    if not is_created:
        raise HTTPException(status_code=500,detail="User creation failed")
    return f"user created successfully!"
