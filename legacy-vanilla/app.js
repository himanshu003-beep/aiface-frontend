const BACKEND_HOST = window.location.hostname || "127.0.0.1";
const BACKEND_PORT = (window.APP_CONFIG && window.APP_CONFIG.BACKEND_PORT) || 8000;
const BACKEND_PROTOCOL = window.location.protocol === "https:" ? "https:" : "http:";
const WS_PROTOCOL = window.location.protocol === "https:" ? "wss:" : "ws:";
const BACKEND_BASE =
    (window.APP_CONFIG && window.APP_CONFIG.BACKEND_BASE) ||
    `${BACKEND_PROTOCOL}//${BACKEND_HOST}:${BACKEND_PORT}`;
const WS_URL =
    (window.APP_CONFIG && window.APP_CONFIG.WS_URL) ||
    `${WS_PROTOCOL}//${BACKEND_HOST}:${BACKEND_PORT}/ws/attendance`;

let globalRecords = [];
let socket = null;
let currentPhotoMethod = "file";
let liveCameraStream = null;
let capturedBlob = null;
let activePreviewUrl = null;
let isWsConnecting = false;
let registrationMode = "create";
let selectedAngleLabel = "Front Look";
let queuedShots = [];
const MAX_REGISTRATION_SHOTS = 5;
let liveDetections = [];
let activeStreamCameras = [];
let streamStalenessTimer = null;
let activeRecognitionThreshold = 0.90;

let dashboardRefreshIntervalMs = 15000;
let autoRefreshTimer = null;
let lastRenderedLogsSignature = null;

const DUMMY_AVATAR =
    "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='44' height='44' viewBox='0 0 24 24' fill='%2364748b'><path d='M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z'/></svg>";

// --------------------------------------------------
// CLIENT CONFIGURATION AND AUTO REFRESH
// --------------------------------------------------

async function loadClientConfig() {
    try {
        const res = await fetch(`${BACKEND_BASE}/api/config/client`);

        if (res.ok) {
            const cfg = await res.json();

            if (cfg.recognition_threshold !== undefined) {
                activeRecognitionThreshold = Number(cfg.recognition_threshold) || 0.90;
                updateEngineBadge();
            }

            if (cfg.refresh_interval_seconds) {
                dashboardRefreshIntervalMs =
                    Math.max(3, cfg.refresh_interval_seconds) * 1000;

                console.log(
                    `[CONFIG] Dashboard polling interval: ${
                        dashboardRefreshIntervalMs / 1000
                    } seconds`
                );
            }
        }
    } catch (error) {
        console.warn(
            "[CONFIG] Using default refresh interval:",
            error
        );
    }

    setupAutoRefreshTimer();
}

function setupAutoRefreshTimer() {
    if (autoRefreshTimer) {
        clearInterval(autoRefreshTimer);
    }

    autoRefreshTimer = setInterval(() => {
        // WebSocket handles live updates. Poll only as a fallback
        // while the WebSocket is disconnected.
        const wsConnected =
            socket && socket.readyState === WebSocket.OPEN;

        if (
            document.visibilityState === "visible" &&
            !wsConnected
        ) {
            fetchInitialLogs(true);
        }
    }, dashboardRefreshIntervalMs);
}

async function fetchInitialLogs(isSilent = false) {
    try {
        const res = await fetch(`${BACKEND_BASE}/attendance/logs`);

        if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
        }

        const logs = await res.json();

        globalRecords = Array.isArray(logs) ? logs : [];
        const logsSignature = JSON.stringify(globalRecords);

        if (logsSignature !== lastRenderedLogsSignature) {
            renderFullTable(globalRecords);
        }
        updateStats(globalRecords);
    } catch (error) {
        if (!isSilent) {
            console.error("[REST] Failed to load attendance logs:", error);
        }
    }
}

// --------------------------------------------------
// WEBSOCKET CONNECTION
// --------------------------------------------------

function initWebSocket() {
    if (
        socket &&
        (
            socket.readyState === WebSocket.OPEN ||
            socket.readyState === WebSocket.CONNECTING
        )
    ) {
        return;
    }

    if (isWsConnecting) {
        return;
    }

    isWsConnecting = true;

    try {
        socket = new WebSocket(WS_URL);

        socket.onopen = () => {
            isWsConnecting = false;

            console.log("[WS] Connected to attendance backend.");

            const dot = document.getElementById("statusDot");
            const statusText = document.getElementById("statusText");

            if (dot) {
                dot.classList.add("connected");
            }
            if (statusText) {
                statusText.textContent = "Live Sync";
            }
        };

        socket.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);

                if (data.recognition_threshold !== undefined) {
                    activeRecognitionThreshold = Number(data.recognition_threshold) || activeRecognitionThreshold;
                }
                if (data.vector_store || data.search_engine || data.recognition_threshold !== undefined) {
                    updateEngineBadge(data.vector_store, data.search_engine);
                }

                if (data.event === "STREAM_HEARTBEAT") {
                    updateLiveCameras(data.cameras || [], data.event_time_ist || "");
                    return;
                }

                if (data.event === "CAMERA_DETECTION") {
                    if (data.detection) {
                        pushLiveDetection(data.detection);
                        if (data.detection.record_id) {
                            pulseAttendanceRow(data.detection.record_id);
                        }
                    }
                    return;
                }

                if (data.event !== "ATTENDANCE_UPDATE") {
                    return;
                }

                const activeFilter = document.getElementById("recordFilter")?.value || "ALL";
                const activeSearch = (document.getElementById("searchInput")?.value || "").trim();
                const hasCustomView = activeFilter !== "ALL" || activeSearch !== "";

                if (
                    data.action === "initial_load" ||
                    data.action === "dashboard_cleared" ||
                    data.action === "backup_restored"
                ) {
                    globalRecords = Array.isArray(data.logs)
                        ? data.logs
                        : [];

                    renderFullTable(globalRecords);
                    updateStats(globalRecords);

                    if (Array.isArray(data.stream_cameras)) {
                        updateLiveCameras(data.stream_cameras, data.server_time_ist || "");
                    }
                    if (Array.isArray(data.recent_detections)) {
                        liveDetections = data.recent_detections.slice(0, 8);
                        renderLiveDetections();
                    }
                } else if (
                    data.action === "login_recorded" ||
                    data.action === "unknown_detected"
                ) {
                    globalRecords = Array.isArray(data.logs)
                        ? data.logs
                        : globalRecords;

                    if (data.record && !hasCustomView) {
                        insertSingleRowOnTop(data.record);
                        const badge = document.getElementById("filterCountBadge");
                        if (badge) {
                            badge.textContent = `Showing ${globalRecords.length} of ${globalRecords.length} records`;
                        }
                    } else {
                        renderFullTable(globalRecords);
                    }

                    if (data.record?.id) {
                        pulseAttendanceRow(data.record.id);
                    }
                    if (data.detection) {
                        pushLiveDetection(data.detection);
                    }

                    updateStats(globalRecords);
                } else if (data.action === "logout_recorded") {
                    globalRecords = Array.isArray(data.logs)
                        ? data.logs
                        : globalRecords;

                    if (data.record && !hasCustomView) {
                        updateExistingRowInPlace(data.record);
                    } else {
                        renderFullTable(globalRecords);
                    }

                    if (data.record?.id) {
                        pulseAttendanceRow(data.record.id);
                    }
                    if (data.detection) {
                        pushLiveDetection(data.detection);
                    }

                    updateStats(globalRecords);
                }

                lastRenderedLogsSignature = JSON.stringify(globalRecords);
            } catch (error) {
                console.error("[WS] Message parsing failed:", error);
            }
        };

        socket.onclose = () => {
            isWsConnecting = false;

            const dot = document.getElementById("statusDot");
            const statusText = document.getElementById("statusText");

            if (dot) {
                dot.classList.remove("connected");
            }
            if (statusText) {
                statusText.textContent = "Reconnecting";
            }

            setTimeout(initWebSocket, 3000);
        };

        socket.onerror = (error) => {
            console.warn("[WS] Connection error:", error);

            if (socket) {
                socket.close();
            }
        };
    } catch (error) {
        isWsConnecting = false;

        console.error("[WS] Could not initialize WebSocket:", error);

        setTimeout(initWebSocket, 3000);
    }
}

