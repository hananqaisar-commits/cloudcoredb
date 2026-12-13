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