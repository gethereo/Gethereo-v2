# DESIGN.md — Gethereo v2 design language

Goal: the product must look **premium and trustworthy**: calm, precise, restrained, built for people who will hand it their ideas and their credits. Quality comes from clean spacing, strong typography, consistent states and honest numbers, not from decoration.

Every screen written from now on must follow this file (see CLAUDE.md). If a screen needs something this file does not cover, add it here first, then build it.

Status: design rules only. The current Block 1 screens use a placeholder theme and will be brought to this standard in Block 8, and new screens must follow it from the start.

---

## 1. Principles

1. **Phone first.** Design at 360 px wide. Desktop is the phone layout given more room, not a different product.
2. **Quiet by default.** Neutral surfaces, one accent, thin borders, almost no shadow. Color is information, not decoration.
3. **Numbers are the brand.** Cost, time, rounds and status are always shown precisely, in tabular monospace figures, never hidden or rounded in our favor.
4. **Proof over promises.** Show what was verified (checks passed, fix rounds used, cost charged or refunded) instead of marketing words.
5. **Every state is designed.** Loading, empty, error, success, offline and "stopped" exist for every screen.
6. **Honest copy.** Plain, short, calm. Never "unlimited". Never compare with other products.

## 2. Color

Defined once as CSS variables in `src/styles.css` (names below), used through Tailwind tokens. **No raw hex values in components.**

### Neutrals and surfaces

| Token | Light | Dark | Use |
|---|---|---|---|
| `--background` | `#FAFAF9` | `#0B0B0F` | page |
| `--surface` | `#FFFFFF` | `#121218` | cards, inputs |
| `--surface-raised` | `#FFFFFF` | `#181820` | popovers, sheets, menus |
| `--surface-subtle` | `#F4F4F2` | `#16161D` | wells, code blocks, table stripes |
| `--surface-receipt` | `#FFFEFB` | `#14141B` | Build Receipt paper |
| `--border` | `#E7E5E1` | `#25252E` | default 1 px borders |
| `--border-strong` | `#D2D0CA` | `#34343F` | hover, focused containers |
| `--foreground` | `#14141A` | `#F2F2F5` | primary text |
| `--foreground-muted` | `#5F5F6B` | `#A0A0AC` | secondary text (AA on background) |
| `--foreground-faint` | `#8A8A95` | `#6E6E7A` | placeholders, disabled, decorative only |

### Accent and semantic

| Token | Light | Dark | Use |
|---|---|---|---|
| `--accent` | `#4338CA` | `#8B8CF8` | primary buttons, links, focus ring, active nav |
| `--accent-foreground` | `#FFFFFF` | `#0B0B0F` | text on accent |
| `--accent-subtle` | `#EEF0FF` | `#1E1F3A` | selected rows, accent badges |
| `--success` | `#15803D` | `#4ADE80` | checks passed, verified, refunded |
| `--success-subtle` | `#EAF7EE` | `#10261A` | success badge background |
| `--warning` | `#B45309` | `#FBBF24` | low credits, slow step, near a cap |
| `--warning-subtle` | `#FFF6E5` | `#2A2008` | warning background |
| `--danger` | `#B91C1C` | `#F87171` | failed, destructive |
| `--danger-subtle` | `#FDECEC` | `#2D1212` | danger background |

Rules:
- Text contrast is at least **4.5:1** (3:1 for large text and icons). `--foreground-faint` is never used for text a user must read.
- **Color is never the only signal.** Every status also has an icon and a word.
- One accent per screen area. Gradient: a single soft accent glow is allowed behind the landing hero and nowhere else. No rainbow, no multi-stop gradients, no glassmorphism.
- Dark mode follows the system setting. Light and dark are designed together; check both before finishing a screen.

## 3. Typography

- **UI font:** Inter (variable), self-hosted through the app bundle (no third-party font CDN, so no extra request and no tracking). System UI stack is the fallback.
- **Mono font:** JetBrains Mono, self-hosted. Used for **all numbers that mean something** (cost, credits, seconds, rounds, build numbers), code, file paths and the Build Receipt.
- Enable `font-variant-numeric: tabular-nums` on every number, so columns never jitter.

| Role | Size / line height | Weight | Tracking |
|---|---|---|---|
| Display (landing hero) | 40/44 mobile, 56/58 desktop | 650 | -0.03em |
| H1 | 28/34 mobile, 32/38 desktop | 650 | -0.02em |
| H2 | 22/28 | 600 | -0.015em |
| H3 | 18/26 | 600 | -0.01em |
| Body | 16/24 | 400 | 0 |
| Body small | 14/20 | 400 | 0 |
| Caption / label | 12/16 | 500 | 0.01em |
| Mono figures | 13/20 to 16/24 | 500 | 0 |

