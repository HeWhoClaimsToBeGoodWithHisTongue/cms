# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

One person: the owner, who is actively dating several people at once and wants to keep it straight. They're usually on their phone, often right after a date or in a gap in the day: logging how it went, checking who they haven't texted, seeing what's planned this week. Less often they sit down on a laptop to look at the whole board and the stats.

There are no other users, roles or sharing. Anyone else looking at the screen is an accident to be survived, not an audience.

## Product Purpose

Rolodex is a private dating CRM. It keeps the people (how you met, where things stand, notes, a photo), the dates (planned and past, with ratings and spend), and the follow-ups (reminders before dates, nudges when someone's gone quiet) in one place.

Success means the owner never forgets a name, a detail or a plan, never lets someone they like drift by accident, and can see at a glance who's where.

## Positioning

A normal contacts app or a spreadsheet can store the facts. Rolodex knows the shape of dating: a pipeline from matched to exclusive (with ghosted and ended as exits), dates as first-class events with a rating, "haven't spoken in N days" nudges, and stats on where the good matches come from.

## Operating Context

- Mobile-first web app, signed in with a single passphrase. Installed to the home screen or opened in a phone browser.
- Typical loops: add someone new after matching; drag them along the pipeline; plan a date (reminder fires beforehand); after the date, mark it happened, rate it, note the spend; tap "talked today" to push back the nudge.
- Desktop: scan the pipeline board, browse the people table, review the calendar and stats.
- Reminders arrive live in any open tab.

## Capabilities and Constraints

- Runs entirely on Cloudflare Workers: D1 (data), R2 (photos), KV (sessions, cache, rate limits), a Durable Object (reminder alarms and live updates).
- Built with Astro, React islands, shadcn/ui (radix-nova) and TanStack Query, Table and Form.
- Pipeline stages: Matched, Talking, Dating, Exclusive, then Ghosted and Ended as exits. Ghosted always says who went quiet: "They ghosted" (they went quiet on you) or "You ghosted" (you went quiet on them).
- Terminology: a "person" is someone being dated; a "date" is an outing with them (`outings` in code); a "nudge" is an automatic reminder after N days without contact.
- Single user, single passphrase. No accounts, no sharing, no social features.

## Brand Commitments

- Name in the UI: **Rolodex**.
- Voice: playful and lightly cheeky. It winks but is never crude, never mocks the people being dated, and never gets in the way of a task. Example: "Nobody new this week. Go say hi to someone."

## Evidence on Hand

- No real data ships with the product. Seed data is fictional and must stay obviously fictional.
- No logos or brand assets exist beyond the favicon.

## Product Principles

1. Fast capture beats completeness: logging a date or a new person should take seconds on a phone, with details optional.
2. Respect the people in it. Playful tone about the owner's life, never about the people being dated.
3. Private by default: nothing is shared, indexed or exposed, and the UI never assumes an audience.
4. Surface what needs attention: overdue nudges and upcoming dates come before history and stats.

## Accessibility & Inclusion

No product-specific requirement established beyond WCAG 2.2 AA, comfortable one-handed phone use, and touch targets sized for thumbs.
