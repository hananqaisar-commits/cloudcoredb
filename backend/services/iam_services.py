from backend.repositories.iam_repositries import insert_user
from backend.core.security import password_hash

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