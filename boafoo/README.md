# Boafoɔ

We connect, you relax, they fix. A mobile-first PWA (Next.js + Supabase) that connects customers with handymen within 5km.

## Included in this drop
Signup/login (email + password) · customer and handyman profiles · handyman services and fees · find handymen within 5km · booking requests · SMS alert to the handyman · booking status (accept, decline, start, complete, cancel) · live in-app chat · price radar (offers and counter-offers on a visual price line) · admin portal (stats, verify/suspend users, manage categories, view and cancel bookings) · SMS phone-number verification (handymen must verify to appear in search; customers to book) · Terms and Privacy pages · phone push notifications (new requests, messages, price offers, booking updates) · public home with searchable services (browse without an account; sign in to request or offer a service) · sign in with email and password, an email link, or Google · profile photos · reviews and ratings · recommended handymen on the home screen · area picker · stronger verified badges · handyman Ghana Card verification (card number, front/back photos, two live selfies, admin review) · installable on phones.

## 1. Supabase
1. SQL Editor: run `supabase/schema.sql`, then `supabase/patch_02_chat_radar_security.sql`, then `supabase/patch_03_admin.sql`, then `supabase/patch_04_phone_verification.sql`, then `supabase/patch_05_push.sql`, then `supabase/patch_06_public_home_onboarding.sql`, then `supabase/patch_07_photos_reviews_discovery.sql`, then `supabase/patch_08_id_verification.sql`, then `supabase/patch_09_no_phone_otp_service_listing.sql`, then `supabase/patch_10_payments_privacy.sql`, `supabase/patch_11_dashboard_complaints.sql`, and `supabase/patch_12_individual_service_pricing.sql`, and `supabase/patch_13_provider_work_profile.sql`, then `supabase/patch_14_provider_payout_methods.sql`, then `supabase/patch_15_provider_portfolio.sql`, then `supabase/patch_16_cash_payment_dispute_resolution.sql`, then `supabase/patch_17_payout_requests.sql`, then `supabase/patch_18_admin_security_audit.sql` (once each, in that order).
2. Authentication > Providers > Email: for testing, turn **Confirm email** off.
3. Project Settings > API: copy the Project URL, the anon public key, and the service_role key.

## 2. GitHub
```bash
cd boafoo
git init && git add . && git commit -m "Boafoɔ stage 1"
git branch -M main
git remote add origin https://github.com/<you>/boafoo.git
git push -u origin main
```

## 3. Vercel
1. Vercel > Add New > Project > import the `boafoo` repo (framework: Next.js is detected).
2. Add Environment Variables (see `.env.example`): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ARKESEL_API_KEY`, `ARKESEL_SENDER_ID`.
3. Deploy. Then in Supabase > Authentication > URL Configuration, set **Site URL** to your Vercel URL.
4. Every `git push` to `main` redeploys automatically.

## 4. SMS
Create an Arkesel account, register your sender ID, and add the API key in Vercel. Check Arkesel's current API docs: if their request format differs, edit the one `fetch()` in `app/api/notify/route.js`. Without SMS keys the app still works; only the alert is skipped.

## 4b. Phone notifications
1. Run `supabase/patch_05_push.sql`.
2. Log in as admin > Admin portal > **Setup** > Generate keys. Add `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (`mailto:you@email.com`) in Vercel, then redeploy.
3. On each phone: open the app, tap **Turn on notifications** on the dashboard, then **Send test**.
Android (Chrome): works in the browser and when installed. iPhone (iOS 16.4+): the app must be added to the Home Screen first, and opened from there.

## 4c. Sign-in options
- **Email and password** and **email link** work out of the box. In Supabase > Authentication > URL Configuration, set Site URL to your Vercel URL and add `https://YOUR-APP.vercel.app/**` under Redirect URLs.
- **Google (optional):** Supabase > Authentication > Providers > Google. Create an OAuth client in Google Cloud Console, use the callback URL Supabase shows, paste the Client ID and Secret into Supabase, then set `NEXT_PUBLIC_GOOGLE_LOGIN=true` in Vercel and redeploy.
- People who join via Google or an email link pick Customer or Handyman and add a phone number on first login.

## 4d. Ghana Card verification
- Handymen must submit their card number, front and back photos and two live selfies before they can be listed. You review them in Admin portal > **ID checks** and tap Approve or Reject (with a reason). Approval gives the "ID verified" badge.
- This is a manual human check: it compares the selfies with the card photo and checks the name and number. It does **not** check the number against the National Identification Authority's database. For automatic checks, add an identity-verification provider that supports Ghana Card (for example Smile Identity or Dojah; confirm availability and pricing with them).
- ID photos are in a private storage bucket (`kyc`) visible only to the owner and admins. Use **Delete ID images now** on decided submissions once your retention period ends, and fill in [RETENTION PERIOD] in the Privacy page.
- Test handymen created before this patch that were not marked verified stay unlisted. To approve a test account by SQL: `update public.profiles set kyc_status='approved', is_verified=true where phone='0541234567';`

