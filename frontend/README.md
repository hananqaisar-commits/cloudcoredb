# CloudCoreDB frontend

This is a dependency-free dashboard prototype. From the repository root, serve it locally with:

```sh
python3 -m http.server 8765 --directory frontend
```

Then open `http://localhost:8765` in a browser.

The visual system lives in `styles.css`. Keep the palette and shared layout aligned through its CSS custom properties at the top of the file. `app.js` contains the demo navigation, region metrics, alerts, search, and action dialogs. Those actions currently update the preview only; connect them to the backend when the relevant APIs are ready.

Open `auth.html` to view the sign-in and account creation screens. Their forms validate in the browser but do not send credentials or create sessions. The VM request currently asks only for a name and region; add CPU, memory, and billing choices in a later frontend pass.
