from fastapi import APIRouter, Depends, Header, HTTPException
from backend.api.v1.schema import assignRole, changePassword, createUser, loginUser, resetPasswordByEmail, resetUserPassword, updateUser
from backend.core.security import create_session, get_current_user, require_admin, revoke_session
from backend.services.iam_services import (
    assign_user_role,
    get_roles_for_user,
    get_profile,
    list_roles,
    list_users,
    register_user,
    remove_user_role,
    sign_in_user,
    update_user_password,
    update_user_profile,
    user_exists,
    reset_user_password,
    delete_user_account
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

@router.post("/users", status_code=201)
def admin_create_user(user:createUser, current_user=Depends(require_admin)):
    if not register_user(user):
        raise HTTPException(status_code=500, detail="User creation failed")
    return {"message": "User created with the User role"}

@router.post("/login")
def login(user:loginUser):
    user_data=sign_in_user(user)
    if not user_data:
        raise HTTPException(status_code=401,detail="Email or password is incorrect")
    token, expires_at = create_session(user_data["user_id"])
    user_data["access_token"] = token
    user_data["token_type"] = "bearer"
    user_data["expires_at"] = expires_at
    user_data["roles"] = [row["role_name"] for row in get_roles_for_user(user_data["user_id"])]
    return user_data

@router.delete("/session")
def logout(current_user=Depends(get_current_user), authorization: str | None = Header(default=None)):
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Session is invalid or expired")
    revoke_session(authorization.split(None, 1)[1])
    return {"message": "Signed out"}

@router.get("/user/{user_id}/exists")
def check_user(user_id:int, current_user=Depends(require_admin)):
    return {"user_id": user_id, "exists": user_exists(user_id)}

@router.get("/user/{user_id}/profile")
def user_profile(user_id:int, current_user=Depends(get_current_user)):
    if user_id != current_user["user_id"] and not current_user["is_admin"]:
        raise HTTPException(status_code=403, detail="Permission denied")
    profile=get_profile(user_id)
    if not profile:
        raise HTTPException(status_code=404,detail="User not found")
    return profile

@router.get("/users")
def users(current_user=Depends(require_admin)):
    return list_users()

@router.get("/roles")
def roles(current_user=Depends(get_current_user)):
    return list_roles()

@router.put("/user/{user_id}")
def update_user(user_id:int, user:updateUser, current_user=Depends(get_current_user)):
    if user_id != current_user["user_id"] and not current_user["is_admin"]:
        raise HTTPException(status_code=403, detail="Permission denied")
    if not any(value is not None for value in user.model_dump().values()):
        raise HTTPException(status_code=400,detail="Add at least one user field to update")
    update_user_profile(user_id, user)
    return {"message": "User updated successfully"}

@router.get("/user/{user_id}/roles")
def list_user_roles(user_id:int, current_user=Depends(get_current_user)):
    if user_id != current_user["user_id"] and not current_user["is_admin"]:
        raise HTTPException(status_code=403, detail="Permission denied")
    return get_roles_for_user(user_id)

@router.post("/user/{user_id}/roles",status_code=201)
def add_user_role(user_id:int, role:assignRole, current_user=Depends(require_admin)):
    assign_user_role(user_id, role.role_id)
    return {"message": "Role assigned successfully"}

@router.delete("/user/{user_id}/roles/{role_id}")
def delete_user_role(user_id:int, role_id:int, current_user=Depends(require_admin)):
    remove_user_role(user_id, role_id)
    return {"message": "Role removed successfully"}

@router.put("/user/{user_id}/password")
def change_user_password(user_id:int, passwords:changePassword, current_user=Depends(get_current_user)):
    if user_id != current_user["user_id"]:
        raise HTTPException(status_code=403, detail="Permission denied")
    updated=update_user_password(user_id, passwords.current_password, passwords.new_password)
    if not updated:
        raise HTTPException(status_code=400,detail="Current password is incorrect")
    return {"message": "Password updated successfully"}

@router.put("/user/{user_id}/admin-password")
def admin_change_user_password(user_id:int, passwords:resetUserPassword, current_user=Depends(require_admin)):
    reset_user_password(user_id, passwords.new_password)
    return {"message": "User password updated successfully"}

@router.delete("/user/{user_id}")
def admin_delete_user(user_id:int, current_user=Depends(require_admin)):
    if user_id == current_user["user_id"]:
        raise HTTPException(status_code=400, detail="You cannot delete your own admin account")
    delete_user_account(user_id)
    return {"message": "User deleted successfully"}

@router.put("/password/email")
def reset_password_by_email(passwords:resetPasswordByEmail):
    # Email-only reset is not proof of account ownership. Keep password changes authenticated.
    raise HTTPException(status_code=501, detail="Use the authenticated password change flow")
