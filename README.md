# FanZone — Sport & Fan Engagement Mobile Web App

A mobile-first social & fan-engagement web app built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Supabase** (Auth, Postgres, Realtime, Storage), and **Zustand**.

## Features

- **Wall & Reels (`/wall`, `/create`)**: Instagram-style posts feed with pinned Official admin announcements, optimistic likes, comments bottom sheet, realtime posts, and a vertical scroll-snap Reels video player with tap-to-unmute.
- **Event QR & Wallet (`/scan`, `/admin/qr`, Wallet Sheet)**: Admins generate scannable QR codes with PNG export; fans scan with camera (`html5-qrcode`) or manual token entry to earn points atomically. Wallet tracks Bronze/Silver/Gold tier, points ledger, and redeemable store coupons.
- **Store & Mock Checkout (`/store`, `/store/cart`, `/store/checkout`, `/store/orders`)**: Category filters, product detail sheet with sizes, Zustand-persisted cart, coupon + points discounts (`100 pts = Rs 10 off`, capped at 20% of subtotal), mock card payment, atomic order placement, and order history.
- **Profiles, Follows & Notifications (`/profile`, `/profile/[id]`, `/notifications`)**: Member profiles, tier badges, follow/unfollow, post/reel grids, avatar upload, and realtime notification bell.
- **Schedule & Stats (`/schedule`, `/schedule/[matchId]`)**: Matches & Training tabs, filters, reminders, match scoreboards, team stat bars, player stat tables, top performer highlight, Share to Wall, and admin event/result forms.
- **Chats (`/chats`, `/chats/[roomId]`)**: Official Team rooms & Fan Clans, room discovery, live Realtime messaging, image attachments, pinned messages, and admin moderation.

## Environment Variables

Copy `.env.local.example` to `.env.local` and fill in your Supabase project credentials:

```bash
cp .env.local.example .env.local
```

Required variables:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server-only, never exposed to the client)

## Database & Seed Setup

1. Open your Supabase project's **SQL Editor** and run [`supabase/schema.sql`](supabase/schema.sql).
   - Creates all 22 tables, indexes, RLS policies, notification triggers, atomic RPCs (`redeem_qr_code`, `redeem_coupon`, `create_order_atomic`, `reward_post_points`), Realtime publication entries, and public Storage buckets (`posts`, `avatars`, `products`).
2. Seed the demo users & rich sample data:
   ```bash
   npm install
   npm run seed
   ```
   *(Optionally, you can also run [`supabase/seed.sql`](supabase/seed.sql) directly in the SQL Editor for teams, matches, trainings, coupons, and products.)*

## Running Locally

```bash
npm run dev
```

Open `http://localhost:3000` (best viewed in mobile viewport ~390px or desktop centered frame).

## Demo Credentials

- **Demo Fan**: `fan@demo.com` / `demo1234` *(150 starter points)*
- **Demo Coach (Admin)**: `coach@demo.com` / `demo1234`
- **Active Demo QR Token**: `FANZONE50` *(+50 points)*

## Hackathon Demo Flow

1. Login as **Demo Coach** (`Login as demo coach`), post an announcement on `/create`, and generate a 50-point QR code on `/admin/qr`.
2. In a second browser/incognito session, login as **Demo Fan** (`Login as demo fan`) and confirm the announcement appears live on `/wall`.
3. Open `/scan`, scan or manually enter the QR token (`FANZONE50` or the newly generated token) to earn `+50 points`; scanning again reports `"already scanned"`.
4. Open `/store`, add a jersey to the cart, proceed to `/store/checkout`, toggle **Use points**, complete the mock payment, and verify the order confirmation & updated wallet balance.
5. Open `/schedule`, tap a completed match to view score, summary, team stats, and player stats.
6. Open `/chats`, enter a team room, send a message, and see it live in the second session.
7. Create a post/reel in `/create`, follow another member from `/wall`, and see profile counts update.
