"use client";

import React, { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  clearAttendanceDashboard,
  deleteEmployeeById,
  fetchEmployeeList,
  restoreLatestAttendanceBackup,
} from "@/lib/api";
import {
  buildAttendanceCsv,
  computeAttendanceStats,
  filterAttendanceRecords,
} from "@/lib/attendance-utils";
import { formatIstParts } from "@/lib/ist";
import { AttendanceFilter, AttendanceRecord, EmployeeItem } from "@/lib/types";
import { useAttendanceSocket } from "@/hooks/useAttendanceSocket";
import { useIstClock } from "@/hooks/useIstClock";
import { AttendanceTable } from "@/components/attendance/AttendanceTable";
import { AttendanceToolbar } from "@/components/attendance/AttendanceToolbar";
import { PhotoLightboxModal } from "@/components/attendance/PhotoLightboxModal";
import { RecordDetailModal } from "@/components/attendance/RecordDetailModal";
import { KpiGrid } from "@/components/dashboard/KpiGrid";
import { LiveCameraGrid } from "@/components/dashboard/LiveCameraGrid";
import { LiveDetectionFeed } from "@/components/dashboard/LiveDetectionFeed";
import { SecurityEventsPanel } from "@/components/dashboard/SecurityEventsPanel";
import { EmployeeDirectoryPanel } from "@/components/employees/EmployeeDirectoryPanel";
import { PhotoComparisonModal } from "@/components/employees/PhotoComparisonModal";
import { RegistrationStudioModal } from "@/components/employees/RegistrationStudioModal";
import {
  DashboardTab,
  TelemetryHeader,
} from "@/components/layout/TelemetryHeader";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ModalShell } from "@/components/ui/ModalShell";

