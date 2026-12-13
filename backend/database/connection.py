import mysql.connector
from dotenv import load_dotenv
import os

def get_connection():
    load_dotenv()
    connection=mysql.connector.connect(
        DB_HOST=os.getenv["DB_HOST"],
        USER=os.getenv["USER"],
        PASSWORD=os.getenv["PASSWORD"],
        DATABASE=os.getenv["DATABASE"],
        DB_PORT=int(os.getenv.get("DB_PORT","3306"))
    )

    return connection
