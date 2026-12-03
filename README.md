# CocoNaesh Visuals

Photography business website and client management platform for CocoNaesh Visuals (India).

**Current status:** Phase 1, public website and visual identity, is complete and accepted by the owner. Phase 2, gallery engine and media management, is in progress: the database schema for galleries and photographs, the shared packages and the photograph storage layer are in place, but there is no gallery interface, image processing or upload tool yet. The repository contains a React frontend (the public website, prerendered to static HTML at build time), an Express API and a PostgreSQL database. All page copy, photographs, testimonials and Instagram content are clearly labelled placeholders until the owner supplies the real ones. There is no authentication, booking or integration code yet. **Search indexing is switched off** until launch (see "Search indexing").

## What is in the repository

| Part | Technology | Location | Dev address |
|---|---|---|---|
| Frontend | React, Vite, TypeScript, Tailwind CSS v4, React Router, Motion | `apps/web` | http://localhost:5173 |
| Backend API | Node.js, Express, TypeScript, Zod, Prisma | `apps/api` | http://localhost:3000 |
| Database | PostgreSQL 17 in Docker | `docker-compose.yml` | localhost:5432 (bound to 127.0.0.1 only) |
| Schema and migrations | Prisma | `prisma/` | |
| Shared types and validation | TypeScript and Zod, compiled to `dist` with `tsc` | `packages/types`, `packages/validation` | |

## Prerequisites

| Tool | Required version | Check with |
|---|---|---|
| Node.js | 22 or newer | `node -v` |
| pnpm | 10 or newer | `pnpm -v` |
| Git | any recent | `git --version` |
| Docker Engine | any recent | `docker --version` |
| Docker Compose plugin | v2 or newer | `docker compose version` |
| Python 3 (optional) | any recent | `python3 --version` |

Python is used only to serve the production build locally when checking prerendered pages.

Check what you already have before installing anything:

```bash
node -v
pnpm -v
git --version
docker --version
docker compose version
systemctl is-active docker
id -nG | tr ' ' '\n' | grep -x docker
ss -ltn | grep ':5432'
```

The last command should print nothing. If it prints a line, something else is already using port 5432 (see Troubleshooting).

## Install missing tools (CachyOS / Arch)

Install only what the check above showed to be missing.

```bash
# Node.js LTS: check the exact package name first
pacman -Ss '^nodejs-lts'
sudo pacman -S --needed nodejs-lts-jod npm

# pnpm, Git, Docker
sudo pacman -S --needed pnpm git docker docker-compose docker-buildx

# Start Docker now and at every boot
sudo systemctl enable --now docker

# Allow your user to run Docker without sudo,
# then LOG OUT AND BACK IN (or reboot) for it to take effect
sudo usermod -aG docker "$USER"
```

If `pacman -Ss` lists a different LTS package, use that one. Any Node 22 or newer works.

## First-time setup

All commands run from the repository root.

```bash
cd ~/Projects/coconaesh-visuals
```

### 1. Environment file

```bash
cp .env.example .env
```

The defaults work for local development. If you change `POSTGRES_PASSWORD`, change it inside `DATABASE_URL` too. The two must match. `.env` is git-ignored and must never be committed.

If your `.env` was created before Phase 1, make sure it also contains the two public variables described under "Search indexing" (`VITE_SITE_URL` and `VITE_ALLOW_INDEXING`). Compare it with `.env.example`.

Photograph storage is configured with `STORAGE_DRIVER` (only `local` for now) and `STORAGE_ROOT`. Both have defaults, so an older `.env` keeps working. A relative `STORAGE_ROOT` such as `./storage` is resolved against the repository root, not against the folder the API is started from. Use an absolute path in production.

### 2. Install dependencies

```bash
pnpm install
```

If pnpm stops with `ERR_PNPM_IGNORED_BUILDS` (it blocks install scripts by default), run:

```bash
pnpm approve-builds
```

Press Space to tick each listed package (or `a` to tick all), then Enter. Pressing Enter with nothing ticked blocks every package instead. The repository's `pnpm-workspace.yaml` already allows the packages this project needs, so a normal fresh install should not show this error.

The shared packages in `packages/` are compiled to `dist` automatically by `pnpm dev:api`, `pnpm dev:web`, `pnpm typecheck` and `pnpm test`. To compile them by hand, run `pnpm packages:build`.

### 3. Start PostgreSQL

```bash
pnpm dev:db
docker compose ps
```

Repeat `docker compose ps` until the status reads `Up ... (healthy)`. This takes about 10 to 15 seconds the first time.

### 4. Generate the Prisma client and apply migrations

```bash
pnpm db:generate
pnpm db:migrate
```

On a fresh database the migration is applied automatically. If Prisma asks for a migration name for a new change, use a short descriptive one.

### 5. Prove the database works through Prisma

```bash
pnpm --filter @coconaesh/api db:check
```

Expected: a line with a tick (`connection   PostgreSQL responded successfully`) followed by `Database connectivity verified.`

## Running the project

Use three terminals.

```bash
# Terminal 1: database (skip if already healthy)
pnpm dev:db

# Terminal 2: API
pnpm dev:api

# Terminal 3: frontend
pnpm dev:web
```

