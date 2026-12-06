# HostelFlow

Hostel and PG management for owners, staff, and residents. Phase 1 is the application foundation only: there are no accounts, properties, or billing screens yet.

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

Fill `DATABASE_URL` and `DIRECT_URL` before Phase 2 migrations. Do not commit `.env`. A local `.env` for Neon is already present on this machine and is ignored by Git. Both the pooled host and the direct host answered `SELECT 1`. No tables have been created.

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Scripts

| Command               | Purpose                         |
| --------------------- | ------------------------------- |
| `npm run dev`         | Development server              |
| `npm run build`       | Production build                |
| `npm run lint`        | ESLint                          |
| `npm run format`      | Prettier write                  |
| `npm run typecheck`   | `tsc --noEmit`                  |
| `npm run test`        | Vitest unit tests               |
| `npm run test:e2e`    | Playwright                      |
| `npm run db:validate` | Validate `prisma/schema.prisma` |
| `npm run db:generate` | Generate the Prisma client      |

`prisma/seed.ts` is a no-op. Demo data starts in Phase 2.

## Repository

Remote (not pushed in Phase 1): https://github.com/Sahilsigar23/hostelflow.git

## Documentation

- [PRD summary and out-of-scope requirements](docs/PRD-SUMMARY.md)
- [System architecture](docs/SYSTEM-ARCHITECTURE.md)
- [Database schema](docs/DATABASE-SCHEMA.md)
- [Development phases](docs/DEVELOPMENT-PHASES.md)
- [AI development log](docs/AI-DEVELOPMENT-LOG.md)
- [Testing report](docs/TESTING-REPORT.md)
