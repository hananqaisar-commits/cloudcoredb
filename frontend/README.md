# CloudCoreDB frontend

The frontend has three Vite pages: the scroll driven landing page, account access, and the dashboard preview. The landing page uses Three.js for the isometric rack scene, GSAP ScrollTrigger for the pinned story, and Lenis for smooth scrolling. It uses the CloudCoreDB cream, ink, sand, and vermilion palette.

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

Open `http://127.0.0.1:5500/` for the landing page. The dashboard preview is at `http://127.0.0.1:5500/dashboard.html`, and account creation is at `http://127.0.0.1:5500/auth.html#create-account`. The landing page is the app entry point; use “Explore the demo” for the preview or “Get started” / “Sign in” for account access. Vite uses port 5500 because the API already allows that frontend origin. Stop the existing service on port 5500 before starting Vite.

**Do not open `index.html` directly from the file manager.** The rack scene imports Three.js, GSAP, and Lenis as Vite modules, and browsers block those imports on a `file://` URL. Start Vite with `npm run dev`, then open `http://127.0.0.1:5500/`.

To create the multi page production build, run `npm run build`; preview it with `npm run preview`.

## Tune the scroll story

`landing.js` exports `SCENE_TIMING`, which sets the scene positions in seconds along the scrubbed master timeline. Adjust `intro`, `exploded`, `assembled`, `scale`, `vms`, `regions`, `final`, and `end` together when changing the pacing. Scroll distance is set to eight viewport heights in the ScrollTrigger `end` callback.

`LANDING_CONFIG` holds the desktop rack count (24), storage per rack (24 TB), VMs per rack (12), and the reduced mobile scene density (8 racks). The desktop story builds through 1, 2, 4, 8, 16, and 24 racks, reaching 576 TB and 288 VMs. Each hero rack separates its LAN switch, edge router, firewall, CPU compute nodes, hot-swap storage, dual PSUs/PDU, and cooling fans. The animated totals are derived from those values. The rack mesh dimensions, panel colors, and isometric staging are in `makeRack`, `positionForGrid`, and `positionForZone` in `landing.js`.

Reduced motion keeps the scroll story and disables only smooth-scroll and the opening line-draw animation. On narrow screens the scene uses eight rack models and disables hover tooltips. The existing platform details, regional links, dashboard preview, account links, and footer remain below the pinned story.

The landing page includes the rack hover tooltip, Newton's cradle loader, copy-link plaque, subscribe input, and a responsive footer with four social links. The subscribe form is a visual preview only and does not transmit or store email addresses. The social links currently open their network homepages because CloudCoreDB profile URLs were not included in the supplied UI snippet; replace their `href` values in `index.html` with the official profiles when available. The existing email/password account creation flow is unchanged.

## Existing frontend behavior

The dashboard navigation, region metrics, alerts, search, and action dialogs are in `app.js`; those actions update the preview only. The create account form posts to `http://127.0.0.1:8000/api/v1/iam/createUser`; sign in remains a frontend preview. The API expects age, username, first and last names, email, and password. The VM request currently asks only for a name and region.
