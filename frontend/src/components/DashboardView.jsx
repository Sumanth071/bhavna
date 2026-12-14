import { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarClock,
  Camera,
  CheckCircle2,
  Sparkles,
  UserPlus,
  Users,
  Video,
} from "lucide-react";
import { api } from "../api";

export default function DashboardView({
  role,
  classes,
  selectedClassId,
  setSelectedClassId,
  onNavigate,
  onSelectSession,
  refreshKey,
}) {
  const [scopeClassId, setScopeClassId] = useState(
    role === "admin" ? null : selectedClassId
  );
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (role === "teacher") {
      setScopeClassId(selectedClassId);
    } else if (role === "admin" && scopeClassId === undefined) {
      setScopeClassId(null);
    }
  }, [role, selectedClassId]);

  useEffect(() => {
    setLoading(true);
    api
      .getDashboard(scopeClassId)
      .then(setData)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [scopeClassId, refreshKey]);

  const kpis = data?.kpis || {
    total_classes: classes.length,
    total_students: 0,
    total_sessions: 0,
    overall_attendance_rate: 0,
    avg_inference_ms: 0,
  };

  return (
    <div className="space-y-6">
      {/* Welcome & Role Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-gradient-to-r from-slate-900 via-slate-900 to-indigo-950 p-6 text-white shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-indigo-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-300 ring-1 ring-indigo-400/30">
              {role === "admin" ? "ADMIN / HOD WORKSPACE" : "FACULTY WORKSPACE"}
            </span>
            <span className="text-xs text-slate-400">
              Live SQLite Analytics & Multi-Face Engine
            </span>
          </div>
          <h2 className="mt-2 text-xl font-bold tracking-tight">
            {role === "admin"
              ? "Institution Attendance Command Dashboard"
              : "Classroom Smart Attendance Dashboard"}
          </h2>
          <p className="mt-1 text-xs text-slate-300">
            Monitor real-time class attendance rates, launch live webcam recognition, or run the 5-interval CCTV demo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => onNavigate("live", "webcam")}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-950/30 transition hover:bg-emerald-600"
          >
            <Video className="h-4 w-4" />
            Live Webcam Detect
          </button>
          <button
            onClick={() => onNavigate("live", "quick_demo")}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-indigo-950/30 transition hover:bg-indigo-700"
          >
            <Sparkles className="h-4 w-4" />
            Quick CCTV Demo
          </button>
          <button
            onClick={() => onNavigate("students")}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
          >
            <UserPlus className="h-4 w-4" />
            Manage {role === "admin" ? "Classes & Students" : "Students"}
          </button>
        </div>
      </div>

      {/* Scope Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-500">Dashboard Scope:</span>
          <select
            value={scopeClassId === null ? "all" : String(scopeClassId)}
            onChange={(e) => {
              const val = e.target.value;
              if (val === "all") {
                setScopeClassId(null);
              } else {
                const cid = Number(val);
                setScopeClassId(cid);
                setSelectedClassId(cid);
              }
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-sm focus:border-indigo-500 focus:outline-none"
          >
            {role === "admin" && <option value="all">All Classrooms (Institution-Wide)</option>}
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>
        {loading && (
          <span className="text-xs text-slate-400">Refreshing live metrics...</span>
        )}
      </div>

      {/* Live KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Active Classes</p>
            <BookOpen className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{kpis.total_classes}</p>
          <p className="mt-1 text-[11px] text-slate-400">Dynamic classrooms</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Enrolled Students</p>
            <Users className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{kpis.total_students}</p>
          <p className="mt-1 text-[11px] text-slate-400">With 8x face augmentations</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Sessions Logged</p>
            <CalendarClock className="h-4 w-4 text-violet-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{kpis.total_sessions}</p>
          <p className="mt-1 text-[11px] text-slate-400">CCTV / Webcam / Uploads</p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-emerald-700">Attendance Rate</p>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">
            {kpis.overall_attendance_rate}%
          </p>
          <p className="mt-1 text-[11px] text-emerald-600">Across recorded sessions</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Avg Latency</p>
            <Activity className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {kpis.avg_inference_ms} <span className="text-sm font-medium">ms</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-400">Per frame detection+match</p>
        </div>
      </div>

      {/* Main Grid: Class Breakdown & Low Attendance Alerts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Class-Wise Attendance Overview
              </h3>
              <p className="text-xs text-slate-500">
                Click any class to open its live camera & attendance console
              </p>
            </div>
            <button
              onClick={() => onNavigate("students")}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Manage Classes →
            </button>
          </div>

          <div className="space-y-3">
            {(data?.class_breakdown || []).map((cls) => (
              <div
                key={cls.id}
                onClick={() => {
                  setSelectedClassId(cls.id);
                  onNavigate("live");
                }}
                className="cursor-pointer rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 transition hover:border-indigo-300 hover:bg-indigo-50/30"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                        {cls.code}
                      </span>
                      <span className="text-xs font-bold text-slate-900">{cls.name}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {cls.faculty} · {cls.room} · {cls.student_count} students ·{" "}
                      {cls.session_count} sessions
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-bold text-indigo-700">
                      {cls.session_count > 0 ? `${cls.attendance_rate}%` : "No sessions"}
                    </span>
                    {cls.avg_inference_ms > 0 && (
                      <p className="font-mono text-[10px] text-slate-400">
                        {cls.avg_inference_ms} ms avg
                      </p>
                    )}
                  </div>
                </div>
                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-indigo-600 transition-all"
                    style={{ width: `${Math.min(100, cls.attendance_rate)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Low Attendance Alerts */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                Low Attendance Alerts (&lt; 75%)
              </h3>
              <p className="text-xs text-slate-500">
                Automatically flagged from recorded sessions
              </p>
            </div>
          </div>

          {!data?.low_attendance_alerts?.length ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
              {kpis.total_sessions === 0
                ? "Run a Quick CCTV Demo or Live Webcam session to track student attendance alerts."
                : "All students currently meet the 75% attendance threshold."}
            </div>
          ) : (
            <div className="space-y-2.5">
              {data.low_attendance_alerts.map((al) => (
                <div
                  key={al.student_id}
                  className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/50 px-3 py-2.5"
                >
                  <div className="flex items-center gap-2.5">
                    <img
                      src={al.photo_path}
                      alt={al.name}
                      className="h-9 w-9 rounded-lg border border-amber-200 object-cover"
                    />
                    <div>
                      <p className="text-xs font-bold text-slate-900">{al.name}</p>
                      <p className="font-mono text-[10px] text-slate-500">
                        {al.roll_no} · {al.class_code} ({al.present_count}/{al.total_sessions})
                      </p>
                    </div>
                  </div>
                  <span className="rounded-lg bg-rose-100 px-2.5 py-1 font-mono text-xs font-bold text-rose-700">
                    {al.attendance_pct}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Sessions */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Recent Attendance Sessions
            </h3>
            <p className="text-xs text-slate-500">
              Click any session to inspect its full attendance register & annotated frames
            </p>
          </div>
          <button
            onClick={() => onNavigate("live")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
          >
            <Camera className="h-3.5 w-3.5" />
            New Session
          </button>
        </div>

        {!data?.recent_sessions?.length ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No attendance sessions recorded yet. Click <strong>Live Webcam Detect</strong> or{" "}
            <strong>Quick CCTV Demo</strong> above to start.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Session</th>
                  <th className="px-4 py-3">Class</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Model</th>
                  <th className="px-4 py-3">Present</th>
                  <th className="px-4 py-3">Latency</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recent_sessions.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-semibold text-slate-900">
                      #{s.id} · {s.title}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600">{s.class_code}</td>
                    <td className="px-4 py-3">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium capitalize text-slate-700">
                        {s.source_mode.replace("_", " ")}
                      </span>
                    </td>
                    <td className="px-4 py-3 uppercase text-slate-600">
                      {s.model_type} {s.use_pca ? "+ PCA" : ""}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-mono font-bold text-emerald-700">
                        {s.present_count}/{s.total_students}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-500">
                      {s.avg_inference_ms} ms
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        onClick={() => onSelectSession(s.id, s.class_id)}
                        className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-800"
                      >
                        Inspect <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
