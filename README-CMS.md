# Nubira Studio CMS prototype

This work is isolated on branch `client-cms-foundation`; the existing production website and Workers are not changed.

## Individual client site builder
- Each site stores its own `design_json` settings in D1; settings are isolated by `site_id` and all reads/writes use the existing ownership check.
- Four independent starting layouts are available: restaurant, home services, portfolio/studio, and minimal business.
- Each site can independently edit hero title/subtitle, about text, service/menu heading, font, visible sections, and existing theme colors.
- The public renderer uses the saved site-specific design; preview uses the same renderer without publishing.
- Apply `cms/migrations/0002_site_design.sql` once in the Cloudflare D1 SQL Console before deploying this version. This is an additive migration and does not delete or replace existing data.

## Current architecture
- Cloudflare Worker + D1 database.
- Responsive admin panel for business details, per-site design, theme colors, categories and menu items.
- Public business page reads published content from D1.
- Passwords are hashed with PBKDF2-SHA256 and unique salts; sessions use HttpOnly, Secure and SameSite=Lax cookies.
- Server-side ownership checks scope edits to the user's own site.
- Changes publish immediately after saving.

## Current limitations
- Photo upload is deliberately disabled. No R2 bucket or paid storage dependency is required.
- The public gallery is empty until a free image-storage approach is selected.
- The prototype provisions the first admin and demo site through a one-time bootstrap endpoint.
- No password reset, email verification, customer self-registration, multi-user staff roles, backup/restore, sorting interface, rate limiting, custom domains, or production security audit yet.
- Do not use for paying customers until the deployment, database setup, authorization, and security have been tested.

## Cloudflare setup
1. Deploy this branch to the separate Worker `nubira-studio-cms`.
2. Create D1 database `nubira-cms-db`, bind it as `DB`, and apply `cms/schema.sql` in the D1 SQL Console.
3. Add a Worker secret named `BOOTSTRAP_SECRET` (do not share its value in chat).
4. Send one POST request to `/api/bootstrap` with header `X-Bootstrap-Secret` and JSON body containing `email`, `password` (12+ characters), `siteName`, and optional `slug`, `description`, `address`, `hours`.
5. After a successful response, remove `BOOTSTRAP_SECRET` from Worker settings and redeploy.
6. Open `/admin.html` to sign in. The public demo page is `/site.html?slug=cafe-de-martin`.

## API routes
- `POST /api/bootstrap` — one-time initial admin and demo site creation.
- `POST /api/login`, `POST /api/logout`, `GET /api/me` — authentication.
- `GET /api/site?id=...`, `PATCH /api/site` — business details and theme.
- `POST /api/categories`, `PATCH|DELETE /api/categories/:id` — categories.
- `POST /api/items`, `PATCH|DELETE /api/items/:id` — menu entries.
- `GET /api/public?slug=...` — published public data.
