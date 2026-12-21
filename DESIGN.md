---
name: Rolodex
description: A private little black book where every date is a matchbook you kept.
colors:
  shell-oxblood: "#4a1a1d"
  shell-oxblood-night: "#3a1417"
  shell-raised: "#5e2428"
  shell-cream: "#f4efe6"
  shell-dusk: "#c9a9a2"
  bone-ground: "#f2ece2"
  paper-card: "#fbf8f3"
  bone-tint: "#e7ddcf"
  bone-muted: "#e9e1d5"
  hairline: "#ddd2c3"
  input-edge: "#cfc1ae"
  soot-ink: "#211a17"
  ink-quiet: "#6e5f55"
  soot-ground: "#16110f"
  soot-card: "#211a17"
  soot-hairline: "#3a2e28"
  soot-cream: "#f1e9dd"
  soot-quiet: "#b3a496"
  stock-tomato: "#c2381f"
  on-tomato: "#fff7e8"
  stock-teal: "#1f6f78"
  on-teal: "#f4efe6"
  stock-mustard: "#e5b33a"
  on-mustard: "#211a17"
  stock-kraft: "#c4a47a"
  on-kraft: "#211a17"
  stock-ash: "#6b625c"
  on-ash: "#ffffff"
  stock-claret: "#7a2e33"
  on-claret: "#f4efe6"
  stock-ink: "#211a17"
  on-ink: "#f4efe6"
  second-ink-gold: "#f6d27a"
  striker-kraft: "#b08a5b"
  striker-rib: "#8c6a42"
  focus-teal: "#1f6f78"
  focus-teal-night: "#4fa3ad"
  destructive: "#b8321f"
  destructive-night: "#e36a52"
  chart-accent: "#c2381f"
  chart-accent-night: "#e36a52"
  chart-line: "#1f6f78"
  chart-line-night: "#4fa3ad"
typography:
  display-hero:
    fontFamily: "Anton, Work Sans Variable, sans-serif"
    fontSize: "3.25rem"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "0.04em"
  display-cover:
    fontFamily: "Anton, Work Sans Variable, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 400
    lineHeight: 0.95
    letterSpacing: "0.01em"
  headline:
    fontFamily: "Anton, Work Sans Variable, sans-serif"
    fontSize: "2rem"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "0.02em"
  wordmark:
    fontFamily: "Anton, Work Sans Variable, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "0.04em"
  section-head:
    fontFamily: "Anton, Work Sans Variable, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "0.05em"
  title:
    fontFamily: "Work Sans Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.5
    fontFeature: "ss01"
  body:
    fontFamily: "Work Sans Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.95rem"
    fontWeight: 500
    lineHeight: 1.375
    fontFeature: "ss01"
  body-sm:
    fontFamily: "Work Sans Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.43
    fontFeature: "ss01"
  label-tag:
    fontFamily: "Work Sans Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "0.08em"
rounded:
  tick: "3px"
  mark: "5px"
  md: "6px"
  lg: "8px"
  full: "9999px"
spacing:
  hair: "4px"
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "20px"
  xl: "32px"
  touch: "40px"
components:
  button-primary:
    backgroundColor: "{colors.shell-oxblood}"
    textColor: "{colors.shell-cream}"
    rounded: "{rounded.md}"
    padding: "0 14px"
    height: "40px"
  button-add:
    backgroundColor: "{colors.stock-mustard}"
    textColor: "{colors.on-mustard}"
    rounded: "{rounded.md}"
    height: "40px"
  button-outline:
    backgroundColor: "{colors.bone-ground}"
    textColor: "{colors.soot-ink}"
    rounded: "{rounded.md}"
    padding: "0 14px"
    height: "40px"
  input:
    backgroundColor: "transparent"
    textColor: "{colors.soot-ink}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "44px"
  stage-tag:
    typography: "{typography.label-tag}"
    rounded: "{rounded.tick}"
    padding: "0 8px"
    height: "24px"
  matchbook-cover:
    backgroundColor: "{colors.stock-tomato}"
    textColor: "{colors.on-tomato}"
    typography: "{typography.display-cover}"
    rounded: "{rounded.md}"
    padding: "20px 16px 20px 20px"
  person-mark:
    backgroundColor: "{colors.stock-teal}"
    textColor: "{colors.on-teal}"
    rounded: "{rounded.mark}"
    size: "40px"
  nudge-plate:
    backgroundColor: "{colors.stock-teal}"
    textColor: "{colors.on-teal}"
    rounded: "{rounded.md}"
    padding: "12px 12px 12px 16px"
  list-card:
    backgroundColor: "{colors.paper-card}"
    textColor: "{colors.soot-ink}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
  shell-nav-item-active:
    backgroundColor: "{colors.shell-raised}"
    textColor: "{colors.stock-mustard}"
    rounded: "{rounded.md}"
    height: "40px"
