# Boafoɔ update notes — 30 November 2026

This update is based on the supplied Next.js/Supabase project. Existing booking, chat, identity-check, discovery, review, payment/commission and admin features have been retained.

## Added
- Cash payment confirmation is explicitly shown as a two-party process: the customer records the amount paid, then the handyman independently records the amount received. Both confirmation timestamps are visible on the booking.
- Admin Payments view now includes the latest 50 customer-declared cash payments, both parties’ confirmation times, and any amount mismatches for follow-up.
- Online payment remains disabled and labelled “Online (soon)”; only cash is accepted by the payment RPC.
- Provider dashboard with persisted online/offline availability and database-backed completed-job, rating and recorded-earnings summaries.
- Provider menu links to Profile, Settings, Complaints and Log out.
- Customer complaint submission on a completed booking.
- Complaint list for customers, providers and admins. Providers can submit a response; database trigger blocks them from changing the customer's original complaint or status. Admins can change resolution status.
- Detailed provider service catalogue with separate minimum/maximum price ranges per specific task, while retaining legacy category-level fees for existing discovery features.
- Provider profile fields for years of experience, town/community, service radius, emergency-job preference and weekly availability.
- Settings page for push notification management, sound preference and appearance preference.
- Service worker caches public static assets only and shows an offline notice; authenticated pages and API data are deliberately not cached.

## Database migration order
Run the existing schema and patches 02–10 first if they have not already been applied. Then run these three new SQL files, in order:
1. `supabase/patch_11_dashboard_complaints.sql`
2. `supabase/patch_12_individual_service_pricing.sql`
3. `supabase/patch_13_provider_work_profile.sql`

Do not rerun migrations that have already been applied unless you have reviewed their contents and confirmed they are safe to rerun. Take a database backup before production changes.

## Important limitations before public launch
- The provider setup wizard guides the nine profile/setup stages; Ghana Card identity verification remains a separate review workflow.
- Customer saved payment methods and automatic provider payouts are not implemented. The cash workflow records confirmations; it does not transfer funds. Do not collect card details, bank passwords, PINs or MoMo PINs in profile text fields.
- The settings language selector currently supports English only. Sound preference is saved locally; push notification permission is managed by the existing notification control.
- Offline support is intentionally limited to public static assets and an offline notice. Booking, chat, profile and payment operations require a connection.
- A production Next.js build could not be run in this environment because npm registry DNS/network access was unavailable. JavaScript/JSX syntax was checked with the installed TypeScript parser, but this is not a substitute for `npm install` and `npm run build` on your deployment machine.

## Deploy
1. Back up Supabase.
2. Apply migrations in order.
3. Upload the updated source to the existing private GitHub repository (or replace the project files in your current deployment repository).
4. Confirm Vercel environment variables remain set; do not place the Supabase service-role key in any `NEXT_PUBLIC_` variable.
5. Deploy and run the expanded two-phone tests in `LAUNCH_CHECKLIST.md`.

## 30 November 2026 — customer booking/payment visibility
- Booking cards now show cash-payment progress and both declared/received amounts where available.
- A completed cash transaction with different customer and handyman amounts is labelled **Payment under review**, not presented as settled.
- Customers and handymen can use the booking list as a quick view of pending cash confirmation and disputes.
- Online payments remain unavailable; cash is the only supported payment method.

## Admin control centre update — 30 November 2026
- Added an administrator Complaints tab with status filters (open, under review, resolved, closed, all).
- Admins can review the original complaint and handyman response, then investigate, resolve, close, or reopen a complaint.
- Admin overview now includes open complaint and cash-payment dispute counts.
- Existing admin-only role gate and Supabase row-level security remain the access controls; apply the existing complaint migration (patch_11) before using this tab.
