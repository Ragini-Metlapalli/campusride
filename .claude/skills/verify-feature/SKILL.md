---
name: verify-feature
description: Checks with real evidence that a CampusRide feature works before it is called complete. Use this skill whenever a feature or fix has been implemented, modified, or reviewed and needs validation. That includes any time you are about to say something is done, working, fixed, or ready to commit, and any request to test, check, or try out a feature, even if nobody asks for verification by name.
---

# Verify a feature

A feature is verified when it has been run and seen to do what the requirements say. Code that looks right does not show that, and neither do passing tests that never touch the behaviour. Report what you observed, including when it is bad news.

## 1. Establish what should happen

- Find the acceptance criteria in `docs/PRODUCT_REQUIREMENTS.md`, related decisions in `docs/DECISIONS.md`, and any scenarios already in `docs/TEST_PLAN.md`.
- Write down the expected results before running anything. If you take them from the code instead, a bug becomes the expected behaviour.
- If the requirements do not say what should happen, ask, and continue with the parts that are clear.

## 2. Inspect the implementation

- Follow the change from where the user acts to where data is stored, and note what else uses the code that changed.
- List anything the requirements ask for that the code does not do, and anything the code does that nobody asked for.

## 3. Choose the checks

Always cover the main user journey from start to finish, the way a user would go through it. Then add the edge cases that apply:

- **Validation:** missing, malformed, duplicate, and boundary values. Check that the rules still hold when a request bypasses the interface.
- **Error handling:** when something fails midway, the user gets a clear message and no half-finished data is left behind.
- **Persistence:** the data is stored correctly and is still there after a reload and a restart.
- **Access control:** try the action signed out, as a different user, and in the wrong role. Send the request directly, because a hidden button is not protection.
- **Simultaneous use:** two people act on the same thing at once when only one should succeed.
- **Related features:** whatever else uses the changed code still works.

If a category does not apply, say so in a few words, so that nobody mistakes it for something you forgot.

## 4. Run them

- Find the project's real commands in its README, configuration, or scripts instead of guessing them. If no automated tests cover this behaviour, say so.
- Run the relevant automated checks (tests, type checks, linting, build), then go through the main journey in the running application.
- Keep the exact commands and their output, or the steps you took and what you saw. The report and the test record both need them.
- Use made-up data. Ask before running anything that could affect real users, shared data, or a paid service.
- When you add a test for a fix, confirm that it fails without the fix. Otherwise it may not be testing anything.
- When a check fails, find the cause before changing anything. If you were only asked to review, report the failure and stop there. After a fix, rerun the failed check and anything the fix could have affected.

## 5. Report the results

Start with one verdict:

- **Verified:** every acceptance criterion was checked and passed.
- **Partly verified:** nothing failed, but something was not checked.
- **Not working:** at least one expected behaviour failed.

Then list each check with what was expected, what actually happened, and whether it passed, failed, or was not run. For a failure, include the error and how to reproduce it. For anything not run, say why and what it would take to run it.

Match the wording to the evidence. "I ran X and saw Y" is a result. "This should work" means that it has not been verified, so say that instead. Call the feature complete only when the verdict is Verified, or when the user has seen the gaps and accepted them.

## 6. Record the outcome

Before writing to `docs/`, invoke the `maintain-project-docs` skill, because it defines how results and issues are recorded. Then record:

- **In `docs/TEST_PLAN.md`:** results that will matter later, including failures. These are the acceptance criteria, edge cases, and regressions. Routine lint or build output does not need an entry.
- **In `docs/KNOWN_ISSUES.md`:** problems that remain unresolved, with the steps to reproduce them.
