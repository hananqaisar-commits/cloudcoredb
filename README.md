# CloudCoreDB

CloudCoreDB is a full-stack demo of how a cloud platform allocates virtual machines across **Lahore, Islamabad and Karachi**. Request a VM, see how much capacity it reserves, then follow the request through the activity log and billing dashboard.

[Deploy on Render](#deploy-on-render) · [Run locally](#run-locally) · [Try a VM request](#try-a-vm-request) · [Database guide](database/README.md) · [Frontend guide](frontend/README.md)

![CloudCoreDB landing page with a wired 3D server rack and capacity counters](docs/screenshots/landing.png)

The landing page uses Three.js, GSAP ScrollTrigger and Lenis to show one rack growing into a fleet. The desktop animation uses demo values of 24 TB and 12 VMs per rack. The dashboard reads capacity from the configured database.

## Dashboard

![Administrator dashboard showing regional capacity, resource usage, quick actions and recent activity](docs/screenshots/dashboard.png)

| Area | What you can do |
| --- | --- |
| Virtual machines | Create a project, choose a region, compute size and OS image, then create, resize or delete a VM. |
| Infrastructure | Inspect regions, availability zones and servers. Switch between percentages and reserved totals for CPU, memory and storage. |
| Identity & access | Review users and roles, edit accounts and manage role assignments as an administrator. |
| Recent activity | Open **View all** to search VM events by name, status or current region. |
| Billing | Review prices, apply coupons, inspect invoices and simulate payments. |

The browser sends requests to FastAPI. The backend validates the session and permissions, then calls stored routines through MySQL Connector/Python locally or Psycopg on Supabase. The project uses no ORM.

## Account access

![Sign-in screen with User and Admin modes and a Create account tab](docs/screenshots/sign-in.png)

New accounts receive the **User** role automatically. Users manage their own projects and VMs. **Admin** access requires a database role assignment. The sign-in selector alone cannot grant access.

## Deploy on Render

The [Render Blueprint](render.yaml) builds the three Vite pages and serves them alongside FastAPI on one HTTPS origin. The database runs on Supabase PostgreSQL.

1. Create a dedicated Supabase project. Under **Connect**, copy the **Session pooler** URI on port 5432. Replace the password placeholder with the URL-encoded database password.
2. [Open the Blueprint on Render](https://dashboard.render.com/blueprint/new?repo=https://github.com/hananqaisar-commits/cloudcoredb). Select the workspace and authorize this repository if prompted.
3. Set the secret `CLOUDCOREDB_DATABASE_URL` to that URI in Render and apply the Blueprint. Keep the URI out of Git and Vite variables.
4. Visit `/healthz` on the deployed service, then create a test account, sign in and request a VM to verify database access.

The [installer](database/supabase/install.py) creates a private `cloudcoredb` schema on first launch. It seeds the catalog, regions, roles, prices and coupons. Restarts keep existing data. Local MySQL accounts and records stay local. See the [Supabase guide](database/supabase/README.md) for administrator access and upgrades.

## Run locally

The Linux launcher uses Bash, Python with `venv`, Node.js with npm, MySQL, `curl` and `ss` from `iproute2`. The project was checked with Python 3.14 and Node.js 22.22.

### First installation

1. Create an empty MySQL database and a local database user with privileges to create tables, indexes and stored procedures in that database.
2. From the repository root, install the dependencies and create a local configuration file.

   ```bash
   python3 -m venv .venv
   source .venv/bin/activate
   python -m pip install -r requirements.txt
   npm --prefix frontend ci
   cp -n .env.example .env
   ```

3. Set the host, port, database name, username and password in `.env`. Keep the file private. The launcher reads it as Bash assignments, so quote values that contain shell characters.
4. Run the schema installer **once on the empty database**. The second command prompts for an administrator password. Running it again resets the existing administrator's password.

   ```bash
   python database/install_database.py
   python database/create_default_admin.py
   ```

### Start the app

```bash
bash start.sh
```

The launcher checks MySQL, refreshes the runtime procedures and starter data, then starts FastAPI and Vite. **Back up an existing database first.** The launcher can upgrade the legacy session table and clear old sessions. See the [database setup notes](database/README.md) before upgrading an older installation.

| Service | Local address |
| --- | --- |
| Landing page | [127.0.0.1:5500](http://127.0.0.1:5500/) |
| Create account | [127.0.0.1:5500/auth.html#create-account](http://127.0.0.1:5500/auth.html#create-account) |
| Dashboard | [127.0.0.1:5500/dashboard.html](http://127.0.0.1:5500/dashboard.html) |
| FastAPI documentation | [127.0.0.1:8000/docs](http://127.0.0.1:8000/docs) |
| MySQL | `127.0.0.1:3306` by default |

Press **Ctrl+C** in the launcher terminal to stop Vite and FastAPI. MySQL stays running. Startup logs are in `logs/frontend.log` and `logs/backend.log`.

## Try a VM request

1. Create an account and sign in as **User**.
2. Open **Request VM**. Create a project if you do not have one yet.
3. Enter an instance name, choose the region, compute size and OS image, then review the price and any coupon discount.
4. Select **Create VM**. Check **Virtual machines** for the new instance and **Billing** for its invoice.
5. Sign in as **Admin** to inspect the region's reserved capacity and find the VM in **Recent activity**.

VMs are simulated through database records. Payments are simulated too. The dashboard lists volumes, while **Create volume** and **Add region** still need write endpoints.

## Development

- [Frontend](frontend/README.md) covers the Vite pages, animation timing, rack counts and the production build.
- [API routes](backend/api/v1/) define the HTTP endpoints and request schemas.
- [Stored procedure guide](database/REQUIRED_STORED_PROCEDURES.md) maps dashboard features to database routines.
- [MIT license](LICENSE)
