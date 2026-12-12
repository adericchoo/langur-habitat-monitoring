# Sign-in scaffold status

The local Vite app now starts at a username/password demo sign-in screen.
Development-only accounts: `user` / `user-demo` and `admin` / `admin-demo`.
Successful sign-in sets an in-memory UI session; refreshing clears it. These
hardcoded demo credentials are **not authentication** and must never protect
or grant access to sensitive data. They are only reachable in Vite development.

The UI requests `GET /api/session` and links to `/api/login`. A first local API
implementation now exists at `backend/api/`: Cloudflare Access performs the
interactive sign-in, and the API verifies the `Cf-Access-Jwt-Assertion` JWT,
then maps its verified email to `user` or `admin` using server-side allowlists.
The session response is `{ "name": "…", "role": "user" | "admin" }`.

The API is not deployed or connected to a configured Cloudflare Access app yet.
The local development sign-in remains a visual demo and does not authenticate
API calls. See `backend/api/README.md` for local run steps and expected responses.

Before deployment with real data:

1. Put the app and API behind the client's identity provider (for example,
   Cloudflare Access) and verify identity server-side on every request.
2. Configure the API's Cloudflare Access team hostname, application audience,
   and approved email allowlists in the deployment environment.
3. Enforce roles on analysis-run, data, tile, image and report endpoints as
   those routes are added.
4. Keep R2 buckets private. Do not put precise assets or approved-only tiles in
   `web/public/`, the JavaScript bundle, a public CDN, or a public repository.
5. Decide with SVW which outputs users may see and download. Audit exports.

The local basemap under `web/public/basemap/` remains readable by anyone who
can reach the local dev server. A login screen does not protect static files.
