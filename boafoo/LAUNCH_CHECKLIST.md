# Boafoɔ launch checklist

## 1. Two-phone test (do this before anyone else uses it)
Use two real phones (or one phone + one laptop) and two different emails. Use the live Vercel URL, not localhost.

| # | Step | Expected |
|---|------|----------|
| 1 | Phone A: sign up as **Handyman** (real phone number), accept terms | Lands on dashboard |
| 2 | A: Profile → Send code → enter SMS code | "Phone number verified" |
| 3 | A: Add profile photo, work location, experience, weekly availability, and two trades with individual service price ranges | All details save and remain after refresh |
| 3a | A: Add Mobile Money or bank payout destination | Details save; UI masks all but the last four digits |
| 3b | A: Upload 2 portfolio work photos | Photos appear on the public provider profile; owner can remove them |
| 3c | A: Submit Ghana Card and selfie verification | Status shows pending until an admin reviews it |
| 4 | Phone B: sign up as **Customer**, verify phone | Verified |
| 5 | B: Find a handyman → allow location → search | A appears, with fees and distance (be within 5km, or move A's location) |
| 6 | B: Request A with a job description | Booking opens; **A receives an SMS** |
| 7 | A: Open the request → Accept job | B's screen updates to "accepted" without refresh |
| 8 | A and B: send chat messages | Appear instantly on both |
| 9 | B: price radar → offer a lower price | A sees the offer pulse on the line |
| 10 | A: counter-offer; B: accept | "Price agreed" shows on both |
| 11 | A: Start job → Mark completed | Status updates on both |
| 12 | Admin (you): Admin portal → Users → Verify A; Suspend then Restore B | Badge shows; suspended user sees "Account suspended" |
| 13 | Try cheating: as B, edit the booking id of another booking in the URL | Booking not found / empty |
| 14 | Install on both phones (Add to Home Screen) | Opens full-screen with your logo |
| 15 | Provider: switch Online/Offline | Availability saves and is reflected after refresh |
| 16 | Customer: report a completed-job complaint | Complaint appears in customer and provider accounts |
| 17 | Provider: submit a complaint response | Original complaint remains unchanged; response is visible |
| 18 | Provider: add individual services with minimum/maximum prices | Each service and price range is saved separately |

Also test: wrong password, wrong OTP code (5 tries then blocked), 4th OTP request within 10 minutes (blocked), dark mode, slow network.

## 2. Backups
- Supabase dashboard → **Database → Backups**: check what your plan includes. Free-plan projects should not be relied on for backups; paid plans include daily backups (check current retention).
- Until you're on a plan with backups, take a manual export weekly: Supabase CLI `supabase db dump -f backup.sql` (needs the CLI and your database connection string), and store it outside Supabase.
- Keep the code safe in GitHub (private repo) and your `.env` values in a password manager.
- Rotate the `service_role` key if it was ever shared or pasted anywhere.

## 3. Custom domain
1. Buy a domain (e.g. `.com` or `.com.gh` through a registrar you trust).
2. Vercel → Project → **Settings → Domains** → add it; Vercel shows the DNS records to add at your registrar.
3. Supabase → **Authentication → URL Configuration**: change **Site URL** to the new domain and add it under Redirect URLs.
4. Test login again on the new domain.

## 4. Legal and compliance
- Fill every [BRACKET] in `app/terms/page.js` and `app/privacy/page.js`, then have a Ghanaian lawyer review them.
- Ghana's Data Protection Act, 2012 (Act 843) requires organisations that process personal data to register with the Data Protection Commission. Confirm the current registration process with the Commission or your lawyer.
- You store phone numbers and locations: only collect what you need, and answer deletion requests.

## 5. Before opening to the public
- Turn **Confirm email** back on in Supabase Auth, and set up a real email sender (Supabase's built-in email has low limits).
- Register your SMS **sender ID** and top up SMS credit; watch the balance, since OTP and alerts stop when it runs out.
- Confirm Supabase usage limits for your plan fit your expected users.
- Add error monitoring (e.g. Vercel's built-in logs, or Sentry) so you see failures.

## 7. New provider profile migrations
Run these migrations in Supabase SQL Editor, in this order, after patches 11–13:
1. `supabase/patch_14_provider_payout_methods.sql`
2. `supabase/patch_15_provider_portfolio.sql`
3. `supabase/patch_16_cash_payment_dispute_resolution.sql`

Payout destination data is private under row-level security. Portfolio images are intentionally public profile content. Neither migration activates online payments or automatic transfers.
- [ ] Test the nine-step handyman setup on a new handyman account and an existing account; verify step navigation, category selection, individual price ranges, location, availability and final save.
- [ ] Verify portfolio uploads and payout destinations save independently while navigating the wizard; confirm KYC remains a separate admin-reviewed process.

### Customer dashboard / cash dispute checks

- [ ] Sign in as a customer and confirm the dashboard shows active/completed booking counts.
- [ ] Confirm cash payment history shows declared and received amounts.
- [ ] Confirm a disputed cash payment is clearly labelled under review.
- [ ] As admin, run migration 16 and resolve a disputed payment using `accept_customer` or `accept_provider`.
- [ ] Confirm the original customer and handyman amounts remain visible after resolution.
- [ ] Confirm online payment remains disabled and labelled Coming Soon.

## Admin control centre checks
- [ ] Sign in with an account whose `profiles.role` is `admin`; confirm non-admin accounts cannot access `/admin`.
- [ ] Confirm the overview shows customer, handyman, booking, open complaint, and cash dispute counts.
- [ ] Open the Complaints tab; test each status filter and confirm complaint and provider response are visible.
- [ ] Test investigate, resolve, close, and reopen actions; confirm status persists after refresh.
- [ ] Confirm ordinary customers and handymen cannot update complaint status directly (RLS and trigger enforcement).


## Commission report checks
- [ ] Set commission percentage and grace period in Admin > Payments.
- [ ] Verify a customer-confirmed and handyman-confirmed cash payment creates the expected commission amount.
- [ ] Confirm a commission appears as outstanding until the admin marks the handyman's submitted reference as received.
- [ ] Confirm waived commission is excluded from earned and outstanding totals.
- [ ] Compare daily, weekly and monthly reports with a sample of confirmed booking records.
- [ ] Reconcile reported commission collected with actual Mobile Money/bank receipts.
- [ ] If more than 2,000 confirmed receipts exist, use a database-side aggregate before treating the report as a complete financial statement.


## Handyman financial dashboard checks
- [ ] As a handyman, confirm that only cash receipts with `provider_received_at` appear as confirmed earnings.
- [ ] Confirm that a cash payment under dispute is excluded until an admin resolves it.
- [ ] Confirm that commission in `due` or `submitted` state is outstanding; a submitted reference must not count as paid.
- [ ] Confirm that commission in `paid` state counts as paid only after admin confirmation, and `waived` is shown separately.
- [ ] Compare the 7/30/90-day and all-time totals against booking records, including month boundaries.
- [ ] Open a recent history item and verify it links to the correct booking and displays the submitted commission reference, if present.
- [ ] Remember that this dashboard is based on app-recorded cash confirmations, not a bank/MoMo statement; it reads up to 1,000 latest booking records per handyman.


## Manual payout request checks (migration 17)
- [ ] Run `supabase/patch_17_payout_requests.sql` after patch 14.
- [ ] Run `supabase/patch_18_admin_security_audit.sql` after patch 17.
- [ ] Confirm non-admins cannot read the admin audit log; confirm admins can read it.
- [ ] Confirm app admins cannot change user roles through the web UI or direct authenticated profile updates.
- [ ] Test payout immutability, allowed status transitions and mandatory payment reference before marking paid.
- [ ] Confirm admin actions on profiles, bookings, complaints, payout requests, KYC, categories and app settings appear in the audit log without copying sensitive values.
- [ ] Enable MFA for Supabase/Vercel/GitHub administrators and remove unnecessary project members.
- [ ] Create an encrypted pre-release database dump and separately back up required Storage objects.
- [ ] Restore a backup into a separate staging project and complete the documented recovery drill.
- [ ] As a handyman, confirm you can create a request only using one of your saved payout destinations.
- [ ] Confirm another handyman cannot read your requests or create a request using your payout destination.
- [ ] Confirm handymen cannot change request status, admin notes, or payment references.
- [ ] As admin, confirm requests appear under Admin → Payouts with masked destination details.
- [ ] Confirm the admin cannot mark a request paid without entering a transaction reference.
- [ ] Mark a test request processing, then paid; verify status and reference persist.
- [ ] Confirm rejected requests retain the admin note for audit.
- [ ] Never treat customer cash paid directly to a handyman as platform-held funds eligible for payout.


### Admin operations centre checks
- [ ] Confirm the Overview tab loads customer, handyman, booking, complaint, dispute, KYC and payout counters.
- [ ] Reconcile the financial snapshot against confirmed cash receipts and commission records; remember it is capped at the latest 2,000 receipts.
- [ ] Open Activity and test All, Bookings, Complaints, Payout requests and ID checks filters.
- [ ] Confirm recent activity links open the correct booking and that missing optional data does not break the feed.
- [ ] In Users, search by name and phone, filter by role, suspend a test account and restore it. Confirm suspended users are blocked by the app's existing access checks.
- [ ] Verify a non-admin cannot access `/admin` or invoke admin-only database functions.
- [ ] Confirm activity feed is treated as a recent operational view, not an immutable audit log.
- [ ] Establish a backup and staff-access review process before production launch.
