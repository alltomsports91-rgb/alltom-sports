# FanZone — Sport & Fan Engagement Mobile Web App

A mobile-first social & fan-engagement web app built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Supabase** (Auth, Postgres, Realtime, Storage), and **Zustand**.

## 4 Roles & Permissions

- **Fan** (`fan`): Post, reels, like, comment, follow, chat, buy merch, rate matches, vote Player of the Match, and scan QR codes for points.
- **Player** (`player`): All fan features plus answer **Playing / Not playing** availability for upcoming team matches and showcase position & shirt number on their profile.
- **Coach** (`coach`): Manage team trainings, lineups, match stats, events, player stats, Player of the Match, match summaries, create official team chat rooms, post announcements, view squad availability, and nudge non-responders.
- **Organizer** (`organizer`): Create/edit/delete match fixtures, generate event QR codes, manage Products, view all club orders, review/approve community Ads, post announcements, moderate chats/posts, and view availability for both teams.

Single source of truth for permissions: [`lib/permissions.ts`](lib/permissions.ts).

## Features

- **Teams & Multi-Sport Rosters (`/teams`, `/teams/[id]`)**: Bottom-bar Teams tab showing role-aware team cards (`Player`, `Coach`, `Organizer`, or `"Teams I follow"` for Fans), dynamic sport filter chips (`Football`, `Cricket`, `Badminton`, configured in [`lib/sports.ts`](lib/sports.ts)), full roster view sorted by coaches/staff → captain/vice-captain → jersey number, registered profile links + guest player sheets, and coach/organizer team & member creation with duplicate jersey and captain validation.
- **Wall & Reels (`/wall`, `/create`)**: Instagram-style posts feed with header search (`Players & Teams`), server-side interleaved **Community Ads & Bookable Offers** (1 ad after every 5 organic posts with impression/click tracking), bookmarking/saved posts (`Profile → Saved`), optimistic likes, comments sheet, realtime posts, floating `+` Create button, and vertical scroll-snap Reels video player.
- **Ads, Bookable Offers & QR Tickets (`/ads/new`, `/ads/mine`, `/ads/[id]`, `/ads/[id]/insights`, `/admin/ads`, `/tickets`)**: Any user can submit multi-step bookable offers (time slots, seat limits, free or ₹ wallet-paid tickets, cancellation policies) or info ads; organizers approve/feature/reject in `/admin/ads`; fans book slots atomically and receive QR tickets (`FZT-...`) stored in `/tickets` (with offline cache + `.ics` calendar export); posters track insights, check in guests live via QR scanner (`/ads/[id]/insights` or `/scan`), and track test-mode `earnings_balance`.
- **Event QR & Two-Balance Wallet (`/scan`, `/admin/qr`, `/wallet`, Wallet Sheet)**: Unified QR scanner handles Profile QRs, Bookable Offer Ticket check-ins, and Event Points QRs. Separate **Points** (⚡ tier badge, coupons, 20% product discount) and **Money (₹)** (Razorpay **TEST MODE** top-ups ₹10–₹5,000, max wallet ₹10,000, product & ticket spending, cancellations/refunds). No cash withdrawal or conversion between points and money.
- **Tickets & Products (`/store`, `/store/manage`, `/store/cart`, `/store/checkout`, `/store/orders`)**: Segmented control (`Tickets & Offers | Products`), offer filters (`All`, `Free`, `Paid`, `Today`, `This weekend`, categories & sports), product category filters, organizer product management, Zustand cart, coupon + points discounts on products (`100 pts = ₹10 off`, capped at 20% of subtotal), atomic wallet balance payment (with shortfall top-up flow), and organizer order refunds.
- **Profiles, Follows & Notifications (`/profile`, `/profile/[id]`, `/notifications`)**: Role badges (blue Fan, green Player, red Coach, purple Organizer), player position & shirt #, follow/unfollow, and realtime notifications.
- **Schedule, Availability & Match Stats (`/schedule`, `/schedule/[matchId]`)**: Matches & Training tabs, **Playing / Not playing** availability with reasons + live coach/organizer summary sheets + Nudge alerts + `/api/cron/availability-reminders`, and full 5-tab completed Match Stats & Summary (`Summary | Timeline | Stats | Players | Fans`).
- **Chats (`/chats`, `/chats/[roomId]`)**: 7-room role-based chat system (`official`, `team`, `team_announce`, `dm`, `match`, `clan`, `coaches_desk`) with single-source permission matrix ([`lib/chatPermissions.ts`](lib/chatPermissions.ts)), live Realtime messaging, unread tracking (`room_reads`), emoji reactions, quote replies, image sharing, soft delete, pins, user mutes, reports, 5s match slow mode, and profanity filtering.

## Environment Variables

Copy `.env.local.example` to `.env.local` and fill in your Supabase project credentials:

```bash
cp .env.local.example .env.local
```

