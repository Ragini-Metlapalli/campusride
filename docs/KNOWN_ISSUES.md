# Known Issues

This document tracks what is still unresolved: bugs, limitations, risks, and pending decisions. Resolved issues stay here with a note of how they were resolved.

## Pending decisions

None at the moment.

## Risks

### ISSUE-6: Too few groups at the start

With few groups, most searches find nothing, and students go back to WhatsApp. DEC-13 is the main answer. Starting with one college and one busy travel date also helps.

### ISSUE-7: Place search may miss some places

It uses open map data. In a trial of ten places in India on 25 December 2026, nine were found in the right spot. The brand name of an exam centre was not. The adjustable pin is the way out. The search has not been tried with Geoapify itself yet.

### ISSUE-8: Approvals can be slow

Notifications appear only inside the app, so an organiser who does not open it does not see requests. Open groups avoid this, and are the default.

### ISSUE-13: The rule against a second seat is not proven on Neon

DEC-19 relies on a PostgreSQL feature that Neon lists as supported. It has not been tried there. If it does not work, the locks of DEC-18 still enforce the rule.

## Limitations

### ISSUE-9: Phone numbers can still be collected

Someone could take the last seat of a group, read the numbers, and leave. An organiser could see them early by starting the booking, or by lowering the seats to the current number of members, and then going back. The members are told each time, and can report it.

### ISSUE-10: Phone numbers are not checked

Checking them by SMS costs money, so a student can enter a wrong number.

### ISSUE-11: Dummy accounts are shared

Everyone who has the passwords sees and changes the same made-up data, including the administrator account. The demo data script puts everything back.

### ISSUE-14: Free services have limits

- Vercel Hobby is for personal, non-commercial use.
- Neon Free sleeps after 5 idle minutes, so the first page after a break is slower. It includes about 400 hours awake a month.
- Geoapify Free allows 3,000 searches a day and 5 a second.
- OpenFreeMap gives no guarantee. If the map does not load, places can still be chosen from the suggestions.

### ISSUE-15: Nothing for trips within the next hour

Groups close before departure (REQ-12), so CampusRide cannot help someone who wants to leave right away.

### ISSUE-16: Two nearby places can count as one journey

This is the accepted cost of [DEC-4](DECISIONS.md#dec-4-compare-distance-and-hours-not-dates).

## Resolved

- **ISSUE-3:** Sharing a group on WhatsApp was undecided. Resolved on 26 December 2026: the owner approved [DEC-13](DECISIONS.md#dec-13-share-a-group-on-whatsapp).
- **ISSUE-1, ISSUE-2, ISSUE-4, ISSUE-5, and ISSUE-12:** Swapping groups, two labels on a group, the copy for real students, details that change while someone is joining, and the technical design were undecided. Resolved on 26 December 2026: the owner approved DEC-5, DEC-7, and DEC-16 to DEC-20.
