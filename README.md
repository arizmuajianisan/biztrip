<img src="public/favicon.svg" alt="" width="72">

# BizTrip

Track business-trip expenses as they happen — with receipt photos, in whatever
currency you actually spent — and produce a finance-ready settlement report.

Built for the problem of reporting from memory: missed expenses, mis-keyed bill
amounts, and receipt photos never taken.

- **Live:** https://biztrip.arzlabserver.my.id/
- **Design spec:** [`docs/superpowers/specs/2026-08-22-trip-ledger-design.md`](docs/superpowers/specs/2026-08-22-trip-ledger-design.md)
- **Implementation plan:** [`docs/superpowers/plans/2026-08-22-trip-ledger.md`](docs/superpowers/plans/2026-08-22-trip-ledger.md)

## How the money works

Everything authoritative is in the trip's **budget currency**: JPY by default,
chosen when the trip is created and fixed from then on, because every stored
figure is converted into it.

- Company budget is allocated per category, and each trip has its own list. A
  first trip starts with Air Ticket, Taxi & Bus, Hotel Bill, Train Fee, Travel
  Procedure Expense and Travel Insurance; later trips start with the names used on
  the last one. Categories can be renamed, removed and added until the trip is
  closed, but one with expenses cannot be removed.
- **Per Diem** is always there and cannot be renamed. It is tracked, but it is your
  personal money and is **never** part of what you return.
- **Temporary Payment** is the cash advance you were handed, in any currency.
  An optional **Additional payment** records emergency cash given on top of it.
  Neither is a budget category — they are cash you hold, returned if unused.
- The advance funds both your expenses *and* your Per Diem, so:

  ```
  return_to_company = (advance + additional) − reimbursable actuals − Per Diem allowance
  ```

  Negative means the company owes you. The Per Diem comes out because it is
  yours to keep whether or not you spend it — deducting only what you spent
  would claw back the unspent remainder the report says you keep.
- FX rates are **frozen onto each expense** at save time using the spend date, so
  historical totals never drift. If no rate is published for a currency you can
  enter one manually; it gets flagged as such.
- The report converts the return figure into a settlement currency (IDR by
  default) at today's rate, labelled with the rate and its date.

## Roles

| Capability | user | admin | superadmin |
|---|:--:|:--:|:--:|
| Log in | ✓ | ✓ | ✓ |
| Full CRUD on own trips / expenses / receipts | ✓ | ✓ | ✓ |
| View and edit **any** user's trips | — | ✓ | ✓ |
| Edit budgets on own trips after setup | ✓ | ✓ | ✓ |
| Rename and reassign a trip to another owner | — | ✓ | ✓ |
| Create, edit, deactivate `user` accounts; reset their passwords | — | ✓ | ✓ |
| Create, edit, deactivate or promote **privileged** accounts | — | — | ✓ |

`admin` and `superadmin` have identical reach over trip data; they differ only
in user management, where anything touching an `admin`/`superadmin` account
stays superadmin-only.

A traveller sets the category allowances when creating a trip and can correct
them until it is closed. Nobody can deactivate or promote themselves.
Deactivating a user or resetting their password signs them out everywhere at
once; their data is retained.

Closing a trip freezes its expenses, its budgets and its cash advance, so a
report already sent to finance cannot change underneath it. A trip can be
reopened to make a correction.

> The role table in the design spec reflects the original design, where `admin`
> had no trip access at all. It was widened later; this table is current.

## Limits

Each account may hold 100 trips and 500 MB of receipts, and each trip 500
expenses and 20 categories besides Per Diem (`shared/domain/limits.ts`). Sign-in attempts and writes are also
rate-limited through the bindings in `wrangler.jsonc`.

## Stack

Nuxt 4 + Nuxt UI 4 on a single Cloudflare Worker (`cloudflare_module` preset).
Neon Postgres over HTTP via Drizzle (Workers cannot open raw TCP sockets).
Sessions and scrypt password hashing via `nuxt-auth-utils`. Receipts in a private
R2 bucket, served only through an ownership-checked route. FX rates from
Frankfurter (ECB).

## Setup

```bash
pnpm install
cp .env.example .env      # then fill in the three values
pnpm db:migrate           # apply the schema to Neon
pnpm dev
```

Seed one account per role (idempotent, safe to re-run):

```bash
curl -X POST https://biztrip.arzlabserver.my.id/api/admin/seed -H "x-seed-token: $NUXT_SEED_TOKEN"
```

This creates `superadmin@trip-ledger.local`, `admin@trip-ledger.local` and
`user@trip-ledger.local` with random passwords. **Save them from the response:**
they are shown once and never again.

## Google sign-in

Create a **Web application** OAuth client in Google Cloud Console with the
redirect URI `https://<your-host>/api/auth/google` (and
`http://localhost:3000/api/auth/google` for development), then set
`NUXT_OAUTH_GOOGLE_CLIENT_ID` and `NUXT_OAUTH_GOOGLE_CLIENT_SECRET`. The button
stays hidden until both are set.

Google sign-in only admits people who already have an account, unless
`NUXT_OPEN_SIGNUP=true`. An existing account is linked by email only for Gmail
and Google Workspace addresses, the ones Google can vouch for.

## Demo

Where sign-up is open, the sign-in page offers a demo: a private temporary
account with a sample trip. It stops working after 24 hours and is removed the next time
someone starts one. Receipt uploads are off in demos.

## Running a private copy

The live site is open to everyone. To run BizTrip for one company, deploy it
separately with its own Worker name, database, bucket and secrets, and set
`NUXT_OPEN_SIGNUP` to `"false"` in `wrangler.jsonc`. Only accounts an admin creates
can then sign in, with a password or Google. The demo is off, and the landing page
only offers "Sign in" and stays out of search engines.

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Dev server with Cloudflare bindings and local R2 emulation |
| `pnpm test` | Unit tests for the money engine, report assembly, FX parsing, RBAC |
| `pnpm lint` / `pnpm typecheck` | ESLint / `vue-tsc` |
| `pnpm db:generate` / `pnpm db:migrate` | Generate and apply Drizzle migrations |
| `pnpm deploy` | Build and deploy the Worker |

Deployment needs these secrets set on the Worker (the Google ones are optional):

```bash
pnpm wrangler secret put NUXT_DB_URL
pnpm wrangler secret put NUXT_SESSION_PASSWORD
pnpm wrangler secret put NUXT_SEED_TOKEN
pnpm wrangler secret put NUXT_OAUTH_GOOGLE_CLIENT_ID
pnpm wrangler secret put NUXT_OAUTH_GOOGLE_CLIENT_SECRET
```

## Testing approach

The tests cover pure logic — budget and return calculations, per-diem exclusion,
rounding, report grouping, FX parsing, and the RBAC matrix — because that is
where a wrong answer is both likely and invisible. API and authorization
behaviour is verified against a running server; there is no isolated test
database, so those checks are not automated. Add them if you point
`NUXT_DB_URL` at a dedicated Neon branch.

## Contributing

Contributions are welcome — see [`CONTRIBUTING.md`](CONTRIBUTING.md) for setup,
conventions and the pull request process.

## License

[MIT](LICENSE) © 2026 Ariz Muajianisan
