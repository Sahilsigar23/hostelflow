# HostelFlow

Hostel and PG management for owners, staff, and residents. Phase 2 adds the database schema, migrations, demo seed, Auth.js v5 authentication, and server-enforced RBAC across staff and resident portals.

The product specification is [hostel-management-prd.md](hostel-management-prd.md). Implementation notes live in [docs/](docs/).

## Stack

- Next.js 16 App Router, React 19, TypeScript strict
- Tailwind CSS 4 and shadcn/ui
- PostgreSQL with Prisma 6 (schema has no models yet)
- Auth.js 5 beta is installed and not configured
- Zod, React Hook Form, decimal.js, and Recharts are installed for later phases
- Vitest and Playwright

## Requirements

- Node.js 20.12 or newer. This machine is Node 20.12.0. ESLint 10 prints an engine warning and prefers Node `^20.19`. Lint still runs here.
- npm 10

## Setup

```bash
npm install
cp .env.example .env
```

Point `DATABASE_URL` and `DIRECT_URL` at your development Neon database (locally `/hostelflow_dev`, keeping any existing `neondb` database untouched). Do not commit `.env`.

```bash
npx prisma migrate deploy
npm run db:seed
```

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Scripts

| Command                    | Purpose                          |
| -------------------------- | -------------------------------- |
| `npm run dev`              | Development server               |
| `npm run build`            | Production build                 |
| `npm run lint`             | ESLint                           |
| `npm run format`           | Prettier write                   |
| `npm run typecheck`        | `tsc --noEmit`                   |
| `npm run test`             | Vitest unit tests                |
| `npm run test:integration` | Vitest database/RBAC tests       |
| `npm run test:e2e`         | Playwright E2E tests             |
| `npm run db:validate`      | Validate `prisma/schema.prisma`  |
| `npm run db:generate`      | Generate the Prisma client       |
| `npm run db:seed`          | Seed demo organization and users |

## Demo Accounts (`npm run db:seed`)

All seeded accounts use password `HostelFlow#2026` (development/assessment demo data only):

| Role          | Email                           | Scope                                                               |
| ------------- | ------------------------------- | ------------------------------------------------------------------- |
| Owner         | `owner@aaravresidency.in`       | All properties (`Koramangala Boys PG`, `Indiranagar Studio Hostel`) |
| Administrator | `admin@aaravresidency.in`       | `Koramangala Boys PG` only                                          |
| Accountant    | `accountant@aaravresidency.in`  | Finance across both properties                                      |
| Maintenance   | `maintenance@aaravresidency.in` | `Koramangala Boys PG` maintenance                                   |
| Resident      | `resident1@aaravresidency.in`   | Resident portal (Rohan Verma, Bed `101-A`)                          |

## Repository

Remote (not pushed in Phase 1): https://github.com/Sahilsigar23/hostelflow.git

## Documentation

- [PRD summary and out-of-scope requirements](docs/PRD-SUMMARY.md)
- [System architecture](docs/SYSTEM-ARCHITECTURE.md)
- [Database schema](docs/DATABASE-SCHEMA.md)
- [Development phases](docs/DEVELOPMENT-PHASES.md)
- [AI development log](docs/AI-DEVELOPMENT-LOG.md)
- [Testing report](docs/TESTING-REPORT.md)