Rules:
- Body and every form field are **at least 16 px** on phones (prevents iOS zoom-on-focus).
- Max line length 65 characters for reading text. Headings balance their wrap (`text-wrap: balance`).
- Sentence case everywhere. No ALL CAPS except the receipt stamp (see section 8).
- Turkish and English must both fit: never use fixed-width text containers; allow roughly 40 % longer strings.

## 4. Spacing, layout, radius, shadow

### Spacing scale (4 px base)
`0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96`. Only these values. Tailwind units map 1:1 (1 = 4 px).
- Screen side padding: **16 px** mobile, 24 px tablet, 32 px desktop.
- Gap between related items 8 to 12; between groups 24; between page sections 48 mobile, 80 desktop.
- Card padding: 16 mobile, 20 to 24 desktop.

### Radius
| Token | Value | Use |
|---|---|---|
| `--radius-sm` | 6 px | badges, small chips, code inline |
| `--radius-md` | 10 px | buttons, inputs, menu items |
| `--radius-lg` | 14 px | cards, receipt, panels |
| `--radius-xl` | 20 px | bottom sheets, large dialogs |
| full | 9999 px | pills, avatars, status dots |

One radius family everywhere. Nested elements use a smaller radius than their parent.

### Borders and shadows
- Default separation is a **1 px border**, not a shadow.
- Light mode shadows (soft, low contrast, two layers):
  - `--shadow-sm`: `0 1px 2px rgba(20,20,26,0.06)`
  - `--shadow-md`: `0 1px 3px rgba(20,20,26,0.05), 0 6px 16px -4px rgba(20,20,26,0.08)`
  - `--shadow-lg` (menus, dialogs): `0 2px 6px rgba(20,20,26,0.06), 0 16px 40px -8px rgba(20,20,26,0.16)`
- Dark mode: shadows are nearly invisible, so depth comes from lighter surface tones plus a 1 px inner top highlight `inset 0 1px 0 rgba(255,255,255,0.04)`.
- Focus ring: 2 px `--accent` with 2 px offset, on every interactive element, always visible with keyboard.

### Layout
- Breakpoints: `480`, `768`, `1024`, `1280`.
- Content max width **1120 px**; reading/forms **640 px**; receipt **420 px**.
- Use `100dvh`, not `100vh`. Respect safe areas (`env(safe-area-inset-*)`) on sticky bars.
- No horizontal scroll at 320 px width. Ever.

## 5. Motion

Motion explains change; it never entertains.

| Token | Duration | Easing | Use |
|---|---|---|---|
| `--motion-fast` | 120 ms | `cubic-bezier(0.2, 0, 0, 1)` | hover, press, toggles |
| `--motion-base` | 200 ms | `cubic-bezier(0.2, 0.8, 0.2, 1)` | menus, tabs, content swaps |
| `--motion-slow` | 320 ms | `cubic-bezier(0.2, 0.8, 0.2, 1)` | sheets, dialogs, receipt line reveal |

Rules:
- Animate only `transform` and `opacity` (plus color on hover). Never animate layout properties.
- Enter: fade + 8 px rise. Exit: fade only, faster (about 70 % of enter).
- Pressed buttons scale to 0.98.
- Build progress is **real**: a step animates only when that step really changes state. No fake spinners that run while nothing happens, no fake progress percentages.
- Skeletons use a slow, low-contrast shimmer (1.4 s). No bouncing, parallax, confetti or looping decoration.
- **`prefers-reduced-motion`: all of the above becomes instant opacity changes.** Tested for each screen.

## 6. Components

Built on shadcn/ui, restyled to these tokens. One implementation per component, in `src/components/ui/`.

### Button
- Variants: **primary** (accent fill), **secondary** (surface + border), **ghost** (no border), **danger** (only for destructive actions, always with a confirm step).
- Heights: 36 (compact, desktop only), **44 (default, minimum touch target)**, 52 (hero/primary mobile action). Radius `--radius-md`, label 14 or 16 px / weight 550.
- One primary button per view. Primary buttons that spend credits **show the cost in the label** (see section 9).
- Loading: spinner replaces the icon, **width stays fixed**, label stays, button is disabled and `aria-busy`.
- Disabled: 50 % opacity and explanatory helper text nearby. Never disable silently.

