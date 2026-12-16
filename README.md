# CreoMela

## Account setup and navigation

CreoMela has four main destinations: Home, Search, Category and Profile. Desktop navigation is on the right; mobile navigation is fixed at the bottom. Profile settings contains logout. Home shows creator video posts without marketing sections.

Profile offers Continue with Google and a Create account link. Both flows are creator-only, with no email/password form or Creator/Business selection. Businesses send requirements without login. New Google creator accounts proceed to setup; returning completed creators go directly to their dashboard. Create account for an existing verified Google identity/email shows Account already created with the actual account type and a Log in action for creators; legacy business accounts are directed to the public requirement flow. Approval is automatic.

Creators upload a required profile photo and enter name, Instagram username/@username/profile URL, WhatsApp and contact numbers, contact email, age, country/state and a manually entered city. Instagram names normalize to a canonical profile URL and unique handle. The optional second step pairs YouTube channel/subscribers and Facebook page/followers side by side, without asking for Instagram again. Finish profile opens the Post form directly. Contact email may match or differ from the Google login email; changing it never changes the login identity, account ownership or admin eligibility. Completion checks the persisted uploaded photo server-side, ignoring forged photo fields.

Edit profile restores the saved contact email; only first-time setup uses the example email placeholder. New profiles default to India while country/state selections remain editable, and saved countries are kept on subsequent edits. Creator and brand profiles support changing a photo from the avatar or Edit profile. JPG/PNG/WebP inputs up to 3 MB are converted to 256px JPEG thumbnails and stored persistently in private user details; public APIs return a photo URL rather than photo bytes or private metadata.

Public HTTPS MP4/WebM URLs can be posted as Direct video. The app uses an inline native player with tap/keyboard play and pause, no iframe or provider branding, and no visible player controls. Leaving the page pauses playback. Instagram reel-page links still use official Instagram embeds; their branding and controls cannot be removed or replaced by scraping the video.

Setup uses the existing private user details and creator/business profile tables; no new schema migration or environment variables are needed. Legacy creator accounts can migrate through explicit Google login after Google verifies ownership of their registered email; legacy API/development compatibility remains. Explicitly blocked/rejected users remain inactive. Country/state options use the country-state-city dataset.

Posts support Instagram, YouTube, Facebook and Google Drive embeds. Video files remain with the provider. Sharing permissions, embed availability and original provider controls still apply. Creator discovery supports country, state, city, category, name and username filters. Private contact details and age are not included in public discovery.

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

To disable demo seeding, set `DEMO_MODE=false`. In production, demo seeding is disabled automatically. Use a fresh database and set `NODE_ENV=production`. Production admin access uses the registered Google accounts described below; a stored admin role or password alone does not grant administrative access. Serve over HTTPS for secure cookies. Never deploy with seeded demo accounts.

## Validation
`npm test` runs API privacy and authorization checks against a running local server. `node test/browser.cjs` exercises brand login, campaign submission, and the mobile layout using installed Chromium and Playwright. Browser checks create a demo campaign.

Photos are illustrative Unsplash images stored locally; remote Instagram video is never downloaded or re-uploaded. Replace sample identities and photos with authorized creator materials before launch.

## Neon and Vercel deployment

The app selects PostgreSQL when `DATABASE_URL` is set. Use Neon’s pooled URL for the app and its direct URL as `DATABASE_URL_UNPOOLED`. Credentials must stay in server environment variables. Production and Vercel fail startup if no database URL is supplied, instead of silently creating an ephemeral SQLite database.

Run `npm run migrate` explicitly against an empty development branch first; migrations are versioned under `migrations/` and tracked in `schema_migrations`. The migration command uses a direct connection, advisory lock, and transaction. It creates schema only and does not copy existing SQLite data. Preserve the local database until any separate data transfer has been reviewed.

Vercel configuration is in `vercel.json`. Configure `DATABASE_URL`, `NODE_ENV=production`, `DEMO_MODE=false`, before deploying. Google credentials remain optional until configured. Local uploads are disabled on Vercel until persistent media storage is configured; external portfolio links continue to work. This avoids returning success for uploads that would disappear.

