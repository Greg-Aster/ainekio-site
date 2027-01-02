# Web Design & Information Architecture Standards

Design and information architecture standards for all websites in the `merkin` monorepo, grounded in **Nielsen Norman Group (NN/g)** usability research, the **U.S. Web Design System (USWDS)**, **W3C WAI** accessibility guidelines, and foundational graphic design principles.

---

## 1. Information Architecture & Navigation (NN/g + USWDS)

### Hubs Only — Never Leaf Articles in Global Navigation
- **Global navigation links exclusively to macro hub pages** (section indexes, distinct apps/products, media hubs, or evergreen institutional pages such as `About`).
- **Individual articles, blog posts, and milestone updates are terminal leaf nodes.** Do not hardcode individual `/posts/...` URLs into the global navbar or its dropdowns.
- Users discover leaf articles through hub pages (`/archive/`, `/updates/`), taxonomy filters (topic, generation, content type), contextual links, breadcrumbs, and site search.

### Structure, Hierarchy & Labeling
- **4 to 6 evergreen top-level hubs**: Keep primary navigation flat, scannable, and stable across releases. Publishing a new article or feature should not require editing the navbar.
- **Equal abstraction & mutual exclusivity**: Every top-level link must sit at the same conceptual tier and represent a distinct user intent. Do not place page-scroll anchors (`/#section`), single articles, and full section hubs side by side as peers.
- **Minimize dropdowns**: Only add a dropdown when a top-level hub genuinely owns multiple distinct sub-hubs (e.g., `Articles` → `Reference Library` and `Build Journal`). Never create multi-level cascading fly-out menus, never duplicate the parent link inside the dropdown, and never use dropdowns as a "misc" junk drawer.
- **Plain, user-centric labels**: Use short, universal nouns (`Articles`, `Gallery`, `About`, `Simulator`) that pass the out-of-context label test—a visitor should predict the destination from the word alone.

### Three-Zone Header Layout (USWDS)
Keep header roles visually and structurally separated:
1. **Identity (left)**: Brand wordmark / logo linking to `/`.
2. **Primary Navigation (center/main)**: Evergreen top-level hubs only.
3. **Utilities (right)**: Search, subtle external icon links (e.g., GitHub), and display/theme controls. Do not put promotional calls-to-action or star-begging links in the navbar.

### Orientation ("You Are Here")
- Always indicate the visitor's current location in global navigation:
  - Set `aria-current="page"` on links matching the exact current route.
  - Highlight the parent section (`data-nav-active="true"` + subtle visual indicator) when viewing a descendant page (e.g., highlight `Articles` while reading any `/posts/...` article).

---

## 2. Semantic HTML & Accessibility (W3C WAI)

- **Landmarks**: Wrap primary navigation in `<nav aria-label="Main">` (and mobile navigation in `<nav aria-label="Mobile">`) rather than generic `<div>` containers.
- **Lists**: Render navigation items inside semantic `<ul>` and `<li>` elements, including inside dropdown panels.
- **External links**: Always include `rel="noopener noreferrer"` alongside `target="_blank"`.
- **Keyboard & contrast**: Every nav item, dropdown, and utility button must be keyboard-reachable with visible focus styling and meet WCAG AA contrast (≥ 4.5:1 for normal text).

---

## 3. Graphic Design, Surfaces & Typography

### Typography Pairing
- **Two typefaces maximum**: Pair one clean neutral UI/editorial sans (**Inter Variable**) for navigation, headings, and prose with one technical monospace (**JetBrains Mono Variable**) reserved strictly for the wordmark, section eyebrows, index numbers, spec readouts, and status tags.
- **Honest weights**: Never assign font weights that aren't loaded (avoid faux-bold snaps). Use `500` Medium for UI/nav controls, `600`–`700` for headings, and `400` for body prose.