### Card
- Surface `--surface`, 1 px `--border`, `--radius-lg`, no shadow at rest (`--shadow-sm` allowed on hover for clickable cards, with `--border-strong`).
- Clickable cards are real links or buttons, with a visible focus ring and a minimum 44 px target.
- Structure: optional eyebrow (caption), title (H3), body (body small, muted), footer actions. Max one primary action per card.

### Input, textarea, select
- Height 44 (textarea min 112), 16 px text, `--radius-md`, 1 px `--border`, `--surface` fill.
- Label **above** the field (never placeholder-only). Helper text below (caption, muted). Error text below, with an icon, in `--danger`; the field border turns `--danger`.
- Focus: border `--accent` plus the standard ring. Placeholder uses `--foreground-faint`.
- Right-aligned character counter on the idea box showing the real limit.

### Badge
- Height 22, padding 0 8, `--radius-sm`, 12 px / weight 500, optional 6 px status dot or 12 px icon.
- Tones: **neutral, accent, success, warning, danger**, using the `-subtle` background and the solid color for text and dot.
- Build statuses map exactly: `queued` neutral, `planning/generating/building/checking` accent (with moving dot only while active), `fixing` warning, `succeeded` success, `failed` danger, `stopped` neutral, `timed_out` warning.

### Other
- **Navigation:** top bar on desktop; **bottom tab bar on phones inside the app** (Projects, New, Account), 56 px plus safe area. Landing keeps a simple top bar.
- **Sheets and dialogs:** on phones every dialog is a **bottom sheet** (radius-xl top corners, drag handle, thumb-reachable actions); on desktop a centered dialog. Backdrop is a 40 % black scrim, no blur.
- **Toasts:** top on phones, bottom-right on desktop, max 2 visible, auto-dismiss 5 s except errors, which wait for the user.
- **Icons:** Lucide, 16 or 20 px, stroke 1.5, same color as the adjacent text.
- **Tables / lists:** on phones become stacked rows. No horizontal-scroll tables.
- **Language switch:** small segmented control (EN | TR), always reachable.

## 7. Mobile-first layout rules

- Single column at 360 px. Two columns from 768 px, three from 1024 px, only when content truly benefits.
- Primary actions live in the **thumb zone**: sticky bottom action bar (with safe-area padding) on build, confirm and edit screens.
- **No hover-only features.** Anything revealed on hover must also be reachable by tap.
- Text and tap targets: 44 x 44 px minimum, 8 px minimum between targets.
- Keyboard-aware: when the keyboard opens, the input and its submit button stay visible.
- Preview screen: full-bleed preview with a compact top bar (project, version, status) and a bottom sheet for chat and files; a device-width toggle is offered only on desktop.
- Pages must work with slow networks: skeletons within 100 ms, no layout shift (reserve space for images and numbers).

## 8. Signature element: the Build Receipt

The Build Receipt is Gethereo's own design object. Every build, successful or not, ends with one. It is the visual proof of "tested builds" and "see the cost".

**Form.** A narrow card (max 420 px, full width on phones) on `--surface-receipt`, `--radius-lg`, 1 px `--border`. Top and bottom edges have a subtle **perforated edge**: a row of small semicircle cut-outs made with a radial-gradient mask, plus dashed horizontal dividers between sections. Everything inside is set in **mono**, right-aligned figures, tabular numerals.

**Sections, top to bottom**
1. **Header:** project name, `Build #12` (mono), date and time, status badge.
2. **Checks:** one line per step: `Plan`, `Generate`, `Install`, `Typecheck`, `Lint`, `Build`, `Smoke test`. Each line ends with a result glyph (check, cross, or retry arrow) and its duration in seconds. Fix rounds appear as indented lines (`Fix round 1 of 3`) in `--warning`, so the user sees exactly what was repaired and how often.
3. **Dashed divider.**
4. **Costs:** `Model tokens` (in / out), `Sandbox time`, then `Estimated`, `Reserved`, `Charged`, `Refunded`. Credits right-aligned in mono. `Charged` can never exceed `Reserved`. A failed or stopped build shows `Charged 0` and a green `Refunded N` line.
5. **Total line:** larger, weight 600, solid top rule. Shows final credits charged.
6. **Stamp:** a small outlined rectangular label, the only ALL CAPS in the product: `VERIFIED` (success), `REFUNDED` (success, outlined), `STOPPED` (neutral), `FAILED, REFUNDED` (danger). It is an icon plus text, never color alone.
7. **Footer actions:** Open preview, View code, Copy receipt (plain text). Expandable "Details" for logs.

