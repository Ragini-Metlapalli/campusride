---
name: maintain-project-docs
description: Keeps the CampusRide documentation in docs/ accurate, consistent, and free of duplication. Use this skill whenever product requirements, decisions, implementation progress, test results, or known issues change. That includes a requirement being agreed or revised, a decision being proposed, approved, or reversed, a task being started or finished, tests being run, a bug or limitation being found or resolved, and a mistake or correction worth remembering. Also use it when asked to record, update, or cross-check any of these, even if nobody mentions the docs by name.
---

# Maintain project docs

The files in `docs/` are what everyone, including a future Claude session, relies on to know what was agreed, what is built, and what works. A wrong entry does more harm than a missing one, so record only what actually happened, and record it in one place.

## Workflow

1. **Establish what changed.** Identify the event (something agreed, proposed, built, tested, found, or fixed) and the evidence for it: the user's words, the diff, or the test output.
2. **Read before writing.** Open the file that owns the information and look for an entry on the same subject. Update that entry, and add a new one only if there is none.
3. **Edit the owning file**, following the rules below for that kind of information.
4. **Update what points to it.** Fix links and statuses in other files that the change has made out of date.
5. **Check for inconsistencies**, then **summarise the changes**, as described at the end.

## Where information belongs

| File | Owns |
|---|---|
| `PRODUCT_REQUIREMENTS.md` | Product problem, users, features, user journeys, business rules, MVP scope, acceptance criteria |
| `DECISIONS.md` | Important product and technical decisions: alternatives considered, rationale, trade-offs, status |
| `IMPLEMENTATION_PLAN.md` | Agreed phases, dependencies, tasks, completion criteria, and progress against them |
| `TEST_PLAN.md` | Test scenarios, expected results, edge cases, actual results |
| `KNOWN_ISSUES.md` | Unresolved bugs, limitations, risks, and pending decisions |
| `LEARNINGS.md` | Mistakes, corrections, and surprises worth remembering, with what to do differently |
| `DEVELOPMENT.md` | How to add something to the code, such as a page, an API route, a form, or a table |

Write the detail once, in the file that owns it, and link to it from anywhere else. When one event touches several files, split it by ownership:

- **An approved decision changes product behaviour:** the reasoning goes in `DECISIONS.md`, and the resulting rule in `PRODUCT_REQUIREMENTS.md`.
- **A test fails:** the result goes in `TEST_PLAN.md`, and the bug in `KNOWN_ISSUES.md`.
- **A decision is pending:** the options and trade-offs go in `DECISIONS.md` as Proposed. `KNOWN_ISSUES.md` gets one line linking to it, so that everything unresolved can be seen in one place.

Give each requirement, decision, task, test, and issue a short stable ID (`REQ-1`, `DEC-1`, `TASK-1`, `TEST-1`, `ISSUE-1`) so that entries can refer to each other. Never renumber or reuse an ID, because other files point to it.

## Requirements and decisions

Change `PRODUCT_REQUIREMENTS.md` and `IMPLEMENTATION_PLAN.md` only to reflect what has been approved. A requirement needs its own decision entry only when there were real alternatives or the reasoning will matter later.

Every decision has one status: **Proposed**, **Approved**, **Rejected**, or **Superseded**.

Mark a decision Approved only when the user has clearly agreed to that specific option, for example "yes, go with the second one". These do not count as approval:

- your own recommendation, or the user not objecting to it
- tentative interest, such as "sounds good in theory" or "we're leaning towards that"
- code that already works that way

If you cannot tell, record it as Proposed and ask. Once something is marked Approved, later work gets built on it and nobody thinks to question it.

For each decision, record its status (with the date and who approved it, once approved), the problem that forced the choice, the options considered with their trade-offs, the choice and its rationale, and the requirements it affects.

When an approved decision is reversed, keep the original entry, mark it "Superseded by DEC-n", and write a new one. The history of why something changed is often what people need later.

## Implementation progress

Use the status that matches the evidence, not the intention:

- **Not started**
- **In progress:** say what is finished and what remains.
- **Implemented, not verified:** the code is written, but its completion criteria have not been checked.
- **Done:** every completion criterion is met, with passing results in `TEST_PLAN.md`. If the user accepted a gap, link to it in `KNOWN_ISSUES.md`.
- **Blocked:** link to the issue or pending decision that blocks it.

Do not add tasks for work nobody has agreed to. Do not add time estimates or target dates.

## Test results

Record a result only for a test that was actually run. Until then a scenario stays **Not run**. Reading the code and expecting it to pass is not a run.

For each run, record the result (Pass or Fail), the date, how it was run (the command or the manual steps), and what was observed. Quote a command exactly as it was run. If it is too long to quote, describe what it did, and do not write down a tidier command that was never run. If the user ran the test and told you the outcome, say that it was reported by the user.

When the code behind a passing test changes, mark the result as needing a rerun, because it no longer describes the current code. When a failed test later passes, keep a note of the earlier failure and link to its issue.

## Closing issues

Close an issue when there is evidence that it is resolved: a passing retest for a bug, or an approved decision for a pending one. A fix that has been written but not tested is not enough.

Move the entry to a Resolved section in `KNOWN_ISSUES.md` instead of deleting it. Keep its ID, and add the date, the cause, what resolved it, and a link to the test or decision. If the problem returns, reopen the same entry so that its history stays together.

If the user chooses to live with a problem, it is not resolved. Keep it open as an accepted limitation, with the reason.

## Learnings

Add an entry when a mistake, a correction from the user, or an unexpected result cost time and knowing it earlier would have prevented that. Routine work does not belong here. Give the date, what happened, and what to do next time, in two or three sentences that are specific enough to act on.

Every session loads this file, so keep it short. Merge entries that say the same thing, and delete ones that no longer apply. When a learning becomes a standing rule, move it to `CLAUDE.md` or the skill it concerns instead of keeping both.

## Checking for inconsistencies

After an update, check the entries you touched and the ones linked to them. When asked for a full review, check everything. Look for:

- a requirement that contradicts an approved decision, or an approved decision that the requirements do not reflect yet
- a Proposed decision that another file treats as settled
- tasks outside the agreed MVP scope, or MVP features with no task
- a task marked Done without passing tests, or expected results that differ from the acceptance criteria
- a failing test with no open issue, or a resolved issue whose test still fails
- the same detail written out in two files, or a link to an ID that does not exist

What to do depends on the kind of problem:

- **Out of date:** a broken link, a status that the recorded results contradict, a failing test with no issue, or an approved decision that was never carried over. Fix it and list it in the summary.
- **In conflict:** two files disagree about what was agreed. Quote both to the user and ask which is right. Do not pick one, because that could undo a real decision.

If the user asked only for a review, report everything first and offer to make the fixes.

## When to ask

Ask before writing when:

- you cannot tell whether something was approved or only discussed
- the change would remove or contradict an approved requirement or decision
- it is unclear whether something belongs in the MVP or later

Ask about the specific entry ("Is DEC-4 approved, or still open?"), and finish the updates that do not depend on the answer.

## Summarising the changes

Finish with a short summary. Leave out any line that does not apply:

- **Updated:** each file, with the entries added or changed and their status
- **Inconsistencies:** what you found, and whether you fixed it
- **Needs your answer:** anything recorded as Proposed, or left out until the user replies
