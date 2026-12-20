from backend.database.connection import get_connection


def get_billing_dashboard(user_id, is_admin=False):
    connection = get_connection()
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True)

        invoice_sql = """SELECT i.id, i.project_id, p.user_id, p.name AS project_name,
                      i.period_start_date, i.period_end_date, i.total_amount, i.discount_amount,
                      i.status, i.issued_at, i.due_date
               FROM invoices i
               JOIN projects p ON p.id = i.project_id
               WHERE (%s = TRUE OR p.user_id = %s)
               ORDER BY i.issued_at DESC
               LIMIT 100"""
        cursor.execute(invoice_sql, (is_admin, user_id))
        invoices = cursor.fetchall()

        cursor.execute(
            """SELECT p.id, p.item_type, p.flavor_id,
                      COALESCE(f.name, p.volume_type) AS resource_name,
                      p.volume_type, p.region_id, r.name AS region_name,
                      p.purchase_type, p.price_per_hour, p.valid_from_date
               FROM pricing p
               JOIN regions r ON r.id = p.region_id
               LEFT JOIN flavors f ON f.id = p.flavor_id
               WHERE p.valid_to_date IS NULL
               ORDER BY r.name, p.item_type, resource_name"""
        )
        pricing = cursor.fetchall()

        cursor.execute(
            """SELECT id, code, discount_percent, expires_date, max_uses,
                      is_active, created_at
               FROM coupons
               WHERE %s = TRUE
               ORDER BY created_at DESC""", (is_admin,)
        )
        coupons = cursor.fetchall()

        cursor.execute(
            "SELECT id, user_id, name, status FROM projects WHERE (%s = TRUE OR user_id = %s) ORDER BY name",
            (is_admin, user_id)
        )
        projects = cursor.fetchall()

        cursor.execute(
            "SELECT id, name FROM flavors WHERE is_active = TRUE ORDER BY name"
        )
        flavors = cursor.fetchall()

        cursor.execute("SELECT id, name FROM regions ORDER BY name")
        regions = cursor.fetchall()

        cursor.execute(
            """SELECT id, method_type, last_four, is_default, created_at
               FROM payment_methods WHERE user_id = %s ORDER BY is_default DESC, id""",
            (user_id,)
        )
        payment_methods = cursor.fetchall()

        return {
            "invoices": invoices,
            "pricing": pricing,
            "coupons": coupons,
            "projects": projects,
            "flavors": flavors,
            "regions": regions,
            "payment_methods": payment_methods
        }
    finally:
        if cursor:
            cursor.close()
        connection.close()


def set_price(data):
    connection = get_connection()
    cursor = None
    try:
        cursor = connection.cursor()
        cursor.callproc("set_price", (
            data.admin_id,
            data.item_type,
            data.flavor_id,
            data.volume_type,
            data.region_id,
            data.purchase_type,
            data.price
        ))
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        if cursor:
            cursor.close()
        connection.close()


def make_coupon(data):
    connection = get_connection()
    cursor = None
    try:
        cursor = connection.cursor()
        cursor.callproc("create_coupon", (
            data.admin_id, data.code, data.percent, data.expires_date, data.max_uses
        ))
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        if cursor:
            cursor.close()
        connection.close()


def use_coupon(user_id, project_id, code):
    connection = get_connection()
    cursor = None
    try:
        cursor = connection.cursor()
        cursor.callproc("apply_coupon", (user_id, project_id, code))
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        if cursor:
            cursor.close()
        connection.close()


def add_payment_method(data):
    connection = get_connection()
    cursor = None
    try:
        cursor = connection.cursor()
        cursor.callproc("add_payment_method", (
            data.user_id, data.method_type, data.last_four, data.make_default
        ))
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        if cursor:
            cursor.close()
        connection.close()


def make_default_payment_method(user_id, method_id):
    connection = get_connection()
    cursor = None
    try:
        cursor = connection.cursor()
        cursor.callproc("set_default_payment_method", (user_id, method_id))
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        if cursor:
            cursor.close()
        connection.close()


def create_invoice(project_id, period_start):
    connection = get_connection()
    cursor = None
    try:
        cursor = connection.cursor()
        result = cursor.callproc("generate_invoice", (project_id, period_start, None, 0))
        connection.commit()
        return result[3]
    except Exception:
        connection.rollback()
        raise
    finally:
        if cursor:
            cursor.close()
        connection.close()


def create_monthly_invoices(period_start):
    connection = get_connection()
    cursor = None
    try:
        cursor = connection.cursor()
        cursor.callproc("generate_monthly_invoices", (period_start,))
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        if cursor:
            cursor.close()
        connection.close()


def pay_invoice(user_id, invoice_id, method_id):
    connection = get_connection()
    cursor = None
    try:
        cursor = connection.cursor()
        cursor.callproc("pay_invoice", (user_id, invoice_id, method_id))
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        if cursor:
            cursor.close()
        connection.close()