PostgreSQL application queries are asynchronous, parameterized, and pooled. OAuth account creation uses a pinned connection and transaction. Schema compatibility is checked against PostgreSQL via PGlite; live Neon validation and deployment are still required.

## Google login

Google sign-in uses authorization code flow with PKCE, one-time browser-bound state, nonce validation, and Google-signed ID-token verification. Access/refresh tokens are not stored. The public interface creates creator accounts and completes their profile after Google verification. Returning completed creators go straight to the dashboard. Login and signup intent is bound into the one-time OAuth state: signup rejects an existing creator/business account with a role-specific message; explicit login can connect a legacy creator only after a Google-signed, email_verified identity proves ownership of the registered email. Legacy explicit account-link flows still enforce signed-in identity matching. Business accounts use public intake. Blocked/rejected accounts remain inactive.

1. In Google Cloud Console, configure the OAuth consent screen and create an OAuth client with application type **Web application**. While in testing mode, add your intended test users.
2. Add the exact authorized redirect URI: `https://YOUR-DOMAIN/api/auth/google/callback` (local development: `http://localhost:3000/api/auth/google/callback`).
3. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI` as server environment variables, then restart the server. `.env.example` is documentation; `.env` is not automatically loaded. Node 24 can load one using `node --env-file=.env server.js`.
4. Use **Log in → Continue with Google**. Google login displays a setup message until all three values are configured. Never put the client secret in frontend code or commit it.

Real Google end-to-end login needs your OAuth credentials and an authorized callback domain; it cannot be validated using the demo credentials. Google verifies email ownership; it does not replace mobile verification.

## Creator bio links and guest inquiries

Creators have a copy/share section on their profile with an origin-relative `/<username>` public link. It opens a standalone creator-branded requirement form without login. Calling and WhatsApp numbers are separate required fields; email, a short video requirement and whole-rupee budget are also required. Company/name, website and a larger More details box are optional.

Submit first stores an inquiry against the canonical creator ID and handle snapshot, then opens the configured admin WhatsApp chat with a complete prefilled draft. The visitor must press Send in WhatsApp. Success includes an Open WhatsApp fallback link; storage does not depend on the visitor sending the draft. No WhatsApp API or automatic message delivery is used.

Guest inquiries reuse collaboration_requests with a null brand_id and structured details, including contact fields and creator attribution. Existing user accounts are not created for guests. The admin-only GET /api/admin/inquiries endpoint and the dashboard expose saved submissions to authorized administrators; no schema migration is needed. Public pages never return inquiry contact data. The POST endpoint has validation and a per-IP request limit.


## Administrative workspace and leads

Open `/admin` and Continue with Google. Only the three owner-designated verified Google email addresses are admitted. Their normalized hashes are held server-side in `admin-access.js`; public assets do not contain the allowlist. Other accounts see “Admin not registered.” Existing creator/brand roles remain unchanged: admin access is a separate expiring session scope checked on every request. Admin logout removes only the admin session. Creator login/logout and Back to website do not change the other session. Demo password admin access is development-only and disabled on Vercel/production.

Overview shows real counts; Inquiries contains submitted requirements, private contact details and status controls; Users shows account details and inquiry counts; Reports provides date filters and CSV export; Settings controls the inquiry WhatsApp destination and logout. Advancing an existing authenticated campaign still requires confirmed gateway payment. Public contact inquiries do not use that payment workflow.

Leads is separate from submitted inquiries. Creator visits record Bio, Feed, Category or Search, creator attribution and a bounded set of activity counters. Bio includes direct/shared-link visits and is an attribution label, not proof of the referring app. Visit counts do not identify unique people. Internal Contact opens the same guest-friendly creator form with its entry source. No login fields, passwords, arbitrary click coordinates or typed values are tracked. A readable small notice directly below Send requirement explains that entered details save automatically, including without submitting. Draft saving is automatic; no draft checkbox is required. Submission is saved first, marks the corresponding visit submitted while retaining it in the chronological All leads list. Status filters can show only unsubmitted or submitted records. Submitted records remain in Inquiries. Analytics never prevents a legitimate inquiry submission.

Activity and disclosed drafts use namespaced platform settings records, with anonymous write-only visit tokens hashed at rest. Only admin endpoints return saved contact data; source labels and visit tokens grant no admin privileges. Token writes are creator-scoped, rate-limited, and limited to known events and fields. Production end-to-end Google login must be exercised by an authorized owner; local tests use signed-claim mocks and development accounts, never an owner's credentials.


## Category requirements and search

Every existing category (Food, Restaurant, Cafe and the rest) opens the short public requirement form directly, rather than a creator-results page. Other remains last and opens the same form with a required category-description field. Category inquiries have no invented creator assignment; their selected category and optional description are stored for the admin team. Their partial drafts use the same disclosed autosave as creator-link forms, and submitted visits remain in All leads with their status and also appear in Inquiries.

Normal Search starts empty and suggests registered, completed creator profiles as a name or username is typed. Requests are debounced and cancelled when superseded, with stale responses ignored. The suggestions endpoint matches name-word/username prefixes, caps results, excludes known development demo profiles, and returns no private contacts. Brand profile category selection also supports Other with a description.

The public requirement form includes optional company social links below Budget. Choose Yes under Are you on social media, then add platform/link rows using Add link (Instagram, Facebook, YouTube or Other, up to 20). Choosing No skips social links. These links persist in partial leads and submitted inquiries and are included in admin detail/export and the WhatsApp draft. Known-platform links are checked against their provider hostnames; Other accepts ordinary HTTP/HTTPS links.

Public Profile never redirects implicitly into Admin. Admin and creator identities use independent session cookies, and public session responses do not expose admin eligibility or scope; the separate admin URL still requires the original verified allowlist. Admin-only identities that explicitly start normal Google login are initialized as creator profiles without changing their verified login email or the separate admin allowlist. Homepage navigation remains available during incomplete setup; completing setup still requires an uploaded photo.


## Independent admin sessions and post email

Admin login creates an HttpOnly admin_session cookie restricted to /api/admin; creator login uses the normal session cookie. Session issuance, rotation and logout only affect the selected cookie namespace. Admin OAuth uses its own browser-state cookie as well, allowing normal and admin Google flows in different tabs without replacing one another. Only /admin initializes the administrative interface; old explicit admin hashes canonicalize to /admin. Public Profile/settings does not show an admin link or admin status, including for the allowlisted Google addresses. Existing shared-session admin logins must sign in separately at /admin once after this update.

Feed cards replace the Ratings action beside Contact with Email. A mailto draft goes to the requested public contact address and includes a subject, creator name/username, platform, the clicked post's original URL and the public creator-profile URL, plus space for the sender's requirement. It opens the user's configured email app; the user reviews and sends it. No message is sent automatically and no sender identity is invented.


## Owner-authorized clean start

The one-time clean-start task in workspace-reset.js targets only production crewmela.vercel.app, matching both the trusted project production URL and request host. Preview deployments, local databases and the other connected project never run it automatically. It uses an atomic transaction with PostgreSQL table locks and a permanent completion marker. A private database snapshot preserves prior profile/content/intake rows for recovery, excluding passwords, session tokens and OAuth states. The snapshot is not exposed by application endpoints.

The reset clears normal creator/business profiles, content, inquiries, lead visits and related campaign/contact data. Exactly the existing server-side three-email admin allowlist remains unchanged. Existing identities whose login email is allowlisted are retained as private admin-only identities, with only their valid admin-scoped sessions and Google identity links preserved; their public profiles/photos/contact fields and public sessions are cleared. They can register a fresh creator profile through the normal explicit Google signup flow. Private admin-only identities are excluded from normal Users counts. Taxonomy and platform configuration, including the inquiry WhatsApp destination, remain intact.

GET /api/maintenance/reset-status reports only completion time and aggregate counts at reset, never archived records or admin emails. Refreshing or restarting cannot repeat a completed reset; tests verify that data registered afterward survives. A failed reset rolls back both deletion and snapshot writes.

Creator setup places an optional Username directly after Full name and before Instagram. A supplied username becomes the public handle, search name and bio-link path; a blank field derives the handle from the Instagram profile. The Instagram URL stays separate and unchanged. Usernames are normalized, reserved/invalid names are rejected, and existing usernames are checked case-insensitively. Edit profile restores the explicit username selection.
