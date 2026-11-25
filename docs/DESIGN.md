# Wardwise design (from Stage 1)

Full interactive design system: https://claude.ai/artifact/Pn7z4sGkX5hWT2NBae1Ukk

## Principles

1. Readable at arm's length in daylight: body text 17px, nothing below 14px, text contrast at least 4.5:1.
2. Thumb-sized: every tap target at least 48px; gate buttons 64px tall and full width.
3. Never colour alone: gate states differ in brightness, icon and headline word.
4. One school per screen: the header always shows that school's colour and name. No switching.
5. Plain English: every problem message says what happened and what to do next.
6. Only what is needed: the least personal data that does the job.

## School brands

| School | Brand | Tint | Status |
| --- | --- | --- | --- |
| Samdeb | `#065F46` green | `#ECFDF5` | Green confirmed; gold `#D97706` unconfirmed |
| Echelon | `#0A3D8F` blue | `#EAF1FC` | Later customer |

Samdeb's green brand must never be mistaken for the gate "saved" green. The gate result always uses the state colour, an icon and a headline word. Check contrast and distinguishability in Stage 6.

## Colour tokens

| Token | Value | Use |
| --- | --- | --- |
| `echelon-700` | `#0A3D8F` | Echelon School brand blue. Header bars, primary buttons and card headers when the active school is Echelon. White text on it: 10.1:1. |
| `echelon-50` | `#EAF1FC` | Echelon light tint. Selected rows and soft backgrounds behind Echelon brand elements. Ink text on it passes. |
| `brand` | `(per school)` | The school's own colour, set in each school's settings. Components use this, never a school colour directly. |
| `brand-tint` | `(per school)` | The school's light tint, set with brand. |
| `on-brand` | `#FFFFFF` | Text and icons on brand fills. |
| `ink` | `#13202F` | Main text on surface and surface-sunk (16.5:1 on white). Also the offline banner fill and the focus ring. |
| `ink-muted` | `#4B5866` | Secondary text: class names, IDs, timestamps. 7.3:1 on white, 6.6:1 on surface-sunk. |
| `line` | `#D6DDE5` | Dividers between list rows. Decorative only, never the edge of something you can tap. |
| `line-strong` | `#6E7A88` | Borders of inputs and secondary buttons, so their edges stay visible in sunlight (4.4:1 on white). |
| `surface` | `#FFFFFF` | Page and card background. The system has one light theme because gate screens are used outdoors. |
| `surface-sunk` | `#F1F4F7` | Page background behind white cards, and empty camera area. |
| `success` | `#1B7F44` | GREEN gate state: scan saved (checked in or checked out). Fills the result band with on-state text (5.0:1). Mid-dark, clearly lighter than danger. |
| `success-tint` | `#E6F4EC` | Soft green behind Present tags and saved-message rows. |
| `success-ink` | `#0F5A2F` | Green text on success-tint or surface (7.9:1 on white). |
| `warning` | `#F2B705` | AMBER gate state: needs the officer to decide (already left, confirm re-entry) and the Late tag. Very light, so it differs from green and red by brightness, not only hue. Always ink text on it (9.1:1), never white. |
| `warning-tint` | `#FFF5D6` | Soft amber behind warning notes. |
| `warning-ink` | `#6B4300` | Amber-family text on warning-tint or surface (8.5:1 on white). |
| `danger` | `#8E1418` | RED gate state: scan refused or not saved. Very dark, so it differs from success green by brightness as well as hue. on-state text on it: 9.6:1. |
| `danger-tint` | `#FCEBEC` | Soft red behind failed-message rows and form errors. |
| `danger-ink` | `{danger}` | Red text for form errors on surface or danger-tint. |
| `on-state` | `#FFFFFF` | Text and icons on success and danger fills. |
| `offline` | `{ink}` | Fill of the no-internet banner, with on-state text. Deliberately not red, green or amber: it is a different kind of problem. |
| `focus-ring` | `{ink}` | Keyboard focus outline: 3px ink with a 2px white gap. Visible on every fill. |

## Type

Font: **Atkinson Hyperlegible**, falling back to Roboto, then system-ui. Self-host it before launch.

| Style | Size | Use |
| --- | --- | --- |
| `gate-state` | 30px / 34px, weight 700 | The one headline on a gate result: what just happened. Readable at arm's length outdoors. |
| `gate-name` | 26px / 30px, weight 700 | Student's full name on a gate result, under the photo. |
| `title` | 22px / 28px, weight 700 | Screen title. One per screen. |
| `heading` | 18px / 24px, weight 700 | Section heading inside a screen. |
| `body` | 17px / 24px, weight 400 | Default text. 17px, a step larger than usual, for small screens in daylight. |
| `body-strong` | 17px / 24px, weight 700 | Button labels and names in lists. |
| `caption` | 14px / 20px, weight 400 | Smallest text allowed: class, ID, time. Never smaller than 14px. |

