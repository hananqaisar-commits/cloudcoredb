from datetime import datetime, timezone

from backend.database.connection import get_connection


def get_recent_activity():
    connection = get_connection()
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True)
        cursor.callproc("sp_get_recent_activity")
        for result in cursor.stored_results():
            return result.fetchall()
        return []
    finally:
        if cursor:
            cursor.close()
        connection.close()


def get_all_volumes(user_id):
    connection = get_connection()
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True)
        cursor.callproc("sp_get_all_volumes", (user_id,))
        for result in cursor.stored_results():
            rows = result.fetchall()
            result.close()
            return rows
        return []
    finally:
        if cursor:
            cursor.close()
        connection.close()


def get_resource_options(user_id):
    connection = get_connection()
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True)
        cursor.execute(
            """select exists(
                   select 1 from iam_user_roles ur
                   join iam_roles r on r.pk_roleid = ur.fk_roleid
                   where ur.fk_userid = %s
                     and lower(r.role_name) in ('admin', 'administrator')
               ) as is_admin""",
            (user_id,)
        )
        is_admin = bool(cursor.fetchone()["is_admin"])

        cursor.callproc("sp_get_projects", (user_id,))
        projects = []
        for result in cursor.stored_results():
            projects = result.fetchall()
            result.close()

        cursor.execute(
            "select id, name, cpu, ram_gb, disk_gb from flavors where is_active = true order by cpu, name"
        )
        flavors = cursor.fetchall()

        cursor.execute(
            """select id, name, os_family, os_version, min_disk_gb
               from images where is_active = true order by os_family, name"""
        )
        images = cursor.fetchall()

        cursor.execute(
            """select flavor_id, region_id, price_per_hour from pricing
               where item_type = 'vm' and purchase_type = 'on_demand'
                 and valid_to_date is null and valid_from_date <= %s""",
            (datetime.now(timezone.utc).date(),)
        )
        return {"projects": projects, "flavors": flavors, "images": images,
                "prices": cursor.fetchall()}
    finally:
        if cursor:
            cursor.close()
        connection.close()


def create_project(user_id, name):
    connection = get_connection()
    cursor = None
    try:
        cursor = connection.cursor()
        cursor.callproc("sp_create_project", (user_id, name))
        for result in cursor.stored_results():
            row = result.fetchone()
            result.close()
            connection.commit()
            return row[0]
        connection.commit()
        return None
    except Exception:
        connection.rollback()
        raise
    finally:
        if cursor:
            cursor.close()
        connection.close()


def get_all_vms(user_id):
    connection = get_connection()
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True)
        cursor.callproc("sp_get_all_vms", (user_id,))
        for result in cursor.stored_results():
            rows = result.fetchall()
            result.close()
            return rows
        return []
    finally:
        if cursor:
            cursor.close()
        connection.close()


def allocate_vm(data):
    connection = get_connection()
    cursor = None
    try:
        cursor = connection.cursor()
        connection.start_transaction()
        if data.coupon_code and data.coupon_code.strip():
            cursor.callproc("apply_coupon", (data.user_id, data.project_id, data.coupon_code.strip()))
        result = cursor.callproc("allocate_vm", (
            data.user_id, data.project_id, data.name, data.flavor_id,
            data.image_id, data.region_id, 0
        ))
        vm_id = result[6]
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        cursor.callproc("record_usage_for_hour", (now, vm_id))
        invoice_id = cursor.callproc("generate_invoice", (data.project_id, now.date(), vm_id, 0))[3]
        cursor.execute("select total_amount, discount_amount from invoices where id = %s", (invoice_id,))
        total, discount = cursor.fetchone()
        connection.commit()
        return {"vm_id": vm_id, "invoice_id": invoice_id, "total_amount": total, "discount_amount": discount}
    except Exception:
        connection.rollback()
        raise
    finally:
        if cursor:
            cursor.close()
        connection.close()


def update_vm(vm_id, data):
    connection = get_connection()
    cursor = None
    try:
        cursor = connection.cursor()
        cursor.callproc("update_vm", (
            data.user_id, vm_id, data.name, data.flavor_id,
            data.image_id, data.region_id
        ))
        connection.commit()
        return True
    except Exception:
        connection.rollback()
        raise
    finally:
        if cursor:
            cursor.close()
        connection.close()


def delete_vm(user_id, vm_id):
    connection = get_connection()
    cursor = None
    try:
        cursor = connection.cursor()
        cursor.callproc("delete_vm", (user_id, vm_id))
        connection.commit()
        return True
    except Exception:
        connection.rollback()
        raise
    finally:
        if cursor:
            cursor.close()
        connection.close()
