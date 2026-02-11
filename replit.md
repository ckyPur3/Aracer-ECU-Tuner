# ARacer Tune Lab

## Overview

ARacer Tune Lab is a full-stack web application that serves as a dashboard for reviewing live ECU-style telemetry data, running interactive analysis, and drafting safe tune recommendations for motorcycles/vehicles using ARacer ECU systems. It features real-time data streaming via WebSockets, Web Bluetooth connectivity for direct ECU communication, and a comprehensive REST API for managing ECU profiles, tune sessions, telemetry logs, and maintenance records.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend
- **Framework**: React 18 with TypeScript, bundled by Vite
- **Routing**: Wouter (lightweight client-side router) — single main route `/` renders the `TuneLab` dashboard
- **State Management**: TanStack React Query for server state; local React state for UI
- **UI Components**: shadcn/ui component library (new-york style) built on Radix UI primitives with Tailwind CSS v4
- **Charts**: Recharts for telemetry visualization (AreaChart with responsive containers)
- **Animations**: Framer Motion for UI transitions
- **Fonts**: Space Grotesk (display), IBM Plex Sans (body), Geist Mono (monospace)
- **Styling**: Tailwind CSS with CSS variables for theming, dark mode support via custom variant, custom border/elevation utilities (`hover-elevate`, `active-elevate-2`)
- **Path aliases**: `@/` → `client/src/`, `@shared/` → `shared/`, `@assets/` → `attached_assets/`

### Backend
- **Runtime**: Node.js with Express
- **Language**: TypeScript, executed via tsx
- **API Pattern**: RESTful JSON API under `/api/` prefix
- **Real-time**: WebSocket server (ws library) mounted on the same HTTP server at `/ws/telemetry` for live telemetry streaming
- **Build**: esbuild for server bundling, Vite for client bundling (see `script/build.ts`). Production output goes to `dist/`

### Data Layer
- **Database**: PostgreSQL (required, connection via `DATABASE_URL` environment variable)
- **ORM**: Drizzle ORM with `drizzle-zod` for schema validation
- **Schema location**: `shared/schema.ts` — shared between client and server
- **Schema push**: `npm run db:push` (uses drizzle-kit push)
- **Key tables**:
  - `ecu_profiles` — Vehicle/ECU identity and metadata (name, model, serial, firmware versions, etc.)
  - `tune_sessions` — Tuning parameter sets per profile (AFR cruise/WOT, ignition trim, fuel trim, presets)
  - `telemetry_logs` — Time-series telemetry data per profile
  - `tune_backups` — Snapshot backups of tune configurations
  - `maintenance_logs` — Service/maintenance records per profile
  - `device_connections` — Bluetooth/WiFi device connection records
  - `performance_metrics` — Performance measurement data

### Device Connectivity
- **Web Bluetooth**: Client-side BLE integration (`client/src/lib/bluetooth.ts`) for direct ARacer ECU communication using custom GATT service/characteristic UUIDs (`0000fff0`, `0000fff1`, `0000fff2`)
- **WebSocket WiFi**: Client-side WebSocket wrapper (`client/src/lib/wifi-socket.ts`) for WiFi-based telemetry streaming from the server

### API Endpoints
All endpoints are prefixed with `/api/`:
- `GET/POST /api/profiles` — List/create ECU profiles
- `GET/PATCH /api/profiles/:id` — Get/update single profile
- `GET /api/profiles/:profileId/sessions` — List tune sessions for a profile
- `POST /api/seed` — Seed demo data
- Similar CRUD patterns for telemetry logs, tune backups, maintenance logs, device connections, and performance metrics

### Development vs Production
- **Development**: Vite dev server with HMR proxied through Express (`server/vite.ts`), includes Replit-specific dev plugins (cartographer, dev-banner)
- **Production**: Static files served from `dist/public/`, server bundled as `dist/index.cjs`
- **Scripts**: `npm run dev` (development), `npm run build` (production build), `npm start` (production serve)

## External Dependencies

### Database
- **PostgreSQL** — Primary data store, connected via `DATABASE_URL` environment variable, using `pg` (node-postgres) driver with Drizzle ORM

### Key npm Packages
- **drizzle-orm** + **drizzle-kit** — ORM and migration tooling
- **express** — HTTP server framework
- **ws** — WebSocket server for real-time telemetry
- **@tanstack/react-query** — Client-side data fetching and caching
- **recharts** — Charting library for telemetry visualization
- **framer-motion** — Animation library
- **wouter** — Client-side routing
- **zod** + **drizzle-zod** — Schema validation
- **Radix UI** — Full suite of accessible UI primitives (dialog, tabs, select, popover, etc.)
- **react-day-picker** — Calendar component
- **embla-carousel-react** — Carousel component
- **vaul** — Drawer component
- **react-resizable-panels** — Resizable panel layouts

### Browser APIs
- **Web Bluetooth API** — Direct BLE communication with ARacer ECU hardware (Chrome/Edge only)
- **WebSocket API** — Real-time telemetry data streaming

### Replit-specific
- **@replit/vite-plugin-runtime-error-modal** — Runtime error overlay
- **@replit/vite-plugin-cartographer** — Dev-only navigation plugin
- **@replit/vite-plugin-dev-banner** — Dev-only banner
- **vite-plugin-meta-images** — Custom plugin for OpenGraph image meta tags based on Replit deployment URL