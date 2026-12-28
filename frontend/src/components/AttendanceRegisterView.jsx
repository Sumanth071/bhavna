import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Download,
  Lock,
  Minus,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
} from "lucide-react";
import { api } from "../api";

export default function AttendanceRegisterView({
  role = "teacher",
  classes,
  selectedClassId,
  setSelectedClassId,
  activeSessionId,
  setActiveSessionId,
  onSessionDeleted,
}) {
  const [sessions, setSessions] = useState([]);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const canOverride =
    (role === "teacher" || role === "admin") && detail?.is_submitted !== 1;
  const canManageSession = role === "teacher" || role === "admin";
  const isLocked = detail?.is_submitted === 1;

  const loadSessions = async () => {
    try {
      const list = await api.getSessions(selectedClassId);
      setSessions(list);
      if (list.length > 0) {
        const targetId =
          activeSessionId && list.some((s) => s.id === activeSessionId)
            ? activeSessionId
            : list[0].id;
        setActiveSessionId(targetId);
      } else {
        setDetail(null);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadSessions();
  }, [selectedClassId]);

  useEffect(() => {
    if (!activeSessionId) {
      setDetail(null);
      return;
    }
    setLoading(true);
    api
      .getSessionDetail(activeSessionId)
      .then((d) => setDetail(d))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [activeSessionId]);

  const handleToggleOverride = async (rec) => {
    const next = rec.status === "Present" ? "Absent" : "Present";
    try {
      await api.overrideAttendance(rec.id, next);
      const updated = await api.getSessionDetail(activeSessionId);
      setDetail(updated);
      loadSessions();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDeleteSession = async () => {
    if (!detail) return;
    if (!window.confirm(`Delete Session #${detail.id} (${detail.title})?`)) return;
    try {
      await api.deleteSession(detail.id);
      setActiveSessionId(null);
      await loadSessions();
      onSessionDeleted?.();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleSubmitReport = async () => {
    if (!detail) return;
    if (
      !window.confirm(
        "Submit and lock this attendance report? Once submitted, no further changes can be made and the report will become read-only."
      )
    )
      return;
    try {
      const updated = await api.submitSession(detail.id);
      setDetail(updated);
      loadSessions();
    } catch (err) {
      alert(err.message);
    }
  };

  const filteredRecords = useMemo(() => {
    if (!detail?.records) return [];
    return detail.records.filter((r) => {
      const matchesStatus =
        statusFilter === "all" || r.status.toLowerCase() === statusFilter;
      const q = search.trim().toLowerCase();
      const matchesQuery =
        !q ||
        r.student_name.toLowerCase().includes(q) ||
        r.roll_no.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [detail, search, statusFilter]);

  const stats = useMemo(() => {
    const recs = detail?.records || [];
    const total = recs.length;
    const present = recs.filter((r) => r.status === "Present").length;
    const absent = total - present;
    const rate = total > 0 ? Math.round((present / total) * 100) : 0;
    return { total, present, absent, rate };
  }, [detail]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Class
            </label>
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(Number(e.target.value))}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Session Report
            </label>
            <select
              value={activeSessionId || ""}
              onChange={(e) => setActiveSessionId(Number(e.target.value))}
              disabled={sessions.length === 0}
              className="min-w-[260px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              {sessions.length === 0 ? (
                <option value="">No sessions recorded yet</option>
              ) : (
                sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    #{s.id} · {s.title} ({s.present_count}/{s.total_students})
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {detail && (
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              onClick={loadSessions}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
            <a
              href={`/api/sessions/${detail.id}/export`}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
            >
              <Download className="h-4 w-4" />
              Export CSV
            </a>
            {canManageSession && !isLocked && (
              <>
                <button
                  onClick={handleSubmitReport}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Submit Report
                </button>
                <button
                  onClick={handleDeleteSession}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {detail && isLocked && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-3 text-xs font-semibold text-emerald-800">
          <span className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Submitted & Locked (Read-Only) — No further edits can be made to this report.
          </span>
          {detail.submitted_at && (
            <span className="font-mono text-[11px] text-emerald-700">
              Submitted: {new Date(detail.submitted_at).toLocaleString()}
            </span>
          )}
        </div>
      )}

      {!detail && !loading && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-sm font-semibold text-slate-700">
            No attendance sessions recorded for this class yet.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {canOverride
              ? "Go to Take Attendance to capture live camera or classroom check-ins."
              : "Sessions taken by faculty will appear here for review."}
          </p>
        </div>
      )}

      {detail && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium text-slate-500">Total Enrolled</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{stats.total}</p>
              <p className="mt-1 text-[11px] text-slate-400">
                {detail.class_code} · Room {detail.room}
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-emerald-700">Present</p>
                <UserCheck className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-1 text-2xl font-bold text-emerald-700">{stats.present}</p>
              <p className="mt-1 text-[11px] text-emerald-600">
                {stats.rate}% attendance rate
              </p>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-rose-700">Absent</p>
                <UserX className="h-4 w-4 text-rose-600" />
              </div>
              <p className="mt-1 text-2xl font-bold text-rose-700">{stats.absent}</p>
              <p className="mt-1 text-[11px] text-rose-600">
                Below {detail.min_intervals}/{detail.intervals_total} checks
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium text-slate-500">Faculty & Room</p>
              <p className="mt-1 truncate text-sm font-bold text-slate-900">
                {detail.faculty}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                {detail.intervals_total} verification intervals
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div className="relative w-full max-w-xs">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search roll no or student name..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
                {["all", "present", "absent"].map((f) => (
                  <button
                    key={f}
                    onClick={() => setStatusFilter(f)}
                    className={`rounded-lg px-3 py-1.5 capitalize transition ${
                      statusFilter === f
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Student</th>
                    <th className="px-4 py-3">Roll No</th>
                    <th className="px-4 py-3">
                      Verification Checks (≥ {detail.min_intervals}/{detail.intervals_total})
                    </th>
                    <th className="px-4 py-3">Match Confidence</th>
                    <th className="px-4 py-3">Status</th>
                    {canOverride && (
                      <th className="px-5 py-3 text-right print:hidden">Audit</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRecords.map((rec) => {
                    const isPresent = rec.status === "Present";
                    return (
                      <tr key={rec.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-3">
                            <img
                              src={rec.photo_path}
                              alt={rec.student_name}
                              className="h-10 w-10 rounded-xl border border-slate-200 object-cover"
                            />
                            <div>
                              <p className="font-semibold text-slate-900">
                                {rec.student_name}
                              </p>
                              <p className="text-[11px] text-slate-400">{rec.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700">
                          {rec.roll_no}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            {rec.interval_hits.map((hit, idx) => (
                              <span
                                key={idx}
                                title={`Check ${idx + 1}: ${hit ? "Verified" : "Not detected"}`}
                                className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-[10px] font-bold ${
                                  hit
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-slate-100 text-slate-400"
                                }`}
                              >
                                {hit ? <Check className="h-3.5 w-3.5" /> : <Minus className="h-3 w-3" />}
                              </span>
                            ))}
                            <span className="ml-1.5 font-mono text-xs font-semibold text-slate-600">
                              {rec.intervals_matched}/{rec.total_intervals}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`h-full rounded-full ${
                                  rec.max_similarity >= detail.threshold
                                    ? "bg-indigo-600"
                                    : "bg-slate-400"
                                }`}
                                style={{ width: `${Math.min(100, rec.max_similarity * 100)}%` }}
                              />
                            </div>
                            <span className="font-mono text-xs text-slate-700">
                              {(rec.max_similarity * 100).toFixed(1)}%
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                isPresent
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-rose-100 text-rose-700"
                              }`}
                            >
                              {rec.status}
                            </span>
                            {rec.manual_override === 1 && (
                              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                Manual
                              </span>
                            )}
                          </div>
                        </td>
                        {canOverride && (
                          <td className="px-5 py-3 text-right print:hidden">
                            <button
                              onClick={() => handleToggleOverride(rec)}
                              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                            >
                              Mark {isPresent ? "Absent" : "Present"}
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
