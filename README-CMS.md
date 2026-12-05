# Nubira Studio CMS prototype

This work is isolated on branch `client-cms-foundation`; the production website is not changed.

## Included
- Cloudflare Worker API, D1 schema and R2 media binding.
- PBKDF2-SHA256 password hashes with unique salts.
- HttpOnly, Secure, SameSite session cookie.
- Server-side ownership checks for site editing.
- One-time bootstrap endpoint creates the first admin and demo café.
- Responsive admin panel: business details, colors, categories, menu items and photo gallery.
- Public café template reads live data from D1.
- Successful edits publish immediately.

## Setup still required in Cloudflare
1. Connect this branch to a NEW Worker named `nubira-studio-cms`; do not connect it to either existing Worker.
2. Create D1 database `nubira-cms` and apply `cms/schema.sql`.
3. Create R2 bucket `nubira-cms-media`.
4. Add a D1 binding named `DB` and point it to `nubira-cms`; add an R2 binding named `MEDIA` and point it to `nubira-cms-media`.
5. Set Worker secret `BOOTSTRAP_SECRET`.
6. Deploy the Worker after the bindings are configured.
7. POST once to `/api/bootstrap` with header `X-Bootstrap-Secret` and JSON body containing email, a unique password of 12+ chars, siteName, slug, description, address and hours.
8. Remove `BOOTSTRAP_SECRET` after successful setup.

## Routes
- Admin panel: `/admin.html`
- Demo: `/site.html?slug=cafe-de-martin`

## Limitations
This is a foundation prototype, not a client-ready SaaS. It currently provisions only one initial admin and one demo site; a customer/site onboarding screen, password reset and email verification, sorting UI, photo cropping, assigning photos to hero/logo/products, backups, rate limiting, custom domains and staff accounts remain to be built. No production security audit or live browser test has been done. Verify Cloudflare free-tier limits and potential charges before production use.