**Behavior.** While a build runs, the receipt is **live**: lines appear one by one exactly when the step starts, with a 200 ms fade and rise; the running line shows the single moving dot. When finished the stamp appears (fade, no bounce). Receipts are stored with the version and never change afterwards. Semantic markup: `<dl>`/table for lines so screen readers read "Typecheck, passed, 4 seconds".

## 9. Cost indicator design language

Cost is shown **before** anything is spent, everywhere, in the same way.

**Credit figure.** Mono, tabular, with a small coin glyph: `● 2` and the word "credits" in muted text. Ranges are written `1 to 2`; if an estimate is uncertain the word `about` is used. Never an unexplained number.

**Pre-action cost bar** (above every credit-spending button):
- A single row on `--surface-subtle`, `--radius-md`: left `Estimated cost`, right the credit figure; second line in caption: `Balance after: 14`.
- The primary button repeats it: **`Build · 2 credits`**.
- States: *estimating* (skeleton figure), *ready*, *not enough credits* (warning tone, button disabled, plain message that explains the shortfall; no payment prompt until the payments block), *price changed* (asks to reconfirm).
- Reassurance line, caption: `Refunded automatically if the build fails or you stop it.`

**Live meter** while running: a 4 px line under the top bar. The **full line equals the reserved credits**; the filled part is what is already used. It can never exceed the line, and it uses the accent color (warning only above 80 % of reserved). Next to it, a mono readout `Used 1 of 2`.

**After the action:** the receipt (section 8) is the source of truth. A refund is always shown as its own green line with a `↩` icon: `Refunded 2`.

**Balance chip** in the app header: `● 14`; tapping opens the ledger list (date, build, +/−, reason), never hidden.

## 10. Screen states (required for every screen)

| State | Rule |
|---|---|
| Loading | Skeleton that matches the final layout; no spinner-only pages |
| Empty | Icon (20 px muted), one-line title, one-line help, one primary action |
| Error | What happened in plain words, what the user can do, retry button; never raw error codes alone (code in small muted text for support) |
| Success | Quiet confirmation (toast or inline), no celebration animations |
| Offline / slow | Inline banner with retry; keep existing content visible |
| Stopped / refunded | Explain that credits were returned, show the receipt |

## 11. Accessibility checklist

- Contrast AA, color never the only signal, focus ring always visible.
- Full keyboard path; sheets and dialogs trap focus and restore it on close.
- Landmarks and headings in order; one H1 per page; `lang` attribute follows the chosen language.
- Live regions (`aria-live="polite"`) announce build step changes and refunds.
- Reduced motion honored. Works at 200 % zoom without horizontal scroll.

## 12. Definition of done for a screen

- [ ] Uses only tokens from this file (no raw colors, sizes or ad-hoc shadows)
- [ ] Checked at 360, 768 and 1280 px, light and dark
- [ ] All states in section 10 exist
- [ ] Every string comes from `en.json` and `tr.json`, both fit
- [ ] Cost shown before any action that spends credits
- [ ] Keyboard, screen reader and reduced-motion checked
- [ ] No "unlimited", no competitor comparison, no tool wording in copy


## 9. Deep Titanium and Sapphire studio look (current, owner suggestion)

Supersedes the colour values and the paper look of the Build Receipt above wherever they differ. The tokens live in `src/styles.css`.

- **Default theme is dark.** Background `oklch(0.115 0.012 265)`, cards `oklch(0.16 0.014 265)`, hairline borders `oklch(1 0 0 / 8%)`, single accent sapphire `oklch(0.72 0.17 250)`. There is **only the dark theme** (owner decision): no light theme, no theme switch, no theme cookie. No pale purple.
- **Glass panels** (`.studio-panel`): translucent card plus blur. Used sparingly: the process monitor, the prompt dock and the home prompt box only.
- **Process monitor** replaces the paper receipt on screen: header with spinner and token count, three phases (plan and component tree, code and state, build and verification) with icon and status badge, a thin sapphire progress bar made from real steps, a terminal section for details. A failure shows one terminal-style danger line. Cost stays visible in a compact footer. The plain-text receipt is still available through Copy receipt.
- **Prompt dock** (project chat): floating translucent capsule, auto-growing field, working voice input (hidden when the browser has no speech recognition), round send button, quick suggestion chips above. No attach button until file upload really exists.
- **Home prompt box:** centred, one glass field, soft sapphire glow behind the heading, no extra notes.

## 13. Ultra-premium layer (current)

Builds on section 9 (still dark only, still titanium and sapphire). It adds depth, never new loud colours.