---

# Design System: Rolodex

## Overview

**Creative North Star: "The Matchbook Drawer"**

Rolodex is a drawer of matchbooks kept from good nights out. Every planned or past date is printed as a matchbook cover: a flat field of coloured stock, the venue set big in condensed poster type, a second ink for the time stamp, and a ribbed kraft striker down the right edge. Around the drawer sits an oxblood shell (phone header, bottom bar, desktop rail) holding a warm bone work ground with paper cards. In dark mode the shell stays oxblood and the ground drops to warm soot, so the app reads as the same object under lamplight, not as a different theme.

The density is personal-tool density: one-handed on a phone, a short scroll of a few strong objects (the next cover, a nudge plate, a row of kept covers, a hairline list) rather than a dashboard grid. Colour carries meaning, never decoration. A stock means a relationship stage on a tag or a person mark, or it is the printed cover of a date. Everything that is not a matchbook stays quiet: paper cards, hairline dividers, a sturdy grotesk.

The direction rejects the dating-app default of neutral grey cards, round avatar rows and one lone pink accent.

**Key Characteristics:**
- Oxblood shell around a bone ground (soot at night); the shell never changes colour with the theme.
- Seven matchbook stocks, each with a paired AA ink and a second ink for display type.
- Anton for poster moments only; Work Sans Variable for every label, input and number.
- Flat two-ink fills; the striker rib is the one texture in the system.
- Ratings are five paper matches, struck ones charred.
- People are marked by tiny matchbooks, not round avatars.
- 40px touch targets on phones, tightening to 36px at desktop widths.

## Colors

A printer's palette: oxblood and bone for the room, saturated flat stocks for the things you kept, kraft for the striker.

### Primary
- **Oxblood** (shell-oxblood): The shell surface (mobile header, bottom bar, desktop rail, login page) and the default filled button in light mode. Night shell darkens to shell-oxblood-night but stays oxblood. Shell-raised marks the active rail item and rail hovers; shell-dusk is resting nav text; shell-cream is shell text.
- **Mustard** (stock-mustard): The add action and every "do it now" button (header add button, "Talked today" on the nudge plate, login submit), the active nav item text on the shell, and the dark-mode primary. It is the one colour that means "act".

### Secondary: Matchbook stocks
Each stock is always set with its own `on-*` ink, which passes WCAG AA for small text.
- **Tomato** (stock-tomato / on-tomato): Dating stage; cover stock and the Today hero's fallback stock; unstruck match heads; the input caret.
- **Teal** (stock-teal / on-teal): Talking stage; cover stock (never on the Today hero, where the nudge plate owns it); the nudge plate; also the light focus ring.
- **Mustard** (stock-mustard / on-mustard): Exclusive stage; cover stock.
- **Kraft** (stock-kraft / on-kraft): Matched stage; cover stock (never on the Today hero, where the kraft striker would vanish into it); the unstruck match stick.
- **Ash** (stock-ash / on-ash): Ghosted stage only. Never prints a cover.
- **Claret** (stock-claret / on-claret): Ended stage only. Never prints a cover.
- **Ink** (stock-ink / on-ink): Cover stock only; no stage uses it.

Seven stocks in the system, five for covers. Covers draw from tomato, teal, mustard, ink and kraft, picked by a stable hash of the date so one date always prints the same colour. Ash and claret belong to the Ghosted and Ended stages and never print a cover. The Today hero cover additionally refuses teal and kraft and falls back to tomato when the hash lands on either.

