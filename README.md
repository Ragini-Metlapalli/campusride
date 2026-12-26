# CampusRide

CampusRide is a web application that helps students of IIIT Bangalore find others who are making the same trip at about the same time, and share a cab. It was built for an assignment about making college life better.

**Try it online:** <https://campusride-smoky.vercel.app>

## Status

Users can sign up, or sign in with a dummy account, which is a ready-made account with made-up data. They can see their profile and sign out. Finding, creating, and joining groups will be built next. Progress is tracked in the [implementation plan](docs/IMPLEMENTATION_PLAN.md).

## Try it on your computer

You need Node.js 22 and Docker.

1. Install the packages with `npm install`.
2. Copy `.env.example` to `.env.local`, and fill in the empty values. The file explains each one.
3. Start the database with `npm run db:start`, and create its tables with `npm run db:migrate`.
4. Mark the database as a demo database with `npm run demo:mark`. This is needed only once. The command in the next step deletes everything in the database, and a safety check makes sure that it only runs on databases with this mark, so real data cannot be deleted by accident.
5. Create the dummy accounts with `npm run demo:reset`, which also lists their email addresses.
6. Start the site with `npm run dev`, and open <http://localhost:3000>. Sign up, or sign in with a dummy account. The passwords of the dummy accounts are the ones you entered in `.env.local`.

## Commands

| Command | What it does |
|---|---|
| `npm run check` | Runs every check: linting, type checking, the rule tests, the build, and the browser tests. The database has to be running. Before the first time, run `npx playwright install chromium` to download the browser for the tests |
| `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:browser` | Each of these runs one check: linting, type checking, the rule tests, or the browser tests. The browser tests use the built site, so run `npm run build` first |
| `npm run demo:reset` | Puts the demo data back to its start state. Everything else in the database is deleted, including accounts that users created by signing up |
| `npm run db:generate` | Writes a migration after a change in `src/server/db/schema.ts`. A migration is a file with the commands that change the database tables |
| `npm run db:stop` | Stops the database and keeps its data |

## How the code is organised

| Folder | What belongs there |
|---|---|
| `src/app/` | Pages and API routes. `(public)` holds the pages for signed-out users, `(signed-in)` the pages for signed-in users |
| `src/components/` | Parts that several pages use |
| `src/rules/` | The rules of the app, as functions that do not use the database or the network, and the checks of what users enter |
| `src/server/` | Everything that uses the database. The tables are defined in `db/schema.ts` |
| `src/settings.ts`, `src/env.ts` | Every limit from the requirements, and the environment variables |
| `scripts/` | The scripts that apply migrations and reset the demo data |
| `tests/` | `rules/` holds the rule tests, which call the code directly (with Vitest). `browser/` holds the browser tests, which use the site as a person would (with Playwright). `steps/` holds shared actions, such as signing in, which the recording of the demo video can reuse |

When adding something:

- **A page** goes under `(signed-in)` and calls `requireUser()`. `src/proxy.ts` keeps signed-out users away from every page that `src/rules/paths.ts` does not list as public.
- **An API route** is wrapped in `apiRoute`, checks the data it receives with a schema from `src/rules/`, and answers with a `message` for the user if something is wrong. The sign-up route is an example.
- **A table** goes into `src/server/db/schema.ts`, followed by `npm run db:generate` and `npm run db:migrate`. `npm run demo:reset` then empties the new table as well, without a change to the script.
- **A limit on attempts**, such as the one for signing in, uses `countAttempt` in `src/server/attempts.ts`.

### Working on two tasks at the same time

Each task needs its own folder, test database, and port. Only one of the two should change the database tables, because migrations are numbered, and both tasks would use the same number. This example sets up a second folder for a task called `map`:

1. Create the folder with `git worktree add ../CampusRide-map -b map`, and run `npm install` in it.
2. Copy `.env.local` into the new folder. In the copy, end `TEST_DATABASE_URL` with `campusride_map_test`, set `TEST_PORT` to 3101, and set `BETTER_AUTH_URL` to `http://localhost:3001`.
3. Create the test database with `docker compose --env-file .env.local exec db createdb --username=campusride campusride_map_test`.
4. Start the site in the new folder with `npm run dev -- --port 3001`.

## Deployment

The live site is hosted on Vercel, and its database on Neon, a hosting service for PostgreSQL. [DEC-15](docs/DECISIONS.md#dec-15-technology) explains why these were chosen. As set in `vercel.json`, Vercel builds the site only from the `main` branch, and runs the pages and API routes in Singapore, close to the database. Each build first updates the tables of the live database.

The values of `DATABASE_URL`, `BETTER_AUTH_SECRET`, and `BETTER_AUTH_URL` for the live site are stored only in Vercel's settings. They do not belong in this repository or in a local file such as `.env.local`.

`npm run demo:live reset` puts the demo data on the live site back to its start state, with the passwords from `.env.local` for the dummy accounts. It needs [Neon's command-line tool](https://neon.com/docs/reference/neon-cli), signed in with an account that has access to the live database. A new live database first has to be marked as a demo database with `npm run demo:live mark`.

## Documentation

- [Product requirements](docs/PRODUCT_REQUIREMENTS.md)
- [Decisions](docs/DECISIONS.md)
- [Implementation plan](docs/IMPLEMENTATION_PLAN.md)
- [Test plan](docs/TEST_PLAN.md)
- [Known issues](docs/KNOWN_ISSUES.md)
- [Learnings](docs/LEARNINGS.md)

The entries in these documents have short IDs, which other documents and comments in the code refer to: `REQ` for a requirement, `DEC` for a decision, `TASK` for a task, `TEST` for a test scenario, and `ISSUE` for a known issue.

Some files mention a `reference/` folder. It holds the assignment and planning material, and is not part of this repository.

## Working with Claude Code

The project is built with Claude Code, an AI coding assistant. Its instructions for this project are in [CLAUDE.md](CLAUDE.md), and its skills, which are instructions for recurring tasks, are in [.claude/skills/](.claude/skills/). Open this folder itself in Claude Code, not a parent folder, so that both load at the start of the session.
