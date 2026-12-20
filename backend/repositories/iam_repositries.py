from backend.database.connection import get_connection
def insert_user(data):
    connection=get_connection()
    cursor=None
    try:
        cursor=connection.cursor()
        result=cursor.callproc("sp_create_user",
                (
                data["first_name"],
                data["middle_name"],
                data["last_name"],
                data["user_name"],
                data["hashed_password"],
                data["age"],
                data["email"],
                False
            ))
        connection.commit()
        return bool(result[7])
    except Exception:
        connection.rollback()
        raise
    finally:
        if cursor:
            cursor.close()
        connection.close()

def get_user_by_email(email):
    connection=get_connection()
    cursor=None
    try:
        cursor=connection.cursor()
        cursor.callproc("sp_get_user_email", (email,))
        for result in cursor.stored_results():
            user=result.fetchone()
            result.close()
            return user
        return None
    finally:
        if cursor:
            cursor.close()
        connection.close()

def get_user_id(user_id):
    connection=get_connection()
    cursor=None
    try:
        cursor=connection.cursor()
        cursor.callproc("sp_get_user_id", (user_id,))
        for result in cursor.stored_results():
            user=result.fetchone()
            result.close()
            return user
        return None
    finally:
        if cursor:
            cursor.close()
        connection.close()

def get_user_profile(user_id):
    connection=get_connection()
    cursor=None
    try:
        cursor=connection.cursor(dictionary=True)
        cursor.execute(
            "SELECT pk_user_id, first_name, middle_name, last_name, user_name, email FROM iam_users WHERE pk_user_id = %s",
            (user_id,)
        )
        return cursor.fetchone()
    finally:
        if cursor:
            cursor.close()
        connection.close()

def get_user_roles(user_id):
    connection=get_connection()
    cursor=None
    try:
        cursor=connection.cursor()
        cursor.callproc("sp_get_user_role", (user_id,))
        for result in cursor.stored_results():
            roles=result.fetchall()
            result.close()
            return roles
        return []
    finally:
        if cursor:
            cursor.close()
        connection.close()

def get_all_users():
    connection=get_connection()
    cursor=None
    try:
        cursor=connection.cursor()
        cursor.callproc("sp_get_all_users")
        for result in cursor.stored_results():
            users=result.fetchall()
            result.close()
            return users
        return []
    finally:
        if cursor:
            cursor.close()
        connection.close()

def get_all_roles():
    connection=get_connection()
    cursor=None
    try:
        cursor=connection.cursor()
        cursor.callproc("sp_get_all_roles")
        for result in cursor.stored_results():
            roles=result.fetchall()
            result.close()
            return roles
        return []
    finally:
        if cursor:
            cursor.close()
        connection.close()

def get_user_password_by_id(user_id):
    connection=get_connection()
    cursor=None
    try:
        cursor=connection.cursor()
        cursor.execute(
            "SELECT password_hashed FROM iam_users WHERE pk_user_id = %s",
            (user_id,)
        )
        user=cursor.fetchone()
        return user[0] if user else None
    finally:
        if cursor:
            cursor.close()
        connection.close()

def update_user(data):
    connection=get_connection()
    cursor=None
    try:
        cursor=connection.cursor()
        cursor.callproc(
            "sp_update_user",
            (
                data["user_id"],
                data["first_name"],
                data["middle_name"],
                data["last_name"]
            )
        )
        connection.commit()
        return True
    except Exception:
        connection.rollback()
        raise
    finally:
        if cursor:
            cursor.close()
        connection.close()

def assign_role_to_user(user_id, role_id):
    connection=get_connection()
    cursor=None
    try:
        cursor=connection.cursor()
        cursor.callproc("sp_assign_role_to_user", (user_id, role_id))
        connection.commit()
        return True
    except Exception:
        connection.rollback()
        raise
    finally:
        if cursor:
            cursor.close()
        connection.close()

def remove_role_from_user(user_id, role_id):
    connection=get_connection()
    cursor=None
    try:
        cursor=connection.cursor()
        cursor.callproc("sp_remove_role_from_user", (user_id, role_id))
        connection.commit()
        return True
    except Exception:
        connection.rollback()
        raise
    finally:
        if cursor:
            cursor.close()
        connection.close()

def change_password_by_id(user_id, hashed_password):
    connection=get_connection()
    cursor=None
    try:
        cursor=connection.cursor()
        cursor.callproc("sp_update_user_password_by_id", (user_id, hashed_password))
        connection.commit()
        return True
    except Exception:
        connection.rollback()
        raise
    finally:
        if cursor:
            cursor.close()
        connection.close()

def delete_user(user_id):
    connection=get_connection()
    cursor=None
    try:
        cursor=connection.cursor()
        cursor.callproc("sp_delete_user", (user_id,))
        connection.commit()
        return True
    except Exception:
        connection.rollback()
        raise
    finally:
        if cursor:
            cursor.close()
        connection.close()

def change_password_by_email(email, hashed_password):
    connection=get_connection()
    cursor=None
    try:
        cursor=connection.cursor()
        cursor.callproc("sp_update_user_password_by_email", (email, hashed_password))
        connection.commit()
        return True
    except Exception:
        connection.rollback()
        raise
    finally:
        if cursor:
            cursor.close()
        connection.close()
