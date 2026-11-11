# Roster variants

Screenshots of `docs/brainstorming/design/drop-dapp.html` with the roster — the design brief's signature
element — restyled three ways, rendered on 2026-11-10 for the `design` issue that decides it. The
mockup itself is untouched; each variant is a stylesheet (and for B, one script) injected at render
time, so these are a direction to rule on, not a build.

| Variant | What the roster becomes | Files |
|:--|:--|:--|
| current | the brief's grid of square cells, one per recipient | `current-landing.png`, `current-drop.png` |
| A | the same cells as 8 px dots, wrapped, not stretched to the column | `A-landing.png`, `A-drop.png` |
| B | one solvency bar: funded is the rail, allocated the hatched span, claimed the accent fill | `B-landing.png`, `B-drop.png` |
| C | no graphic; the four ticks carry the numbers | `C-landing.png`, `C-drop.png` |

The ticks under the roster, the recipient rows' 10 px glyph and the mark are unchanged in every variant.
