---
name: product-planning
description: Works out what CampusRide should do before anything is built. Use this skill when defining or refining product behaviour, evaluating a feature idea, planning a user journey, prioritising MVP scope, or changing product requirements. It also applies to informal prompts such as "should we add...", "what happens if someone cancels?", or "do we need this in the first version?", and to requests to build something whose behaviour has not been agreed yet.
---

# Product planning

The goal is a small product that solves a real problem, with behaviour that is agreed before it is built. Changing a sentence in a plan is cheap, and changing a finished feature is not.

Scale the effort to the question. A small behaviour change may need a few sentences, while a new feature or journey needs every step below.

## 1. Understand the problem and what already exists

Do this before proposing anything.

- Read `docs/PRODUCT_REQUIREMENTS.md` and `docs/DECISIONS.md`. Read the source material in `reference/` too if it is there; it is not committed, so a fresh clone will not have it. If none of these cover the topic, say so.
- Check whether the topic is already settled. If the request conflicts with an approved requirement or decision, name it and ask whether the user wants to reopen it.
- State the problem in a sentence or two: who has it, when, and what goes wrong today. If the request names a solution ("add X"), work back to the need behind it, because a simpler answer may exist.
- Keep what you know from the documents and the user separate from what you are assuming.

## 2. Map roles, workflow, constraints, and edge cases

- **Roles:** who starts this, who else it affects, and who needs to know when something changes. Use the roles in the requirements. If a new one seems necessary, propose it rather than adding it.
- **Workflow:** go through the journey step by step, from what triggers it to how it ends. For each step, note what the user sees and does, and what the other people involved see.
- **Constraints:** what the assignment requires, what has already been decided, and anything the feature depends on outside the app.
- **Edge cases:** look for what breaks the normal path. Sharing a ride makes several people depend on each other, so ask what happens when someone changes their mind, does not turn up, acts at the same moment as someone else, or gives wrong information.

Edge cases are questions to settle with the user, not requirements to add on your own.

## 3. Separate the MVP from later work

For each piece of functionality, ask two questions. Without it, can a user still complete the core journey? Without it, does the product still meet the assignment? If both answers are yes, it is not MVP.

Sort the functionality into **MVP**, **Later**, and **Not planned**, with a one-line reason for each. For MVP items, describe the smallest version that solves the problem. What goes into the MVP is the user's decision, so present the sorting as a proposal.

## 4. Check the qualities that are easy to miss

Raise the ones that matter for this feature and skip the rest.

- **Usability:** Can a first-time user finish without help? What do they see when there is nothing to show, or while they wait?
- **Security:** Who may do this, and how does the app know it is them? How could someone misuse it?
- **Privacy:** Which personal details does it reveal, to whom, and for how long? Would less be enough? A planned trip shows where someone will be and when, so treat it as sensitive.
- **Persistence:** What must still be there after a refresh, a new login, or a restart? When should it be removed?
- **Error handling:** What does the user see when input is wrong, the connection fails, or someone else got there first? Can they recover?

## 5. Present options and trade-offs

- Offer two or three realistic options, including the simplest one and, where reasonable, not building it at all.
- For each, say in plain language what users gain, what it costs to build and maintain, and what it rules out later.
- Recommend one and say why. If a feature does not serve the problem from step 1, say that too.
- Leave technology choices out unless they change what users experience.

## 6. Resolve what is unclear

- Ask when the answer would change behaviour, scope, cost, security, data, or user experience. Do not ask what the documents already answer.
- Start with the few questions that block progress. Give each one your recommended answer and what depends on it, so that it is quick to reply to.
- Never present an assumption as a requirement. If you have to continue without an answer, label the assumption as one.

## 7. Record only what has been agreed

Keep proposals in the conversation while they are being discussed. Once the user has clearly agreed, invoke the `maintain-project-docs` skill before writing to `docs/`. It defines which file owns what and what counts as approval. If the discussion stops without agreement and the user wants to keep the options, that skill can record them as Proposed.

Write acceptance criteria as statements that someone can check by using the product, each with one clear outcome. The `verify-feature` skill tests against them.

Finish by listing what was agreed, what is still open, and what was deferred.
