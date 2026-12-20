"""Install CloudCoreDB tables, seed data, and stored procedures into the configured MySQL schema."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


ROOT = Path(__file__).resolve().parent
SCHEMA_FILES = (
    "schema/IAM/iam_roles.sql",
    "schema/IAM/iam_users.sql",
    "schema/IAM/iam_user_roles.sql",
    "schema/IAM/iam_sessions.sql",
    "schema/IAM/iam_users_address.sql",
    "schema/IAM/iam_login_attempts.sql",
    "schema/IAM/iam_login_attempted_emails.sql",
    "schema/INFRA/inf_regions.sql",
    "schema/INFRA/inf_availability_zones.sql",
    "schema/INFRA/inf_racks.sql",
    "schema/INFRA/inf_servers.sql",
    "schema/Resources/rs_flavours.sql",
    "schema/Resources/rs_images.sql",
    "schema/Resources/rs_projects.sql",
    "schema/Resources/rs_project_quotas.sql",
    "schema/Resources/rs_placement_groups.sql",
    "schema/Resources/rs_vm's.sql",
    "schema/Resources/rs_vm_event_logs.sql",
    "schema/Resources/rs_volumes.sql",
    "schema/Billing/billing_01_pricing.sql",
    "schema/Billing/billing_02_tax_rates.sql",
    "schema/Billing/billing_03_payment_methods.sql",
    "schema/Billing/billing_04_coupons.sql",
    "schema/Billing/billing_05_invoices.sql",
    "schema/Billing/billing_06_invoice_items.sql",
    "schema/Billing/billing_07_usage_log.sql",
    "schema/Billing/billing_08_payments.sql",
    "schema/Billing/billing_09_coupon_redemptions.sql",
)
PROCEDURE_FILES = (
    *(f"stored_procedures/IAM/{name}" for name in (
        "sp_create_user.sql", "sp_get_user_by_email.sql", "sp_user_by_id.sql",
        "sp_get_user_roles.sql", "sp_get_all_users.sql", "sp_get_all_roles.sql",
        "sp_assign_role_to_user.sql", "sp_remove_role_from_user.sql", "sp_update_user.sql",
        "sp_chng_password_by_id.sql", "sp_chng_password_by_email.sql",
        "sp_create_session.sql", "sp_get_session_user.sql", "sp_delete_session.sql",
    )),
    "stored_procedures/INFRA/sp_count_servers.sql",
    "stored_procedures/INFRA/sp_set_server_status.sql",
    "stored_procedures/INFRA/reserve_server_capacity.sql",
    "stored_procedures/INFRA/sp_release_server_capacity.sql",
    "stored_procedures/Resources/project_procedures.sql",
    "stored_procedures/Resources/resource_procedures.sql",
    "stored_procedures/Resources/sp_get_recent_activity.sql",
    "stored_procedures/Resources/sp_get_all_volumes.sql",
    "stored_procedures/IAM/sp_delete_user.sql",
    "stored_procedures/INFRA/sp_get_region_capacity.sql",
    "stored_procedures/BILLING/billing_procedures.sql",
)


def read_statements(path: Path):
    delimiter = ";"
    pending = ""
    for line in path.read_text(encoding="utf-8").splitlines(keepends=True):
        stripped = line.strip()
        if stripped.upper().startswith("DELIMITER "):
            delimiter = stripped.split(None, 1)[1]
            continue
        pending += line
        while delimiter in pending:
            statement, pending = pending.split(delimiter, 1)
            if statement.strip():
                yield statement.strip()
    if pending.strip():
        # MySQL Connector accepts a final statement without a client-side semicolon.
        yield pending.strip()


def install():
    from backend.database.connection import get_connection

    connection = get_connection()
    cursor = None
    try:
        cursor = connection.cursor()
        for relative_path in SCHEMA_FILES:
            for statement in read_statements(ROOT / relative_path):
                cursor.execute(statement)
        for relative_path in (
            "seed_iam_roles.sql",
            "schema/Resources/seed_catalog.sql",
            "schema/INFRA/seed_data.sql",
        ):
            for statement in read_statements(ROOT / relative_path):
                cursor.execute(statement)
        for relative_path in PROCEDURE_FILES:
            for statement in read_statements(ROOT / relative_path):
                cursor.execute(statement)
        for result in cursor.stored_results():
            result.close()
        cursor.callproc("seed_billing")
        for result in cursor.stored_results():
            result.close()
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        if cursor:
            cursor.close()
        connection.close()


if __name__ == "__main__":
    install()
    print("CloudCoreDB schema, procedures, and starter data installed.")
