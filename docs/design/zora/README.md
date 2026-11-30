# Zora page designs

The approved page designs for the Zora-style theme (ADR 0016, `docs/specs/theme.md`). They were
made in Google Stitch and exported through its MCP server on 2026-11-29: one HTML file and one
screenshot per page. The web widget issues point here for their look. The behaviour is still decided by
the specs (ADR 0015), and the scope by each issue.

**This folder is a reference, not app code.** Each export loads Tailwind from a CDN, Google Fonts,
Material Symbols and remote placeholder images. None of that may reach the app: fonts are
self-hosted, nothing loads from an external host, and colours and strings come from the theme
folder (CLAUDE.md, THM-001, THM-002). Every name and number in the exports is a synthetic
placeholder, and the six stats are not the final set (CHR-001).

## Pages

| Page | Files | Epic | Widget issues |
|---|---|---|---|
| Bridge (home) | `bridge.html`, `bridge.jpg` | #130 | #135 (orb, nodes, greeting). Module widgets on the Bridge: #127, #141, #74, #148, #113, #65 |
| Captain's Record | `captains-record.html`, `.jpg` | #131 | #137 (rank ladders, page frame), #138 (hex radar), #139 (power pips), #140 (habit-to-stat flow) |
| Routines | `routines.html`, `.jpg` | #103 | #124 (today's routines, page frame), #142 (year ring), #143 (summary cards); the "New routine" button opens #126 |
| Evening Log | `evening-log.html`, `.jpg` | #132 | #73 (last night, page frame), #144 (30-night strip), #145 (habits ticked) |
| Replicator menu | `replicator-menu.html`, `.jpg` | #6 | #25 |
| Replicator recipe | `replicator-recipe.html`, `.jpg` | #6 | #26 (page frame, photo panel), #146 (ingredients), #147 (steps and actions) |
| Systems | `systems.html`, `.jpg` | #102 | #149 (wiring diagram, page frame), #150 (30-day uptime) |
| Tasks | `tasks.html`, `.jpg` | #57 | #66 (14-day run timeline) |
| Star Chart | `star-chart.html`, `.jpg` | #77 | #84 (star map, page frame), #85 (idea inspector) |
| Shell, on every page | all of the above | #56 | #92 (theme layer, header, nav, footer), #133 (component kit), #134 (avatar trigger); the fault pill is #136 (#102) |

Not designed yet: the habit page (#125), habit management (#126), capturing ideas in the browser
(#86) and an ideas node on the Bridge (#87). Settings and logout have no page: settings live in
D1 and change through Hermes for now (owner, 2026-11-29), so the avatar menu opens nothing.

Many issues carry a **Decision needed** list where the design goes beyond a requirement, for
example the year ring on Routines (CHR-007) or the one-page Tasks timeline (JOB-009). Each one is
settled in a spec PR before its issue starts.

## The shared shell

Every page uses the same frame. The measurements are a reference for #92 and #133.

- **Header:** fixed, 56px high, `rgba(9,9,11,0.8)` with a 12px blur, a 1px bottom border in the
  line colour, 32px side padding, no wrapping.
  - Left: "HERMES" in the display face, weight 300, 20px, letter-spacing 0.3em. Then the nav in
    the mono face, 11px, uppercase, letter-spacing 0.08em, 18px apart: Bridge, Routines,
    Captain's Record, Evening Log, Replicator, Systems, Tasks, Star Chart. The current page is
    cyan with a 1px underline 6px below.
  - Right: the stardate with the real time (THM-008), the red fault pill (#136), then the avatar:
    a 28px circle with a "C" and a small chevron (#134).
- **Body:** 80px top padding, 32px sides. The Hermes line opens each page: a pill with a 6px gold
  dot and one sentence in the body face at 16px.
- **Panels:** translucent fill, a 1px border in the faint line colour, 12px radius, 24px padding,
  and 8px L-shaped corner ticks. Titles are mono, 11px, uppercase, letter-spacing 0.2em, cyan,
  with a muted suffix after " // ".
- **Footer:** a 1px top border, 24px by 32px padding, mono 10px uppercase with letter-spacing
  0.2em. "ZORA COMMAND CENTER // <page>" on the left, "SYS.VER · ONLINE" on the right with a green
  dot.

## Refreshing an export

Change the page in Stitch first, then export it again through the Stitch MCP (`download_file`
on the screen's HTML file and on its screenshot), replace both files here, and update this table in
the same docs PR. Never put real habits, meals, check-ins or ideas into a design (the repository is
public).