### Two-Tier Hardware Container System
- **Tier 1 — Primary Shells** (Navbar dock, Hero shell, Studio Media Stage, `.card-base`, Library footer strip, `SimulatorCta`): Deep obsidian matte surface (`--surface-shell`), crisp `1px` beveled hairline border (`--chamfer-border`), unified **11px 45° chamfered corners** (`--chamfer-outer` / `--chamfer-inner`), and zero multi-layer fuzzy neon inset box-shadows.
- **Tier 2 — Sub-Cards & Tiles** (Generation cards, Directory cards, Journal cards, Gallery tiles, Spec cells, `.card-base2`): Elevated or inset obsidian surface (`--surface-elevated` / `--surface-inset`), uniform `1px solid var(--hairline)` resting → `--hairline-accent` on hover, tight `--radius-card: 5px` corners, and squared `3px` technical tags (`--font-mono-tech`) instead of `999px` pill bubbles.
- **Forbidden container clutter**:
  - No thick `3px`–`4px` colored side/top accent stripes on cards.
  - No dashed borders on primary sections.
  - No rainbow/competing card border colors across sibling cards in the same grid.
  - No duplicate above-the-fold CTA banners repeating an action already prominent in the hero and navbar.
- **Alternating page rhythm**: Alternate framed obsidian shells with open grids directly on the dark canvas to eliminate box-inside-a-box fatigue.

### Hero & Copy Discipline (Progressive Disclosure)
- **No spec dumps in the hero**: A hero answers *"What is this?"* and *"Why does it matter?"* in one headline + one calm sentence (15–22 words). Hardware specs, BOM numbers, and repo lists belong in dedicated section cards and spec pages below.
- **No inline link clutter**: Keep hero lead copy free of inline hyperlinks; reserve hero interaction for at most **2 actions** (1 primary CTA + 1 quiet secondary link).
- **Avoid brand echo**: Don't prefix the homepage `<h1>` with the site name when the brand wordmark sits directly above it in the navbar.

### Visual Rhythm & GPU Compatibility
- **Optical cleanliness**: Avoid decorative Unicode symbols (`★`, emojis) inside navigation labels, avoid line-wrapping (`whitespace-nowrap`), and preserve generous negative space around the brand wordmark and nav cluster.
- **Avoid nested filter/backdrop-filter compositing**: Never wrap text or interactive subtrees in `filter: drop-shadow(...)` alongside child `backdrop-filter` + `clip-path` layers (causes blank rendering under Firefox ESR WebRender on Linux GPUs).
- **Responsive discipline**: Never hide desktop primary navigation behind a hamburger menu; on mobile viewports, keep the menu panel bounded to the viewport (`max-h-[calc(100vh-6rem)] overflow-y-auto`) and keep link count low enough to scan without fatigue.

---

## 4. Pre-Merge Navigation Checklist

Before changing any site's navbar or header:
- [ ] Does every top-level link point to an evergreen **hub** (no individual `/posts/...` articles or temporary promos)?
- [ ] Are sibling items mutually exclusive and at the same level of abstraction?
- [ ] Are dropdowns strictly limited to sub-hubs (no duplicate parent URLs, no cherry-picked articles)?
- [ ] Does the active route and active parent section visually highlight (`aria-current="page"` / `data-nav-active`)?
- [ ] Are semantic `<nav>`, `<ul>`, `<li>`, `aria-label`, and `rel="noopener noreferrer"` preserved?
- [ ] Does the header fit cleanly without wrapping on desktop and remain compact on mobile?

---

## 5. Content Design, Editorial Discipline & Anti-Slop Standards

Editorial and consolidation standards grounded in **Diátaxis** (Daniele Procida), **GOV.UK Content Design** ("One Page Per User Need"), **Nielsen Norman Group (NN/g)** web usability research (concise, scannable, objective prose; inverted pyramid; information scent), the **Google Developer Documentation Style Guide**, **PlainLanguage.gov**, **William Zinsser's *On Writing Well***, **Edward Tufte's** data-ink principles, and **Wikipedia's `WP:Signs of AI writing`** taxonomy.

