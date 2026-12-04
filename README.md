# AIFace Frontend — Attendance Portal Dashboard

Standalone enterprise glassmorphic web dashboard for the AI Face Recognition Attendance System. Connects to `aiface-backend` over REST and WebSockets.

## Features
- Live **IST Date & Time** clock (`#liveIstClock`) and **Typesense (`0.90`)** status indicator
- **Live Camera Screening & Real-Time Feed**: Displays live gate camera previews and real-time face detection events with IST Date & Time
- Real-time WebSocket updates (`ATTENDANCE_UPDATE`, `CAMERA_DETECTION`, `STREAM_HEARTBEAT`) with animated row highlights
- Live search (`#searchInput`) and status filters (`All`, `In Office Only`, `Checked Out Only`, `Unknown Visitors Only`)
- **Enterprise Multi-Camera Registration Studio**: Supports Webcam Studio, Office Gate RTSP snapshots, multi-file upload, angle presets, real-time face quality checks, and **Add Angles** for existing employees

## File Structure
- `index.html` — Main dashboard HTML structure, live stream section, and registration modals
- `styles.css` — Dark glassmorphic dashboard and studio stylesheet
- `config.js` — Backend API and WebSocket URL configuration
- `app.js` — Live WebSocket handler, live stream viewer, polling fallback, studio registration, and modals
- `login.html` — Portal redirect / entry page

## Setup & Run

1. *(Optional)* Update `config.js` if `aiface-backend` runs on another host or port (defaults to port `8000` on current hostname).
2. Serve the static files on port `5500`:
   ```bash
   python3 -m http.server 5500 --bind 0.0.0.0
   ```
3. Open in browser:
   ```text
   http://127.0.0.1:5500
   ```

> **Requirement:** Make sure `aiface-backend` (`:8000`) is running with `CORS_ORIGINS` allowing `http://127.0.0.1:5500` / `http://localhost:5500`.

## Project Documentation
- [`DESIGN.md`](./DESIGN.md) — UI/UX guidelines, tokens & breakpoints
- [`USER_FLOWS.md`](./USER_FLOWS.md) — End-to-end user & dashboard journeys
- [`TECH_STACK.md`](./TECH_STACK.md) — Frontend stack overview
- [`ACCEPTANCE_CRITERIA.md`](./ACCEPTANCE_CRITERIA.md) — Definition of done
