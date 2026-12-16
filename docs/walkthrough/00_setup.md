# 00 — Project Setup & Structure

> **Repository:** `Amplofy` (package name `vite-react-typescript-starter` in `package.json:2`)  
> **Architecture:** Single-Page Application (React + TypeScript + Vite) talking directly to a hosted **Supabase** backend (PostgreSQL + Auth + Storage). There is **no** separate Node/Python/Java backend server in this repository.

---

## 1. Entry Point

1. **Browser HTML Entry (`index.html:21-22`)**  
   ```html
   <div id="root"></div>
   <script type="module" src="/src/main.tsx"></script>
   ```
   When Vite serves the app (or after `npm run build` in production), `index.html` is loaded first. It creates an empty `<div id="root">` and tells the browser to execute `/src/main.tsx` as an ES module.
   *(Python/CustomTkinter comparison: like creating the root `ctk.CTk()` window container before calling your `main.py`.)*

2. **TypeScript / React Entry (`src/main.tsx:1-10`)**  
   ```tsx
   import { StrictMode } from 'react';
   import { createRoot } from 'react-dom/client';
   import App from './App.tsx';
   import './index.css';

   createRoot(document.getElementById('root')!).render(
     <StrictMode>
       <App />
     </StrictMode>
   );
   ```
   - `createRoot(...)` (`react-dom/client`, library behavior) attaches React to `<div id="root">` and mounts `<App />` (`src/App.tsx:36`) inside `<StrictMode>` (a React dev-only wrapper that highlights potential bugs by double-invoking certain lifecycle/render checks).
   - `./index.css` loads Tailwind CSS base styles and custom CSS rules.

---

## 2. Project Tree

Every folder and important file in `Amplofy/` (excluding `node_modules/` and `.git/`):

