from fastapi import APIRouter, HTTPException
from backend.api.v1.schema import assignRole, changePassword, changePasswordByEmail, createUser, loginUser, updateUser
from backend.services.iam_services import (
    assign_user_role,
    get_roles_for_user,
    register_user,
    sign_in_user,
    update_user_password,
    update_user_password_by_email,
    update_user_profile,
    user_exists
)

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

@router.post("/login")
def login(user:loginUser):
    user_data=sign_in_user(user)
    if not user_data:
        raise HTTPException(status_code=401,detail="Email or password is incorrect")
    return user_data

@router.get("/user/{user_id}/exists")
def check_user(user_id:int):
    return {"user_id": user_id, "exists": user_exists(user_id)}

@router.put("/user/{user_id}")
def update_user(user_id:int, user:updateUser):
    if not any(value is not None for value in user.model_dump().values()):
        raise HTTPException(status_code=400,detail="Add at least one user field to update")
    update_user_profile(user_id, user)
    return {"message": "User updated successfully"}

@router.get("/user/{user_id}/roles")
def list_user_roles(user_id:int):
    return get_roles_for_user(user_id)

@router.post("/user/{user_id}/roles",status_code=201)
def add_user_role(user_id:int, role:assignRole):
    assign_user_role(user_id, role.role_id)
    return {"message": "Role assigned successfully"}

@router.put("/user/{user_id}/password")
def change_user_password(user_id:int, passwords:changePassword):
    updated=update_user_password(user_id, passwords.current_password, passwords.new_password)
    if not updated:
        raise HTTPException(status_code=400,detail="Current password is incorrect")
    return {"message": "Password updated successfully"}

@router.put("/password/email")
def change_password_by_email(passwords:changePasswordByEmail):
    updated=update_user_password_by_email(
        passwords.email,
        passwords.current_password,
        passwords.new_password
    )
    if not updated:
        raise HTTPException(status_code=400,detail="Email or current password is incorrect")
    return {"message": "Password updated successfully"}