### Page Roles, Single Source of Truth & Consolidation Rules (Diátaxis + GOV.UK)
Every page owns **one clear user need** and **one cohesive subject**:
- **Hub / Overview pages** (Homepage, About, Gallery, Archive, Updates, Changelog): Orient visitors in plain English and route them to the right destination. No dense specs, firmware filenames, or multi-clause recaps.
- **Reference Guides (`kind: reference`)**: The **single present-tense canonical owner** for one subsystem or robot generation (e.g., V1 on `/posts/ainekio-v1/`, V2 on `/posts/ainekio-v2/`, V3 on `/posts/ainekio-v3-preview/`, OS architecture on `/posts/ainekio-os/`). Never maintain two overlapping reference guides for the same subsystem; merge duplicates and `301`-redirect the retired URL in `public/_redirects`. Everywhere else, link in 3–5 words instead of re-summarizing.
- **Mind & Theory (`kind: theory`)**: Conceptual *why* essays on companion cognition, autonomy, and weight evolution. Keep transient implementation details in Reference Guides or `/changelog/`.
- **Build Journal (`kind: journal`)**: Focused engineering milestones documenting **one concrete turning point**—what problem hit on the bench/floor, what evidence showed why, and what changed.
- **Update-Over-Append Rule (Zero Incremental Slop Posts)**:
  - **Never publish a new post just to announce an incremental update to an existing feature or article.** Revise the owning Reference Guide or milestone article in place, bump `updated:` in frontmatter, and add a 1-sentence `> **Updated <Month Day, Year>:** ...` note at the top.
  - **Zero multi-subject grab-bag posts**: Never stitch 3–4 unrelated weekly commits into one `"X, Y, Z, and W"` post. Each article covers one subject; minor engineering commits belong on `/changelog/`.
  - **Safe retirement via `301` redirects**: Whenever redundant, stale, or grab-bag posts are consolidated into a canonical article, move any unique photos/videos/data into the surviving owner, add a `301` redirect in `public/_redirects`, and register the retired path in `scripts/check-reading-flow.mjs` so inbound links never `404`.

### Quantified Readability & Structure Targets (NN/g + Google Dev Docs + PlainLanguage.gov)
- **Target length (cut filler by ≥ 50%)**: Build Journal posts target **350–850 words**; Reference Guides target **450–1,100 words**. Every paragraph must earn its space; end the article as soon as the last technical point lands (no recap `"Conclusion"` sections).
- **Inverted pyramid & information scent**: The first 2–3 sentences state what the system is or what problem was solved in plain English. Every `H2`/`H3` subheading front-loads concrete nouns and verbs so a reader scanning headings alone gets the complete story.
- **Sentence & paragraph limits**:
  - Average sentence length: **14–18 words**; hard ceiling: **25 words** in narrative prose.
  - Paragraph length: **1–3 sentences** (`≤ 4 lines` on desktop), strictly one idea per paragraph.
  - Active voice & clear actors: Name who or what acts (*"Firmware cuts PWM pulses after two seconds"*, not *"PWM pulses are selectively disarmed by the supervisory subsystem"*).
- **Tables vs. prose (code-token ceiling)**:
  - Limit narrative prose sentences to **at most 1–2 backtick tokens**.
  - Move pinouts, tolerances, latencies, command lists, status codes, and before/after comparisons out of prose and into **concise, parallel-phrased tables**.
- **Visual data-ink discipline (Tufte)**: Support claims with real hardware photos, 3D CAD studio renders, floor videos, live UI screenshots, or quantitative X/Y plots—never text-stuffed SVG "bullet-point slide" infographics.

### Hard Anti-AI-Slop Ban List (`WP:Signs of AI writing` + Zinsser)
An article **automatically fails** editorial review if it contains any of the following:
- **Significance puffery & brochure clichés**: Banned words/phrases include *pivotal, testament, delves/delving, underscores, tapestry, intricate, fostering, vibrant, crucial/crucially, seamlessly, dramatically, comprehensive, cutting-edge, end-to-end, unified, clean-room, reconciled, battle-tested, production-grade*.
- **Empty tailing participle clauses**: Banned sentence endings such as *"...thereby ensuring...", "...highlighting the importance of...", "...making it easier than ever to..."*.
- **Negative parallelism & throat-clearing**: Do not open sections with *"It is not merely X, it is Y"*, *"In the world of robotics..."*, *"It is important to note that..."*, or rhetorical self-Q&A.
- **Formulaic recap conclusions**: Never end an article with a generic *"Moving Forward"*, *"Conclusion"*, or *"Why This Matters"* paragraph that re-states what the reader just read.
- **Boldface & triad spam**: Do not bold random phrases mid-sentence, and avoid reflexive three-adjective chains.
- **Internal codebase leakage**: Never dump internal file paths (`packages/core/src/...`), file-split line counts (`5,275-line JS split`), localhost ports (`:48416`), raw hex addresses (`0x44–0x47`), environment variable names, test/export tallies (`2,363 exports`), or git hashes into public prose (those belong exclusively on `/changelog/` or in a single hardware wiring table on the owning Reference Guide).
- **Stale present-tense contradictions**: Historical journal logs must describe past prototypes in **past tense** (e.g., *"the November prototype ran a 9B operator"*) and never claim superseded hardware/models as current present-tense architecture.

