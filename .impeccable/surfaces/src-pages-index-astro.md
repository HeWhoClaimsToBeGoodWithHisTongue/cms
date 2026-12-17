---
version: 1
slug: "src-pages-index-astro"
primary_target: "src/pages/index.astro"
related_targets: ["src/pages/people","src/pages/board.astro","src/pages/calendar.astro","src/pages/stats.astro"]
---

# Rolodex app shell and screens

Scope: the whole authenticated app (Today, People, Person, Board, Calendar, Stats, reminders inbox). Visitor mode: Operate. Phone first; desktop gets a side rail and wider grids.

Audience and job: the single owner, on a phone, between plans. Primary tasks: see tonight and who's gone quiet, log contact in one tap, add a person or a date in seconds, rate a date afterwards, move people along the pipeline.

Constraints: shadcn/ui (radix-nova) components and standard controls; TanStack Query, Table and Form; copy is playful and lightly cheeky but never about the people being dated.

Memorable moment: a planned date shown as a big matchbook cover with the venue in poster type, and every past date rated in struck matches.

Unresolved: none.

## Direction contract

THESIS: Every date is a matchbook you kept: the venue printed big in two inks on coloured stock, rated by how many matches got struck. Refuses the category default of neutral grey cards, avatar rows and a lone pink accent.

OWN-WORLD: Oxblood shell (header, bottom bar, desktop rail) over a bone work ground; dark mode keeps the oxblood and drops the ground to warm soot. Matchbook stocks carry state and data: tomato, teal, mustard, kraft, ink. Poster condensed face only for the wordmark, venue titles and section heads; a sturdy grotesk for every label, input and number. Covers are flat two-ink fills with a ribbed kraft striker on one edge. Ratings are five match heads, struck ones charred. Corners 6px, hairline dividers, no gradients beyond the striker rib.

STORY: The owner opens Rolodex and knows tonight's plan and who has gone quiet; acts in one tap (talked today, add a date, rate the last one); browses people, drags them along the board, checks the month and the stats.

FIRST VIEWPORT: Phone 390: oxblood header with date kicker, Rolodex wordmark and reminder count. Then the next planned date as a full-width matchbook cover (venue in poster type ~44px, person and time, striker on the right edge). Then the most overdue nudge as a teal plate with a "Talked" action. Then "Kept matchbooks": the last three dates as small covers with struck-match ratings. Then "On deck" people list. Bottom bar: Today, People, Board, Calendar. The primary add action is a mustard button in the header. Desktop: oxblood left rail replaces the bottom bar; Today becomes two columns with stats on the right.

FORM: Matchbook Drawer, my #1 grounded candidate (taken as the pick over the rolled #7). seed:843dd4581a493163

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
