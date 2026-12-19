# Arrival Window · Design System (V3)

## Layout Architecture & Concept Evaluation

Three candidate layouts were evaluated for the `1366×768`, `1440×900`, and `1920×1080` emergency command centre, alongside `390×844` and `320×568` mobile role shells:

1. **Top-nav + 3-column grid**: Crowded at `1366px`; compresses the Mumbai corridor map and receiving hospital comparison simultaneously.
2. **Left navy rail + stacked map-over-table**: Pushes receiving hospital ranking and the primary human approval action below the fold on `1366×768` laptops.
3. **Left navy rail + 58/42 map-first split + integrated Arrival Window timeline (Selected)**: Keeps the `56px` operational topbar, case summary strip, Leaflet Mumbai corridor map, ranked receiving options (A/B/C), primary context action, and flagship Arrival Window timeline visible above the fold at `1366×768` and `1440×900` without competing scrollbars. Larger viewports (`1440×900`, `1920×1080`) expand map and table working area rather than adding whitespace. Secondary workflows (Audit, Claims, Requirements, Case Controls) live in a collapsible `DetailDrawer`. Mobile viewports (`390×844`, `320×568`) collapse to a single-column flow with `>=44px` touch targets and zero horizontal overflow.

## Color & Semantic Tokens (`app/style.css`)

- **Canvas & Surfaces**: `#F4F6F8` (`--canvas`), `#FFFFFF` (`--surface`), `#F8FAFC` (`--inset`), `#EEF2F6` (`--inset-2`).
- **Primary Navy Navigation Rail**: `#142335` (`--navy` / `--rail`, `216px` desktop width), `#1E334D` (`--rail-active`), `#CBD5E1` (`--rail-text`), `#2DD4BF` active indicator bar.
- **Text & Borders**: `#0F172A` (`--ink`), `#475569` (`--ink-2`), `#64748B` (`--muted`, `>=4.5:1` contrast on white), `#CBD5E1` (`--border`), `#E2E8F0` (`--hairline`).
- **Semantic Accents (Status + Action)**:
  - Clinical Teal (Primary Action / Confirmed / Within Window): `#087F82` (`--teal`), `#066669` (`--teal-hover`), `#CCFBF1` (`--teal-bg`), `#0F5254` (`--teal-ink`).
  - Blue (Proposed / Route Preview / Position): `#0369A1` (`--blue`), `#E0F2FE` (`--blue-bg`), `#075985` (`--blue-ink`).
  - Amber (Caution / Reconfirm / Provisional / Peak): `#B45309` (`--amber`), `#FEF3C7` (`--amber-bg`), `#92400E` (`--amber-ink`).
  - Red (Breach / Closed / Withdrawn / Refused): `#B91C1C` (`--red`), `#FEE2E2` (`--red-bg`), `#991B1B` (`--red-ink`).
  - Green (Verified Ready): `#15803D` (`--green`), `#DCFCE7` (`--green-bg`), `#166534` (`--green-ink`).
  - Neutral Slate (Unknown / Unverified / Offline): `#475569` (`--slate`), `#F1F5F9` (`--slate-bg`).

## Typography, Spacing & Map Assets

- **Fonts**: `'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif` (local system fallback, no remote font CDN) and `ui-monospace, 'Cascadia Mono', 'Consolas', monospace`.
- **Tabular Numerals**: `font-variant-numeric: tabular-nums` enforced on body, ETAs, IST clocks, signed margins (`+3`, `-5`, `+7`), counts, deadlines, and table cells.
- **Scale & Geometry**: `4 / 8 / 12 / 16 / 24px` spacing rhythm; `56px` min-height topbar; `14px` body; `11–12.5px` secondary labels; `28px` large key ETA (`.ui-metric-lg`); `4px / 6px / 8px` radii; minimal `1px` hairline borders; no gradients, glassmorphism, or decorative KPI tiles.
- **Mobile Touch Targets**: `min-height: 44px` enforced on buttons, nav links, tabs, inputs, and selects at `<=820px` and via `.btn-touch`.
- **Iconography**: `lucide-react` icons across `Nav` (`components/shared.tsx`), `Status` badges, and `DetailDrawer` (`components/ui.tsx`) — never color alone or raw Unicode glyphs.
- **Leaflet CSS**: Imported locally via `@import 'leaflet/dist/leaflet.css';` in `app/style.css` (bundled from `node_modules/leaflet`, zero remote CDN).

## Shared Primitives (`components/ui.tsx` & `components/shared.tsx`)

- `Nav` (`components/shared.tsx`): `216px` navy rail with grouped role links (`Operations`, `Coordination`, `Labs`) and Lucide icons.
- `Status` & `windowTone`: Semantic badge pairing `lucide-react` icon + uppercase label.
- `SourceAge`: Observation/route provenance (`simulated` / `manual`) and IST freshness age with stale highlight.
- `Metric`: Tabular label + value (`default` or `lg` key ETA) + optional sub-label.
- `ActionBar`: Operator action row with focus-visible rings and disabled/busy states.
- `DataTable`: Sticky-header tabular grid with horizontal overflow guard and `.matrix-table` support.
- `EmptyState`, `ErrorState`, `ConflictNotice`: Explicit recovery guidance and inline `409` conflict explanations (`VERSION_CONFLICT`, `EPOCH_CONFLICT`, `KEY_CONFLICT`, `STALE_ALERT`, `INVALID_TRANSITION`, `NOT_QUALIFIED`, `CAPACITY_OR_COVERAGE`).
- `Timeline`: Flagship Arrival Window visualization with real time axis, current ETA band, dashed hatched prior-ETA ghost band (`previousEta`), `Now` and `Commit` markers, signed margin pill (`+3` / `-5` / `+7`), reply-by countdown, and lifecycle milestones.
- `MapLegend`: Route, previewed alternative, flooded/closed edge, reported position, and synthetic facility legend.
- `DetailDrawer`: Collapsible contextual tabbed drawer for Audit, Claims, Requirements, and Case Controls.