### The 8-Point Editorial Quality Gate (Independent Reviewer Rubric)
Every surviving or revised article must pass all eight checks from an independent editorial review:
1. **Single Subject & User Need:** Does the entire article cover **one** clear subject that fits in a plain 10-word sentence, without duplicating another page?
2. **Inverted Pyramid Opening:** Do the first 3 sentences tell an intelligent newcomer what this is and why it matters without jargon?
3. **Sentence & Paragraph Discipline:** Are prose sentences `≤ 25 words` (avg `14–18`), paragraphs `1–3 sentences`, and active voice used throughout?
4. **Zero Spec-Dump / Code Leakage in Prose:** Are prose sentences free of parenthetical spec chains, internal filenames, ports, hex dumps, and `≥ 3` backtick tokens?
5. **Zero `WP:Signs of AI writing` Tells:** Zero banned puffery words, zero negative-parallelism formulas, zero tailing `"thereby..."` clauses, and zero recap conclusion paragraphs?
6. **Temporal & Factual Honesty:** Are Reference Guides accurate to current V1 / V2 / V3 / Body Control / Ainekio OS reality, and do historical Build Journal posts use past tense for superseded prototypes?
7. **High-Signal Visuals:** Does every embedded image/graph show real hardware, 3D CAD, live UI, video, or quantitative data (no text-box slide slop)?
8. **Cut Test:** Could 20% more words be cut without losing a single useful fact for the reader? *(If yes, cut them.)*

---

## 6. Layout, Visual Hierarchy, UX & Anti-AI-UI-Slop Gate

Visual, layout, and interaction standards grounded in the **Swiss / International Typographic Style** (`8 px` spatial grid), **Gestalt Principles** (Proximity & Figure-Ground), **Refactoring UI**, **Bringhurst / Butterick** reading ergonomics, **Laws of UX** (Hick's, Fitts's, Jakob's, Miller's), and **WCAG 2.2 AA**.

### Grid, Spacing & Reading Ergonomics
- **Strict `4 / 8 px` spatial scale**: Use tokenized steps (`0.25rem`, `0.5rem`, `0.75rem`, `1rem`, `1.5rem`, `2rem`, `3rem`, `4rem`). Eliminate arbitrary magic-number spacing (`1.05rem`, `0.36rem`, `0.95rem`) unless mathematically required by a border/chamfer offset.
- **Gestalt Law of Proximity**: Inner padding inside a component must be smaller than the gap between sibling cards, which must be smaller than the gap between major sections (`inner < sibling < section`). Headings must have noticeably more space *above* than *below* so they visually bind to the content they introduce.
- **Reading measure & line-height**: Long-form body prose sits between **60–75 characters (`~68ch`)** with `1.55–1.65` line-height. Headings stay tight (`1.12–1.25` line-height) with negative tracking on display sizes.

### Visual Hierarchy & Color Discipline (60–30–10)
- **One focal point per viewport (Squint Test)**: Squinting at any viewport must reveal one unmistakable primary focal point followed by clear secondary and tertiary steps in size, weight, and contrast.
- **3-level card maximum**: Limit any card or list item to at most **3 visual tiers** (e.g., Title → concise summary → quiet metadata). Never stack 5 competing font sizes, colors, or badge styles inside one tile.
- **60–30–10 color budget**: **60%** dark neutral canvas, **30%** matte obsidian surfaces, **≤ 10%** primary accent (`--primary`). Reserve accent color strictly for interactive controls, active navigation/filter states, and focal signals—never spray it across static decorative borders, icons, or non-interactive labels.
- **De-emphasize chrome, elevate content**: Borders, eyebrows, timestamps, and metadata stay visually quiet so photography, 3D renders, diagrams, and headlines carry the contrast.