Person marks (people list, board cards, inbox and calendar-agenda reminders, Stats leaderboard, person page) always print in the person's current stage stock, never a hashed or fixed colour.

Contract vs build: the direction contract names five stocks (tomato, teal, mustard, kraft, ink), and those five are exactly the cover stocks. The build adds ash and claret so all six relationship stages get a distinct stock; they are stage colours only and stay off covers.

### Tertiary: Second inks and striker
- **Second ink** (set per stock as `--ink-2`): second-ink-gold on tomato, teal and ash; oxblood on mustard and kraft; mustard on claret and ink. Every pair is at least 3:1, the large-text floor.
- **Striker** (striker-kraft with striker-rib): The ribbed edge on covers and person marks, darkened one step at night.

### Neutral
- **Bone ground** (bone-ground): The page background in light mode.
- **Paper card** (paper-card): Cards, lists, popovers, cover footers.
- **Bone tint / bone muted** (bone-tint, bone-muted): Secondary buttons, hover rows, skeletons.
- **Hairline** (hairline) and **input edge** (input-edge): Dividers and card borders; field borders and the scrollbar thumb.
- **Soot ink** (soot-ink) and **quiet ink** (ink-quiet): Body text and secondary text.
- **Soot ground / card / hairline / cream / quiet**: The dark-mode counterparts of the above.

### Charts
Charts use one hue per view: chart-accent for bars and fills, a pale mix of the accent (18% on the paper card, 22% on the soot card) as the track, and chart-line for a line series. Night values are chart-accent-night and chart-line-night.

### Named Rules
**The Stock Means Something Rule.** A stock colour appears only as a stage (tag, person mark, board column), as a printed date cover, or as the nudge plate. It is never a decorative accent on a plain card.

**The Paired Ink Rule.** A stock fill always carries its `on-*` ink for small text. The second ink is for display-size type only (the small-cover title, the cover time stamp), never for body text.

**The One Hue Chart Rule.** A chart uses one hue per view (accent + track, or a single line). The stocks failed categorical chart validation and are not a chart palette. The legacy `--chart-1..5` tokens are not to be used.

**The Shell Holds Rule.** The oxblood shell survives the dark theme. Only the work ground switches between bone and soot.

## Typography

**Display Font:** Anton (with Work Sans Variable, sans-serif)
**Body Font:** Work Sans Variable (with ui-sans-serif, system-ui, sans-serif), stylistic set `ss01` on
**Numbers:** Work Sans with `tabular-nums` wherever figures align (times, counts, stats)

**Character:** A condensed poster face, always uppercase, printed like the type on a bar's matchbook, beside a sturdy, friendly grotesk that does all of the actual work.

### Hierarchy
- **Display hero** (Anton, 3.25rem, line-height 1, 0.04em, uppercase): The login wordmark only.
- **Display cover** (Anton, 2.5rem rising to 2.75rem at sm, line-height 0.95, 0.01em, uppercase, balanced): Venue title on a large matchbook cover. Medium covers 1.75rem; small covers 1.25rem in the second ink.
- **Cover stamp** (Anton, 1.6rem, line-height 1, 0.03em, uppercase, second ink): The "Tonight 8:30pm" time stamp on a large cover.
- **Headline** (Anton, 2rem rising to 2.5rem at md, line-height 1, 0.02em, uppercase): Page titles and empty-state statements ("Nothing lined up").
- **Wordmark** (Anton, 1.75rem, 0.04em, uppercase): "Rolodex" in the mobile header; 2rem in the rail.
- **Section head** (Anton, 1.25rem, 0.05em, uppercase): "Kept matchbooks", "Coming up", "On deck".
- **Title** (Work Sans 600, 1rem): List row primary text, person names.
- **Body** (Work Sans 500, 0.95rem, snug): Cover subtitles, nudge copy, nav labels on the rail. Long text wraps at 40ch.
- **Body small** (Work Sans 400, 0.875rem): Secondary row text, stats labels, meta.
- **Label tag** (Work Sans 700, 11px, 0.08em, uppercase): Stage tags. Bottom-bar labels are 11px semibold sentence case.