// --------------------------------------------------
// ATTENDANCE TABLE
// --------------------------------------------------

function renderFullTable(records) {
    const tbody = document.getElementById("attendanceTableBody");

    if (!tbody) {
        return;
    }

    lastRenderedLogsSignature = JSON.stringify(
        Array.isArray(records) ? records : []
    );

    const badge = document.getElementById("filterCountBadge");

    if (!Array.isArray(records) || records.length === 0) {
        if (badge) {
            badge.innerText = "Showing 0 of 0 records";
        }
        tbody.innerHTML = `
            <tr>
                <td colspan="10"
                    style="text-align:center;color:var(--text-muted);padding:40px;">
                    No attendance records found.
                </td>
            </tr>
        `;
        return;
    }

    const filterElement = document.getElementById("recordFilter");
    const searchElement = document.getElementById("searchInput");

    const currentFilter = filterElement
        ? filterElement.value
        : "ALL";
    const searchQuery = searchElement
        ? searchElement.value.trim().toLowerCase()
        : "";

    let filteredList = records;

    if (currentFilter === "IN_OFFICE") {
        filteredList = filteredList.filter(
            record => record.status === "IN OFFICE"
        );
    } else if (currentFilter === "CHECKED_OUT") {
        filteredList = filteredList.filter(
            record => record.status === "CHECKED OUT"
        );
    } else if (currentFilter === "UNAUTHORIZED") {
        filteredList = filteredList.filter(
            record =>
                record.status === "UNAUTHORIZED" ||
                record.user_id === "UNKNOWN"
        );
    }

    if (searchQuery) {
        filteredList = filteredList.filter(record => {
            const haystack = [
                record.id,
                record.user_id,
                record.name,
                record.camera_id,
                record.status,
                record.login_time,
                record.logout_time,
            ]
                .map(v => String(v || "").toLowerCase())
                .join(" ");
            return haystack.includes(searchQuery);
        });
    }

    if (badge) {
        badge.innerText = `Showing ${filteredList.length} of ${records.length} records`;
    }

    if (filteredList.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="10"
                    style="text-align:center;color:var(--text-muted);padding:40px;">
                    No matching records for the selected filter or search query.
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = filteredList
        .map(record => generateRowHtml(record))
        .join("");
}

function generateRowHtml(record) {
    let photo = DUMMY_AVATAR;

    if (
        record.photo_url &&
        String(record.photo_url).trim() !== ""
    ) {
        photo = getPhotoUrl(record.photo_url);
    }

    const status = record.status || "IN OFFICE";

    let badgeClass = "badge-success";

    if (status === "CHECKED OUT") {
        badgeClass = "badge-checkedout";
    } else if (
        status === "UNAUTHORIZED" ||
        record.user_id === "UNKNOWN"
    ) {
        badgeClass = "badge-danger";
    }

    const score =
        record.similarity_score !== null &&
        record.similarity_score !== undefined &&
        record.similarity_score !== ""
            ? record.similarity_score
            : "-";

    const userId = String(record.user_id || "");
    const safeUserId = escapeHtml(userId);
    const safeName = escapeHtml(record.name || "-");
    const safeLogin = escapeHtml(record.login_time || "-");

    return `
        <tr id="row-${escapeHtml(record.id)}">
            <td class="col-id">#${escapeHtml(record.id)}</td>

            <td>
                <div class="photo-wrapper" onclick="openPhotoLightbox('${photo}', '${safeUserId}', '${safeName}', '${safeLogin}')" title="Hover to zoom, Click for HD preview">
                    <img
                        src="${photo}"
                        class="avatar-img"
                        loading="lazy"
                        onerror="this.onerror=null;this.src='${DUMMY_AVATAR}'"
                        alt="Face"
                    >
                </div>
            </td>

            <td>
                <a
                    href="javascript:void(0)"
                    class="user-link"
                    onclick="openEmployeeDetailModal('${safeUserId}')"
                >
                    ${safeUserId}
                </a>
            </td>

            <td style="font-weight:600;">${safeName}</td>
            <td class="col-login">${renderDateTimeCell(record.login_time)}</td>
            <td class="col-logout">${renderDateTimeCell(record.logout_time)}</td>
            <td class="col-duration">${escapeHtml(record.duration || "-")}</td>

            <td class="col-status">
                <span class="badge ${badgeClass}">
                    ${escapeHtml(status)}
                </span>
            </td>

            <td>
                <span class="score-pill">${escapeHtml(score)}</span>
            </td>

            <td style="text-align:center;">
                <button
                    type="button"
                    class="btn-view"
                    onclick="viewRecordDetail('${escapeHtml(record.id)}')"
                    title="View Full Record Details"
                >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                    View
                </button>
            </td>
        </tr>
    `;
}

function insertSingleRowOnTop(record) {
    const tbody = document.getElementById("attendanceTableBody");

    if (!tbody || !record) {
        return;
    }

    const existing = document.getElementById(`row-${record.id}`);

    if (existing) {
        updateExistingRowInPlace(record);
        return;
    }

    if (
        tbody.children.length === 1 &&
        tbody.children[0].innerText.includes("No attendance records")
    ) {
        tbody.innerHTML = "";
    }

    const temporaryTable = document.createElement("table");
    temporaryTable.innerHTML = generateRowHtml(record);

    const newRow = temporaryTable.querySelector("tr");

    if (newRow) {
        tbody.insertBefore(newRow, tbody.firstChild);
    }
}

function updateExistingRowInPlace(record) {
    const row = document.getElementById(`row-${record.id}`);

    if (!row) {
        renderFullTable(globalRecords);
        return;
    }

    const avatarImg = row.querySelector(".avatar-img");
    const photoWrapper = row.querySelector(".photo-wrapper");
    const loginCell = row.querySelector(".col-login");
    const logoutCell = row.querySelector(".col-logout");
    const durationCell = row.querySelector(".col-duration");
    const statusCell = row.querySelector(".col-status");
    const scorePill = row.querySelector(".score-pill");

    if (avatarImg && record.photo_url) {
        const photo = getPhotoUrl(record.photo_url);
        avatarImg.src = photo;
        if (photoWrapper) {
            const uid = String(record.user_id || "");
            const nm = String(record.name || "-");
            const lg = String(record.login_time || "-");
            photoWrapper.onclick = () => openPhotoLightbox(photo, uid, nm, lg);
        }
    }

    if (loginCell) {
        loginCell.innerHTML = renderDateTimeCell(record.login_time);
    }

    if (logoutCell) {
        logoutCell.innerHTML = renderDateTimeCell(record.logout_time);
    }

    if (durationCell) {
        durationCell.textContent = record.duration || "-";
    }

    if (scorePill && record.similarity_score !== undefined) {
        scorePill.textContent = record.similarity_score || "-";
    }

    if (statusCell) {
        const status = record.status || "CHECKED OUT";

        let badgeClass = "badge-success";

        if (status === "CHECKED OUT") {
            badgeClass = "badge-checkedout";
        } else if (
            status === "UNAUTHORIZED" ||
            record.user_id === "UNKNOWN"
        ) {
            badgeClass = "badge-danger";
        }

        statusCell.innerHTML = `
            <span class="badge ${badgeClass}">
                ${escapeHtml(status)}
            </span>
        `;
    }
}

// --------------------------------------------------
// DASHBOARD STATISTICS
// --------------------------------------------------

function updateStats(records) {
    const totalEl = document.getElementById("statTotal");
    const inOfficeEl = document.getElementById("statInOffice");
    const checkedOutEl = document.getElementById("statCheckedOut");
    const unauthorizedEl = document.getElementById("statUnauthorized");

    if (totalEl) {
        totalEl.textContent = records.length;
    }

    let inOffice = 0;
    let checkedOut = 0;
    let unauthorized = 0;

    records.forEach(record => {
        if (record.status === "IN OFFICE") {
            inOffice++;
        } else if (record.status === "CHECKED OUT") {
            checkedOut++;
        } else if (
            record.status === "UNAUTHORIZED" ||
            record.user_id === "UNKNOWN"
        ) {
            unauthorized++;
        }
    });

    if (inOfficeEl) {
        inOfficeEl.textContent = inOffice;
    }

    if (checkedOutEl) {
        checkedOutEl.textContent = checkedOut;
    }

    if (unauthorizedEl) {
        unauthorizedEl.textContent = unauthorized;
    }
}

// --------------------------------------------------
// EMPLOYEE PHOTO COMPARISON MODAL
// --------------------------------------------------

async function openEmployeeDetailModal(empId) {
    if (!empId || empId === "UNKNOWN") {
        alert("This record belongs to an unregistered Unknown Visitor.");
        return;
    }

    try {
        const safeEmpId = encodeURIComponent(empId);

        const res = await fetch(
            `${BACKEND_BASE}/api/employees/${safeEmpId}/photos`
        );

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
            throw new Error(
                data.detail ||
                data.message ||
                `Could not load employee details (HTTP ${res.status}).`
            );
        }

        const modal = document.getElementById("photoComparisonModal");
        const title = document.getElementById("modalPhotoEmpId");
        const registeredImg = document.getElementById("imgRegisteredPhoto");
        const liveImg = document.getElementById("imgLivePhoto");

        if (!modal || !title || !registeredImg || !liveImg) {
            throw new Error(
                "Photo comparison modal HTML elements are missing."
            );
        }

        title.textContent =
            `${data.name || "Employee"} (${data.emp_id || empId})`;

        registeredImg.onerror = () => {
            registeredImg.onerror = null;
            registeredImg.removeAttribute("src");
            registeredImg.alt = "Registered photo unavailable";
        };

        liveImg.onerror = () => {
            liveImg.onerror = null;
            liveImg.removeAttribute("src");
            liveImg.alt = "Live photo unavailable";
        };

        registeredImg.alt = "Registered Photo";

        if (data.registered_photo) {
            registeredImg.src = getPhotoUrl(data.registered_photo);
        } else {
            registeredImg.removeAttribute("src");
            registeredImg.alt = "No registered photo available";
        }

        if (data.latest_live_photo) {
            liveImg.alt = "Live Photo (Latest Punch)";
            liveImg.src = getPhotoUrl(data.latest_live_photo);
        } else {
            liveImg.removeAttribute("src");
            liveImg.alt = "No live punch photo available";
        }

        modal.style.display = "flex";
    } catch (error) {
        console.error("[EMPLOYEE PHOTOS]", error);

        alert(
            `Failed to load photo comparison: ${
                error.message || error
            }`
        );
    }
}

