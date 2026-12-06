# Development phases

Each phase is independently reviewable. Work stops until the current phase is approved. Nothing is committed or pushed unless requested.

| Phase | Objective                                                                                                        | Status                                              |
| ----- | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| 1     | Next.js, TypeScript, Tailwind, shadcn, Prisma, Vitest, Playwright, folder skeleton, docs                         | Committed (`063103f`)                               |
| 2     | `hostelflow_dev` isolation, schema refinements & migration, demo seed, Auth.js (JWT + DB `sessionVersion`), RBAC | Committed (`972f9db`)                               |
| 3     | Organization, properties, buildings, floors, staff invite and revoke                                             | Committed (`d85a2b4`)                               |
| 4     | Room types, rooms, beds, occupancy board                                                                         | Committed (`03d472f`)                               |
| 5     | Residents, allocation, check-in, transfer                                                                        | Implemented, checked (tests deferred to Phase 8 QA) |
| 6     | Invoices, payments, ledger, expenses, checkout and refunds                                                       | Not started                                         |
| 7     | Tickets, announcements, resident portal                                                                          | Not started                                         |
| 8     | Dashboard from database queries, CSV export, deployment docs                                                     | Not started                                         |

## Phase 5 acceptance

- Resident onboarding (`/residents`) stores profile, emergency contact, agreement status, optional document metadata (last 4 chars only), and optional portal login (`Resident.userId`).
- Bed reservations, immediate/post-hold check-ins (requiring `rulesAcknowledged`), and bed transfers run inside PostgreSQL transactions using `FOR UPDATE` row locking and partial unique indexes (`BedAllocation_active_bed_unique` and `BedAllocation_active_resident_unique`).
- Failed transfers roll back cleanly and preserve the previous active allocation; maintenance beds are blocked from allocation or transfer.
- Unit, integration, and E2E tests written (`validations-residents.test.ts`, `allocations.test.ts`, `residents-allocations.spec.ts`); full test suite execution deferred to Phase 8 QA.

## Suggested commit

Do not run this until it is explicitly requested.

```bash
git add .
git status
git commit -m "feat: add resident onboarding and allocation"
```
