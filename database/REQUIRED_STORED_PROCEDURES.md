# Stored procedures needed by the dashboard

This list is based on the SQL files currently in this repository. Names below are suggested for procedures that do not exist here yet. Keep the procedure inputs aligned with the listed tables and return columns so the backend can call them simply.

## Already present

### IAM

- `sp_create_user`
- `sp_get_user_email`
- `sp_get_user_id`
- `sp_get_user_role`
- `sp_assign_role_to_user`
- `sp_get_all_users`
- `sp_get_all_roles`
- `sp_remove_role_from_user`
- `sp_update_user`
- `sp_update_user_password_by_id`
- `sp_update_user_password_by_email`

The backend uses these for registration, login, profile update, role lookup/assignment/removal, and password changes. Run [`seed_iam_roles.sql`](./seed_iam_roles.sql) before signing up; `sp_create_user` assigns the `User` role to every new account. Create the one admin account through the signup page, then run [`assign_admin_role.sql`](./assign_admin_role.sql) to replace its User role with Admin. The admin password is entered through signup and is not stored in a source file. The Forgot password form calls `sp_update_user_password_by_email`; the procedure file uses a corrected MySQL delimiter while keeping your procedure name and inputs. Profile name changes from Settings and admin user editing both call `sp_update_user`. `iam_users` has no active/disabled field, so there is no user-disable procedure to connect yet.

### Infrastructure

- `sp_count_servers()`
- `set_server_status(p_server_id, p_new_status)`
- `reserve_server_capacity(p_server_id, p_cpu, p_ram_gb, p_disk_gb)`
- `release_server_capacity(p_server_id, p_cpu, p_ram_gb, p_disk_gb)`

The current region, zone, rack, and server list APIs still use direct `SELECT` statements. These four read procedures would move those reads to stored procedures:

- `sp_get_regions()`
- `sp_get_zones_by_region(p_region_id)`
- `sp_get_racks_by_zone(p_zone_id)`
- `sp_get_servers(p_rack_id)` — allow `NULL` to mean all servers.

## Needed for the dashboard screens

### Virtual machines and volumes

The VM procedures are in [`stored_procedures/Resources/resource_procedures.sql`](./stored_procedures/Resources/resource_procedures.sql), written in lowercase and using the existing server capacity procedures:

- `allocate_vm(p_user_id, p_project_id, p_name, p_flavor_id, p_image_id, p_region_id)` — checks project ownership, flavor/image, quota, and region capacity, then reserves server capacity and records the VM.
- `update_vm(p_user_id, p_vm_id, p_name, p_flavor_id, p_image_id, p_region_id)` — releases old capacity, reserves the updated size/region, updates the VM, and writes an event.
- `delete_vm(p_user_id, p_vm_id)` — marks the VM terminated, releases capacity, and keeps its event/invoice history.
- `sp_get_all_vms(p_user_id)` — lists all VMs for that user; an Admin role lists every VM.

The VM table requires `project_id`, `flavor_id`, `image_id`, and `server_id`; `allocate_vm` selects and saves a suitable server. Flavor, image, and project options are read from their tables, while the VM list uses `sp_get_all_vms`. The frontend now supports allocation, edit, delete, and status display. Run the Resource procedure file after the IAM, Resource, and Infrastructure tables plus `reserve_server_capacity` and `release_server_capacity` are installed.

Volume records exist in the schema, but volume create/list procedures and API routes have not been supplied or connected yet.

### Billing

The Billing procedures are in [`stored_procedures/BILLING/billing_procedures.sql`](./stored_procedures/BILLING/billing_procedures.sql). The backend calls these exact procedures for price updates, coupon creation/application, project and monthly invoice generation, payment methods, and invoice payments:

- `set_price`
- `record_usage_for_hour`
- `generate_invoice`
- `generate_monthly_invoices`
- `apply_coupon`
- `create_coupon`
- `add_payment_method`
- `set_default_payment_method`
- `pay_invoice`
- `mark_overdue_invoices`
- `generate_demo_usage`
- `seed_billing`

Run the Billing SQL file in the target MySQL schema before using those actions. The dashboard reads invoice, active pricing, coupon, project, flavor, region, and payment-method lists with parameterized `SELECT` queries because the supplied Billing file does not include read procedures. `record_usage_for_hour`, `mark_overdue_invoices`, `generate_demo_usage`, and `seed_billing` are database-side usage, overdue, demo, and setup helpers; they are not exposed as interactive dashboard actions.

### Monitoring and alerts

- `sp_get_capacity_snapshot()` — optional summary procedure for current CPU, RAM, and disk reservations from `servers`.
- `sp_get_monitoring_history(p_from_date, p_to_date)` — historical charts need a metrics table; no monitoring-history table exists in the current schema.
- Create a small alerts table first, then add `sp_get_alerts()`, `sp_get_open_alert_count()`, and `sp_resolve_alert(p_alert_id, p_user_id)`. There is no alerts table in the current schema.

## Session authorization still needed

The dashboard currently hides admin controls based on the role returned at login. The API does not issue or validate a session, so this is only a frontend display rule. Resource procedures also check the supplied user id and database role, but a caller can currently claim another user id until API sessions are added. For actual API authorization, add a session token to `iam_sessions` and procedures such as `sp_create_session`, `sp_get_session_user`, and `sp_delete_session`; then have FastAPI check the session and role before admin/resource routes.