## 4g. Handyman financial dashboard
The handyman dashboard includes a **My finances** section with confirmed cash received, outstanding commission, commission confirmed as paid, settled cash-job count, a six-month earnings summary and the ten most recent confirmed cash receipts. Handymen can filter the totals to the last 7, 30 or 90 days, or all time. Each history item links to its booking and displays the commission Mobile Money reference where one was submitted.

Only records with a handyman receipt confirmation are considered; unresolved cash disputes are excluded from settled earnings and commission totals. A submitted commission reference remains outstanding until an administrator confirms receipt. Waived commission is shown separately. These are app-recorded cash declarations, not bank or Mobile Money statements, and the dashboard reads up to 1,000 latest booking records for that handyman. No new migration is required; patch 10 and patch 16 must already be applied for the cash/commission workflow and dispute resolution.

## 4f. Commission and revenue reports (admin)
The Admin portal > Payments now includes daily, weekly and monthly reporting with a selectable 7/30/90-day or all-time window. It reports confirmed job value, commission earned, commission collected and commission outstanding. These figures are derived from bookings where the handyman has confirmed cash receipt; commission collected counts only records the admin has marked `paid`. The report reads the existing booking commission fields and does not require an additional database migration. It displays up to the latest 2,000 confirmed receipts, so larger deployments should move reporting to a database-side aggregate/view before relying on it for complete financial statements.

Commission percentage is validated between 0 and 100, and the grace period between 1 and 365 days before saving. Commission is a platform fee due from the handyman; it is not automatically deducted from the cash collected by the handyman. Reconcile the report against actual MoMo/bank receipts, refunds and accounting records.

## 4e. Payments and commission (cash for now)
Job flow: handyman accepts > starts > **marks job as done** > customer **inspects and confirms** > customer **pays (cash)** and declares the amount > handyman **confirms the cash received** > commission becomes due > handyman pays Boafoɔ by mobile money and enters the reference > admin confirms in **Admin portal > Payments**.
- Set the commission %, the grace days and your MoMo payment instructions in Admin portal > Payments.
- Commission is worked out on the higher of the customer's and the handyman's amounts. If they differ it is flagged for you.
- Handymen with overdue commission are hidden from customers and can't receive new bookings until it is paid.
- Online payment (card or mobile money through a gateway, with payout to the handyman) is not built yet. The "Online" button is disabled and labelled Coming Soon.
- Phone numbers are hidden from customers and handymen (and blocked in chat and requests). Admins see both parties' numbers on the booking page and can copy a ready message for the handyman.

## 5. First admin
Sign up in the app, then run in the SQL Editor:
```sql
update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'you@example.com');
```

## 6. Install on a phone
Open the Vercel URL in Chrome (Android) > menu > **Install app**, or Safari (iPhone) > Share > **Add to Home Screen**.

## Local development
```bash
cp .env.example .env.local   # fill in values
npm install && npm run dev
```
(Location search needs HTTPS or localhost.)

## 4f. Provider dashboard, complaints and detailed pricing
- Run patches 11, 12 and 13 after patch 10. Patch 11 adds provider availability and customer complaints with database-side restrictions: providers can respond but cannot edit the original complaint; admins can manage resolution.
- Patch 12 adds a starter catalogue of specific plumbing, electrical, carpentry, AC and other services, with a separate minimum/maximum price range per provider service. Existing category-level prices remain for compatibility with older discovery screens.
- Provider dashboard job counts, ratings and earnings are read from Supabase records; they are not sample figures. Availability is stored in the provider profile.
- Patch 13 adds provider experience, location details, service radius, emergency-job preference and weekly availability.
- Sound and appearance preferences are stored locally on each device; push notifications are managed through the existing PushToggle. The language selector currently offers English only.
- The service worker caches public static assets only and shows an offline notice; private account pages and API responses are deliberately not cached.

## Known gaps
- This update expands the provider profile and adds the dashboard/complaints/pricing workflows, but it does not yet convert every stage into one guided nine-step registration wizard. Handyman ID verification remains a separate required step.
- Saved customer payment methods and a complete in-app payout onboarding flow are not included; do not enter bank or mobile-money secrets into free-text profile fields.
- Admin user list shows names and phones, not emails (emails live in Supabase Authentication).
- Terms and Privacy pages are templates: fill the [BRACKETS] and get legal review.

See `LAUNCH_CHECKLIST.md` for the pre-launch test script, backups, domain and compliance steps.
- Offline mode is limited to a connection notice and public static assets; booking and account workflows still require internet.
- No SMS for new chat messages or offers yet (only for new bookings).


## 4g. Provider payout destination details
- Run `supabase/patch_14_provider_payout_methods.sql` after patch 13.
- Handymen can add, edit and remove Mobile Money or bank payout destinations under Profile. The table is protected by row-level security: providers can access only their own records; administrators can read records for support.
- This stores payout destination details only. It does **not** send money or enable online payments. Connect a regulated payment provider and implement verified payout workflows before enabling actual transfers. Never collect PINs, passwords, CVVs or OTPs.


