# Supabase PostgreSQL

The Render service uses the Supabase [session pooler](https://supabase.com/docs/guides/database/connecting-to-postgres#shared-pooler-session-mode) with TLS. Supply the connection URI only to the server. Use a dedicated project and a restricted login with `usage, create` on an empty private `cloudcoredb` schema. If the login can create schemas, the installer can create it instead. Keep `cloudcoredb` out of Supabase's exposed schemas.

## First launch

The Blueprint runs `python database/supabase/install.py` before starting the web process. The installer runs the numbered SQL files in order in a single transaction. A lock prevents simultaneous installations. If the schema already exists, the installer checks access and skips initialization. Future schema changes require a separate migration.

The backend uses the existing application login, password hashing and session checks. Supabase hosts the database. No client key or Supabase Auth signup is required.

## First administrator

Create your own account on the deployed site. Sign in and verify the exact user ID, username and email in the private database using the Supabase SQL editor. The app does not verify email ownership, so never promote an account based on its email alone.

```sql
select pk_user_id, user_name, email, created_at
from cloudcoredb.iam_users
order by created_at desc;
```

After verifying the account you control, replace `<verified_id>` below with its numeric ID and run the statement in the same editor.

```sql
insert into cloudcoredb.iam_user_roles (fk_userid, fk_roleid)
select <verified_id>, pk_roleid from cloudcoredb.iam_roles
where role_name = 'Admin'
on conflict do nothing;
```

Sign out and sign back in with **Admin** selected. New signups receive only the User role.

## Operations

- The Render health check checks the web process. A successful login verifies database access.
- The PostgreSQL routines cover the API's IAM, capacity, project, VM and billing operations. Hourly usage outside checkout and overdue processing have no scheduled jobs.
- Keep the MySQL setup scripts and `start.sh` for local MySQL. Do not run those installers against PostgreSQL.
