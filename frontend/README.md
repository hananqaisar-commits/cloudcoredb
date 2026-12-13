# CloudCoreDB frontend

This is a dependency-free dashboard prototype. Install the backend dependencies from the repository root, then start the API:

```sh
python3 -m pip install -r requirements.txt
python3 -m uvicorn backend.main:app --reload --port 8000
```

With the database configured and schema loaded, serve the frontend from the repository root on the CORS-allowed port:

```sh
python3 -m http.server 5500 --directory frontend
```

Then open `http://127.0.0.1:5500/auth.html#create-account` in a browser.

The visual system lives in `styles.css`. Keep the palette and shared layout aligned through its CSS custom properties at the top of the file. `app.js` contains the demo navigation, region metrics, alerts, search, and action dialogs. Those actions currently update the preview only; connect them to the backend when the relevant APIs are ready.

The create-account form posts to `http://127.0.0.1:8000/api/v1/iam/createUser`; sign-in remains a frontend-only preview. The API requires an age, username, first and last names, email, and password. The VM request currently asks only for a name and region; add CPU, memory, and billing choices in a later frontend pass.
