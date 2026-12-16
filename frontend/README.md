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

Account creation posts to `/api/v1/iam/createUser`; `sp_create_user` gives new accounts the `User` role. Sign in posts to `/api/v1/iam/login`, then reads roles from `/api/v1/iam/user/{user_id}/roles`. The Admin/User choice on the sign-in form is checked against those database roles before opening the dashboard. Create the single admin account through signup, then run `database/assign_admin_role.sql` to promote it. The Forgot password form posts the email and new password to `/api/v1/iam/password/email`, which hashes the new password and calls `sp_update_user_password_by_email`. Settings profile updates and Admin user edits call `sp_update_user`. The signed-in username and selected role appear in the dashboard profile menu. Admin navigation is filtered by the selected mode; standard users see the VM area. That role filtering is currently a frontend display rule; the API does not yet validate a server-side session or enforce role permissions.

The dashboard reads regions, zones, racks, server capacity, and server count from the existing infrastructure API. Billing is connected to the procedures in `database/stored_procedures/BILLING/billing_procedures.sql`: admins can update prices, create coupons, generate project/monthly invoices, apply coupons to their own projects, save payment methods, and pay their own invoices. The billing tables and list data use read-only SQL queries because the supplied Billing procedure file has no read procedures. Run that SQL file in the target MySQL schema before using the billing actions. VM allocation, update, delete, and listing use the lowercase procedures in `database/stored_procedures/Resources/resource_procedures.sql`; update/delete release and reserve the corresponding server capacity, and delete preserves the audit/invoice references by marking the VM terminated. Run the Resource procedure file after its supporting tables and Infrastructure capacity procedures exist. Monitoring history and alerts still await their APIs. Values that have not been returned by the backend are shown as unavailable instead of sample totals.

To create the one Admin account without storing its password in source code, run `python3 database/create_default_admin.py` from the repository root after installing the backend requirements and database procedures. The script asks for the password in the terminal, creates `admin@gmail.com` with username `admin` if it does not exist, and promotes it to Admin. If that email already exists, it updates the password through `sp_update_user_password_by_email` and ensures the Admin role.

See [`database/REQUIRED_STORED_PROCEDURES.md`](../database/REQUIRED_STORED_PROCEDURES.md) for the procedures already present and the short list needed to connect the remaining screens.
