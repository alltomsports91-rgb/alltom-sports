# FanZone — Sport & Fan Engagement Mobile Web App

A mobile-first social & fan-engagement web app built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Supabase** (Auth, Postgres, Realtime, Storage), and **Zustand**.

## 4 Roles & Permissions

- **Fan** (`fan`): Post, reels, like, comment, follow, chat, buy merch, rate matches, vote Player of the Match, and scan QR codes for points.
- **Player** (`player`): All fan features plus answer **Playing / Not playing** availability for upcoming team matches and showcase position & shirt number on their profile.
- **Coach** (`coach`): Manage team trainings, lineups, match stats, events, player stats, Player of the Match, match summaries, create official team chat rooms, post announcements, view squad availability, and nudge non-responders.
- **Organizer** (`organizer`): Create/edit/delete match fixtures, generate event QR codes, manage Store products, view all club orders, post announcements, moderate chats/posts, and view availability for both teams.

Single source of truth for permissions: [`lib/permissions.ts`](lib/permissions.ts).

## Features

- **Wall & Reels (`/wall`, `/create`)**: Instagram-style posts feed with pinned Official announcements, optimistic likes, comments sheet, realtime posts, and a vertical scroll-snap Reels video player.
- **Event QR & Wallet (`/scan`, `/admin/qr`, Wallet Sheet)**: Organizers generate scannable QR codes with PNG export; fans & players scan with camera or manual token entry to earn points atomically.
- **Store & Mock Checkout (`/store`, `/store/manage`, `/store/cart`, `/store/checkout`, `/store/orders`)**: Category filters, product detail sheet, organizer catalog management, Zustand cart, coupon + points discounts (`100 pts = Rs 10 off`, capped at 20% of subtotal), mock card payment, and order history.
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
- Optional: `CRON_SECRET` (if calling `/api/cron/availability-reminders` via scheduled cron)

## Database & Seed Setup

1. Open your Supabase project's **SQL Editor** and run [`supabase/schema.sql`](supabase/schema.sql) (if setting up fresh).
2. Run [`supabase/migrations/roles_availability.sql`](supabase/migrations/roles_availability.sql) and [`supabase/migrations/chat_system.sql`](supabase/migrations/chat_system.sql) in order in the **SQL Editor** (both are idempotent; adds Match Stats, 4-role permissions, `match_availability`, and the 7-room chat system).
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
- **Demo Organizer**: `organizer@demo.com` / `demo1234` *(Fixtures, QR & Store)*
- **Active Demo QR Token**: `FANZONE50` *(+50 points)*

## Hackathon Demo Flow

1. Tap **Demo Player** on `/login`, open **Schedule**, and answer **Not playing** (with reason `Injury`) or **Playing** on the next Apex Strikers match.
2. In a second session, tap **Demo Coach** — see the notification bell alert, tap the `"playing · out · no reply"` summary pill to open the **Availability** sheet, and **Nudge** a no-reply player.
3. Tap **Demo Organizer** — create/edit a match fixture on **Schedule**, generate a 50-point QR on `/admin/qr`, and manage products or inspect **All Club Orders** in **Store**.
4. Tap **Demo Fan** — scan `FANZONE50` on `/scan`, open a completed match on **Schedule** to view **Summary | Timeline | Stats | Players | Fans**, rate & vote POTM for bonus points, and redeem a Store item with points.