Required variables:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server-only, never exposed to the client)
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `NEXT_PUBLIC_RAZORPAY_KEY_ID` (Razorpay TEST-MODE keys)
- Optional: `NEXT_PUBLIC_ALLOW_MOCK_CHECKOUT=true` (enables fallback mock checkout ONLY when Razorpay keys are absent)
- Optional: `ADS_PAY_AT_VENUE=false` (set to `true` to treat paid offer bookings as `register now, pay at venue` instead of wallet debit)
- Optional: `CRON_SECRET` (if calling `/api/cron/availability-reminders`, `/api/cron/ads-expire`, or `/api/cron/ticket-reminders` via scheduled cron)

### How to get Razorpay TEST keys and set up the webhook (use a tunnel such as ngrok for local testing)

1. Sign up or log in to **https://dashboard.razorpay.com** and switch the top toggle to **Test Mode**.
2. Go to **Account & Settings → API Keys → Generate Test Key** and copy `Key Id` (`rzp_test_...`) and `Key Secret` into `.env.local`:
   - `NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_test_...`
   - `RAZORPAY_KEY_ID=rzp_test_...`
   - `RAZORPAY_KEY_SECRET=...`
3. Start your local server (`npm run dev`) and expose port `3000` with ngrok:
   ```bash
   ngrok http 3000
   ```
4. In Razorpay Dashboard (**Test Mode → Webhooks → Add New Webhook**):
   - **Webhook URL:** `https://<your-ngrok-domain>/api/razorpay/webhook`
   - **Secret:** choose any string and put it in `RAZORPAY_WEBHOOK_SECRET` in `.env.local`
   - **Active Events:** check `payment.captured` and `payment.failed`
5. Restart `npm run dev` so Next.js picks up the updated `.env.local` values. Use Razorpay test card `4111 1111 1111 1111` (any future expiry + any CVV) or Test UPI (`success@razorpay`).

> **Note:** Production would require a licensed prepaid-wallet partner and business KYC; the stored-balance design here is for demonstration.

## Database & Seed Setup

1. Open your Supabase project's **SQL Editor** and run [`supabase/schema.sql`](supabase/schema.sql) (if setting up fresh).
2. Run [`supabase/migrations/match_stats.sql`](supabase/migrations/match_stats.sql), [`supabase/migrations/roles_availability.sql`](supabase/migrations/roles_availability.sql), [`supabase/migrations/chat_system.sql`](supabase/migrations/chat_system.sql), [`supabase/migrations/friend_dm.sql`](supabase/migrations/friend_dm.sql), [`supabase/migrations/money_wallet.sql`](supabase/migrations/money_wallet.sql), [`supabase/migrations/saved_posts.sql`](supabase/migrations/saved_posts.sql), [`supabase/migrations/teams_tab.sql`](supabase/migrations/teams_tab.sql), and [`supabase/migrations/ads_tickets.sql`](supabase/migrations/ads_tickets.sql) in order in the **SQL Editor** (all are idempotent).
3. Seed the demo users, squad players, match stats, and availability data:
   ```bash
   npm install
   npm run seed
   ```

## Running Locally

```bash
npm run dev
```

Open `http://localhost:3000` (best viewed in mobile viewport ~390px or desktop centered frame).

## Demo Credentials (password: `demo1234`)

- **Demo Fan**: `fan@demo.com` / `demo1234` *(150 starter points)*
- **Demo Player**: `player@demo.com` / `demo1234` *(Apex Strikers #8 MID)*
- **Demo Coach**: `coach@demo.com` / `demo1234` *(Apex Strikers Coach)*
- **Demo Organizer**: `organizer@demo.com` / `demo1234` *(Fixtures, QR, Products & Ad Moderation)*
- **Active Demo QR Token**: `FANZONE50` *(+50 points)*
- **Seeded Test Ticket Codes (`fan@demo.com`)**:
  - `FZT-DEMOVALID0001` *(Valid upcoming Sunday Open Gym ticket)*
  - `FZT-DEMOUSED00002` *(Already checked-in past ticket)*

## Hackathon Demo Flow

1. Tap **Demo Fan** on `/login`, open **Tickets & Products → Tickets & Offers**, book a free or ₹-paid offer slot (top up wallet in test mode if short), and inspect the QR ticket in **My Tickets** (`/tickets`).
2. Tap **Demo Fan**, open **Post an ad** (`/ads/new`) from the header menu, submit an offer or info ad; switch to **Demo Organizer** (`Review ads` `/admin/ads`) to **Approve** or **Approve & feature** it, then watch it interleave in **Home** (`/wall`).
3. Tap **Demo Coach** (or the ad poster), open **My ads → Insights & Check-in** (`/ads/[id]/insights`) or `/scan` and verify `FZT-DEMOVALID0001` live (first scan succeeds; scanning again rejects as already used).
4. Tap **Demo Player**, open **Schedule**, and answer **Playing** or **Not playing**; check **Demo Coach** notifications & **Availability** sheet, plus completed match **Summary | Timeline | Stats | Players | Fans**.
