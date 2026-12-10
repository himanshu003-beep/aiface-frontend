# AIFace Frontend (`aiface-frontend`)

Next.js 15 App Router + React 19 + TypeScript dashboard, live RTSP camera viewer, and employee enrollment UI (`http://127.0.0.1:5500`).

- **Live Monitoring:** Real-time WebSocket detection feed (`WS /ws/attendance`), flicker-free preloaded camera tiles, pause/resume preview toggle, and live IST telemetry
- **Enrollment Studio:** Webcam Studio (with SVG face oval overlay), Office Gate RTSP snapshots, upload batch check, sharpness meter, and `Add Angles` flow
- **Attendance, Directory & Security:** Multi-tab Command Desk (`Command Desk`, `Live Cameras`, `Attendance Logs`, `Directory`, `Security`), pagination, CSV export, directory search, anti-spoofing telemetry (`Liveness · ONNX Ready`), and custom dark confirmation/toast dialogs
- **Proxy Integration:** Same-origin `next.config.ts` rewrites (`/api/*`, `/attendance/*`, `/captures/*`, `/employee_photos/*`) forwarding to FastAPI (`:8000`)

## Quick Start

```bash
cd ~/Music/aiface-workspace && ./start_all.sh --restart --no-camera
```

For standalone frontend checks:

```bash
cd ~/Music/aiface-workspace/aiface-frontend
npm run test && npm run typecheck && npm run lint && npm run build
```

## Documentation in This Repository

- [2. DESIGN.md](./2.%20DESIGN.md)
- [7. Readme.md](./7.%20Readme.md) *(Master index for all 15 numbered docs across the 3 repos)*
- [10. Feature Development.md](./10.%20Feature%20Development.md)
- [14. Testing & QA.md](./14.%20Testing%20%26%20QA.md)
