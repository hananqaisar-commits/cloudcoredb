# CloudCoreDB frontend

The frontend has three Vite pages: the scroll driven landing page, account access, and the dashboard. The landing page uses Three.js for the isometric rack scene, GSAP ScrollTrigger for the pinned story, and Lenis for smooth scrolling. It uses the CloudCoreDB cream, ink, sand, and vermilion palette.

## Run locally

Install the frontend packages once:

```sh
cd frontend
npm install
```

Run the API from the repository root in one terminal:

```sh
python3 -m pip install -r requirements.txt
python3 -m uvicorn backend.main:app --reload --port 8000
```

Run Vite from `frontend/` in another terminal:

```sh
npm run dev
```

Open `http://127.0.0.1:5500/` for the landing page. The dashboard is at `http://127.0.0.1:5500/dashboard.html`, and account creation is at `http://127.0.0.1:5500/auth.html#create-account`. Use “Explore the demo” to view the dashboard or “Get started” / “Sign in” for account access. Vite uses port 5500 because the API allows that frontend origin. Stop the existing service on port 5500 before starting Vite.

**Do not open `index.html` directly from the file manager.** The rack scene imports Three.js, GSAP, and Lenis as Vite modules, and browsers block those imports on a `file://` URL. Start Vite with `npm run dev`, then open `http://127.0.0.1:5500/`.

To create the multi page production build, run `npm run build`; preview it with `npm run preview`.

## Tune the scroll story

`landing.js` exports `SCENE_TIMING`, which sets the scene positions in seconds along the scrubbed master timeline. Adjust `intro`, `exploded`, `assembled`, `scale`, `vms`, `regions`, `final`, and `end` together when changing the pacing. Scroll distance is set to eight viewport heights in the ScrollTrigger `end` callback.

`LANDING_CONFIG` holds the desktop rack count (24), storage per rack (24 TB), VMs per rack (12), and the reduced mobile scene density (8 racks). The desktop story builds through 1, 2, 4, 8, 16, and 24 racks, reaching 576 TB and 288 VMs. Each hero rack separates its LAN switch, edge router, firewall, CPU compute nodes, hot-swap storage, dual PSUs/PDU, and cooling fans. The animated totals are derived from those values. The rack mesh dimensions, panel colors, and isometric staging are in `makeRack`, `positionForGrid`, and `positionForZone` in `landing.js`.

Reduced motion keeps the scroll story and disables only smooth-scroll and the opening line-draw animation. On narrow screens the scene uses eight rack models and disables hover tooltips. The existing platform details, regional links, dashboard preview, account links, and footer remain below the pinned story.

The landing page includes the rack hover tooltip, Newton's cradle loader, copy-link plaque, subscribe input, and a responsive footer with four social links. The subscribe form is a visual preview only and does not transmit or store email addresses. The social links currently open their network homepages because CloudCoreDB profile URLs were not included in the supplied UI snippet; replace their `href` values in `index.html` with the official profiles when available. The existing email/password account creation flow is unchanged.

## Existing frontend behavior

Account creation posts to `/api/v1/iam/createUser`; `sp_create_user` assigns the `User` role. Sign in creates a 12-hour bearer session stored in `iam_sessions` as a token hash. Protected API routes validate that session and check database roles; changing the selected dashboard mode cannot grant permissions. Settings profile updates call `sp_update_user`, and password changes require the current password. Email-only password reset is disabled until a verified recovery channel is available. Create the admin account interactively with `python3 database/create_default_admin.py` after installing the database. The dashboard includes VM project creation; resources use the database project, flavor, image, quota, and server capacity records.

The dashboard reads regions, zones, racks, server capacity, and server count from the infrastructure API. Billing uses the procedures in `database/stored_procedures/BILLING/billing_procedures.sql`; billing lists use parameterized reads scoped to the signed-in user, with global admin actions restricted to Admin sessions. Payment is simulated. VM allocation, update, delete, and listing use procedures in `database/stored_procedures/Resources/`; capacity changes and VM records are managed in database transactions. Monitoring history, alerts, and volume API actions are not connected. Values that have not been returned by the backend are shown as unavailable instead of sample totals.

To create the one Admin account without storing its password in source code, run `python3 database/create_default_admin.py` from the repository root after installing the backend requirements and database procedures. The script asks for the password in the terminal, creates `admin@gmail.com` with username `admin` if it does not exist, and promotes it to Admin. If that email already exists, it updates the password through `sp_update_user_password_by_email` and ensures the Admin role.

See [`database/REQUIRED_STORED_PROCEDURES.md`](../database/REQUIRED_STORED_PROCEDURES.md) for the procedures already present and the short list needed to connect the remaining screens.