```text
Amplofy/
├── .bolt/
│   ├── config.json                  # Bolt.new template metadata ("bolt-vite-react-ts")
│   └── prompt                       # Bolt.new project prompt artifact
├── docs/
│   └── walkthrough/                 # Generated codebase walkthrough documentation
├── src/                             # All frontend TypeScript/React source code
│   ├── App.tsx                      # Root component: wraps providers and defines all URL routes (src/App.tsx:36-105)
│   ├── main.tsx                     # JS/TS entry point: mounts <App /> into #root (src/main.tsx:6-10)
│   ├── index.css                    # Global stylesheet (Tailwind directives + custom styles)
│   ├── vite-env.d.ts                # TypeScript types for Vite env vars (src/vite-env.d.ts:1-10)
│   ├── lib/
│   │   └── supabase.ts              # Initializes and exports the Supabase client (src/lib/supabase.ts:6-12)
│   ├── context/
│   │   └── AppContext.tsx           # Global React Context (auth session, user profile, services, orders, startups)
│   ├── hooks/
│   │   └── useUserMode.ts           # Custom hook managing buyer vs. founder/seller UI mode
│   ├── data/
│   │   ├── types.ts                 # Shared TypeScript interfaces/types (User, Service, Order, Startup, etc.)
│   │   ├── mockData.ts              # Mock/fallback dataset for development/offline mode
│   │   ├── products.ts              # Mock/seed product & service listings
│   │   ├── social.ts                # Mock/seed social/community posts
│   │   └── users.ts                 # Mock/seed user profiles
│   ├── components/                  # Reusable UI components and modals
│   │   ├── ui/                      # Base design-system primitives (Avatar, Badge, Button, Card, Chip, Input, Modal, Skeleton, Tabs, Toast, index.ts)
│   │   ├── Layout.tsx               # Page shell: renders Navbar, main content, Footer, and BottomNav
│   │   ├── Navbar.tsx               # Top navigation bar (search, links, user menu, mode toggle)
│   │   ├── BottomNav.tsx            # Mobile bottom navigation bar
│   │   ├── Footer.tsx               # Site footer with policy/info links
│   │   ├── PaymentCheckoutModal.tsx # Buyer payment checkout modal
│   │   ├── OrderQuoteModal.tsx      # Modal for requesting/submitting an order quote
│   │   ├── ContactSellerModal.tsx   # Modal to message/contact a seller
│   │   ├── CreateLookingForModal.tsx# Modal to create a "Looking For" opportunity post
│   │   ├── RespondLookingForModal.tsx# Modal to respond to a "Looking For" post
│   │   ├── CreateStartupModal.tsx   # Modal to register/create a startup profile
│   │   ├── ServiceCard.tsx          # Grid card for a service listing
│   │   ├── ServiceListCard.tsx      # Horizontal list card for a service listing
│   │   ├── ProductCard.tsx          # Card for legacy/product items
│   │   ├── StartupCard.tsx          # Card for a startup in the directory
│   │   ├── LookingForCard.tsx       # Card for a "Looking For" collaboration post
│   │   ├── PostCard.tsx             # Card for a community feed post
│   │   ├── UserCard.tsx             # Card displaying a user summary
│   │   ├── StarRating.tsx           # Reusable star rating display
│   │   └── VerifiedBadge.tsx        # Verified student/founder badge icon
│   └── pages/                       # Full-page views mapped to routes in src/App.tsx
│       ├── HomePage.tsx             # Landing / home feed page ("/")
│       ├── ServicesPage.tsx         # Browse & filter services ("/services")
│       ├── ServiceDetailPage.tsx    # Single service view ("/service/:id", "/services/:id")
│       ├── StartupDirectoryPage.tsx # Browse startups ("/startups", "/explore")
│       ├── StartupProfilePage.tsx   # Single startup profile ("/startups/:slug")
│       ├── LookingForPage.tsx       # Collaboration & opportunities board ("/looking-for", "/opportunities", "/startups/looking-for")
│       ├── OrdersPage.tsx           # List of buyer/founder orders ("/orders")
│       ├── OrderDetailPage.tsx      # Single order & milestone/payment view ("/orders/:id")
│       ├── DashboardPage.tsx        # Founder/seller dashboard ("/dashboard")
│       ├── SellPage.tsx             # Create/manage service listings ("/sell")
│       ├── SearchPage.tsx           # Global search page ("/search")
│       ├── ProfilePage.tsx          # User profile page ("/profile", "/profile/:id")
│       ├── VerificationPage.tsx     # Student/founder verification flow ("/verify")
│       ├── CommunityPage.tsx        # Community feed ("/community")
│       ├── NotificationsPage.tsx    # User notifications ("/notifications")
│       ├── WantedPage.tsx           # Wanted requests page ("/wanted")
│       ├── SettingsPage.tsx         # Account settings ("/settings")
│       ├── AdminPage.tsx            # Admin moderation/management page ("/admin")
│       ├── SignInPage.tsx           # Login page ("/signin")
│       ├── JoinPage.tsx             # Signup / registration page ("/join")
│       ├── AboutPage.tsx            # Static About page ("/about")
│       ├── HowItWorksPage.tsx       # Static How It Works page ("/how-it-works")
│       ├── SafetyPage.tsx           # Static Safety page ("/safety")
│       ├── ProhibitedPage.tsx       # Static Prohibited items/services page ("/prohibited")
│       ├── TermsPage.tsx            # Static Terms of Service ("/terms")
│       ├── PrivacyPage.tsx          # Static Privacy Policy ("/privacy")
│       ├── CommunityGuidelinesPage.tsx # Static Community Guidelines ("/community-guidelines")
│       ├── ContactPage.tsx          # Contact page ("/contact")
│       ├── ReportProblemPage.tsx    # Report a problem page ("/report-problem")
│       ├── ExplorePage.tsx          # Legacy/unused explore page (route "/explore" renders StartupDirectoryPage in src/App.tsx:55)
│       ├── FavouritesPage.tsx       # Legacy page (route "/favourites" redirects to "/services" in src/App.tsx:51)
│       ├── MessagesPage.tsx         # Legacy page (route "/messages" redirects to "/dashboard" in src/App.tsx:73)
│       ├── ProductPage.tsx          # Legacy page (route "/product/:id" redirects to "/services" in src/App.tsx:50)
│       └── ProductsPage.tsx         # Legacy page (route "/products" redirects to "/services" in src/App.tsx:49)
├── supabase/                        # Database schema & setup SQL for Supabase (PostgreSQL)
│   ├── ONE_CLICK_SETUP.sql          # Combined SQL script to initialize the full database in one run
│   └── migrations/                  # Incremental, timestamped SQL migration scripts
│       ├── 20260927082312_001_create_core_schema.sql
│       ├── 20260927082443_002_create_social_messaging_schema.sql
│       ├── 20260927082459_003_create_triggers.sql
│       ├── 20260927082522_004_create_storage_buckets.sql
│       ├── 20260927082535_005_fix_security_warnings.sql
│       ├── 20261018000000_006_campus_marketplace_schema.sql
│       ├── 20261018000001_007_seed_campus_data.sql
│       └── 20261018000002_008_startup_looking_for.sql
├── index.html                       # HTML shell and root mount point (index.html:1-24)
├── package.json                     # NPM scripts and dependency manifest (package.json:1-36)
├── package-lock.json                # Exact locked dependency tree for reproducible installs
├── vite.config.ts                   # Vite bundler & dev server config (vite.config.ts:1-16)
├── tsconfig.json                    # Root TypeScript project references (tsconfig.json:1-7)
├── tsconfig.app.json                # TypeScript compiler options for src/ (tsconfig.app.json:1-30)
├── tsconfig.node.json               # TypeScript compiler options for vite.config.ts (tsconfig.node.json:1-22)
├── tailwind.config.js               # Tailwind theme colors, fonts, shadows, animations (tailwind.config.js:1-122)
├── postcss.config.js                # PostCSS plugins (tailwindcss + autoprefixer) (postcss.config.js:1-6)
├── eslint.config.js                 # ESLint flat config for TS/React linting (eslint.config.js:1-28)
├── vercel.json                      # Vercel SPA rewrite rule so all routes serve /index.html (vercel.json:1-8)
├── .gitignore                       # Files excluded from Git (node_modules, dist, .env, etc.)
└── README.md                        # Minimal repo title & Bolt link
```

