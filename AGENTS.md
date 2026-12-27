<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Roots Café Club: project rules

- **Sources of truth.** `docs/spec.md` is the technical spec (cite its IDs: `INV-`, `API-`, `SEC-`, `UI-`, `AG-`). `design-handoff/` is the approved design. The handoff wins on visuals and copy; the spec wins on the API contract, data and business rules. `docs/implementation-plan.md` lists every intentional deviation.
- **AG-01** Read the guide in `node_modules/next/dist/docs/` before touching Next.js code. Cache Components is on: no `runtime`/`dynamic` exports, session reads go inside `<Suspense>`, dynamic `GET` handlers call `await connection()`.
- **AG-02** Every schema change is a new file in `supabase/migrations` that calls `public.roots_lock_down('<table>')` (RLS on, no policies, no grants for `anon`/`authenticated`). Never edit an applied migration. A stamp rule change comes with a test in `tests/server.test.ts`.
- **AG-03** A new staff route calls `requireStaff([...roles])` with explicit roles. A new customer route checks ownership.
- **AG-04** Never commit secrets (`.env*` except `.env.example`, keys, certificates). Never put personal data in URLs.
- **AG-05** Never change the production database, push or merge without explicit human confirmation.
- **AG-06** Keep the API backwards compatible with the installed iOS app: add optional fields, never rename or remove (`balance`, `rewardStamps`, `quantity` stay).
- **AG-07** UI copy is en-IE, in the voice of `design-handoff/01-design-system.md`. Use the Bramble tokens only (Tailwind theme has no other colours).
- **AG-09** Never run `git stash` without a message (worktrees share the stash).
- **iOS** The app lives in `ios/RootsLoyalty` (see `ios/README.md`). It uses synchronized folders, so a new `.swift` file needs no `project.pbxproj` entry (replaces the spec's AG-08). Swift 6 with MainActor default isolation; `Core/` types are `nonisolated`. Verify with `xcodebuild … test` on the simulator before calling iOS work done.
- Data access lives in `src/server/*` (`import "server-only"`). Client components call the API with `fetch(..., { cache: "no-store" })`.
- Verify with `npm run lint`, `npm run typecheck`, `npm run db:start`, `npm test` and `npm run build`.