function closePhotoComparisonModal() {
    const modal = document.getElementById("photoComparisonModal");

    if (modal) {
        modal.style.display = "none";
    }
}

function filterRecords() {
    renderFullTable(globalRecords);
}

// --------------------------------------------------
// PHOTO LIGHTBOX & RECORD DETAIL MODALS
// --------------------------------------------------

function openPhotoLightbox(photoUrl, userId, name, loginTime) {
    const modal = document.getElementById("photoLightboxModal");
    const img = document.getElementById("lightboxImg");
    const title = document.getElementById("lightboxTitle");
    const sub = document.getElementById("lightboxSubtitle");

    if (!modal || !img) return;

    img.src = photoUrl || DUMMY_AVATAR;
    if (title) title.innerText = name ? `${name} (${userId})` : userId;
    if (sub) sub.innerText = loginTime ? `Recorded at: ${loginTime} IST` : "Live Face Punch";

    modal.style.display = "flex";
}

function closePhotoLightbox() {
    const modal = document.getElementById("photoLightboxModal");
    if (modal) modal.style.display = "none";
}

function viewRecordDetail(recordId) {
    const record = globalRecords.find(r => String(r.id) === String(recordId));
    if (!record) return;

    const modal = document.getElementById("recordDetailModal");
    const body = document.getElementById("recordDetailContent") || document.getElementById("recordDetailBody");
    if (!modal || !body) return;

    const photo = record.photo_url ? getPhotoUrl(record.photo_url) : DUMMY_AVATAR;

    body.innerHTML = `
        <div style="display:flex;gap:18px;align-items:center;margin-bottom:16px;background:rgba(255,255,255,0.03);padding:14px;border-radius:10px;">
            <img src="${photo}" style="width:72px;height:72px;border-radius:10px;object-fit:cover;border:2px solid #3b82f6;" alt="Face">
            <div>
                <h3 style="color:#f8fafc;font-size:16px;margin-bottom:4px;">${escapeHtml(record.name || "-")}</h3>
                <p style="color:#60a5fa;font-size:13px;font-weight:600;margin:0;">User ID: ${escapeHtml(record.user_id || "-")}</p>
                <p style="color:#94a3b8;font-size:12px;margin:2px 0 0 0;">Log ID: #${escapeHtml(record.id)}</p>
            </div>
        </div>
        <table style="width:100%;font-size:13px;border-collapse:collapse;">
            <tr><td style="padding:6px 0;color:#94a3b8;">Status:</td><td style="padding:6px 0;font-weight:700;color:#f8fafc;">${escapeHtml(record.status || "-")}</td></tr>
            <tr><td style="padding:6px 0;color:#94a3b8;">Login Time:</td><td style="padding:6px 0;color:#34d399;font-weight:600;">${escapeHtml(record.login_time || "-")}</td></tr>
            <tr><td style="padding:6px 0;color:#94a3b8;">Logout Time:</td><td style="padding:6px 0;color:#a78bfa;font-weight:600;">${escapeHtml(record.logout_time || "-")}</td></tr>
            <tr><td style="padding:6px 0;color:#94a3b8;">Working Duration:</td><td style="padding:6px 0;color:#f8fafc;font-weight:600;">${escapeHtml(record.duration || "-")}</td></tr>
            <tr><td style="padding:6px 0;color:#94a3b8;">Camera Gate:</td><td style="padding:6px 0;color:#f8fafc;">${escapeHtml(record.camera_id || "-")}</td></tr>
            <tr><td style="padding:6px 0;color:#94a3b8;">Face Match Score:</td><td style="padding:6px 0;color:#fbbf24;font-weight:700;">${escapeHtml(record.similarity_score || "-")}</td></tr>
        </table>
    `;

    modal.style.display = "flex";
}