Then open http://localhost:5173. This is the public website. In development only, two extra pages exist: `/dev/status` (the System status panel, showing the frontend, API and database) and `/dev/design` (a reference sheet for the design system). They are not part of production builds.

When the API starts it checks that photograph storage is usable, and prints `Storage ready (local): <path>` before `API listening ...`. If storage cannot be created or written, the API prints `Storage is not ready` with the reason and does not start.

Check the API directly:

```bash
curl -i http://localhost:3000/api/v1/health
```

Expected: `HTTP/1.1 200 OK` and JSON with `"status":"ok"`.

## Quality checks

```bash
pnpm typecheck   # TypeScript, every workspace (compiles the shared packages first)
pnpm test        # API tests (90), web tests (60) and validation tests (27)
pnpm build       # production builds of every workspace, shared packages first
```

## The production build of the website

`pnpm --filter @coconaesh/web build` runs four steps: type-check, client build, server build, and a prerender script that writes a static HTML file for every public page (`dist/index.html`, `dist/about/index.html`, and so on, plus `dist/404.html`). Only `dist/` is deployed. The `dist-ssr/` folder is a build-time intermediate and is git-ignored.

The web build type-checks against the shared packages, so they must be compiled first. `pnpm build` does this in the right order. If you run the web build on its own on a fresh clone, run `pnpm packages:build` before it.

To check the result locally, serve `dist/` with a static file server. Do **not** use `vite preview` for this: it answers every address with the home page, so the prerendered pages are never served.

```bash
pnpm --filter @coconaesh/web build
python3 -m http.server 4174 --directory apps/web/dist
```

Then open http://localhost:4174/about/ . To see what a search engine receives without running any JavaScript:

```bash
curl -sL http://localhost:4174/about | grep -o '<h1[^>]*>[^<]*'
```

See `docs/architecture/frontend-build-and-seo.md` for how it works.

## Search indexing

Search engines are kept out until launch. Two public variables in `.env` control this. They are not secrets.

| Variable | Default | Meaning |
|---|---|---|
| `VITE_SITE_URL` | `http://localhost:5173` | Public site URL, used for canonical links, Open Graph URLs and the sitemap |
| `VITE_ALLOW_INDEXING` | `false` | Indexing stays off until this is exactly `true` |

With indexing off, every page carries `noindex, nofollow` and `robots.txt` disallows everything. The build **fails** if indexing is switched on while `VITE_SITE_URL` points to localhost. Do not switch it on while pages still contain placeholders. The pre-launch checklist is in `docs/architecture/frontend-build-and-seo.md`.

## Command reference

| Command | What it does |
|---|---|
| `pnpm dev:db` | Start PostgreSQL in Docker |
| `pnpm dev:db:stop` | Stop PostgreSQL (data kept) |
| `pnpm dev:db:reset` | **Delete all development data** and recreate the database |
| `pnpm packages:build` | Compile `packages/types` and `packages/validation` to `dist` |
| `pnpm dev:api` | Compile the shared packages, then start the API with auto-reload |
| `pnpm dev:web` | Compile the shared packages, then start the frontend dev server |
| `pnpm db:generate` | Generate the Prisma client |
| `pnpm db:migrate` | Create and apply development migrations |
| `pnpm db:studio` | Open Prisma Studio to browse data |
| `pnpm typecheck` | Compile the shared packages, then type-check every workspace |
| `pnpm test` | Compile the shared packages, then run every workspace's tests |
| `pnpm build` | Production build of every workspace (the web build also prerenders) |
| `pnpm --filter @coconaesh/web build:client` | Client build only, into `apps/web/dist` |
| `pnpm --filter @coconaesh/web build:server` | Server build only, into `apps/web/dist-ssr` |
| `pnpm --filter @coconaesh/web prerender` | Write the static HTML pages (needs both builds first) |

## Project structure

```
coconaesh-visuals/
├── apps/
│   ├── api/          Express API
│   │   └── src/
│   │       ├── config/   Environment validation, repository-root and storage-root paths
│   │       ├── lib/      Prisma client and photograph storage (lib/storage)
│   │       └── modules/  Feature modules (repository, service, controller, routes)
│   └── web/          React frontend, prerendered at build time
│       ├── scripts/  Build-time prerender script
│       └── src/      Pages, components, SEO helpers, server entry
├── packages/
│   ├── types/        Shared TypeScript types and constants (API envelope, health report, gallery enums)
│   └── validation/   Shared Zod schemas (ids, slugs, pagination, gallery enums)
├── prisma/           Schema and migrations
├── infrastructure/   Reserved for Docker, Nginx and scripts (later phases)
├── storage/          Local photograph storage (contents are git-ignored)
├── docs/             Architecture, API, deployment and user documentation
├── docker-compose.yml
└── .env.example
```

Documentation:

