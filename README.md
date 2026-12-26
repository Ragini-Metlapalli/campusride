# CampusRide

CampusRide is a web application that helps students of IIIT Bangalore find others who are making the same trip at about the same time, and share a cab or an auto. It was built for an assignment about making college life better.

**Try it online:** <https://campusride-smoky.vercel.app>

## Status

Users can sign up, or sign in with a dummy account, which is a ready-made account with made-up data. They can search for groups that make the same trip, join one or start their own, and share it on WhatsApp. Organisers can also decide themselves who joins. A bell tells everyone what has happened. Once a group is full, being booked, or about to leave, its members see each other's phone numbers. Plans can change, too: members can leave or switch to another group, and organisers can change the group, remove someone, cancel it, or hand it over by leaving. Reports and an administrator's pages will be built next. Progress is tracked in the [implementation plan](docs/IMPLEMENTATION_PLAN.md).

## Try it on your computer

You need Node.js 22 and Docker.

1. Install the packages with `npm install`.
2. Copy `.env.example` to `.env.local`, and fill in the empty values. The file explains each one. The place search needs a free key from [Geoapify](https://www.geoapify.com/).
3. Start the database with `npm run db:start`, and create its tables with `npm run db:migrate`.
4. Mark the database as a demo database with `npm run demo:mark`. This is needed only once. The command in the next step deletes everything in the database, and a safety check makes sure that it only runs on databases with this mark, so real data cannot be deleted by accident.
5. Create the dummy accounts and their groups with `npm run demo:reset`, which also lists the email addresses.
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
| `src/server/` | Everything that uses the database or another service. The tables are defined in `db/schema.ts` |
| `src/settings.ts`, `src/env.ts` | Every limit from the requirements, and the environment variables |
| `scripts/` | The scripts that apply migrations and reset the demo data |
| `tests/` | `rules/` holds the rule tests, which call the code directly (with Vitest). `browser/` holds the browser tests, which use the site as a person would (with Playwright). `steps/` holds shared actions, such as signing in, which the recording of the demo video can reuse |

When adding something:

- **A page** goes under `(signed-in)` and calls `requireUser()`. `src/proxy.ts` keeps signed-out users away from every page that `src/rules/paths.ts` does not list as public. A function that reads data for a page is wrapped in `withoutValues`, so that an error cannot take personal data into the log.
- **An API route** is wrapped in `userRoute`, or in `apiRoute` if it has to work for signed-out users. It checks the data it receives with a schema from `src/rules/`, and calls a function in `src/server/` that does the work. If something is wrong, it answers with a `message` for the user. The route that creates a group, `src/app/api/groups/route.ts`, is an example.
- **An action that changes who is in a group** runs inside `changeMembers` in `src/server/memberships.ts`. It first locks what [DEC-18](docs/DECISIONS.md#dec-18-every-membership-change-is-one-locked-transaction) lists for it, always the student before the groups, and only then checks whether it may go ahead. If not, it throws a `Refusal` with the message for the user, and everything it has done so far is undone. `joinGroup` in `src/server/groups.ts` is an example. It tells people about the change with `notify`, in the same transaction. Only what happened is saved, and `wordsFor` in `src/rules/notifications.ts` puts it into words.
- **One person's seat ends** only in `endMembership`, and a group, with everyone's seats, only in `closeGroup`, both in `src/server/leaving.ts`. Answering requests is in `src/server/requests.ts`, and everything else that only an organiser may do is in `src/server/managing.ts`. There, `lockOwnGroup` locks the group and refuses everyone else. An action about one person, such as removing them, locks that person first.
- **A question before something that others notice** is a page with the `Question` component, and gets a line in `Manage` on the page of the group. Only the link for switching is elsewhere, in `YourGroups`, and the form for a new group asks by itself. Its `ActionButton` sends along what the page has said (`body`), and goes on to another page once it has worked (`leadsTo`). If something has changed that matters, the server refuses with `agree`, which the next press sends back.
- **A button that does something on the server**, such as joining a group or accepting someone, is an `ActionButton`. It brings the page up to date afterwards. The buttons inside the same `Actions` share one `ActionMessage`, where they say what went wrong. In a list, every row has its own `Actions` with `isRow`, and one line that is always there for the message, so that nothing moves when it comes or goes. An `ActionButton` stays part of the page when it is not offered any more, because its answer can still be on its way.
- **A form** uses `Field` for its fields and `send` for talking to the API. `problemsOf` turns the result of a check into one message for each wrong field, and `useProblems` shows them and leads to the first one. `useEarlyInput` keeps what someone has entered before the code of the page has loaded, and `useDraft` what they have entered when they leave the page and come back, for each user separately. The browser and the server check the same schema.
- **A date or a time** goes through `src/rules/time.ts`, which works with Indian time everywhere.
- **A table** goes into `src/server/db/schema.ts`, followed by `npm run db:generate` and `npm run db:migrate`. `npm run demo:reset` then empties the new table as well, without a change to the script.
- **A database rule that Drizzle cannot describe**, such as a trigger, goes into a migration of its own. `npx drizzle-kit generate --custom --name=<name>` creates an empty one. `drizzle/0002_membership_rules.sql` is an example.
- **A limit on attempts**, such as the one for signing in, uses `countAttempt` in `src/server/attempts.ts`.

### Working on two tasks at the same time

Each task needs its own folder, test database, and port. Only one of the two should change the database tables, because migrations are numbered, and both tasks would use the same number. This example sets up a second folder for a task called `map`:

1. Create the folder with `git worktree add ../CampusRide-map -b map`, and run `npm install` in it.
2. Copy `.env.local` into the new folder. In the copy, end `TEST_DATABASE_URL` with `campusride_map_test`, set `TEST_PORT` to 3101, and set `BETTER_AUTH_URL` to `http://localhost:3001`.
3. Create the test database with `docker compose --env-file .env.local exec db createdb --username=campusride campusride_map_test`.
4. Start the site in the new folder with `npm run dev -- --port 3001`.

## Deployment

The live site is hosted on Vercel, and its database on Neon, a hosting service for PostgreSQL. [DEC-15](docs/DECISIONS.md#dec-15-technology) explains why these were chosen. As set in `vercel.json`, Vercel builds the site only from the `main` branch, and runs the pages and API routes in Singapore, close to the database. After a successful build, Vercel updates the tables of the live database, and then puts the new version online. If a build fails, nothing changes.

The values of `DATABASE_URL`, `BETTER_AUTH_SECRET`, and `BETTER_AUTH_URL` for the live site are stored only in Vercel's settings. They do not belong in this repository or in a local file such as `.env.local`. The live site also needs `GEOAPIFY_API_KEY` in Vercel's settings, which can be the same key as the local one. If one of these values is missing, a deployment stops before it changes anything, and the site stays as it was.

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
