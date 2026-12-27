import { useEffect, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Download,
  Printer,
  Users,
} from "lucide-react";
import { api } from "../api";

export default function ClassReportsView({ selectedClassId, setSelectedClassId }) {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .getClassReports()
      .then((list) => {
        setReports(list);
        if (list.length > 0 && !list.some((c) => c.id === selectedClassId)) {
          setSelectedClassId(list[0].id);
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const activeClass =
    reports.find((c) => c.id === selectedClassId) || reports[0] || null;

  const totalStudents = reports.reduce((acc, r) => acc + r.student_count, 0);
  const totalSessions = reports.reduce((acc, r) => acc + r.session_count, 0);
  const totalBelow75 = reports.reduce((acc, r) => acc + r.below_75_count, 0);
  const activeClassesWithData = reports.filter((r) => r.session_count > 0);
  const deptAvg =
    activeClassesWithData.length > 0
      ? (
          activeClassesWithData.reduce((a, r) => a + r.attendance_rate, 0) /
          activeClassesWithData.length
        ).toFixed(1)
      : "0.0";

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Department & Class Attendance Reports
          </h2>
          <p className="text-xs text-slate-500">
            Consolidated class-wise attendance performance and student eligibility status
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Report
          </button>
          {activeClass && (
            <a
              href={`/api/classes/${activeClass.id}/export`}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700"
            >
              <Download className="h-4 w-4" />
              Export {activeClass.code} CSV
            </a>
          )}
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Total Classes</p>
            <BookOpen className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-slate-900">{reports.length}</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Enrolled Students</p>
            <Users className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-slate-900">{totalStudents}</p>
          <p className="mt-0.5 text-[11px] text-slate-400">{totalSessions} sessions held</p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-emerald-700">Dept. Avg Rate</p>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-emerald-700">{deptAvg}%</p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-amber-800">Below 75% Alert</p>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-amber-800">{totalBelow75}</p>
          <p className="mt-0.5 text-[11px] text-amber-700">Students requiring review</p>
        </div>
      </div>

      {/* Class Summary Cards */}
      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
          Loading class reports...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {reports.map((cls) => {
            const selected = activeClass?.id === cls.id;
            return (
              <button
                key={cls.id}
                onClick={() => setSelectedClassId(cls.id)}
                className={`rounded-2xl border p-4 text-left transition ${
                  selected
                    ? "border-indigo-600 bg-indigo-50/40 shadow-sm ring-1 ring-indigo-600"
                    : "border-slate-200 bg-white hover:border-indigo-300"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                    {cls.code}
                  </span>
                  <span className="text-sm font-bold text-indigo-700">
                    {cls.session_count > 0 ? `${cls.attendance_rate}%` : "No Data"}
                  </span>
                </div>
                <h3 className="mt-2 truncate text-sm font-bold text-slate-900">
                  {cls.name}
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {cls.faculty} · {cls.room}
                </p>
                <div className="mt-3 flex items-center justify-between text-[11px] font-semibold text-slate-600">
                  <span>{cls.student_count} Students</span>
                  <span>{cls.session_count} Sessions</span>
                  <span
                    className={
                      cls.below_75_count > 0 ? "text-amber-700" : "text-emerald-700"
                    }
                  >
                    {cls.below_75_count} At-Risk
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-indigo-600"
                    style={{ width: `${Math.min(100, cls.attendance_rate)}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Selected Class Student-Wise Report Table */}
      {activeClass && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {activeClass.code} — {activeClass.name} (Student Compliance Sheet)
              </h3>
              <p className="text-xs text-slate-500">
                Faculty: {activeClass.faculty} · Schedule: {activeClass.schedule}
              </p>
            </div>
            <span className="rounded-xl bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
              {activeClass.session_count} Sessions Conducted
            </span>
          </div>

          {activeClass.students.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No students enrolled in {activeClass.code} yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Student</th>
                    <th className="px-4 py-3">Roll No</th>
                    <th className="px-4 py-3">Present / Total</th>
                    <th className="px-4 py-3">Attendance %</th>
                    <th className="px-5 py-3 text-right">Eligibility (≥ 75%)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeClass.students.map((st) => (
                    <tr key={st.student_id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <img
                            src={st.photo_path}
                            alt={st.name}
                            className="h-9 w-9 rounded-lg border border-slate-200 object-cover"
                          />
                          <div>
                            <p className="font-semibold text-slate-900">{st.name}</p>
                            <p className="text-[11px] text-slate-400">{st.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold text-slate-700">
                        {st.roll_no}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700">
                        {st.present_count} / {st.total_sessions}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full ${
                                st.eligible ? "bg-emerald-500" : "bg-amber-500"
                              }`}
                              style={{ width: `${Math.min(100, st.attendance_pct)}%` }}
                            />
                          </div>
                          <span className="font-mono font-bold text-slate-800">
                            {st.total_sessions > 0 ? `${st.attendance_pct}%` : "—"}
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-3 text-right">
                        {st.total_sessions === 0 ? (
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-500">
                            Pending
                          </span>
                        ) : st.eligible ? (
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-semibold text-emerald-700">
                            Eligible
                          </span>
                        ) : (
                          <span className="rounded-full bg-rose-100 px-2.5 py-0.5 font-semibold text-rose-700">
                            Low Attendance
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
