# Billing schema

Run the IAM, infrastructure, and resource schemas first. Billing tables depend on `iam_users`, `regions`, `flavors`, `projects`, `vms`, and `volumes`.

Create `volumes` from `database/schema/Resources/rs_volumes.sql` after `projects` exists. Then run the numbered SQL files in this folder from `billing_01_pricing.sql` through `billing_09_coupon_redemptions.sql` so each referenced table exists first.

The Billing files select the `luckyshrub_db` database used by the backend configuration.