## 4h. Handyman work portfolio
- Run `supabase/patch_15_provider_portfolio.sql` after patch 14.
- Handymen can add up to 8 compressed work photos under Profile. These images are public portfolio examples; do not upload identity documents, private information or images without permission.
- Handymen whose identity check is pending or incomplete can now access Profile and Settings to prepare their services and portfolio. They remain unavailable to customer discovery until KYC approval.

### Guided handyman registration

Handymen can open **Profile → Open 9-step setup** (or visit `/provider-setup`) to work through personal details, trades, individual services and price ranges, work location, experience, weekly availability, portfolio photos, payout destination and a final review. Profile and service details are saved when the provider selects **Save handyman profile** on the final step. Portfolio photos and payout destination records are saved by their respective forms as they are added. Ghana Card identity verification remains a separate required review; the wizard does not approve identity or publish a listing by itself.

### Customer booking and cash-payment tracking
The Bookings page displays the current booking stage and, where a cash payment has been declared, the customer's reported amount and the handyman's reported receipt. A mismatch is labelled **Payment disputed** in the list and **Payment under review** on the booking detail page; do not treat a mismatched transaction as settled until an admin reviews it. Mobile Money/card payments remain disabled (Coming Soon).

### Customer dashboard and cash-payment dispute resolution

Customers now have a dedicated dashboard view with active bookings, completed jobs, cash-payment history, complaints and reviews. Cash payments remain the only active payment method; online payments are displayed as Coming Soon.

Migration `patch_16_cash_payment_dispute_resolution.sql` adds an auditable admin action for disputed cash payments. An admin can accept either the customer's declared amount or the handyman's received amount; the original two reported amounts remain stored for audit purposes.


## 4g. Manual payout requests
Run `supabase/patch_17_payout_requests.sql` after patch 14 (and after patch 16 when following the complete migration sequence). Handymen can submit a request against a saved payout destination; admins review requests in Admin → Payouts and record the transaction reference after an actual transfer. This is a manual workflow only: Boafoɔ does not hold or automatically transfer cash that customers paid directly to handymen. Do not approve requests unless the platform genuinely holds the funds and owes them to the requester.


## 4i. Admin operations and activity centre
The Admin portal now includes an **Activity** tab that combines recent bookings, complaints, payout requests and Ghana Card review submissions, with filters by activity type. The Overview tab includes operational counters for pending bookings, completed jobs, complaints, cash disputes, ID reviews and payout requests, plus a financial snapshot of confirmed cash job value and commission marked received. The financial snapshot is limited to the latest 2,000 confirmed receipts.

The Users tab supports searching by name or phone, filtering by role, and suspending/restoring non-admin accounts. ID checks, Payments, Payouts, Complaints, Categories and Bookings remain separate operational work areas. Activity feed rows are a recent-activity view, not a permanent audit log; retain proper database backups and consider an append-only audit log before production scale. Admin access must be restricted to trusted staff, and all admin operations should be tested against the Supabase RLS policies before launch.


## 4h. Admin security, audit trail and recovery
- Run `supabase/patch_18_admin_security_audit.sql` after patch 17. Admin → **Audit log** shows the actor, action, affected table/record, changed field names and timestamp for admin inserts, updates and deletes on profiles, bookings, complaints, payout requests, KYC submissions, categories and app settings. It deliberately does not copy old/new field values, identity documents, phone numbers or payment details into the audit log.
- Authenticated app users, including admins, cannot change account roles through profile updates. Promote/demote an admin only through a trusted Supabase SQL Editor session after verifying the target account. Never expose the service-role key in browser code or commit it to source control.
- Payout request updates are restricted: provider, destination, amount and original request note cannot be changed after submission. Valid transitions are pending → processing/paid/rejected and processing → paid/rejected. A transaction reference is mandatory before a request can be marked paid.
- The audit log is append-only to app users, not tamper-proof against the Supabase project owner/database owner. Keep Supabase project access limited to named operators, enable MFA for all project owners, and review project members regularly.
- **Backups:** in Supabase Dashboard → Database → Backups, verify the actual backup/PITR entitlement and retention for your plan. Before every SQL migration or release, create a manual database dump using the Supabase CLI (`supabase db dump --db-url "$DATABASE_URL" -f boafoo-prechange-YYYYMMDD.sql`) and store it encrypted outside the project. Do not put dumps in GitHub, public storage or this app. Back up Storage objects separately (especially private KYC files); a database dump alone does not back up uploaded files.
- **Recovery drill:** restore a recent dump into a separate staging Supabase project, apply any required storage-object restore, configure staging-only secrets, and test sign-in, booking, KYC access, cash confirmation, commission, payout and admin audit workflows. Record the restore date and elapsed recovery time. Never test restore over production.
- Retain backups only for a documented period approved for your legal/privacy obligations. Restrict access to KYC images and remove them when the stated retention period expires.
