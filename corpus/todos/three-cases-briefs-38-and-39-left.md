---
title: Three cases that briefs 38 and 39 left
created: 2026-12-25
status: promoted
tags: [web]
---

# Three cases that briefs 38 and 39 left

Promoted on 2026-12-27 to [brief 40](../briefs/done/40-a-late-turning-on-takes-back-only-its-own-reminders.md).

All three were read in `web/src/account/actions.ts` by the builder and not run. Each needs two slow answers at once.

1. **A failed sign-out in another tab can lose its reminders.** A turning on in one tab that lost its turn, with its save
   on its way, takes back the browser's one subscription when the answer comes (`turnOnInTurn`). If the other tab's
   sign-out failed meanwhile and turned the reminders on again, those go too.
2. **A switch pressed on and off again, while an older attempt still hangs, can end on.** The older attempt is no longer
   the newest one, so nothing takes it back (`isToUndo`).
3. **Without Web Locks,** a turning on that starts while the logout is on its way isn't held back. Every browser the app
   is used with has them.

The first two leave a wrong switch and no lost data: the card shows what is true after its next look.