- `docs/architecture/overview.md`: the architecture and conventions (written in Phase 0).
- `docs/architecture/frontend-build-and-seo.md`: the build pipeline, prerendering, metadata and the indexing switch.
- `docs/architecture/design-system.md`: design tokens, components, motion and accessibility rules, and measured contrast.
- `docs/architecture/storage-and-shared-packages.md`: how the shared packages are built and used, and how photograph storage works and keeps originals private.
- `docs/architecture/phase-0-acceptance.md` and `docs/architecture/phase-1-acceptance.md`: what each phase delivered and how it was verified.

## Security notes for development

- `.env` holds secrets and is never committed. Only `.env.example` is.
- PostgreSQL is bound to `127.0.0.1`, so it is not reachable from your network.
- Only variables prefixed with `VITE_` reach the browser. Never put a secret in one. `VITE_SITE_URL` and `VITE_ALLOW_INDEXING` are public by design.
- The development database password in `.env.example` is a placeholder for local use only.
- `storage/` contents are git-ignored so original and client photographs are never committed.
- Photograph storage is private. The storage layer has no public URLs: files reach browsers only through API routes, and originals are never served directly. Storage keys are validated, and path tricks or symbolic links cannot escape a storage area (see `docs/architecture/storage-and-shared-packages.md`).
- Development-only pages (`/dev/*`) are excluded from production builds.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `permission denied ... docker.sock` | You have not logged out and back in since `usermod -aG docker`. Log out and in, or reboot. |
| `Cannot connect to the Docker daemon` | Run `sudo systemctl enable --now docker`. |
| `port is already allocated` on 5432 | A local PostgreSQL is running. Run `sudo systemctl stop postgresql`, or set `POSTGRES_PORT=5433` in `.env` and change the port in `DATABASE_URL`. |
| `POSTGRES_USER is required` | `.env` is missing. Run `cp .env.example .env`. |
| `psql` or the API cannot connect right after starting the database | The database is still starting. Wait for `(healthy)` in `docker compose ps`. |
| `P1000: Authentication failed` | The password in `DATABASE_URL` does not match the one the database volume was created with. Fix `.env`, or run `pnpm dev:db:reset` (deletes dev data). |
| `Invalid environment configuration` when starting the API | `.env` is missing a value. Compare it with `.env.example`. |
| `Cannot find module '../generated/prisma/client.js'` | Run `pnpm db:generate`. |
| `Cannot find module '@coconaesh/types'` (or `@coconaesh/validation`) | The shared packages are not compiled yet. Run `pnpm packages:build`. The root `dev`, `typecheck` and `test` scripts do this for you. |
| `Storage is not ready` when starting the API | Storage could not be created or written. Check `STORAGE_ROOT` and that you own the folders: `ls -ld storage storage/*`. If a folder was created by Docker or `sudo`, fix its owner. |
| A change to a shared package is not picked up | The packages are compiled copies. Run `pnpm packages:build` (it also runs on every `pnpm dev:api` and `pnpm dev:web`). |
| `Port 5173 is already in use` | Close the other Vite instance. The port is fixed on purpose because the API's CORS setting depends on it. |
| Frontend says the API is unreachable but `curl` works | Open the site at exactly `http://localhost:5173`, not `127.0.0.1`. |
| `ERR_PNPM_IGNORED_BUILDS` | Run `pnpm approve-builds`, select the listed packages, then `pnpm install` again. |
| Notice: "pnpm is running through Node.js..." | Cosmetic. pnpm was installed through npm with install scripts skipped. To remove it: `sudo npm uninstall -g pnpm && sudo pacman -S --needed pnpm`. |
| Every address shows the home page in `vite preview` | Expected. Preview does not serve prerendered subpages. Use the Python static server shown above. |
| Build fails: `VITE_ALLOW_INDEXING is true but VITE_SITE_URL points to localhost` | Intended safeguard. Set the real site URL, or set `VITE_ALLOW_INDEXING=false`. |
| Build warns: `VITE_SITE_URL is not set` | Add `VITE_SITE_URL` to `.env` (see `.env.example`). |
| Build fails: `Prerender template problem` | The prerender ran against an already-prerendered `dist/index.html`. Run the full web build again; it starts from a clean `dist/`. |
| Build notice: "unsupported by `configLoader: 'native'`" | Harmless for now. It comes from extensionless imports in `vite.config.ts`. A fix is described in `docs/architecture/frontend-build-and-seo.md`. |
| `dist-ssr` appears in `git status` | It should be ignored. Check that the root `.gitignore` has a `dist-ssr` line on its own line. |

## Shell note (fish)

All commands in this README work in fish, bash and zsh. When creating files, use your editor rather than shell heredocs, because fish does not support them.

## Roadmap

| Phase | Scope | Status |
|---|---|---|
| 0 | Project foundation | Complete |
| 1 | Public website and visual identity | Complete, accepted by the owner |
| 2 | Gallery engine and media management | In progress: database schema accepted; shared packages and storage layer implemented (batch 2A.2) |
| 3 | Authentication and client portal | Not started |
| 4 | Booking and payment management | Not started |
| 5 | Instagram, WhatsApp and currency integrations | Not started |
| 6 | Complete admin dashboard | Not started |
| 7 | Security, performance and testing | Not started |
| 8 | Deployment and production preparation | Not started |