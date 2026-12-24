---
title: Three sign-out cases that brief 37 left
created: 2026-12-24
status: promoted
tags: [web, push, fix]
---

# Three sign-out cases that brief 37 left

Promoted on 2026-12-24 to [brief
38](../briefs/done/38-a-late-answer-leaves-the-reminders-off-once-the-page-said-off.md) and [brief
39](../briefs/todo/39-turning-the-reminders-on-and-signing-out-take-turns.md).

Found by the builder of brief 37. The first was reproduced in a walk with two tabs; the other two were read in the
code.

**1. Two tabs.** One tab turns the reminders on while another signs out. If the first tab's save reaches the server
between the other tab's delete and its logout, the subscription and its row stay after the sign-out. Brief 37's wait
holds inside one tab only. A repair needs something the tabs share, such as a Web Lock around turning on and signing
out, and it reaches into `web/src/account/Notifications.tsx`.

**2. Settings.** Turning the reminders on in Settings and pressing "Sign out" at once looks like the same race inside
one tab: `Notifications.tsx` turns push on by its own call, which the sign-out doesn't wait for.

**3. A slow answer after the notice.** Turning the reminders back on counts as failed after five seconds, and the
notice then says they are off. An answer that comes later still counts, unless a sign-out is under way, so they can be
on again although the page said off. Only the card in Settings shows it.

**To settle.** Whether one lock covers 1 and 2, and for 3 whether a late answer is undone or the notice is corrected.

**Not tried by brief 37:** a real phone, a real push service, and the browser specs.
