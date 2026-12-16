# Crew Mela

## Creator feed and WhatsApp application flow

Home now shows a feed of linked videos. Profile offers Create ID as Creator, Create ID as Brand, and sign-in for existing users. Creator registration asks for name, Instagram profile URL, WhatsApp number, phone, email, country, state/region, manually entered city and date of birth, followed by password and confirmation. Country/state choices use the `country-state-city` dataset; countries with no listed subdivisions do not require a state.

After saving the account, Continue signs the creator in with approved status and opens the admin WhatsApp chat with a prefilled application message. The user must press Send in WhatsApp. Passwords are excluded from the message and saved details. The form explains which personal details will be included. The application number is the account ID. This flow does not automatically verify contact ownership.

Creators are approved automatically at signup and login and can publish immediately. Existing pending sessions activate on their next request. Blocked and rejected accounts remain inactive. Profile → Post provides Instagram, YouTube, Facebook and Google Drive options followed by a video URL. Supported links appear on the profile and home feed using provider embeds; video files are not copied to Crew Mela. Embedding depends on public sharing, provider settings, cookies and region restrictions. Original provider controls and outbound links remain available. Existing portfolio data is reused, so this change does not require a new database migration.

The original Neon schema migration and Vercel environment setup must still be completed for live signup and posts to work. The frontend remains visible when the API is unavailable, but cannot save applications without the database.

A working creator marketplace with Express, vanilla JavaScript, and Neon-compatible PostgreSQL persistence (Node 24). SQLite remains available for local development. Start with `npm install && npm start`; listens on `0.0.0.0:3000`.

## Implemented
- Password hashing, opaque server-side sessions, HttpOnly cookies, role authorization, origin checks, rate limits and parameterized queries.
- Multi-step creator and brand signup with automatic approval; only approved creator profiles are public.
- Search, category, city, budget, availability and ranking filters; public profiles, favorites and creator comparisons.
- Brand campaign requests with unique references; admin approval, campaign status control, internal notes, in-app notifications.
- Creator profile and availability edits; external portfolio links and original JPEG/PNG/MP4/WebM uploads (30 MB limit, file signature checks).
- Pending payment records, commission amounts and downloadable text invoices. Payment-dependent campaign stages cannot be entered without a confirmed payment record.
- Completed-campaign reviews, isolated by brand and protected against duplicate submissions.
- Responsive layout with mobile navigation; clearly labeled demo creators and illustrative brand identities.

## Demo access
Use the buttons in the login dialog, or these accounts with password `DemoPass123!`:
- `admin@collab.studio`
- `brand@collab.studio`
- `aanya@collab.studio`

Demo mode defaults on in development. Data lives in `data/marketplace.db`; original uploads in `data/uploads`. Back up both together. Development data must not be reused for production.

## Deployment work still required
This is a functional development foundation, not a completed production deployment of every feature in the brief.
- Provision the Neon project and run the checked-in PostgreSQL migration. Server-side authorization remains in Express. Persistent object storage for uploaded media still needs provisioning.
- Email and SMS OTP providers, verified-contact enforcement, outbound notifications, password recovery and WhatsApp integration.
- Razorpay checkout, reconciliation, refunds and real payouts. A signed webhook receiver is implemented at `/api/webhooks/razorpay`; configure `RAZORPAY_WEBHOOK_SECRET` and pass the internal invoice ID as `notes.invoice_id`. It checks the signature, amount, currency and captured state before confirming the invoice. Live provider testing is still required. There is deliberately no endpoint to simulate successful payment.
- Full pricing/commission configuration, creator statistics event tracking, reports, review subcategory scoring, moderation and richer portfolio editing.
- Branding/logo uploads in registration, full creator verification/feature controls, business profile editing beyond the current basic fields, and a comprehensive campaign/deliverable model.
- Legal review of terms/privacy, operational monitoring, backups, antivirus scanning for uploads, malware handling and production security review.

To disable demo seeding, set `DEMO_MODE=false`. In production, demo seeding is disabled automatically. Use a fresh database and set `NODE_ENV=production`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` (at least 12 characters) to provision the first administrator. Serve over HTTPS for secure cookies. Never deploy with seeded demo accounts.

## Validation
`npm test` runs API privacy and authorization checks against a running local server. `node test/browser.cjs` exercises brand login, campaign submission, and the mobile layout using installed Chromium and Playwright. Browser checks create a demo campaign.

Photos are illustrative Unsplash images stored locally; remote Instagram video is never downloaded or re-uploaded. Replace sample identities and photos with authorized creator materials before launch.

## Neon and Vercel deployment

The app selects PostgreSQL when `DATABASE_URL` is set. Use Neon’s pooled URL for the app and its direct URL as `DATABASE_URL_UNPOOLED`. Credentials must stay in server environment variables. Production and Vercel fail startup if no database URL is supplied, instead of silently creating an ephemeral SQLite database.

Run `npm run migrate` explicitly against an empty development branch first; migrations are versioned under `migrations/` and tracked in `schema_migrations`. The migration command uses a direct connection, advisory lock, and transaction. It creates schema only and does not copy existing SQLite data. Preserve the local database until any separate data transfer has been reviewed.

Vercel configuration is in `vercel.json`. Configure `DATABASE_URL`, `NODE_ENV=production`, `DEMO_MODE=false`, and the first administrator credentials as documented above before deploying. Google credentials remain optional until configured. Local uploads are disabled on Vercel until persistent media storage is configured; external portfolio links continue to work. This avoids returning success for uploads that would disappear.

PostgreSQL application queries are asynchronous, parameterized, and pooled. OAuth account creation uses a pinned connection and transaction. Schema compatibility is checked against PostgreSQL via PGlite; live Neon validation and deployment are still required.

## Google login

Google sign-in uses authorization code flow with PKCE, one-time browser-bound state, nonce validation, and Google-signed ID-token verification. Access/refresh tokens are not stored. New users choose Creator or Brand and go straight to their dashboard with an approved account. Existing password accounts must sign in first and use **My Profile → Connect Google** with the same verified Google email; matching emails are never silently linked. Existing Google users retain their role; pending accounts are activated on login. Blocked and rejected accounts stay inactive.

1. In Google Cloud Console, configure the OAuth consent screen and create an OAuth client with application type **Web application**. While in testing mode, add your intended test users.
2. Add the exact authorized redirect URI: `https://YOUR-DOMAIN/api/auth/google/callback` (local development: `http://localhost:3000/api/auth/google/callback`).
3. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI` as server environment variables, then restart the server. `.env.example` is documentation; `.env` is not automatically loaded. Node 24 can load one using `node --env-file=.env server.js`.
4. Use **Log in → Continue with Google**. Google login displays a setup message until all three values are configured. Never put the client secret in frontend code or commit it.

Real Google end-to-end login needs your OAuth credentials and an authorized callback domain; it cannot be validated using the demo credentials. Google verifies email ownership; it does not replace mobile verification.
