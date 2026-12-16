# Collavio

A working creator marketplace with Express, vanilla JavaScript, and a persistent SQLite relational database (Node 24). Start with `npm install && npm start`; listens on `0.0.0.0:3000`.

## Implemented
- Password hashing, opaque server-side sessions, HttpOnly cookies, role authorization, origin checks, rate limits and parameterized queries.
- Multi-step creator and brand signup with pending approval; only approved creator profiles are public.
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
- PostgreSQL/Supabase migration and database/storage policies. Current persistence is SQLite, with authorization in Express.
- Email and SMS OTP providers, verified-contact enforcement, outbound notifications, password recovery and WhatsApp integration.
- Razorpay checkout, reconciliation, refunds and real payouts. A signed webhook receiver is implemented at `/api/webhooks/razorpay`; configure `RAZORPAY_WEBHOOK_SECRET` and pass the internal invoice ID as `notes.invoice_id`. It checks the signature, amount, currency and captured state before confirming the invoice. Live provider testing is still required. There is deliberately no endpoint to simulate successful payment.
- Full pricing/commission configuration, creator statistics event tracking, reports, review subcategory scoring, moderation and richer portfolio editing.
- Branding/logo uploads in registration, full creator verification/feature controls, business profile editing beyond the current basic fields, and a comprehensive campaign/deliverable model.
- Legal review of terms/privacy, operational monitoring, backups, antivirus scanning for uploads, malware handling and production security review.

To disable demo seeding, set `DEMO_MODE=false`. In production, demo seeding is disabled automatically. Use a fresh database and set `NODE_ENV=production`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` (at least 12 characters) to provision the first administrator. Serve over HTTPS for secure cookies. Never deploy with seeded demo accounts.

## Validation
`npm test` runs API privacy and authorization checks against a running local server. `node test/browser.cjs` exercises brand login, campaign submission, and the mobile layout using installed Chromium and Playwright. Browser checks create a demo campaign.

Photos are illustrative Unsplash images stored locally; remote Instagram video is never downloaded or re-uploaded. Replace sample identities and photos with authorized creator materials before launch.