function closeRecordDetailModal() {
    const modal = document.getElementById("recordDetailModal");
    if (modal) modal.style.display = "none";
}

// --------------------------------------------------
// REGISTRATION AND EMPLOYEE MODALS
// --------------------------------------------------

// --------------------------------------------------
// ENTERPRISE CAMERA REGISTRATION STUDIO
// --------------------------------------------------

function resetRegistrationStudioState() {
    queuedShots.forEach(shot => {
        if (shot.previewUrl) {
            URL.revokeObjectURL(shot.previewUrl);
        }
    });
    queuedShots = [];
    selectedAngleLabel = "Front Look";

    const chips = document.querySelectorAll("#shotGuideChips .shot-chip");
    chips.forEach((chip, idx) => {
        chip.classList.remove("done", "active");
        if (idx === 0) chip.classList.add("active");
    });

    setRegQualityBanner("", "");
    renderCapturedShotsTray();

    const rtspPreview = document.getElementById("rtspPreviewImg");
    if (rtspPreview) {
        rtspPreview.style.display = "none";
        rtspPreview.removeAttribute("src");
    }
}

function setRegQualityBanner(kind, message) {
    const banner = document.getElementById("regQualityBanner");
    if (!banner) return;
    banner.className = "quality-banner";
    if (!kind || !message) {
        banner.textContent = "";
        return;
    }
    banner.classList.add(kind);
    banner.textContent = message;
}

function selectShotAngle(angle, btnElement) {
    selectedAngleLabel = angle || "Front Look";
    document.querySelectorAll("#shotGuideChips .shot-chip").forEach(chip => {
        chip.classList.remove("active");
    });
    if (btnElement) {
        btnElement.classList.add("active");
    }
}

function advanceShotAngleGuide() {
    const chips = Array.from(document.querySelectorAll("#shotGuideChips .shot-chip"));
    chips.forEach(chip => {
        const angle = chip.getAttribute("data-angle");
        if (queuedShots.some(s => s.angleLabel === angle)) {
            chip.classList.add("done");
        }
    });
    const nextChip = chips.find(chip => {
        const angle = chip.getAttribute("data-angle");
        return !queuedShots.some(s => s.angleLabel === angle);
    });
    if (nextChip) {
        selectShotAngle(nextChip.getAttribute("data-angle"), nextChip);
    }
}

function renderCapturedShotsTray() {
    const tray = document.getElementById("capturedShotsTray");
    const countHint = document.getElementById("shotCountHint");
    if (countHint) {
        countHint.textContent = `${queuedShots.length} / ${MAX_REGISTRATION_SHOTS} shots ready`;
    }
    if (!tray) return;
    if (queuedShots.length === 0) {
        tray.innerHTML = `<div style="grid-column:1/-1;font-size:12px;color:var(--text-muted);padding:10px;background:#0b0f19;border:1px dashed #334155;border-radius:8px;text-align:center;">No verified face shots queued yet. Capture from Webcam, Office Gate Camera, or upload photos.</div>`;
        return;
    }
    tray.innerHTML = queuedShots.map((shot, idx) => `
        <div class="shot-thumb-card">
            <button type="button" class="shot-remove-btn" onclick="removeQueuedShot(${idx})" title="Remove shot">&times;</button>
            <img src="${shot.previewUrl}" alt="${escapeHtml(shot.angleLabel)}">
            <div class="shot-thumb-label">${escapeHtml(shot.angleLabel)}</div>
            <div class="shot-thumb-meta">Sharp: ${escapeHtml(String(shot.sharpness || "-"))}</div>
        </div>
    `).join("");
}

function removeQueuedShot(index) {
    if (index < 0 || index >= queuedShots.length) return;
    const removed = queuedShots.splice(index, 1)[0];
    if (removed && removed.previewUrl) {
        URL.revokeObjectURL(removed.previewUrl);
    }
    document.querySelectorAll("#shotGuideChips .shot-chip").forEach(chip => {
        const angle = chip.getAttribute("data-angle");
        if (!queuedShots.some(s => s.angleLabel === angle)) {
            chip.classList.remove("done");
        }
    });
    renderCapturedShotsTray();
}

async function loadRegistrationCameras() {
    const gateSelect = document.getElementById("rtspGateSelect");
    const tabRtsp = document.getElementById("tabRtsp");
    try {
        const res = await fetch(`${BACKEND_BASE}/api/registration/cameras`);
        if (!res.ok) return;
        const data = await res.json();
        const rtspCams = (data.cameras || []).filter(c => c.type === "rtsp");
        if (gateSelect && rtspCams.length > 0) {
            gateSelect.innerHTML = rtspCams.map(cam => `
                <option value="${escapeHtml(cam.id)}" ${cam.available ? "" : "disabled"}>
                    ${escapeHtml(cam.label)}${cam.available ? "" : " (Not configured)"}
                </option>
            `).join("");
        }
        if (tabRtsp) {
            const anyRtsp = rtspCams.some(c => c.available);
            tabRtsp.title = anyRtsp ? "Capture directly from office RTSP camera" : "Office RTSP URLs not configured";
        }
    } catch (err) {
        console.warn("[REGISTRATION CAMERAS]", err);
    }
}

async function populateWebcamDevices() {
    const select = document.getElementById("webcamDeviceSelect");
    if (!select || !navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
        return;
    }
    try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videos = devices.filter(d => d.kind === "videoinput");
        const prev = select.value;
        if (videos.length === 0) {
            select.innerHTML = `<option value="">Default Webcam</option>`;
            return;
        }
        select.innerHTML = videos.map((dev, i) => `
            <option value="${escapeHtml(dev.deviceId)}">${escapeHtml(dev.label || `Camera ${i + 1}`)}</option>
        `).join("");
        if (prev && videos.some(v => v.deviceId === prev)) {
            select.value = prev;
        }
    } catch (err) {
        console.warn("[WEBCAM LIST]", err);
    }
}

