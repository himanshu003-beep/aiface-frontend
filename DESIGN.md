# DESIGN.md — UI/UX Guidelines (`aiface-frontend`)

## 1. Visual Theme & Color Tokens (`styles.css`)
Dark enterprise glassmorphic theme (`color-scheme: dark`):
- **Base Canvas:** `--bg-base: #060913` with subtle radial ambient gradients (blue `rgba(59, 130, 246, 0.14)` and violet `rgba(139, 92, 246, 0.12)`).
- **Frosted Surfaces:** `--bg-surface: rgba(15, 23, 42, 0.78)` with `backdrop-filter: blur(16px)`, `--bg-card: #0f172a`, `--bg-elevated: #162036`, `--bg-input: #090e1a`.
- **Borders:** `--border-subtle: rgba(148, 163, 184, 0.14)` and `--border-strong: rgba(148, 163, 184, 0.28)`.
- **Semantic Accents:**
  - Primary / Info: `--accent-blue: #3b82f6`, `--accent-indigo: #6366f1`
  - Active / In Office / Typesense Ready: `--accent-green: #10b981`
  - Checked Out: `--accent-purple: #8b5cf6`
  - Alert / Unknown Visitor / Clear Action: `--accent-red: #ef4444`
  - Warning / Fallback / Restore Action: `--accent-amber: #f59e0b`

## 2. Typography & Spacing
- Font family: `"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif` (tabular numerals for clocks, scores, and timestamps).
- Radii: `--radius-md: 10px`, `--radius-lg: 14px`, `--radius-xl: 18px`.
- Max shell width: `1440px` centered.

## 3. Core Dashboard Layout Components
1. **Top Glass Header (`.top-header`):**
   - Left: Biometric SVG brand mark + `AIFace Attendance` title + subtitle.
   - Right: Live Telemetry pill (`#statusText`, `#engineBadge` showing `Typesense · 0.90`, `#liveIstClock` showing live IST date + time) and action buttons (`Register Employee`, `Employees`, `Clear`, `Restore`).
2. **KPI Accent Cards (`.stats-grid`):** 4-column grid (`Total Records`, `Currently In Office`, `Checked Out`, `Unknown Visitors`).
3. **Live Camera Screening & Detection Panel (`#liveStreamSection`):**
   - Left (`#liveCameraGrid`): Live 16:9 camera cards (or compact standby banner when `stream.py` is offline).
   - Right (`#liveDetectionFeed`): Reverse-chronological stream of recognized & unknown gate detections with IST Date & Time.
4. **Toolbar & Attendance Table:**
   - Instant client-side search (`#searchInput`) + view selector (`#recordFilter`) + result counter (`#filterCountBadge`).
   - Stacked time/date cells (`.dt-stack`: time prominent, date secondary) and `.row-live-pulse` animation on real-time updates.

## 4. Enterprise Registration Studio Modal (`#registerModal`)
- Step 1: 3-source tabs (`Webcam Studio`, `Office Gate Camera`, `Upload Photo(s)`).
- Step 2: Angle guide chips (`Front Look`, `Slight Left`, `Slight Right`, `Office Gate View`).
- Step 3: Sharpness & face-count banner (`#regQualityBanner`) + 5-shot verification tray (`#capturedShotsTray`).
- Supports adding extra angles to existing employees (`openAddAnglesModal`).

## 5. Responsive Breakpoints
- `<= 1000px`: 2-column KPI grid, stacked live panel grid.
- `<= 640px`: Full-width stacked toolbar, 2-button wrapped header actions, compact modal heights.
