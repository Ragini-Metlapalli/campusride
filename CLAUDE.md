# CampusRide

CampusRide is a college-focused cab-pooling application.

## Before planning or changing a feature

- Read the relevant files in `docs/` first: requirements in `PRODUCT_REQUIREMENTS.md`, decisions in `DECISIONS.md`, progress in `IMPLEMENTATION_PLAN.md`, tests in `TEST_PLAN.md`, and open problems in `KNOWN_ISSUES.md`.
- Treat approved requirements and decisions as authoritative. If a request conflicts with one, point out the conflict and ask. Never change agreed product behaviour silently.
- Use `reference/` (the assignment and the initial requirements draft) as source material for planning, not as a record of what has been approved. It is git-ignored and must stay out of Git.
- Inspect the existing code before making substantial modifications.

## Building

- Prefer simple, readable, maintainable implementations.
- Reuse before adding. Look for code, configuration, or text that already does the job, and extend it. Keep each rule, constant, type, and piece of shared logic in one place that every part of the app uses, so that the parts stay connected and cannot drift apart.
- `docs/DEVELOPMENT.md` describes how to add a page, an API route, a button, a form, or a table. Follow it, and update it when that changes.
- Do not invent APIs, dependencies, commands, or capabilities. Check them against the project, its documentation, or the available tools.
- Do not introduce libraries, services, dependencies, or complex architecture without first explaining why they are needed.
- Explain important technical decisions and their trade-offs in straightforward language.

## Ask first

- Ask before making decisions that materially affect functionality, architecture, cost, security, data, or user experience.
- Ask before taking destructive or irreversible actions.

## Verifying

- Verify changes with the relevant tests and checks. Do not assume that generated code works.
- Report actual test results, including failures, and state what remains unverified.
- When something fails, find the underlying cause instead of repeatedly applying superficial fixes.
- After modifying code, summarise what changed, why, and how it was validated.

## At the end of every phase

- Test everything that exists by then in one run, in a real browser, from the landing page and signing up to the newest feature. All finished phases count, with their edge cases and safeguards, not only the new one. `tests/browser/whole-journey.spec.ts` does the main path. Extend it in every phase, and then try to break the site by hand as well, on a computer and at the size of a phone.
- Record the run under TEST-97 in `docs/TEST_PLAN.md`, and say in the report what was gone through and what was not.
- Update the coverage and evidence tables in `reference/DEMO-PLAN.md`, and save the evidence it asks for.

## User experience

- Before designing or wording a screen, look at how real websites solve the same detail.
- Show the simple case. If a newcomer does not need a control, leave it out or move it out of the way, and explain rules behind a small info button instead of in the text.
- Write the way a person talks to a student: short sentences and everyday words, no rules and no technical terms. Read every sentence aloud before keeping it.
- On the site, people join a "ride", never a cab or a group, and nobody is called an organiser. DEC-26 in `docs/DECISIONS.md` lists these words.
- Use the words that people know from other websites, and the same word for an action and its result. A request is sent, accepted, declined, or cancelled, or it expires. So a button "Accept" leads to "Accepted".
- Always write "Today" and "Tomorrow" together with the date.
- Changes that arrive by themselves must never make a page flicker, jump, or go blank, also on a slow or lost connection.

## Before every commit or push

A change is ready to commit or push only after these steps, in this order:

1. Test it end to end with the `verify-feature` skill. Skip this step only when there is nothing to run, such as a documentation change.
2. Have the `change-reviewer` subagent review the whole change. Tell it what changed and which requirement it serves, but leave out your reasoning and your test results, so that its view stays independent.
3. Fix what it finds, then repeat steps 1 and 2 until the tests pass and nothing is left that must be fixed. If you disagree with a finding, put it to the user instead of dismissing it.
4. Report that the change is ready, with the test results and what the review found. Then run the commit or push, which asks the user for approval.

Any edit after the last review means the change is not ready yet. Commits that have already been through these steps can be pushed without another review.

## Project skills

The skills in `.claude/skills/` are not guaranteed to load on their own. When work matches one of these, invoke the skill before doing that work:

- `product-planning`: before defining or changing product behaviour, evaluating a feature idea, planning a user journey, or deciding MVP scope.
- `verify-feature`: after implementing, modifying, or reviewing a feature, and before calling it complete.
- `maintain-project-docs`: whenever requirements, decisions, implementation progress, test results, or known issues change.

## Documentation

- Keep `docs/` consistent with the project as it changes.
- Give each piece of information one home and link to it from elsewhere instead of repeating it.
- When a mistake, a correction from the user, or a surprise teaches something that would have helped earlier, record it in the learnings, using `maintain-project-docs`. What we have learned so far: @docs/LEARNINGS.md