Spacing: 4, 8, 12, 16, 24, 32px. Radius: 6, 12, 20px, and round. Tap sizes: 48px minimum, 64px at the gate. Gate photo: 120px.

## Signed-in pages: look D, "Bold calm" (DECISIONS 25 November 2026)

Look D keeps Option E's structure, described below, and changes its finish:
- **Room:** a stone background `#F4F3F0` (`canvas`). Panels are white, radius 28px, with soft deep shadows (`shadow-panel`), no outlines.
- **Header block:** the school colour, rounded at the bottom (32px, 40px on laptops). A gold circle and a blue tile peek in at the top right, decoration only, never behind text. Panels overlap its lower edge. Header buttons are solid white, so they stay readable over the decoration.
- **Type:** headings and numbers in **Bricolage Grotesque** 800 (`font-display`, self-hosted). Body text stays Atkinson Hyperlegible, 17px.
- **Main button:** gold `#F5B700` with ink text (9:1). The "+" in the bottom bar is gold too. Gate result colours are separate and unchanged.
- **Number tiles:** soft colour fills (gold `#FFE7A1`, blue `#DCE6FB`, green `#CDEEDC`, red `#FBDADB`) with ink numbers.
- **Children's cards (parent home):** deep colour cards (school colour, gold `#7A4B00`, blue `#1E4FB8`) with white text. On phones they stack like a wallet, with a button to fan them out; from tablet width they sit side by side.
- **Readable on colour:** any text on the header block or a coloured card is checked at 4.5:1 by an automated pixel test (`e2e/contrast-on-colour`).

## Signed-in pages: the "App" structure (Option E, DECISIONS 28 October 2026)

- **Frame:** a brand-colour header (soft gradient, 5px house-colour stripe) holds the page title and its main buttons. White panels overlap it from below (radius 24px, `shadow-panel`).
- **Navigation:**
  - **Phones and tablets:** a floating bottom bar with Home, Students, a round "+", ID cards and More. Pages leave room for it at the bottom.
  - **Laptops (1024px+):** a white side menu; the current page is a brand-colour pill.
- **Lists:** tappable rows with a coloured icon tile or initials, a short detail line and a chevron. No underlined links.
- **Long records:** tabs with a sliding highlight. **Small jobs:** a sheet that slides up (a centred panel from 640px). **Saved:** a dark toast that drops in and fades after 6 seconds.
- **Tints for tiles and pills:** brand, gold `#fff4db`/`#7a4b00`, blue `#e8effc`/`#1e4fb8`, red `#fdecea`/`#a3201a`, purple `#f1ebfd`/`#5b21b6`.
- **Motion:** pages rise 10px and fade in; buttons shrink slightly when pressed. Nothing moves sideways (no sideways scroll), and "reduce motion" turns it all off.
- Shared pieces live in `src/components/app.tsx`, `app-client.tsx`, `icons.tsx` and `ui.ts`.

## Gate result states (all must exist)

| # | State | Colour | Headline | Recorded? | Ends |
| --- | --- | --- | --- | --- | --- |
| 1 | Checked in | green | Checked in | check-in | next scan, or 3 s |
| 2 | Checked in, late | green with amber Late tag | Checked in | check-in, late | next scan, or 3 s |
| 3 | Manual check-in or out | green with Manual tag | Checked in / out | marked manual, with reason | next scan, or 3 s |
| 4 | Checked out | green | Checked out | check-out | next scan, or 3 s |
| 5 | Checked out, early dismissal | green with amber note | Checked out | check-out | next scan, or 3 s |
| 6 | Already left | amber | Already left: coming back in? | only if Yes | officer's choice |
| 7 | Card not recognised (also any other school's card) | red | Card not recognised | nothing | officer |
| 8 | Card disabled | red | Card disabled | nothing | officer |
| 9 | Student not active | red | Student not active | nothing | officer |
| 10 | Duplicate scan | red | Already scanned | nothing | officer |
| 11 | Save failed | red | Not saved | nothing | officer scans again |
| 12 | No internet | dark | No internet | nothing | connection returns |

Sound and vibration: green is one short beep and pulse; amber is two; red is one long low buzz and a long pulse.