- **Aurora backdrop:** the page background carries two very soft glows, sapphire at the top and iris at the bottom right (`--aurora-1`, `--aurora-2`), fixed behind the content. They are felt, not seen: at most 9% opacity.
- **Glass surfaces** (`.glass`, and `.studio-panel` which now uses it): a faint top-to-bottom light gradient, a 1 px hairline, an inner top highlight (`inset 0 1px 0`) and a soft drop shadow. Cards, the chat, the monitor, the dock and the preview toolbar share this one recipe.
- **Primary button:** a deep sapphire gradient (`--btn` to `--btn-deep`), a lit top edge and a faint sapphire glow. Pressed: 1 px down. One recipe for every filled button.
- **Titanium type:** large headings use `.text-titanium` (white to silver, top to bottom). Never a bright gradient on words.
- **Iris accent** (`--iris`): only for the second stop of a glow or a sector chip. Never for text or buttons.
- **Chat:** your message is a sapphire gradient bubble with a lit edge; the assistant is a glass card with a sapphire hairline on its left edge. Pictures and code keep their own contrast.
- **Preview stage:** the live page floats on a quiet dotted grid with a rounded frame, a ring and a deep shadow, and its width change animates (300 ms).
- **Motion:** 200 ms ease-out lifts and fades only; everything respects `prefers-reduced-motion`.
- **Header:** sticky glass bar with a hairline, the Gethereo mark next to the name.

## 14. Obsidian and Amethyst palette (current, replaces the sapphire colours of sections 9 and 13)

The owner asked for a different colour identity everywhere. Structure, glass, depth and motion stay as in section 13; only the colours change. All of them are tokens in `src/styles.css`.

- **Ground:** obsidian with a violet tint: background `oklch(0.12 0.016 295)` (about `#0B0A12`, also the PWA theme and launch colour), cards `oklch(0.165 0.02 295)`.
- **Primary:** amethyst `oklch(0.7 0.19 300)`; the filled button is the amethyst gradient `--btn` to `--btn-deep`.
- **Accent:** champagne gold `--gold` `oklch(0.82 0.11 82)`: the end of the progress bar, the beta dot, the warm aurora glow at the bottom right, the bar of the app icon. Never for body text.
- **Aurora:** violet at the top left, warm gold at the bottom right, at most 11% opacity.
- **Semantic colours** (success, warning, danger) are unchanged.
- **Icon:** an amethyst G with a champagne bar on obsidian.

## 15. Ink and Foil (current, replaces sections 13 and 14 for colour, type and shape)

A complete change of identity at the owner's request: nothing gold, nothing serif, nothing sharp-cornered any more.

- **Ground:** midnight ink `oklch(0.12 0.03 268)` (`#07080F`, also the PWA colour). Three slowly drifting auras: cyan, violet and a trace of lime.
- **Primary: acid lime** `oklch(0.91 0.2 125)` with dark text. It is the one loud colour and is only for what you press and what is alive (buttons, your message, progress, live dots).
- **Holographic foil:** cyan `--foil`, violet `--foil-violet`, rose `--foil-rose`. Used as a one-pixel conic edge (`.ornate`) that turns when you point at it and always on the hero box (`.foil-live`), as the headline gradient (white to lime to cyan) and as small accents. Never as body text or fills.
- **Type:** Unbounded (wide, geometric) for h1 and h2, Inter for everything else, JetBrains Mono for labels and numbers.
- **Shape:** soft and large: radii 16 to 32 px. Cards are glass with a foil edge.
- **Signature interactions:** the light that follows the pointer across a card (`PointerGlow`, `.glass-hover`), the floating fan of three real sites on the home page, and the slow marquee of fields.
- **Motion:** slow and ambient (aura drift 26 s, foil 9 s, marquee 38 s, float 6 s), 240 ms for hovers. `prefers-reduced-motion` turns them all off.

## 16. Ember Night (colour and layout reset)

The identity moved from lime on ink to **night indigo + coral rose**. Ground `--background` is indigo (hue 292), the one loud colour `--primary` is coral rose (hue 14, `--btn`/`--btn-deep` gradient), foil is peach `--foil`, violet and rose. Launch colour is `#0D0719` everywhere (meta theme-color, manifest, publish shell, icons). Nothing hard-codes the accent: glows and borders use `color-mix` on `var(--primary)`.

Layout: the home page is centred (huge headline, wide command bar, stage below). Chat is an open stream (orb + words, no card per message; the user's bubble is the only filled shape), the dock is a pill. The preview toolbar is floating glass pills over the stage and the frame has a large radius. The build screen shows an orbit ring: the arc is the real progress, four nodes sit on it, the centre shows the percentage and the current stage.