### UX, Accessibility & Responsive Integrity (Laws of UX + WCAG 2.2)
- **Hick's Law**: Every visible control, filter chip, or action link must earn its cognitive cost. Remove duplicate navigation paths, redundant filter bars, and competing CTAs in the same viewport.
- **Fitts's Law & WCAG 2.2 AA**: Maintain `≥ 4.5:1` contrast for normal text, `≥ 3:1` for large text and interactive borders, visible keyboard `:focus-visible` rings on all controls, and `≥ 44 × 44 px` touch targets on mobile.
- **Zero layout shift & overflow**: Every image, video, and canvas reserves explicit dimensions or `aspect-ratio`; grids enforce consistent aspect crops; data tables scroll cleanly inside bounded containers without triggering horizontal page overflow on `390 px` viewports.

### Anti-AI-UI-Slop Prohibitions
- **Max 2 container depths**: Never nest a bordered card inside a bordered card inside a bordered shell.
- **One unified component dialect across every route**: Every hub, article, form control, button, tag, and filter chip must share the same canonical design tokens (`--surface-shell`, `--surface-elevated`, `--chamfer-outer`, `--radius-card`, `--radius-control`, `--font-mono-tech`). Do not mix `999px` pill bubbles or ad-hoc rounded styles with the site's chamfered/squared hardware dialect.
- **No decorative badge/pill soup**: Cap visible metadata tags per card to **1–2** quiet monospace markers.
- **No glow/gradient/blur noise**: Keep surfaces matte and crisp so hardware photos and 3D CAD renders stay the visual centerpiece.

### Graphic Design Identity: Industrial Hardware Monograph
- **Drafting-table canvas atmosphere**: Ground the dark canvas with subtle architectural depth—an overhead studio radial falloff and a quiet `48 px` drafting dot register (`~3%` opacity)—rather than a dead flat black void. Keep texture whisper-quiet so hardware renders and typography dominate.
- **Machined surface materiality**: Tier-1 primary shells use deep matte obsidian (`--surface-shell`) with `11 px` 45° chamfered corners (`--chamfer-outer`). Tier-2 hardware specimen plates use a unified `8 px` chamfer (`--chamfer-sm-outer`) or crisp `1 px` hairline frame with a subtle machined top-edge specular rim (`--rim-top`) instead of generic rounded SaaS dark boxes.
- **Swiss typographic indexing**: Anchor major page sections with tabular monospace index stamps (`01 / LINEAGE`, `02 / ARCHITECTURE`) paired with architectural hairline rules and high-contrast display headings (`-0.03em` to `-0.04em` tracking, tight `1.03–1.15` leading).
- **Physical-truth hardware lineage coding**: Keep `--primary` (visor cyan) strictly for interactive controls and active states. When identifying the three physical robot generations, use restrained surgical `6 px` hardware color keys grounded in the real builds—**V1 Cobalt (`--lineage-v1`)**, **V2 Crimson (`--lineage-v2`)**, and **V3 Safety Amber (`--lineage-v3`)**—never rainbow borders or neon glows.
- **Whole-site IA integrity**: Never declutter a hub by stranding a core system area behind a hidden dropdown. Whenever a dense widget is simplified or removed from the homepage, verify that its destination remains directly discoverable in the site's global IA (either via a sleek borderless index on the hub or promoted to first-class visual navigation on the owning hub page).

### The 7-Question Visual, Layout & UX Gate
Every page, section, and component must pass all seven questions before shipping:
1. **What is the single focal point of this viewport?** *(Squint test—does the eye land in the right place immediately?)*
2. **Are spacing and alignment on the `8 px` grid with clear proximity?** *(Do headings and labels clearly bind to their content without extra boxes?)*
3. **Can a border, box, shadow, or badge be removed without losing clarity?** *(Default to removing chrome.)*
4. **Does this surface carry unmistakable hardware-monograph craft using canonical tokens?** *(Consistent chamfers, machined rims, monospace indices, physical-truth lineage keys, and zero generic pill/box clutter.)*
5. **Is the color budget disciplined (`60–30–10`) and WCAG 2.2 AA compliant?** *(Accent = interactive/active only.)*
6. **Does every control earn its place without sacrificing whole-site discoverability?** *(No duplicate links, and no core subsystem stranded behind a hidden select menu.)*
7. **Does it hold up cleanly at desktop (`1440px`), tablet (`820px`), and mobile (`390px`) with zero overflow or layout shift?**