async function validateFaceBlob(blob) {
    const fd = new FormData();
    fd.append("file", blob, "validate.jpg");
    const res = await fetch(`${BACKEND_BASE}/api/employees/validate-face`, {
        method: "POST",
        body: fd,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(data.reason || data.detail || `Validation error (${res.status})`);
    }
    return data;
}

function addVerifiedShotToTray(blob, previewUrl, angleLabel, quality) {
    if (queuedShots.length >= MAX_REGISTRATION_SHOTS) {
        alert(`Maximum ${MAX_REGISTRATION_SHOTS} shots allowed. Remove an existing shot first.`);
        URL.revokeObjectURL(previewUrl);
        return false;
    }
    queuedShots.push({
        blob,
        previewUrl,
        angleLabel: angleLabel || `Shot ${queuedShots.length + 1}`,
        sharpness: quality && quality.sharpness ? quality.sharpness : "-",
    });
    advanceShotAngleGuide();
    renderCapturedShotsTray();
    return true;
}

function openRegisterModal() {
    registrationMode = "create";
    const modal = document.getElementById("registerModal");
    const title = document.getElementById("registerModalTitle");
    const empIdInput = document.getElementById("regEmpId");
    const nameInput = document.getElementById("regName");
    const submitBtn = document.getElementById("btnRegisterSubmit");
    const registerForm = document.getElementById("registerForm");

    if (registerForm) registerForm.reset();
    if (title) title.textContent = "Register New Employee";
    if (empIdInput) {
        empIdInput.readOnly = false;
        empIdInput.value = "";
    }
    if (nameInput) {
        nameInput.readOnly = false;
        nameInput.value = "";
    }
    if (submitBtn) submitBtn.textContent = "Submit & Register Employee";

    resetRegistrationStudioState();
    loadRegistrationCameras();

    if (modal) {
        modal.style.display = "flex";
    }

    switchPhotoTab("file");
}

function openAddAnglesModal(empId, empName) {
    registrationMode = "add_angles";
    closeModal("employeeModal");
    const modal = document.getElementById("registerModal");
    const title = document.getElementById("registerModalTitle");
    const empIdInput = document.getElementById("regEmpId");
    const nameInput = document.getElementById("regName");
    const submitBtn = document.getElementById("btnRegisterSubmit");

    resetRegistrationStudioState();
    loadRegistrationCameras();

    if (title) title.textContent = `Add Camera Angles — ${empName} (${empId})`;
    if (empIdInput) {
        empIdInput.value = empId;
        empIdInput.readOnly = true;
    }
    if (nameInput) {
        nameInput.value = empName;
        nameInput.readOnly = true;
    }
    if (submitBtn) submitBtn.textContent = "Save Additional Face Angles";

    if (modal) {
        modal.style.display = "flex";
    }

    switchPhotoTab("camera");
}

function closeRegisterModal() {
    const modal = document.getElementById("registerModal");

    if (modal) {
        modal.style.display = "none";
    }

    stopWebcamStream();

    if (activePreviewUrl) {
        URL.revokeObjectURL(activePreviewUrl);
        activePreviewUrl = null;
    }

    capturedBlob = null;
    resetRegistrationStudioState();
}

function openEmployeeListModal() {
    const modal = document.getElementById("employeeModal");

    if (modal) {
        modal.style.display = "flex";
        loadEmployeeList();
    }
}

function closeModal(id) {
    const modal = document.getElementById(id);

    if (modal) {
        modal.style.display = "none";
    }
}

window.onclick = function (event) {
    if (!event.target || !event.target.classList.contains("modal")) {
        return;
    }

    if (event.target.id === "registerModal") {
        closeRegisterModal();
    } else if (event.target.id === "employeeModal") {
        closeModal("employeeModal");
    } else if (event.target.id === "photoComparisonModal") {
        closePhotoComparisonModal();
    }
};

// --------------------------------------------------
// PHOTO SOURCE TABS
// --------------------------------------------------

function switchPhotoTab(method) {
    currentPhotoMethod = method;

    const tabFile = document.getElementById("tabFile");
    const tabCamera = document.getElementById("tabCamera");
    const tabRtsp = document.getElementById("tabRtsp");
    const fileBox = document.getElementById("fileUploadBox");
    const cameraBox = document.getElementById("liveCameraBox");
    const rtspBox = document.getElementById("officeRtspBox");

    if (!tabFile || !tabCamera || !tabRtsp || !fileBox || !cameraBox || !rtspBox) {
        console.error("[REGISTRATION] Photo tab HTML elements are missing.");
        return;
    }

    tabFile.classList.remove("active");
    tabCamera.classList.remove("active");
    tabRtsp.classList.remove("active");
    fileBox.style.display = "none";
    cameraBox.style.display = "none";
    rtspBox.style.display = "none";

    if (method === "file") {
        tabFile.classList.add("active");
        fileBox.style.display = "block";
        stopWebcamStream();
    } else if (method === "rtsp") {
        tabRtsp.classList.add("active");
        rtspBox.style.display = "flex";
        stopWebcamStream();
        selectShotAngle("Office Gate View", document.querySelector('#shotGuideChips [data-angle="Office Gate View"]'));
    } else {
        tabCamera.classList.add("active");
        cameraBox.style.display = "flex";
        startWebcamStream();
    }
}

// --------------------------------------------------
// REGISTRATION WEBCAM & OFFICE RTSP SNAPSHOT
// --------------------------------------------------

async function startWebcamStream() {
    capturedBlob = null;

    const video = document.getElementById("webcamVideo");
    const preview = document.getElementById("cameraPreview");
    const btnCapture = document.getElementById("btnCapture");
    const btnRetake = document.getElementById("btnRetake");
    const deviceSelect = document.getElementById("webcamDeviceSelect");

    if (!video || !preview || !btnCapture || !btnRetake) {
        console.error("[CAMERA] Webcam HTML elements are missing.");
        return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        alert("Your browser does not support webcam access.");
        switchPhotoTab("file");
        return;
    }

    video.style.display = "block";
    preview.style.display = "none";
    btnCapture.style.display = "inline-flex";
    btnRetake.style.display = "none";

    try {
        stopWebcamStream();

        const chosenDeviceId = deviceSelect && deviceSelect.value ? deviceSelect.value : "";
        const videoConstraint = chosenDeviceId
            ? { deviceId: { exact: chosenDeviceId }, width: 640, height: 480 }
            : { width: 640, height: 480, facingMode: "user" };

        liveCameraStream = await navigator.mediaDevices.getUserMedia({
            video: videoConstraint,
            audio: false
        });

        video.srcObject = liveCameraStream;
        await video.play();
        await populateWebcamDevices();
    } catch (error) {
        setRegQualityBanner("invalid", "Webcam unavailable: " + error.message);
        switchPhotoTab("file");
    }
}

function stopWebcamStream() {
    if (liveCameraStream) {
        liveCameraStream.getTracks().forEach(track => track.stop());
        liveCameraStream = null;
    }

    const video = document.getElementById("webcamVideo");

    if (video) {
        video.srcObject = null;
    }
}

function captureLiveSnapshot() {
    const video = document.getElementById("webcamVideo");
    const btnCapture = document.getElementById("btnCapture");

    if (!video) {
        alert("Webcam controls are missing from the page.");
        return;
    }

    if (!video.videoWidth || !video.videoHeight) {
        alert("Camera is not ready yet. Please wait and try again.");
        return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const context = canvas.getContext("2d");
    if (!context) {
        alert("Could not prepare the image canvas.");
        return;
    }

    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(async (blob) => {
        if (!blob) {
            alert("Could not capture the photo. Please try again.");
            return;
        }

        if (btnCapture) btnCapture.disabled = true;
        setRegQualityBanner("pending", "Checking face alignment and sharpness...");

        try {
            const quality = await validateFaceBlob(blob);
            if (!quality.valid) {
                setRegQualityBanner("invalid", `Rejected: ${quality.reason}`);
                return;
            }
            const url = URL.createObjectURL(blob);
            const added = addVerifiedShotToTray(blob, url, selectedAngleLabel, quality);
            if (added) {
                setRegQualityBanner("valid", `Added "${selectedAngleLabel}" — ${quality.reason}`);
            }
        } catch (err) {
            setRegQualityBanner("invalid", `Validation failed: ${err.message || err}`);
        } finally {
            if (btnCapture) btnCapture.disabled = false;
        }
    }, "image/jpeg", 0.95);
}

function retakeLiveSnapshot() {
    capturedBlob = null;

    if (activePreviewUrl) {
        URL.revokeObjectURL(activePreviewUrl);
        activePreviewUrl = null;
    }

    const video = document.getElementById("webcamVideo");
    const preview = document.getElementById("cameraPreview");
    const btnCapture = document.getElementById("btnCapture");
    const btnRetake = document.getElementById("btnRetake");

    if (!video || !preview || !btnCapture || !btnRetake) {
        return;
    }

    video.style.display = "block";
    preview.style.display = "none";

    btnCapture.style.display = "inline-flex";
    btnRetake.style.display = "none";
}

async function captureRtspGateSnapshot() {
    const gateSelect = document.getElementById("rtspGateSelect");
    const fetchBtn = document.getElementById("btnFetchRtsp");
    const previewImg = document.getElementById("rtspPreviewImg");
    const gate = gateSelect ? gateSelect.value : "office_login";

    if (fetchBtn) fetchBtn.disabled = true;
    setRegQualityBanner("pending", `Fetching live frame from ${gate}...`);

    try {
        const res = await fetch(`${BACKEND_BASE}/api/registration/rtsp-snapshot/${encodeURIComponent(gate)}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            throw new Error(data.detail || data.message || `HTTP ${res.status}`);
        }

        const byteChars = atob(data.image_base64);
        const byteNums = new Uint8Array(byteChars.length);
        for (let i = 0; i < byteChars.length; i++) {
            byteNums[i] = byteChars.charCodeAt(i);
        }
        const blob = new Blob([byteNums], { type: data.content_type || "image/jpeg" });
        const url = URL.createObjectURL(blob);

        if (previewImg) {
            previewImg.src = url;
            previewImg.style.display = "block";
        }

        const quality = data.quality || {};
        if (!quality.valid) {
            setRegQualityBanner("invalid", `Gate frame captured, but face failed quality check: ${quality.reason || "Unclear face"}`);
            return;
        }

        const trayUrl = URL.createObjectURL(blob);
        const angleName = gate === "office_logout" ? "Office Logout Gate" : "Office Login Gate";
        const added = addVerifiedShotToTray(blob, trayUrl, angleName, quality);
        if (added) {
            setRegQualityBanner("valid", `Captured from ${angleName} — ${quality.reason}`);
        }
    } catch (err) {
        setRegQualityBanner("invalid", `RTSP capture failed: ${err.message || err}`);
    } finally {
        if (fetchBtn) fetchBtn.disabled = false;
    }
}

async function handleFileInputChange(event) {
    const files = event.target && event.target.files ? Array.from(event.target.files) : [];
    if (files.length === 0) return;

    setRegQualityBanner("pending", `Inspecting ${files.length} selected photo(s)...`);
    let addedCount = 0;
    let lastError = "";

    for (const file of files) {
        if (queuedShots.length >= MAX_REGISTRATION_SHOTS) break;
        try {
            const quality = await validateFaceBlob(file);
            if (!quality.valid) {
                lastError = `${file.name}: ${quality.reason}`;
                continue;
            }
            const url = URL.createObjectURL(file);
            const added = addVerifiedShotToTray(file, url, selectedAngleLabel, quality);
            if (added) addedCount++;
        } catch (err) {
            lastError = `${file.name}: ${err.message || err}`;
        }
    }

    if (addedCount > 0 && !lastError) {
        setRegQualityBanner("valid", `Verified and added ${addedCount} photo(s) to queue.`);
    } else if (addedCount > 0 && lastError) {
        setRegQualityBanner("pending", `Added ${addedCount} photo(s). Skipped: ${lastError}`);
    } else if (lastError) {
        setRegQualityBanner("invalid", lastError);
    }
}

// --------------------------------------------------
// EMPLOYEE REGISTRATION
// --------------------------------------------------

async function handleRegisterSubmit(event) {
    event.preventDefault();

    const empIdElement = document.getElementById("regEmpId");
    const nameElement = document.getElementById("regName");
    const submitBtn = document.getElementById("btnRegisterSubmit");

    if (!empIdElement || !nameElement || !submitBtn) {
        alert("Registration form elements are missing.");
        return;
    }

    const empId = empIdElement.value.trim();
    const name = nameElement.value.trim();

    if (!empId || !name) {
        alert("Please enter both Employee ID and Name.");
        return;
    }

    if (queuedShots.length === 0) {
        alert("Please capture or upload at least 1 clear verified face shot before submitting.");
        return;
    }

    const formData = new FormData();
    if (registrationMode === "create") {
        formData.append("emp_id", empId);
        formData.append("name", name);
    }

    queuedShots.forEach((shot, index) => {
        const blob = shot.blob;
        const filename =
            blob instanceof File && blob.name
                ? blob.name
                : `${empId}_angle_${index + 1}.jpg`;
        formData.append("files", blob, filename);
    });

    const originalLabel = submitBtn.textContent;
    submitBtn.textContent = registrationMode === "add_angles" ? "Saving Angles..." : "Registering Face...";
    submitBtn.disabled = true;

    const endpoint =
        registrationMode === "add_angles"
            ? `${BACKEND_BASE}/api/employees/${encodeURIComponent(empId)}/add-photos`
            : `${BACKEND_BASE}/api/employees/register`;

    try {
        const res = await fetch(endpoint, {
            method: "POST",
            body: formData
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
            throw new Error(
                data.detail ||
                data.message ||
                `Registration failed (HTTP ${res.status}).`
            );
        }

        alert(data.message || "Saved successfully.");

        closeRegisterModal();

        const registerForm = document.getElementById("registerForm");
        if (registerForm) {
            registerForm.reset();
        }

        await fetchInitialLogs();
    } catch (error) {
        setRegQualityBanner("invalid", error.message || String(error));
        alert(`Failed: ${error.message || error}`);
        console.error("[REGISTRATION]", error);
    } finally {
        submitBtn.textContent = originalLabel;
        submitBtn.disabled = false;
    }
}

// --------------------------------------------------
// CLEAR DASHBOARD AND RESTORE BACKUP
// --------------------------------------------------

async function clearDashboard() {
    const confirmed = confirm(
        "Are you sure? A complete backup will be saved before attendance records are cleared."
    );

    if (!confirmed) {
        return;
    }

    try {
        const res = await fetch(
            `${BACKEND_BASE}/api/attendance/clear-dashboard`,
            {
                method: "POST"
            }
        );

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
            throw new Error(
                data.detail ||
                data.message ||
                `HTTP ${res.status}`
            );
        }

        globalRecords = [];

        renderFullTable(globalRecords);
        updateStats(globalRecords);

        alert(data.message || "Dashboard cleared successfully.");
    } catch (error) {
        alert(`Failed to clear dashboard: ${error.message || error}`);
    }
}

async function restoreBackup() {
    if (!confirm("Restore the latest attendance backup?")) {
        return;
    }

    try {
        const res = await fetch(
            `${BACKEND_BASE}/api/attendance/restore-latest-backup`,
            {
                method: "POST"
            }
        );

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
            throw new Error(
                data.detail ||
                data.message ||
                `HTTP ${res.status}`
            );
        }

        await fetchInitialLogs();

        alert(data.message || "Latest backup restored successfully.");
    } catch (error) {
        alert(`Failed to restore backup: ${error.message || error}`);
    }
}

// --------------------------------------------------
// EMPLOYEE LIST
// --------------------------------------------------

async function loadEmployeeList() {
    const container = document.getElementById("employeeListContainer");

    if (!container) {
        console.error("[EMPLOYEES] Employee list container is missing.");
        return;
    }

    container.innerHTML = `
        <p style="color:var(--text-muted);">Loading employees...</p>
    `;

    try {
        const res = await fetch(`${BACKEND_BASE}/api/employees/list`);

        const employees = await res.json().catch(() => []);

        if (!res.ok) {
            throw new Error(`Employee list failed (HTTP ${res.status}).`);
        }

        if (!Array.isArray(employees) || employees.length === 0) {
            container.innerHTML = `
                <p style="color:var(--text-muted);padding:10px 0;">
                    No registered employees found.
                </p>
            `;
            return;
        }

        container.innerHTML = employees.map(emp => {
            const empId = String(emp.emp_id || "");
            const safeEmpId = escapeHtml(empId);
            const safeName = escapeHtml(emp.name || "");

            const uploadedPhoto = emp.photo_url
                ? getPhotoUrl(emp.photo_url)
                : DUMMY_AVATAR;

            return `
                <div
                    class="emp-item"
                    style="padding:10px 0;border-bottom:1px solid var(--border-color);display:flex;align-items:center;justify-content:space-between;"
                >
                    <div
                        class="emp-info"
                        style="display:flex;align-items:center;gap:12px;cursor:pointer;"
                        onclick="openEmployeeDetailModal('${safeEmpId}')"
                    >
                        <img
                            src="${uploadedPhoto}"
                            class="avatar-img"
                            title="Click to view registered and live photos"
                            onerror="this.onerror=null;this.src='${DUMMY_AVATAR}'"
                            alt="Employee photo"
                        >

                        <div>
                            <div style="font-weight:600;color:#f8fafc;">
                                ${safeName}
                            </div>

                            <div style="font-size:12px;color:var(--accent-blue);">
                                ${safeEmpId}
                                <span style="font-size:10px;color:#34d399;margin-left:6px;">
                                    (${escapeHtml(String(emp.vector_count || 0))} face angle${emp.vector_count === 1 ? "" : "s"})
                                </span>
                            </div>
                        </div>
                    </div>

                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                        <button
                            type="button"
                            onclick="openAddAnglesModal('${safeEmpId}', '${safeName}')"
                            style="background-color:rgba(16,185,129,0.16);border:1px solid rgba(16,185,129,0.35);color:#34d399;padding:6px 10px;font-size:11px;"
                        >
                            + Add Angles
                        </button>

                        <button
                            type="button"
                            onclick="openEmployeeDetailModal('${safeEmpId}')"
                            style="background-color:#1e293b;border:1px solid rgba(148,163,184,0.22);color:#93c5fd;padding:6px 10px;font-size:11px;"
                        >
                            View Photos
                        </button>

                        <button
                            type="button"
                            onclick="deleteEmployee('${safeEmpId}')"
                            style="background-color:rgba(239,68,68,0.15);border:1px solid rgba(239,68,68,0.35);color:#fca5a5;padding:6px 10px;font-size:11px;"
                        >
                            Delete
                        </button>
                    </div>
                </div>
            `;
        }).join("");
    } catch (error) {
        console.error("[EMPLOYEES]", error);

        container.innerHTML = `
            <p style="color:#f87171;">
                Failed to load employees: ${escapeHtml(error.message || error)}
            </p>
        `;
    }
}

// --------------------------------------------------
// DELETE EMPLOYEE
// --------------------------------------------------

async function deleteEmployee(empId) {
    if (!confirm(`Permanently delete employee ${empId}?`)) {
        return;
    }

    try {
        const res = await fetch(
            `${BACKEND_BASE}/api/employees/${encodeURIComponent(empId)}`,
            {
                method: "DELETE"
            }
        );

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
            throw new Error(
                data.detail ||
                data.message ||
                `HTTP ${res.status}`
            );
        }

        alert(data.message || "Employee deleted.");

        await loadEmployeeList();
        await fetchInitialLogs();
    } catch (error) {
        alert(`Failed to delete employee: ${error.message || error}`);
    }
}

// --------------------------------------------------
// SHARED HELPERS
// --------------------------------------------------

function getPhotoUrl(value) {
    if (!value) {
        return DUMMY_AVATAR;
    }

    const path = String(value).trim();

    if (/^https?:\/\//i.test(path) || path.startsWith("data:")) {
        return path;
    }

    return `${BACKEND_BASE}${path.startsWith("/") ? "" : "/"}${path}`;
}

function escapeHtml(value) {
    if (value === null || value === undefined) {
        return "";
    }

    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function formatIstParts(rawTimestamp) {
    const raw = String(rawTimestamp || "").trim();
    if (!raw || raw === "-") {
        return { dateText: "", timeText: "-", fullText: "-", raw: "-" };
    }
    const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
    if (!m) {
        return { dateText: "", timeText: raw, fullText: raw, raw };
    }
    const year = Number(m[1]);
    const month = Number(m[2]) - 1;
    const day = Number(m[3]);
    const hour24 = Number(m[4]);
    const minute = m[5];
    const second = m[6];
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const dateText = `${String(day).padStart(2, "0")} ${months[month] || ""} ${year}`;
    const ampm = hour24 >= 12 ? "PM" : "AM";
    const hour12 = String(hour24 % 12 || 12).padStart(2, "0");
    const timeText = `${hour12}:${minute}:${second} ${ampm}`;
    return {
        dateText,
        timeText,
        fullText: `${dateText}, ${timeText} IST`,
        raw,
    };
}

function renderDateTimeCell(rawTimestamp) {
    const parts = formatIstParts(rawTimestamp);
    if (!parts.dateText) {
        return escapeHtml(parts.timeText);
    }
    return `
        <span class="dt-stack" title="${escapeHtml(parts.raw)} IST">
            <span class="dt-time">${escapeHtml(parts.timeText)}</span>
            <span class="dt-date">${escapeHtml(parts.dateText)}</span>
        </span>
    `;
}

function pulseAttendanceRow(recordId) {
    const row = document.getElementById(`row-${recordId}`);
    if (!row) return;
    row.classList.remove("row-live-pulse");
    void row.offsetWidth;
    row.classList.add("row-live-pulse");
}

function updateEngineBadge(vectorStore, searchEngine) {
    const badge = document.getElementById("engineBadge");
    const mini = document.getElementById("detectionEngineHint");
    const threshStr = Number(activeRecognitionThreshold || 0.90).toFixed(2);

    const engine =
        searchEngine ||
        (vectorStore && (vectorStore.last_search_engine || vectorStore.active_search_engine)) ||
        "typesense";
    const isError = engine === "typesense_error" || (vectorStore && vectorStore.ready === false && vectorStore.last_error);

    if (badge) {
        badge.classList.toggle("fallback", Boolean(isError));
        badge.textContent = isError ? `Typesense Offline · ${threshStr}` : `Typesense · ${threshStr}`;
    }
    if (mini) {
        mini.textContent = isError ? `Typesense Error · ${threshStr}` : `Typesense · Threshold ${threshStr}`;
        mini.style.color = isError ? "#fbbf24" : "#34d399";
    }
}

function updateLiveCameras(cameras, serverTimeIst) {
    activeStreamCameras = (Array.isArray(cameras) ? cameras : [])
        .filter(cam => cam && cam.camera_id && cam.active !== false)
        .map(cam => ({ ...cam, seenAtClientMs: Date.now() }));
    renderLiveCameras(serverTimeIst);
}

function renderLiveCameras(serverTimeIst) {
    const grid = document.getElementById("liveCameraGrid");
    const dot = document.getElementById("streamLiveDot");
    const sub = document.getElementById("streamModeSub");
    if (!grid) return;

    const nowMs = Date.now();
    const liveList = activeStreamCameras.filter(
        cam => nowMs - (cam.seenAtClientMs || 0) <= 10000
    );

    if (dot) {
        dot.classList.toggle("active", liveList.length > 0);
    }

    if (liveList.length === 0) {
        if (sub) {
            sub.textContent = "Waiting for camera stream — runs live updates with IST Date & Time";
        }
        if (!grid.querySelector(".camera-standby-card")) {
            grid.innerHTML = `
                <div class="camera-standby-card">
                    <span>Camera stream standby — start <code>stream.py</code> to view live gate screening here.</span>
                </div>
            `;
        }
        return;
    }

    const modeLabel = liveList[0].mode_info || "live";
    if (sub) {
        sub.textContent = `${liveList.length} camera(s) streaming • Mode: ${modeLabel}`;
    }

    const existingIds = Array.from(grid.querySelectorAll("[data-cam-card]"))
        .map(el => el.getAttribute("data-cam-card"))
        .join(",");
    const targetIds = liveList.map(c => c.camera_id).join(",");

    if (existingIds !== targetIds) {
        grid.innerHTML = liveList.map(cam => {
            const cid = escapeHtml(cam.camera_id);
            const parts = formatIstParts(cam.updated_at_ist || serverTimeIst);
            const badgeColor = cam.camera_type === "LOGOUT" ? "badge-checkedout" : "badge-success";
            return `
                <div class="camera-feed-card live" data-cam-card="${cid}">
                    <div class="camera-feed-head">
                        <span>${cid}</span>
                        <span class="badge ${badgeColor}">${escapeHtml(cam.camera_type || "LIVE")}</span>
                    </div>
                    <img
                        data-cam-img="${cid}"
                        class="camera-feed-img"
                        src="${BACKEND_BASE}/api/stream/frame/${encodeURIComponent(cam.camera_id)}?t=${Date.now()}"
                        alt="${cid} live stream"
                    >
                    <div class="camera-feed-foot">
                        <span data-cam-time="${cid}">${escapeHtml(parts.fullText)}</span>
                        <span>LIVE</span>
                    </div>
                </div>
            `;
        }).join("");
        return;
    }

    liveList.forEach(cam => {
        const imgEl = grid.querySelector(`[data-cam-img="${CSS.escape(cam.camera_id)}"]`);
        const timeEl = grid.querySelector(`[data-cam-time="${CSS.escape(cam.camera_id)}"]`);
        if (imgEl) {
            imgEl.src = `${BACKEND_BASE}/api/stream/frame/${encodeURIComponent(cam.camera_id)}?t=${Date.now()}`;
        }
        if (timeEl) {
            const parts = formatIstParts(cam.updated_at_ist || serverTimeIst);
            timeEl.textContent = parts.fullText;
        }
    });
}

function formatDetectionActionLabel(action) {
    const map = {
        login_recorded: { text: "CHECKED IN", cls: "badge-success" },
        logout_recorded: { text: "CHECKED OUT", cls: "badge-checkedout" },
        unknown_detected: { text: "UNKNOWN VISITOR", cls: "badge-danger" },
        already_logged_in_suppressed: { text: "IN OFFICE (SEEN)", cls: "badge-success" },
        no_active_login_found: { text: "NO ACTIVE LOGIN", cls: "badge-danger" },
        cooldown_throttled: { text: "VERIFIED (COOLDOWN)", cls: "badge-success" },
        unknown_suppressed: { text: "UNKNOWN (SEEN)", cls: "badge-danger" },
    };
    return map[action] || { text: String(action || "DETECTED").toUpperCase(), cls: "badge-checkedout" };
}

function pushLiveDetection(det) {
    if (!det) return;
    liveDetections.unshift(det);
    liveDetections = liveDetections.slice(0, 8);
    renderLiveDetections();
}

function renderLiveDetections() {
    const listEl = document.getElementById("liveDetectionFeed");
    const lastEl = document.getElementById("streamLastEventTime");
    if (!listEl) return;

    if (!liveDetections.length) {
        if (lastEl) lastEl.textContent = "No live event yet";
        listEl.innerHTML = `<div class="detection-empty">Walk in front of an active camera to see real-time recognition + IST Date &amp; Time.</div>`;
        return;
    }

    const latestParts = formatIstParts(liveDetections[0].event_time_ist);
    if (lastEl) {
        lastEl.textContent = `Last Detection: ${latestParts.fullText}`;
    }

    listEl.innerHTML = liveDetections.map((det, idx) => {
        const photo = det.live_photo_url ? getPhotoUrl(det.live_photo_url) : DUMMY_AVATAR;
        const badge = formatDetectionActionLabel(det.action);
        const parts = formatIstParts(det.event_time_ist);
        const engineLabel = det.search_engine === "typesense_error" ? "Typesense Error" : "Typesense";
        const threshLabel = det.threshold !== undefined ? Number(det.threshold).toFixed(2) : Number(activeRecognitionThreshold).toFixed(2);
        return `
            <div class="detection-item ${idx === 0 ? "latest" : ""}">
                <img src="${photo}" class="detection-avatar" onerror="this.onerror=null;this.src='${DUMMY_AVATAR}'" alt="Detected face">
                <div class="detection-meta">
                    <div class="detection-name">${escapeHtml(det.name || "Unknown Visitor")} (${escapeHtml(det.user_id || "-")})</div>
                    <div class="detection-sub">${escapeHtml(det.camera_id || "-")} · Score: ${escapeHtml(det.similarity_score ?? "-")} / ${escapeHtml(threshLabel)} · ${escapeHtml(engineLabel)}</div>
                </div>
                <div class="detection-right">
                    <span class="badge ${badge.cls}">${escapeHtml(badge.text)}</span>
                    <div class="detection-time">${escapeHtml(parts.fullText)}</div>
                </div>
            </div>
        `;
    }).join("");
}

async function fetchStreamStatus() {
    try {
        const res = await fetch(`${BACKEND_BASE}/api/stream/status`);
        if (!res.ok) return;
        const data = await res.json();
        if (data.recognition_threshold !== undefined) {
            activeRecognitionThreshold = Number(data.recognition_threshold) || activeRecognitionThreshold;
        }
        updateEngineBadge(data.vector_store);
        updateLiveCameras(data.cameras || [], data.server_time_ist || "");
        if (Array.isArray(data.recent_detections) && data.recent_detections.length > 0 && liveDetections.length === 0) {
            liveDetections = data.recent_detections.slice(0, 8);
            renderLiveDetections();
        }
    } catch (_err) {
        // Silent background check
    }
}

function startIstClock() {
    const clockEl = document.getElementById("liveIstClock");
    if (!clockEl) return;

    const updateClock = () => {
        try {
            const now = new Date();
            const dateStr = now.toLocaleDateString("en-IN", {
                timeZone: "Asia/Kolkata",
                weekday: "short",
                day: "2-digit",
                month: "short",
                year: "numeric",
            });
            const timeStr = now.toLocaleTimeString("en-IN", {
                timeZone: "Asia/Kolkata",
                hour12: true,
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
            });
            clockEl.textContent = `${dateStr} · ${timeStr.toUpperCase()} IST`;
        } catch (_err) {
            clockEl.textContent = new Date().toLocaleString();
        }
    };

    updateClock();
    setInterval(updateClock, 1000);
}

// --------------------------------------------------
// APPLICATION INITIALIZATION
// --------------------------------------------------

document.addEventListener("DOMContentLoaded", () => {
    startIstClock();
    loadClientConfig();
    fetchInitialLogs();
    fetchStreamStatus();
    initWebSocket();
    if (streamStalenessTimer) clearInterval(streamStalenessTimer);
    streamStalenessTimer = setInterval(() => {
        if (activeStreamCameras.length > 0) {
            renderLiveCameras("");
        }
    }, 4000);
});
