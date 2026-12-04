# USER_FLOWS.md — End-to-End User Journeys

## Journey 1: Employee Enrollment (Registration Studio)
1. Admin clicks **Register Employee** (`#registerModal`) and enters unique `emp_id` + `name`.
2. Admin selects a camera source:
   - **Webcam Studio:** Captures live snapshots via browser webcam.
   - **Office Gate Camera:** Requests live RTSP frame (`Gate 1 LOGIN` / `Gate 2 LOGOUT`) from `/api/registration/rtsp-snapshot/{gate}` (recommended for hitting `0.90` on office CCTV).
   - **Upload Photo(s):** Selects clear face image(s).
3. Each shot is checked via `POST /api/employees/validate-face` (Laplacian sharpness `>= 45.0` & single aligned face) and added to the 5-shot queue (`Front Look`, `Slight Left`, `Slight Right`, `Office Gate View`).
4. Submitting calls `POST /api/employees/register`, storing vectors in MySQL and indexing straight into Typesense (`0.90` threshold).
5. To improve recognition later, Admin opens **Employees** → **Add Angles** (`POST /api/employees/{emp_id}/add-photos`).

## Journey 2: Employee Office Entry (`LOGIN`) & Exit (`LOGOUT`)
1. Camera gateway (`AI Model/stream.py`) detects a face in frame and triggers capture (`initial_detection` / `awaiting_first_capture`).
2. `stream.py` posts the crop (`is_clear="true"` if `sharpness >= MIN_SHARPNESS_LAPLACIAN`, or `"false"` after `UNCLEAR_FALLBACK_SECONDS`) to `POST /api/attendance/process`.
3. Backend extracts a canonical FaceNet vector and queries Typesense (`employee_face_embeddings`):
   - **Entry at Gate 1 (`>= 0.90`):** Creates/reuses today's Option A attendance row with `status="IN OFFICE"` and IST `login_time`.
   - **Re-entry while already `IN OFFICE`:** Emits WebSocket `CAMERA_DETECTION`, updates the dashboard's **Latest Live Detections** feed with IST Date & Time, and pulses the employee's row without duplicating rows.
   - **Exit at Gate 2 (`>= 0.90`):** Updates active row (`status="CHECKED OUT"`, `logout_time`, calculated `duration`) and updates the dashboard in place.

## Journey 3: Unrecognized / Blurry Visitor Handling
1. Face similarity `< 0.90` OR persistent blurry capture (`is_clear="false"`) maps to `UNKNOWN` (`Unknown Visitor`).
2. On Gate 1 (`LOGIN`), if Typesense `unknown_visitor_embeddings` finds no active duplicate within 18 hours, a new `UNAUTHORIZED` row + live photo is inserted and pushed to the dashboard.
3. On Gate 2 (`LOGOUT`), matching active unknown visitor checks out cleanly (`CHECKED OUT`) and removes its vector from `unknown_visitor_embeddings`; unmatched unknown logouts are rejected (`no_active_login_found`).

## Journey 4: Auto Wi-Fi Camera Switching
1. `stream.py` starts in `--mode auto`.
2. On company Wi-Fi (`Techgentsia`) or reachable RTSP LAN, it runs dual RTSP streams (`OFFICE_RTSP_LOGIN` + `OFFICE_RTSP`).
3. Switching to phone hotspot (`Galaxy A55`) or remote network triggers `NetworkModeMonitor` (`10s` poll) to safely stop RTSP threads and switch live to laptop webcam (`SYSTEM_CAM`).
