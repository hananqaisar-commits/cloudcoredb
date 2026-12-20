from backend.repositories.iam_repositries import (
    assign_role_to_user,
    change_password_by_email,
    change_password_by_id,
    delete_user as remove_user_account,
    get_all_roles,
    get_all_users,
    get_user_by_email,
    get_user_id,
    get_user_password_by_id,
    get_user_profile,
    get_user_roles,
    insert_user,
    remove_role_from_user,
    update_user
)
from backend.core.security import password_hash, password_matches

def register_user(user):
    hashed_password = password_hash(user.password)

    data = {
        "first_name": user.first_name,
        "middle_name": user.middle_name,
        "last_name": user.last_name,
        "user_name": user.user_name,
        "age": user.age,
        "email": str(user.email),
        "hashed_password": hashed_password
    }

    return insert_user(data)

def sign_in_user(user):
    user_data=get_user_by_email(str(user.email))
    if not user_data or not password_matches(user.password, user_data[2]):
        return None
    return {"user_id": user_data[0], "user_name": user_data[1]}

def user_exists(user_id):
    return get_user_id(user_id) is not None

def get_profile(user_id):
    return get_user_profile(user_id)

def update_user_profile(user_id, user):
    return update_user({
        "user_id": user_id,
        "first_name": user.first_name,
        "middle_name": user.middle_name,
        "last_name": user.last_name
    })

def assign_user_role(user_id, role_id):
    return assign_role_to_user(user_id, role_id)

def get_roles_for_user(user_id):
    rows=get_user_roles(user_id)
    return [
        {
            "user_id": row[0],
            "user_name": row[1],
            "role_name": row[2],
            "created_at": row[3]
        }
        for row in rows
    ]

def list_users():
    rows=get_all_users()
    users={}
    for row in rows:
        user_id=row[0]
        if user_id not in users:
            users[user_id]={
                "user_id": user_id,
                "first_name": row[1],
                "middle_name": row[2],
                "last_name": row[3],
                "user_name": row[4],
                "email": row[5],
                "created_at": row[6],
                "roles": []
            }
        if row[7] is not None:
            users[user_id]["roles"].append({
                "role_id": row[7],
                "role_name": row[8]
            })
    return list(users.values())

def list_roles():
    rows=get_all_roles()
    return [
        {"role_id": row[0], "role_name": row[1]}
        for row in rows
    ]

def remove_user_role(user_id, role_id):
    return remove_role_from_user(user_id, role_id)

def update_user_password(user_id, current_password, new_password):
    current_hash=get_user_password_by_id(user_id)
    if not current_hash or not password_matches(current_password, current_hash):
        return False
    return change_password_by_id(user_id, password_hash(new_password))

def update_user_password_by_email(email, current_password, new_password):
    user_data=get_user_by_email(str(email))
    if not user_data or not password_matches(current_password, user_data[2]):
        return False
    return change_password_by_email(str(email), password_hash(new_password))

def reset_user_password_by_email(email, new_password):
    return change_password_by_email(str(email), password_hash(new_password))

def reset_user_password(user_id, new_password):
    return change_password_by_id(user_id, password_hash(new_password))

def delete_user_account(user_id):
    return remove_user_account(user_id)