### Named Rules
**The Poster Only Rule.** Anton sets the wordmark, venue titles, cover time stamps, page titles and section heads. It never sets labels, buttons, inputs, list rows or figures in tables.

**The Always Uppercase Rule.** Anton is always uppercase with positive tracking (0.01em on tight cover titles up to 0.05em on section heads). Work Sans is sentence case except the stage tag.

## Layout

Phone first. Main content sits in a column with 16px side gutters (24px at sm, 32px at md), 20px top padding and 128px bottom padding on phones to clear the fixed 64px bottom bar and safe area. The mobile header is a sticky 56px oxblood bar with the wordmark at left and the reminder bell and mustard add button at right.

At md (768px) the bottom bar and header give way to a sticky 240px oxblood rail (wordmark, six nav items, "Home & travel", theme switch, "Lock the book"), and content caps at 72rem. Page titles and the bell and add buttons move into the content header.

Today is a single column on phones and two columns at lg (1024px): the main column plus a 20rem aside for stats. Sections stack with a 32px gap; heads sit 12px above their content. Kept covers run in a three-column grid (four at sm and xl) with 12px gaps.

Spacing is built on a 4px step: 8 and 12px inside components, 16px card padding, 20px for large cover padding, 32px between sections.

**The Thumb Rule.** Every tap target is at least 40px on phones (buttons, icon buttons, nav rows, rating matches), tightening to 36px at md and up where a pointer is likely.

## Elevation & Depth

The system is flat at rest except for its printed objects. Paper cards and lists use a hairline border and no shadow. Matchbook covers cast a soft, oxblood-tinted shadow that falls below them like a matchbook lying on a table, and lift 2px on hover. A card picked up on the board gets a deeper lift and tilts two degrees. Modals and popovers use the primitives' stock shadows. There are no gradients apart from the striker rib.

### Shadow Vocabulary
- **Matchbook rest** (`box-shadow: 0 14px 28px -18px rgb(74 26 29 / 0.65)`): Under every matchbook cover.
- **Board card hover** (`box-shadow: 0 6px 14px -10px rgb(74 26 29 / 0.45)`): A board card under the pointer.
- **Board card lifted** (`box-shadow: 0 22px 36px -16px rgb(74 26 29 / 0.55)`, rotated -2deg when motion is allowed): The drag overlay.
- **Login sheet** (`box-shadow: 0 20px 40px -24px rgb(0 0 0 / 0.6)`): The password card on the oxblood login page.

### Named Rules
**The Only Objects Cast Rule.** Shadows belong to physical things (covers, a card in hand). Lists, panels and plates sit flat on hairlines.

## Shapes

Corners are a modest 6px (`--radius: 0.375rem`) on covers, cards, buttons, inputs, plates and nav items. Smaller printed bits get tighter corners: person marks 5px, stage tags and calendar chips 3px, the theme switch segments 4px. Pills (full radius) are reserved for the "Sample data" chip, badges and progress tracks.

The recurring silhouette is the matchbook: a rectangle of stock with a ribbed striker strip down its right edge (20px on large and medium covers, 12px on small covers, 3 to 8px on person marks). The rib is a repeating 3px/2px kraft stripe. Dividers are 1px hairlines.

## Components

### Buttons
Sturdy and plain; the colour does the talking.
- **Shape:** gently rounded (6px).
- **Primary:** oxblood fill with cream text in light mode, mustard with soot text in dark; 40px tall with 14px sides on phones, 36px at md. Hover drops to 80% fill; press nudges down 1px.
- **Add / act:** mustard fill with soot text: the header add button, "Talked today", the login submit. Hover goes to 85% mustard.
- **Outline / ghost / secondary:** bone ground with a hairline border, or no fill, gaining bone muted on hover.
- **Focus:** a 2px teal outline offset 2px (`--ring`), or a 3px ring at 50% on primitives.

### Chips: Stage Tag
- **Style:** a solid block of the stage's stock with its paired ink, 24px tall, 8px sides, 3px corners, 11px bold uppercase at 0.08em.
- **Stages:** matched kraft, talking teal, dating tomato, exclusive mustard, ghosted ash, ended claret.
- **Ghosted says who:** the tag reads THEY GHOSTED or YOU GHOSTED (both ash; the words carry the difference, not a new colour). Plain GHOSTED only appears while nobody has said, next to a "Who went quiet?" prompt. On board cards the tag sits on its own line (20px, 10px type) because exit columns are too narrow to share it.

