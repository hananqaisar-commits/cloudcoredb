# Stored procedures and connected dashboard flows

`database/install_database.py` is the supported fresh-install path. It applies
the module table files in dependency order, seeds roles and starter catalogs,
then installs the procedures listed below. `schema/all_tables/1_tables.sql` is a
historical snapshot and is not part of that path.

## Connected flows

- **IAM:** registration, login, profile/role reads, profile/password changes,
  role administration, and token session create/lookup/revoke. The API stores
  only a hash of the session token in `iam_sessions`. Account lists and role
  changes require an Admin session. Identity & access reads users and roles
  through `sp_get_all_users` and `sp_get_all_roles`.
- **Infrastructure:** region, zone, rack, server, and capacity views use
  parameterized reads; server count/status/capacity changes use
  `sp_count_servers`, `set_server_status`, `reserve_server_capacity`, and
  `release_server_capacity`. Mutations require an Admin session.
- **Resources:** `sp_create_project`, `sp_get_projects`, `allocate_vm`,
  `update_vm`, `delete_vm`, and `sp_get_all_vms` cover project and VM flows.
  VM allocation and edits enforce ownership, flavor/image requirements, quota,
  and server capacity inside SQL transactions. Billing lifecycle helpers
  `suspend_project_vms`, `resume_project_vms`, and `terminate_project_vms` are
  called by billing procedures. Admins can read VM events through
  `sp_get_recent_activity` and list volumes through `sp_get_all_volumes`.
- **Billing:** `set_price`, `record_usage_for_hour`, `generate_invoice`,
  `generate_monthly_invoices`, `apply_coupon`, `create_coupon`,
  `add_payment_method`, `set_default_payment_method`, `pay_invoice`,
  `mark_overdue_invoices`, `generate_demo_usage`, and `seed_billing` live in
  `stored_procedures/BILLING/billing_procedures.sql`. Dashboard read lists use
  parameterized queries and are filtered to the current user's projects and
  payment methods unless the caller is an Admin.

Session validation is performed by FastAPI on every protected route. The API
uses the validated session user ID for resource and billing actions rather than
accepting a browser supplied identity. Admin checks use the user's database
roles.

## Current limits

- Password reset by email is disabled because no verified email recovery
  channel exists. Signed-in password change is available.
- Volume creation and attachment have no API routes.
- Billing payment is a demo simulation; it does not contact a payment provider.
- Billing usage collection and overdue processing are database-side procedures,
  not scheduled automatically by the API. Invoke them from a controlled job if
  those behaviors are needed.
