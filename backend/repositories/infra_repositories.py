from backend.database.connection import get_connection

def count_servers():
    connection=get_connection()
    cursor=None
    try:
        cursor=connection.cursor()
        cursor.callproc("sp_count_servers")
        for result in cursor.stored_results():
            row=result.fetchone()
            result.close()
            return {"total_servers": row[0]}
        return {"total_servers": 0}
    finally:
        if cursor:
            cursor.close()
        connection.close()

def get_region_capacity():
    connection = get_connection()
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True)
        cursor.callproc("sp_get_region_capacity")
        for result in cursor.stored_results():
            rows = result.fetchall()
            result.close()
            return rows
        return []
    finally:
        if cursor:
            cursor.close()
        connection.close()

def get_regions():
    connection=get_connection()
    cursor=None
    try:
        cursor=connection.cursor(dictionary=True)
        cursor.execute("SELECT id, name, country, status, created_at FROM regions ORDER BY name")
        return cursor.fetchall()
    finally:
        if cursor:
            cursor.close()
        connection.close()

def get_availability_zones(region_id):
    connection=get_connection()
    cursor=None
    try:
        cursor=connection.cursor(dictionary=True)
        cursor.execute(
            "SELECT id, region_id, name, status, created_at FROM availability_zones WHERE region_id = %s ORDER BY name",
            (region_id,)
        )
        return cursor.fetchall()
    finally:
        if cursor:
            cursor.close()
        connection.close()

def get_racks(zone_id):
    connection=get_connection()
    cursor=None
    try:
        cursor=connection.cursor(dictionary=True)
        cursor.execute(
            "SELECT id, availability_zone_id, name, total_units, status, created_at FROM racks WHERE availability_zone_id = %s ORDER BY name",
            (zone_id,)
        )
        return cursor.fetchall()
    finally:
        if cursor:
            cursor.close()
        connection.close()

def get_servers(rack_id=None):
    connection=get_connection()
    cursor=None
    try:
        cursor=connection.cursor(dictionary=True)
        if rack_id is None:
            cursor.execute(
                "SELECT id, rack_id AS fk_rack_id, hostname, total_cpu, total_ram_gb, total_disk_gb, used_cpu, used_ram_gb, used_disk_gb, status, created_at, updated_at FROM servers ORDER BY id"
            )
        else:
            cursor.execute(
                "SELECT id, rack_id AS fk_rack_id, hostname, total_cpu, total_ram_gb, total_disk_gb, used_cpu, used_ram_gb, used_disk_gb, status, created_at, updated_at FROM servers WHERE rack_id = %s ORDER BY id",
                (rack_id,)
            )
        return cursor.fetchall()
    finally:
        if cursor:
            cursor.close()
        connection.close()

def set_server_status(server_id, status):
    connection=get_connection()
    cursor=None
    try:
        cursor=connection.cursor()
        cursor.callproc("set_server_status", (server_id, status))
        connection.commit()
        return True
    except Exception:
        connection.rollback()
        raise
    finally:
        if cursor:
            cursor.close()
        connection.close()

def reserve_server_capacity(server_id, cpu, ram_gb, disk_gb):
    connection=get_connection()
    cursor=None
    try:
        cursor=connection.cursor()
        cursor.callproc("reserve_server_capacity", (server_id, cpu, ram_gb, disk_gb))
        connection.commit()
        return True
    except Exception:
        connection.rollback()
        raise
    finally:
        if cursor:
            cursor.close()
        connection.close()

def release_server_capacity(server_id, cpu, ram_gb, disk_gb):
    connection=get_connection()
    cursor=None
    try:
        cursor=connection.cursor()
        cursor.callproc("release_server_capacity", (server_id, cpu, ram_gb, disk_gb))
        connection.commit()
        return True
    except Exception:
        connection.rollback()
        raise
    finally:
        if cursor:
            cursor.close()
        connection.close()