### Cards / Containers
- **Corner Style:** 6px.
- **Background:** paper card on bone, soot card on soot ground.
- **Shadow Strategy:** none; see Elevation.
- **Border:** 1px hairline, with hairline dividers between rows.
- **Internal Padding:** 10 to 12px vertical, 16px horizontal for list rows; 16px for plain cards. Empty states use a 2px dashed input-edge border with an Anton headline.

### Inputs / Fields
- **Style:** transparent fill, 1px input-edge border, 6px corners, 40 to 44px tall, 12px sides, tomato caret.
- **Focus:** border shifts to teal with a 3px teal ring at 50%.
- **Error:** destructive border and ring at 20%.

### Navigation
- **Phone:** a fixed 64px oxblood bottom bar with five evenly spaced items (Today, People, Board, Calendar, Stats), 22px Lucide icons over 11px semibold labels. Resting items are dusk; the active item is mustard with a heavier stroke. Places shares the People tab: a 48px two-way People | Places switch (bone-muted track, paper-card active segment) sits at the top of both screens, and the People tab stays lit on Places.
- **Desktop:** the 240px oxblood rail, with Places after People. Items are 40px rows with an 18px icon and 0.95rem medium label; active rows get the raised oxblood fill and mustard text.

### Matchbook Cover (signature)
A date printed as a matchbook. Flat stock (one of the five cover stocks: tomato, teal, mustard, ink, kraft) in its paired ink, venue title in Anton, a person line in Work Sans, a time stamp in the second ink, and the ribbed striker down the right edge. Three sizes: large (20px padding, 2.5rem title) for the next date, medium (16px, 1.75rem), small (12px, 1.25rem title in second ink) for kept dates. A paper footer can hang below the cover for its own controls (a rating, a "Rate" action). The whole cover is the link or button, with an inset focus ring. Past or cancelled dates dim to 70% opacity at half saturation.

### Match Rating (signature)
Five paper matches, 7px by 20px each: a tomato head on a kraft stick when unstruck, a charred dark head on a burnt stick when struck. The read-only version is a labelled image ("Rating: 4 of 5"); the input is a radio group of 40px tap cells (36px at md). Tapping the last struck match clears the rating.

### Person Mark (signature)
A tiny matchbook in the person's current stage stock with initials (or their photo) on the cover and a striker on the right edge: 32, 40, 64 and 96px sizes, 5px corners. Every surface that shows a person (lists, board cards, reminders in the inbox and calendar agenda, the Stats leaderboard) uses the stage stock. It replaces round avatars everywhere.

### Nudge Plate
A full-width teal plate (6px corners, 12px vertical padding) with a message icon, a one-line "has gone quiet" message with the name in bold, and a mustard "Talked today" button.

## Do's and Don'ts

### Do:
- **Do** print every date as a matchbook cover with its striker, and pick its stock from the five cover stocks with the stable hash so it never changes colour.
- **Do** set every stock with its `on-*` ink, and keep the second ink for display type (1.25rem and up).
- **Do** keep the shell oxblood in both themes; switch only the ground between bone and soot.
- **Do** use mustard for the single "act now" control in a view.
- **Do** chart with one hue per view (chart-accent with chart-track, or chart-line).
- **Do** keep tap targets at 40px on phones.
- **Do** use tabular figures for times, counts and money.

### Don't:
- **Don't** set labels, buttons, inputs or table figures in Anton.
- **Don't** use round avatars or neutral grey cards; people get a person mark, dates get a cover.
- **Don't** use the matchbook stocks as a categorical chart palette, or reach for `--chart-1..5`.
- **Don't** add gradients; the striker rib is the only texture.
- **Don't** shadow lists, plates or panels; only covers and a card being dragged cast shadows.
- **Don't** use a stock colour as decoration on a plain card.
- **Don't** print a cover in ash or claret; they are the Ghosted and Ended stages.
- **Don't** set small text in a cover's second ink.
