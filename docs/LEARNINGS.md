# Learnings

This document records what we learned while working on CampusRide that would have helped to know earlier: mistakes, corrections, and surprises, each with what to do differently. Claude Code loads it at the start of every session.

## Entries

- **2026-12-25: Test instructions by running them, not by reading them.** The project skills looked correct on paper, but fresh test sessions showed one recording a command that had never been run and another skipping a step. After changing a skill, a subagent, or `CLAUDE.md`, try it in a new session on a throwaway copy of the project.
- **2026-12-25: Check that a test exercises what you think it does.** Our first tests of `CLAUDE.md` ran in Claude Code's scratchpad folder, where it deliberately does not load `CLAUDE.md`, so they proved less than we believed. Put test copies somewhere else, and confirm that the file loaded before trusting the result.
- **2026-12-25: The independent review finds what the author misses, in plans as well as in code.** Our own tests of the commit prompt passed, but the reviewer found that `git -C . push` got past it. In the Stage 2 plan it found two ways a student could be confirmed in two groups for one trip. Have a plan reviewed before building from it, and try the short and unusual forms of an input, not only the common ones.
- **2026-12-25: When a rule keeps failing review, replace it instead of patching it again.** The first "same journey" rule combined saved journeys, a distance, and an allowance around midnight. Fixing one gap opened another. A rule with a single comparison held up. If a second fix opens a new gap, look for a simpler design.
- **2026-12-25: Do not hand a limitation to the user.** A rule asked students to search two dates around midnight. The owner rejected it, and comparing hours instead of dates removed the problem. When a rule needs people to remember something, first look for one that does not.
- **2026-12-25: Check facts about the real environment before designing around them.** The sign-in plan assumed that the college uses Google for email. A lookup of its mail records pointed to Microsoft. If a fact can be checked in a minute, check it first.