- `requirements.txt` / Python backend files: **NOT FOUND in `Amplofy/`** (checked full directory tree).

---

## 3. Dependencies (`package.json`)

### Runtime Dependencies (`package.json:13-19`)
| Package | Version | Purpose |
|---|---|---|
| `@supabase/supabase-js` | `^2.57.4` | Official Supabase JS client for PostgreSQL queries, auth, and storage (`src/lib/supabase.ts:1`). |
| `lucide-react` | `^0.446.0` | Icon component library (SVG icons used across pages/components). |
| `react` | `^18.3.1` | Core React UI library (components, hooks, context). |
| `react-dom` | `^18.3.1` | Renders React component trees into the browser DOM (`src/main.tsx:2`). |
| `react-router-dom` | `^7.18.4` | Client-side routing (`BrowserRouter`, `Routes`, `Route`, `Navigate` in `src/App.tsx:1`). |

### Development Dependencies (`package.json:20-34`)
| Package | Version | Purpose |
|---|---|---|
| `vite` | `^5.4.2` | Dev server with Hot Module Replacement (HMR) and production bundler. |
| `@vitejs/plugin-react` | `^4.3.1` | Enables React Fast Refresh and JSX transform in Vite (`vite.config.ts:2`). |
| `typescript` | `^5.5.3` | TypeScript compiler (`tsc`) for static type checking (`package.json:11`). |
| `tailwindcss` | `^3.4.1` | Utility-first CSS framework (`tailwind.config.js`). |
| `postcss` | `^8.4.35` | CSS transformation pipeline running Tailwind & Autoprefixer (`postcss.config.js`). |
| `autoprefixer` | `^10.4.18` | Adds vendor prefixes (`-webkit-`, etc.) to CSS rules automatically. |
| `eslint` | `^9.9.1` | JavaScript/TypeScript linter (`package.json:9`). |
| `@eslint/js` | `^9.9.1` | Core ESLint recommended rules (`eslint.config.js:1`). |
| `typescript-eslint` | `^8.3.0` | TypeScript parser and lint rules for ESLint (`eslint.config.js:5`). |
| `eslint-plugin-react-hooks` | `^5.1.0-rc.0` | Enforces React Hooks rules (`eslint.config.js:3`). |
| `eslint-plugin-react-refresh` | `^0.4.11` | Warns if files export non-components that break Vite Fast Refresh (`eslint.config.js:4`). |
| `globals` | `^15.9.0` | Provides browser global definitions (`window`, `document`) to ESLint (`eslint.config.js:2`). |
| `@types/react` | `^18.3.5` | TypeScript type definitions for `react`. |
| `@types/react-dom` | `^18.3.0` | TypeScript type definitions for `react-dom`. |

---

## 4. Environment Variables & Config Files

