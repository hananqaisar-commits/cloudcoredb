# CloudCoreDB frontend

The landing page, account screens and dashboard share the palette in `styles.css`. Cream surfaces use `--cream` and `--paper`, headings and actions use `--burgundy`, and status indicators use olive. The landing page renders the server with Three.js. Lenis runs on the GSAP ticker and feeds one pinned ScrollTrigger timeline.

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

- **Timing.** Edit `SCENE_TIMING` in `landing.js` to change where the seven chapters begin. These are positions on an 8.4-unit timeline scrubbed over eight viewport heights. Adjust the tray stagger and camera easing in `buildTimeline()`. Wheel smoothing comes from the Lenis `lerp` in `configure()`. Keep `scrub: true` so reversing direction immediately reverses the animation.
- **Capacity.** Set `rackCount`, `mobileRackCount`, `storagePerRackTb` and `vmsPerRack` in `LANDING_CONFIG`. The desktop sequence grows through 1, 2, 4, 8, 16 and 24 racks for a total of 576 TB and 288 VMs. Screens up to 700 px wide stop at 8 racks, 192 TB and 96 VMs. For other fleet sizes, check the step labels in `index.html`, region layout in `layoutFleet()` and camera bounds in `frameScene()`. The story illustrates example capacity independently of the dashboard API.
- **Hardware.** `rack-panels.js` defines the faceplates, vents, drive bays and jack positions. `rack.js` builds the cream enclosure, movable trays, lights and three cable bundles. The camera starts close to the front, rises to show the eight parts and reaches an isometric view before the fleet grows. Edit `heroRack()` to adjust the offsets and `cableBundle()` to tune the bends.
- **Accessibility.** Reduced motion uses a still for each chapter with native scrolling. Narrow screens omit the hover tooltip and leader lines. Without WebGL the page displays the assembled rack and both account and demo links.

The landing page includes the rack hover tooltip, Newton's cradle loader, copy-link plaque, subscribe input, and a responsive footer with four social links. The subscribe form is a visual preview only and does not transmit or store email addresses. The social links currently open their network homepages because CloudCoreDB profile URLs were not included in the supplied UI snippet; replace their `href` values in `index.html` with the official profiles when available. The existing email/password account creation flow is unchanged.

## Existing frontend behavior

Account creation posts to `/api/v1/iam/createUser`; `sp_create_user` assigns the `User` role. Sign in creates a 12-hour bearer session stored in `iam_sessions` as a token hash. Protected API routes validate that session and check database roles; changing the selected dashboard mode cannot grant permissions. Settings profile updates call `sp_update_user`, and password changes require the current password. Email-only password reset is disabled until a verified recovery channel is available. Create the admin account interactively with `python3 database/create_default_admin.py` after installing the database. The dashboard includes VM project creation; resources use the database project, flavor, image, quota, and server capacity records.

The dashboard reads regions, zones, racks, server capacity, and server count from the infrastructure API. Billing uses the procedures in `database/stored_procedures/BILLING/billing_procedures.sql`; billing lists use parameterized reads scoped to the signed-in user, with global admin actions restricted to Admin sessions. Payment is simulated. VM allocation, update, delete, and listing use procedures in `database/stored_procedures/Resources/`; capacity changes and VM records are managed in database transactions. Monitoring history, alerts, and volume API actions are not connected. Values that have not been returned by the backend are shown as unavailable instead of sample totals.

To create the one Admin account without storing its password in source code, run `python3 database/create_default_admin.py` from the repository root after installing the backend requirements and database procedures. The script asks for the password in the terminal, creates `admin@gmail.com` with username `admin` if it does not exist, and promotes it to Admin. If that email already exists, it updates the password through `sp_update_user_password_by_email` and ensures the Admin role.

See [`database/REQUIRED_STORED_PROCEDURES.md`](../database/REQUIRED_STORED_PROCEDURES.md) for the procedures already present and the short list needed to connect the remaining screens.
