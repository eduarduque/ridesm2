# RideSM

Community carpool board for Texas State University students. Find or offer rides on the San Marcos ↔ Austin corridor — and beyond.

**[Live app](https://ridesm2.vercel.app)** (anyone can browse; sign in to post or request a seat)

---

## Features

- **Live feed**: ride posts appear and update without a refresh (Supabase Realtime)
- **Offers, requests and "right now" posts**, with filters for route, day, luggage and daily commutes
- **Seat requests**: ask for seats, and the driver accepts or declines. The app keeps the seat count and won't overbook
- **In-app chat** opens when you request a seat; signed-in riders can also text or call the poster
- **Email sign-in** with a magic link, no password
- **Installable** on iOS and Android (PWA), with an offline page

---

## Stack

| Layer | Tech |
|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS v4 |
| Backend | Supabase (Postgres, Auth, Realtime) |
| Tests | Vitest, PGlite |
| Hosting | Vercel |

---

## Engineering notes

- **The database enforces the rules.** The browser talks to Postgres directly, so hiding a button protects nothing. Row-level policies and column grants in [`supabase/`](supabase) decide who can read a phone number, accept a request, or message someone.
- **Those rules are tested.** [`tests/access.test.ts`](tests/access.test.ts) loads the real SQL into an in-process Postgres and acts as a visitor, a rider, the driver and a stranger. For example, a rider can't accept their own request, and a message can be marked as read but not rewritten.
- **"Today" means today in Texas.** Servers run on UTC, where the date changes at 6 or 7 PM Texas time. That bug put evening rides on the wrong day, so dates now use the America/Chicago zone, with tests for clock changes and New Year.
- **The service worker never stores pages.** They can contain messages and phone numbers, so only public build files are cached.

---

## Getting Started

### 1. Clone and install

```bash
git clone https://github.com/eduarduque/ridesm2.git
cd ridesm2
npm install
```

### 2. Create a Supabase project

1. Go to [supabase.com](https://supabase.com) → **New project**
2. Open **SQL Editor** and run [`supabase/schema.sql`](supabase/schema.sql), then [`supabase/hardening.sql`](supabase/hardening.sql)
3. In **Authentication → URL Configuration**, add `http://localhost:3000/auth/callback` as a redirect URL
4. Copy your **Project URL** and **publishable key** from **Project Settings → API**

### 3. Add environment variables

Create `.env.local` in the project root:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

### 4. Run locally

```bash
npm run dev        # http://localhost:3000
npm test           # date, seat and database access tests (no Supabase needed)
npm run lint && npm run typecheck
```

---

## Deploy to Vercel

1. Push this repo to GitHub
2. Go to [vercel.com](https://vercel.com) → **Import** → select the repo
3. Add the two env vars (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`)
4. Click **Deploy**

---

## Auto-Expiry (optional but recommended)

Stale rides need to be expired automatically. Enable this in Supabase:

1. **Database → Extensions** → enable `pg_cron`
2. Run this in the SQL Editor:

```sql
SELECT cron.schedule('expire-rides', '*/5 * * * *', $$
  UPDATE public.rides SET status = 'expired'
  WHERE status IN ('open', 'filling')
    AND is_now = false
    AND (depart_date + depart_time_start) AT TIME ZONE 'America/Chicago' <= now();

  UPDATE public.rides SET status = 'expired'
  WHERE status IN ('open', 'filling')
    AND is_now = true
    AND created_at < now() - interval '45 minutes';
$$);
```

---

## Project Structure

```
ridesm/
├── app/                        # Next.js App Router pages
│   ├── page.tsx                # / — Feed
│   ├── login/page.tsx          # /login — Email magic link
│   ├── post/page.tsx           # /post — Post a ride
│   ├── ride/[id]/page.tsx      # /ride/[id] — Ride detail
│   ├── my-rides/page.tsx       # /my-rides — Your posts + requests
│   ├── messages/               # /messages — Inbox + chat
│   ├── profile/page.tsx        # /profile
│   └── terms/page.tsx          # /terms — Disclaimer
├── components/                 # Shared UI components
├── lib/
│   ├── supabase/               # Browser + server Supabase clients
│   ├── rides.ts                # Seat rules, public vs member columns
│   ├── types.ts                # TypeScript interfaces
│   ├── constants.ts            # Cities, routes, disclaimer text
│   └── utils.ts                # timeAgo, formatDate, stars
├── supabase/
│   ├── schema.sql              # Tables, row-level security, realtime
│   └── hardening.sql           # Column grants and stricter policies
├── tests/                      # Vitest + in-process Postgres
├── public/
│   ├── manifest.json           # PWA manifest
│   └── sw.js                   # Service worker
└── proxy.ts                    # Auth guard (Next.js 16 proxy)
```

---

## Cities Supported

San Marcos · Austin · Dallas · Seguin · Kyle · Buda · Leander · Irving · Houston · Other

**Popular routes:** SM → Austin · Austin → SM · SM → Dallas · Dallas → SM

---

## Disclaimer

RideSM is a free community board for organizing shared rides. It is not affiliated with Texas State University or any transportation company. This app only connects people — it does not provide transportation services. The developer is not responsible for any incidents, accidents, losses, delays, or disputes that occur before, during, or after any ride arranged through this platform. Use at your own risk.