### Environment Variables
- `.env` / `.env.example` files: **NOT FOUND in `Amplofy/`** (`.env` is gitignored in `.gitignore:23`).
- All environment variable reads in the codebase occur in `src/lib/supabase.ts:3-4` and are typed in `src/vite-env.d.ts:3-6`:

```ts
// src/lib/supabase.ts:3-4
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://pjojefpwtsvpvyembebk.supabase.co';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_nGoq6UFgmluFPIYZIyYHbA_N6rFspJD';
```

| Variable | Type (`src/vite-env.d.ts:3-6`) | Purpose & Fallback |
|---|---|---|
| `VITE_SUPABASE_URL` | `string` | Base URL of the Supabase project. Falls back to `'https://pjojefpwtsvpvyembebk.supabase.co'` if unset. |
| `VITE_SUPABASE_ANON_KEY` | `string` | Public anonymous/publishable API key for Supabase client auth/queries. |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `string` (untyped in `vite-env.d.ts`) | Secondary fallback env var checked before the hardcoded `'sb_publishable_...'` string. |

*(Note: In Vite, only env variables prefixed with `VITE_` are exposed to browser code via `import.meta.env` — library behavior.)*

### Configuration Files
- **`vite.config.ts:6-16`**: Enables `@vitejs/plugin-react`, maps `@` to `./src` (`resolve.alias`), and excludes `lucide-react` from Vite's pre-bundling (`optimizeDeps.exclude`).
- **`tsconfig.json:1-7`**: Project-reference root pointing to `tsconfig.app.json` and `tsconfig.node.json`.
- **`tsconfig.app.json:1-30`**: Targets `ES2020`, `react-jsx`, strict mode enabled (`"strict": true` at line 24), `noEmit: true` (Vite bundles, `tsc` only type-checks), and mirrors the `@/* -> src/*` alias (lines 19-21).
- **`tsconfig.node.json:1-22`**: TypeScript settings specifically for `vite.config.ts` (`ES2022` target).
- **`tailwind.config.js:1-122`**: Scans `./index.html` and `./src/**/*.{js,ts,jsx,tsx}` (line 3); defines custom `Inter` sans font (line 7), brand colors (`primary`, `brand`, `accent`, `success`, `warning`, `error`, `ink` at lines 10-85), shadows (`soft`, `card`, `float` at lines 87-91), border radii, and keyframe animations (`fade-in`, `scale-in`, `slide-up`, `shimmer` at lines 97-118).
- **`postcss.config.js:1-6`**: Registers `tailwindcss` and `autoprefixer` plugins.
- **`eslint.config.js:1-28`**: Ignores `dist/`, applies JS + TypeScript recommended rules + React Hooks + React Refresh rules to `**/*.{ts,tsx}`.
- **`vercel.json:1-8`**: Rewrites all URL paths (`"/(.*)"`) to `/index.html` so deep links (e.g., `/orders/123`) work when hosted on Vercel instead of returning 404.
- **`.gitignore:1-23`**: Excludes logs, `node_modules`, `dist`, `*.local`, IDE folders, and `.env`.
- **`.bolt/config.json:1-3`**: Records Bolt template `"bolt-vite-react-ts"`.

---

## 5. Install & Run Commands

### Frontend (`Amplofy/`)
From `package.json:6-12`:
- **Install dependencies:**
  ```bash
  cd Amplofy
  npm install
  ```
- **Run local dev server (default `http://localhost:5173/`):**
  ```bash
  npm run dev
  ```
- **Type-check without emitting files:**
  ```bash
  npm run typecheck
  ```
- **Lint code:**
  ```bash
  npm run lint
  ```
- **Production build & preview:**
  ```bash
  npm run build
  npm run preview
  ```

### Backend (Supabase)
- **Local backend server:** **NOT FOUND in `Amplofy/`** — there is no backend server process to install or start locally. The frontend connects to the hosted Supabase project configured in `src/lib/supabase.ts:3-4`.
- **Database schema setup (if provisioning a fresh Supabase project):** Run `supabase/ONE_CLICK_SETUP.sql` in the Supabase SQL Editor, or apply `supabase/migrations/20260927082312_001_create_core_schema.sql` through `supabase/migrations/20261018000002_008_startup_looking_for.sql` in chronological order via Supabase CLI (`supabase db push`).
