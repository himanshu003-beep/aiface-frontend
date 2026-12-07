# AIFace Frontend (`aiface-frontend`)

Dark-mode live monitoring dashboard, RTSP camera tile viewer, and employee enrollment UI (`http://127.0.0.1:5500`).

- **Live Monitoring:** Real-time WebSocket detection cards (`WS /ws/attendance`), IST clock, and camera tile relay
- **Enrollment Studio:** Webcam Studio, Office Gate RTSP snapshots, multi-angle capture tray, and `Add Angles` workflow
- **Engine Indicator:** Displays active Typesense `0.90` recognition status

## Quick Start

```bash
cd ~/Music/aiface-workspace && ./start_all.sh --restart --no-camera
```

## Documentation in This Repository

- [2. DESIGN.md](./2.%20DESIGN.md)
- [7. Readme.md](./7.%20Readme.md) *(Master index for all 15 numbered docs across the 3 repos)*
- [10. Feature Development.md](./10.%20Feature%20Development.md)
- [14. Testing & QA.md](./14.%20Testing%20%26%20QA.md)
