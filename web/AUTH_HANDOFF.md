# Sign-in scaffold status

The local Vite app now starts at a username/password demo sign-in screen.
Development-only accounts: `viewer` / `view-demo` and `analyst` / `analyze-demo`.
Successful sign-in sets an in-memory UI session; refreshing clears it. These
hardcoded demo credentials are **not authentication** and must never protect
or grant access to sensitive data. They are only reachable in Vite development.

In production the UI requests `GET /api/session` with cookies. It accepts only
an authenticated response shaped `{ "name": "…", "role": "viewer" | "analyst" }`.
Otherwise it shows a sign-in link to `/api/login`. Neither endpoint exists yet,
so the app fails closed at the UI until an identity-backed API is deployed.

Before deployment with real data:

1. Put the app and API behind the client's identity provider (for example,
   Cloudflare Access) and verify identity server-side on every request.
2. Implement `/api/login` and `/api/session`; derive the role from a trusted
   server-side mapping, never a browser-supplied value.
3. Enforce roles on analysis-run, data, tile, image and report endpoints.
4. Keep R2 buckets private. Do not put precise assets or approved-only tiles in
   `web/public/`, the JavaScript bundle, a public CDN, or a public repository.
5. Decide with SVW which outputs viewers may see and download. Audit exports.

The local basemap under `web/public/basemap/` remains readable by anyone who
can reach the local dev server. A login screen does not protect static files.
