import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  GraduationCap,
  Minus,
  XCircle,
} from "lucide-react";
import { api } from "../api";

export default function StudentPortalView({ classes, initialStudentId }) {
  const [students, setStudents] = useState([]);
  const [selectedStudentId, setSelectedStudentId] = useState(initialStudentId || null);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api
      .getStudents()
      .then((list) => {
        setStudents(list);
        if (initialStudentId) {
          setSelectedStudentId(initialStudentId);
        } else if (list.length > 0 && !selectedStudentId) {
          setSelectedStudentId(list[0].id);
        }
      })
      .catch(console.error);
  }, [initialStudentId]);

  useEffect(() => {
    if (!selectedStudentId) return;
    setLoading(true);
    api
      .getStudentAttendance(selectedStudentId)
      .then(setReport)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [selectedStudentId]);

  const summary = report?.summary || {
    total_sessions: 0,
    present_count: 0,
    absent_count: 0,
    attendance_pct: 0,
  };
  const isEligible = summary.attendance_pct >= 75 || summary.total_sessions === 0;

  return (
    <div className="space-y-6">
      {/* Student Profile Selector */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Student Attendance Self-Service Portal
            </h2>
            <p className="text-xs text-slate-500">
              Switch student identity to inspect personal multi-face verification logs
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-600">Signed in as:</label>
          <select
            value={selectedStudentId || ""}
            onChange={(e) => setSelectedStudentId(Number(e.target.value))}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 focus:border-indigo-500 focus:outline-none"
          >
            {students.map((st) => {
              const cls = classes.find((c) => c.id === st.class_id);
              return (
                <option key={st.id} value={st.id}>
                  {st.roll_no} — {st.name} ({cls?.code || `Class ${st.class_id}`})
                </option>
              );
            })}
          </select>
        </div>
      </div>

      {report && (
        <>
          {/* Student Identity & Summary Card */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
              <img
                src={report.student.photo_path}
                alt={report.student.name}
                className="h-20 w-20 rounded-2xl border border-slate-200 object-cover"
              />
              <div>
                <span className="font-mono text-xs font-bold text-indigo-700">
                  {report.student.roll_no}
                </span>
                <h3 className="text-lg font-bold text-slate-900">
                  {report.student.name}
                </h3>
                <p className="text-xs text-slate-500">
                  {report.student.class_code} · {report.student.class_name}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Faculty: {report.student.faculty}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-7">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs font-medium text-slate-500">Total Classes</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {summary.total_sessions}
                </p>
              </div>
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 shadow-sm">
                <p className="text-xs font-medium text-emerald-700">Present</p>
                <p className="mt-1 text-2xl font-bold text-emerald-700">
                  {summary.present_count}
                </p>
              </div>
              <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-4 shadow-sm">
                <p className="text-xs font-medium text-rose-700">Absent</p>
                <p className="mt-1 text-2xl font-bold text-rose-700">
                  {summary.absent_count}
                </p>
              </div>
              <div
                className={`rounded-2xl border p-4 shadow-sm ${
                  isEligible
                    ? "border-indigo-200 bg-indigo-50/50"
                    : "border-amber-200 bg-amber-50/60"
                }`}
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-slate-600">Overall %</p>
                  {isEligible ? (
                    <CheckCircle2 className="h-4 w-4 text-indigo-600" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                  )}
                </div>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {summary.attendance_pct}%
                </p>
                <p className="mt-0.5 text-[10px] font-semibold text-slate-500">
                  {isEligible ? "Eligible (≥ 75%)" : "Below 75% Threshold"}
                </p>
              </div>
            </div>
          </div>

          {/* Session History Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-5 py-4">
              <h3 className="text-sm font-bold text-slate-900">
                Session-by-Session Verification History
              </h3>
              <p className="text-xs text-slate-500">
                Shows your face recognition confidence and interval presence across every lecture
              </p>
            </div>

            {loading ? (
              <div className="p-8 text-center text-xs text-slate-400">Loading history...</div>
            ) : report.history.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No attendance sessions recorded for your class yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Session</th>
                      <th className="px-4 py-3">Source</th>
                      <th className="px-4 py-3">Intervals Verified</th>
                      <th className="px-4 py-3">Match Confidence</th>
                      <th className="px-5 py-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.history.map((h) => (
                      <tr key={h.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3 font-semibold text-slate-900">
                          {h.session_title}
                        </td>
                        <td className="px-4 py-3 capitalize text-slate-600">
                          {h.source_mode.replace("_", " ")}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1">
                            {h.interval_hits.map((hit, i) => (
                              <span
                                key={i}
                                className={`inline-flex h-5 w-5 items-center justify-center rounded ${
                                  hit
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-slate-100 text-slate-400"
                                }`}
                              >
                                {hit ? <Check className="h-3 w-3" /> : <Minus className="h-3 w-3" />}
                              </span>
                            ))}
                            <span className="ml-1 font-mono font-semibold text-slate-600">
                              {h.intervals_matched}/{h.total_intervals}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-slate-700">
                          {(h.max_similarity * 100).toFixed(1)}%
                        </td>
                        <td className="px-5 py-3 text-right">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${
                              h.status === "Present"
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-rose-100 text-rose-700"
                            }`}
                          >
                            {h.status === "Present" ? (
                              <CheckCircle2 className="h-3 w-3" />
                            ) : (
                              <XCircle className="h-3 w-3" />
                            )}
                            {h.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