export default function DashboardPage() {
  const istClock = useIstClock();
  const {
    records,
    setRecords,
    isLoadingLogs,
    liveDetections,
    streamCameras,
    cameraHeartbeatTick,
    vectorStore,
    livenessEngine,
    securityEvents,
    activeLivenessBanner,
    recognitionThreshold,
    minSharpness,
    wsStatus,
    lastPulsedRecordId,
    refreshLogs,
    refreshSecurityEvents,
    notifyOtherTabs,
  } = useAttendanceSocket();

  const [activeTab, setActiveTab] = useState<DashboardTab>("overview");
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<AttendanceFilter>("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [employees, setEmployees] = useState<EmployeeItem[]>([]);
  const [loadingEmployees, setLoadingEmployees] = useState(false);
  const [employeesModalOpen, setEmployeesModalOpen] = useState(false);

  const [registerState, setRegisterState] = useState<{
    open: boolean;
    mode: "create" | "add_angles";
    empId: string;
    empName: string;
  }>({
    open: false,
    mode: "create",
    empId: "",
    empName: "",
  });

  const [comparisonEmpId, setComparisonEmpId] = useState<string | null>(null);
  const [lightboxState, setLightboxState] = useState<{
    record: AttendanceRecord | null;
    photoUrl: string;
  }>({ record: null, photoUrl: "" });
  const [detailRecord, setDetailRecord] = useState<AttendanceRecord | null>(
    null
  );

  const [confirmState, setConfirmState] = useState<
    | { kind: "clear" }
    | { kind: "restore" }
    | { kind: "delete_employee"; employee: EmployeeItem }
    | null
  >(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const loadEmployees = useCallback(async () => {
    setLoadingEmployees(true);
    try {
      const list = await fetchEmployeeList();
      setEmployees(Array.isArray(list) ? list : []);
    } catch (err) {
      toast.error(
        `Failed to load employees: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    } finally {
      setLoadingEmployees(false);
    }
  }, []);

  const handleTabChange = useCallback(
    (tab: DashboardTab) => {
      setActiveTab(tab);
      if (tab === "employees") {
        void loadEmployees();
      } else if (tab === "security") {
        void refreshSecurityEvents();
      }
    },
    [loadEmployees, refreshSecurityEvents]
  );

  const handleOpenEmployeesModal = useCallback(() => {
    setEmployeesModalOpen(true);
    void loadEmployees();
  }, [loadEmployees]);

  const stats = useMemo(() => computeAttendanceStats(records), [records]);

  const filteredRecords = useMemo(
    () => filterAttendanceRecords(records, filter, searchQuery),
    [records, filter, searchQuery]
  );

  const pagedRecords = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredRecords.slice(start, start + pageSize);
  }, [filteredRecords, page, pageSize]);

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    setPage(1);
  };

  const handleFilterChange = (value: AttendanceFilter) => {
    setFilter(value);
    setPage(1);
  };

  const handlePageSizeChange = (size: number) => {
    setPageSize(size);
    setPage(1);
  };

  const handleOpenEmployeeComparison = useCallback((empId: string) => {
    if (!empId || empId === "UNKNOWN") {
      toast.info("This record belongs to an unregistered Unknown Visitor.");
      return;
    }
    setComparisonEmpId(empId);
  }, []);

  const handleComparisonError = useCallback((msg: string) => {
    toast.error(`Failed to load photo comparison: ${msg}`);
  }, []);

  const handleExportCsv = () => {
    const csv = buildAttendanceCsv(filteredRecords);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    const dateStamp = new Date().toISOString().slice(0, 10);
    anchor.download = `aiface-attendance-${dateStamp}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredRecords.length} attendance row(s) to CSV.`);
  };

  const handleConfirmExecute = async () => {
    if (!confirmState) return;
    setConfirmBusy(true);
    try {
      if (confirmState.kind === "clear") {
        const res = await clearAttendanceDashboard();
        setRecords([]);
        notifyOtherTabs("dashboard_cleared");
        toast.success(res.message || "Dashboard cleared with backup saved.");
      } else if (confirmState.kind === "restore") {
        const res = await restoreLatestAttendanceBackup();
        await refreshLogs();
        notifyOtherTabs("backup_restored");
        toast.success(res.message || "Latest backup restored.");
      } else if (confirmState.kind === "delete_employee") {
        const empId = confirmState.employee.emp_id;
        const res = await deleteEmployeeById(empId);
        toast.success(res.message || `Employee ${empId} deleted.`);
        await Promise.all([loadEmployees(), refreshLogs()]);
      }
      setConfirmState(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setConfirmBusy(false);
    }
  };

  const lastDetectionSummary = useMemo(() => {
    if (liveDetections.length === 0) return "No live event yet";
    const parts = formatIstParts(liveDetections[0].event_time_ist);
    return `Last Detection: ${parts.fullText}`;
  }, [liveDetections]);

  const spoofCount = useMemo(
    () =>
      securityEvents.filter((e) => e.event_type === "spoof_detected").length,
    [securityEvents]
  );

  const showLiveSection = activeTab === "overview" || activeTab === "live";
  const showLogsSection = activeTab === "overview" || activeTab === "logs";
  const showDirectorySection = activeTab === "employees";
  const showSecuritySection = activeTab === "security";

  return (
    <div className="mx-auto max-w-[1440px] px-3 py-4 sm:px-7 sm:py-6">
      <TelemetryHeader
        wsStatus={wsStatus}
        istClock={istClock}
        recognitionThreshold={recognitionThreshold}
        vectorStore={vectorStore}
        livenessEngine={livenessEngine}
        spoofCount={spoofCount}
        activeTab={activeTab}
        onTabChange={handleTabChange}
        onOpenRegister={() =>
          setRegisterState({
            open: true,
            mode: "create",
            empId: "",
            empName: "",
          })
        }
        onOpenEmployeesModal={handleOpenEmployeesModal}
        onRequestClear={() => setConfirmState({ kind: "clear" })}
        onRequestRestore={() => setConfirmState({ kind: "restore" })}
      />

      <main>
        <KpiGrid stats={stats} loading={isLoadingLogs} />

        {showLiveSection && (
          <section
            id="liveStreamSection"
            aria-label="Live camera screening and real-time feed"
            className="mb-5 rounded-2xl border border-slate-700/40 bg-slate-900/75 p-4 shadow-xl backdrop-blur-md"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span
                  id="streamLiveDot"
                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                    streamCameras.length > 0
                      ? "bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.85)]"
                      : "bg-slate-500"
                  }`}
                />
                <div>
                  <h2 className="text-sm font-bold text-slate-100">
                    Live Camera Screening &amp; Real-Time Feed
                  </h2>
                  <p id="streamModeSub" className="text-xs text-slate-400">
                    {streamCameras.length > 0
                      ? `${streamCameras.length} camera(s) streaming · Mode: ${
                          streamCameras[0]?.mode_info || "live"
                        }`
                      : "Waiting for camera stream — runs live updates with IST Date & Time"}
                  </p>
                </div>
              </div>

              <span
                id="streamLastEventTime"
                className="rounded-full border border-slate-700/60 bg-slate-950/80 px-3 py-1 text-xs font-semibold tabular-nums text-slate-300"
              >
                {lastDetectionSummary}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
              <LiveCameraGrid
                cameras={streamCameras}
                heartbeatTick={cameraHeartbeatTick}
              />
              <LiveDetectionFeed
                detections={liveDetections}
                recognitionThreshold={recognitionThreshold}
                vectorStore={vectorStore}
                livenessEngine={livenessEngine}
                activeLivenessBanner={activeLivenessBanner}
              />
            </div>
          </section>
        )}

        {showLogsSection && (
          <>
            <AttendanceToolbar
              searchQuery={searchQuery}
              onSearchChange={handleSearchChange}
              filter={filter}
              onFilterChange={handleFilterChange}
              filteredCount={filteredRecords.length}
              totalCount={records.length}
              pageSize={pageSize}
              onPageSizeChange={handlePageSizeChange}
              onExportCsv={handleExportCsv}
            />

            <AttendanceTable
              records={pagedRecords}
              loading={isLoadingLogs}
              lastPulsedRecordId={lastPulsedRecordId}
              page={page}
              pageSize={pageSize}
              totalFiltered={filteredRecords.length}
              onPageChange={setPage}
              onOpenPhotoLightbox={(rec, url) =>
                setLightboxState({ record: rec, photoUrl: url })
              }
              onOpenEmployeeComparison={handleOpenEmployeeComparison}
              onOpenRecordDetail={setDetailRecord}
            />
          </>
        )}

        {showSecuritySection && (
          <SecurityEventsPanel
            events={securityEvents}
            livenessEngine={livenessEngine}
            onRefresh={() => {
              void refreshSecurityEvents();
            }}
          />
        )}

        {showDirectorySection && (
          <section className="rounded-2xl border border-slate-700/40 bg-slate-900/75 p-5 shadow-xl backdrop-blur-md">
            <h2 className="mb-4 text-base font-bold text-slate-100">
              Registered Employees Directory
            </h2>
            <EmployeeDirectoryPanel
              employees={employees}
              loading={loadingEmployees}
              onAddAngles={(empId, name) =>
                setRegisterState({
                  open: true,
                  mode: "add_angles",
                  empId,
                  empName: name,
                })
              }
              onViewPhotos={handleOpenEmployeeComparison}
              onRequestDelete={(employee) =>
                setConfirmState({ kind: "delete_employee", employee })
              }
            />
          </section>
        )}
      </main>

      {registerState.open && (
        <RegistrationStudioModal
          key={`${registerState.mode}-${registerState.empId || "new"}`}
          open={registerState.open}
          mode={registerState.mode}
          initialEmpId={registerState.empId}
          initialEmpName={registerState.empName}
          minSharpness={minSharpness}
          onClose={() =>
            setRegisterState((prev) => ({ ...prev, open: false }))
          }
          onSuccess={() => {
            refreshLogs();
            if (activeTab === "employees" || employeesModalOpen) {
              loadEmployees();
            }
          }}
        />
      )}

      <ModalShell
        open={employeesModalOpen}
        onClose={() => setEmployeesModalOpen(false)}
        title="Registered Employees"
        subtitle="Manage face angles, inspect comparisons, or remove profiles"
        maxWidthClass="max-w-2xl"
      >
        <EmployeeDirectoryPanel
          employees={employees}
          loading={loadingEmployees}
          onAddAngles={(empId, name) => {
            setEmployeesModalOpen(false);
            setRegisterState({
              open: true,
              mode: "add_angles",
              empId,
              empName: name,
            });
          }}
          onViewPhotos={handleOpenEmployeeComparison}
          onRequestDelete={(employee) =>
            setConfirmState({ kind: "delete_employee", employee })
          }
        />
      </ModalShell>

      {comparisonEmpId && (
        <PhotoComparisonModal
          key={comparisonEmpId}
          empId={comparisonEmpId}
          onClose={() => setComparisonEmpId(null)}
          onError={handleComparisonError}
        />
      )}

      <PhotoLightboxModal
        open={Boolean(lightboxState.record)}
        record={lightboxState.record}
        photoUrl={lightboxState.photoUrl}
        onClose={() => setLightboxState({ record: null, photoUrl: "" })}
      />

      <RecordDetailModal
        open={Boolean(detailRecord)}
        record={detailRecord}
        onClose={() => setDetailRecord(null)}
      />

      <ConfirmDialog
        open={Boolean(confirmState)}
        loading={confirmBusy}
        tone={
          confirmState?.kind === "delete_employee" ||
          confirmState?.kind === "clear"
            ? "danger"
            : "warning"
        }
        title={
          confirmState?.kind === "clear"
            ? "Clear Attendance Dashboard?"
            : confirmState?.kind === "restore"
            ? "Restore Latest Attendance Backup?"
            : `Delete Employee ${confirmState?.employee.emp_id || ""}?`
        }
        description={
          confirmState?.kind === "clear"
            ? "A complete JSON backup will be saved in backend backups/ before clearing all visible attendance rows and unknown visitor vectors."
            : confirmState?.kind === "restore"
            ? "This replaces current active dashboard logs with the newest JSON backup file and re-synchronizes Typesense."
            : `This permanently deletes ${confirmState?.employee.name} (${confirmState?.employee.emp_id}) and their Typesense face descriptors. Attendance log history is preserved.`
        }
        confirmLabel={
          confirmState?.kind === "clear"
            ? "Backup & Clear"
            : confirmState?.kind === "restore"
            ? "Restore Backup"
            : "Delete Permanently"
        }
        onCancel={() => {
          if (!confirmBusy) setConfirmState(null);
        }}
        onConfirm={handleConfirmExecute}
      />
    </div>
  );
}
