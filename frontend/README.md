# CloudCoreDB frontend

The landing and account screens use the Pistachio & Burgundy palette in `landing.css` and `auth.css`. Both load Fraunces and Inter locally through `brand-fonts.css`. The account page uses CSS masks to show only the botanical details of the supplied reference. The form and button interactions remain native HTML and CSS. The landing page renders the server with Three.js. Lenis runs on the GSAP ticker and feeds one pinned ScrollTrigger timeline.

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

The rack geometry and motion follow the version in GitHub commit `caffe3e`. Its tan shell, burgundy cables and olive indicators are set in `COLORS` and `makeRack()` in `landing.js`.

- **Timing.** `SCENE_TIMING` and `makeTimeline()` define the seven chapters over eight viewport heights. `configureScrollExperience()` connects Lenis to the GSAP ticker with a duration of 1.15 and direct scroll scrubbing.
- **Capacity.** `LANDING_CONFIG` sets the demo values of 24 TB and 12 VMs per rack. Desktop grows through 1, 2, 4, 8, 16 and 24 racks, reaching 576 TB and 288 VMs. Narrow screens use 8 racks, 192 TB and 96 VMs. If you change these values, update the matching copy and milestones in `index.html` and review the layout in `positionForGrid()` and `positionForZone()`.
- **Leaves.** The branch in `resources/canopy.svg` stays in the top corner. In `bindCanopy()`, scroll speed drives the bend of each stem and the tips settle independently. Reduced motion keeps the leaves still.
- **Browser support.** The original rack requires WebGL. A static illustration and account links appear if WebGL cannot start. Reduced motion disables Lenis and the opening line drawing.

The landing page includes the rack hover tooltip, Newton's cradle loader, copy-link plaque, subscribe input, and a responsive footer with four social links. The subscribe form is a visual preview only and does not transmit or store email addresses. The social links currently open their network homepages because CloudCoreDB profile URLs were not included in the supplied UI snippet; replace their `href` values in `index.html` with the official profiles when available. The existing email/password account creation flow is unchanged.

## Existing frontend behavior

Account creation posts to `/api/v1/iam/createUser`; `sp_create_user` assigns the `User` role. Sign in creates a 12-hour bearer session stored in `iam_sessions` as a token hash. Protected API routes validate that session and check database roles; changing the selected dashboard mode cannot grant permissions. Settings profile updates call `sp_update_user`, and password changes require the current password. Email-only password reset is disabled until a verified recovery channel is available. Create the admin account interactively with `python3 database/create_default_admin.py` after installing the database. The dashboard includes VM project creation; resources use the database project, flavor, image, quota, and server capacity records.

The dashboard reads regions, zones, racks, server capacity, and server count from the infrastructure API. Billing uses the procedures in `database/stored_procedures/BILLING/billing_procedures.sql`; billing lists use parameterized reads scoped to the signed-in user, with global admin actions restricted to Admin sessions. Payment is simulated. VM allocation, update, delete, and listing use procedures in `database/stored_procedures/Resources/`; capacity changes and VM records are managed in database transactions. Volume listing is connected. Volume creation and attachment are unavailable. Values that have not been returned by the backend are shown as unavailable instead of sample totals.

Admins can open Identity & access to manage users and roles. Recent activity shows the three latest VM events. View all opens the searchable event list from `/api/v1/resources/activity`. Event times and statuses come from `vm_event_logs`. VM names and regions reflect current records. Resource usage shows current reservations as percentages or totals.

To create the one Admin account without storing its password in source code, run `python3 database/create_default_admin.py` from the repository root after installing the backend requirements and database procedures. The script asks for the password in the terminal, creates `admin@gmail.com` with username `admin` if it does not exist, and promotes it to Admin. If that email already exists, it updates the password through `sp_update_user_password_by_email` and ensures the Admin role.

See [`database/REQUIRED_STORED_PROCEDURES.md`](../database/REQUIRED_STORED_PROCEDURES.md) for the procedures already present and the short list needed to connect the remaining screens.
