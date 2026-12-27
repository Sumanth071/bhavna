import { useState } from "react";
import {
  AlertCircle,
  Building2,
  Eye,
  EyeOff,
  GraduationCap,
  Lock,
  LogIn,
  ShieldCheck,
  User,
  UserCheck,
} from "lucide-react";
import { api } from "../api";

const DEMO_ACCOUNTS = [
  {
    role: "Admin",
    username: "admin@campus.edu",
    password: "admin123",
    desc: "Manage classes, students, reports & system performance",
    icon: ShieldCheck,
    badge: "bg-slate-900 text-white",
  },
  {
    role: "HOD",
    username: "hod@campus.edu",
    password: "hod123",
    desc: "Department attendance reports & class-wise summaries",
    icon: Building2,
    badge: "bg-indigo-700 text-white",
  },
  {
    role: "Teacher",
    username: "teacher@campus.edu",
    password: "teacher123",
    desc: "Take live attendance, manage roster & session reports",
    icon: UserCheck,
    badge: "bg-indigo-600 text-white",
  },
  {
    role: "Student",
    username: "24CS101",
    password: "student123",
    desc: "View personal attendance record & eligibility status",
    icon: GraduationCap,
    badge: "bg-emerald-600 text-white",
  },
];

export default function LoginView({ onLoginSuccess }) {
  const [username, setUsername] = useState("teacher@campus.edu");
  const [password, setPassword] = useState("teacher123");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const performLogin = async (u, p) => {
    setErrorMsg("");
    setLoading(true);
    try {
      const res = await api.login({ username: u, password: p });
      onLoginSuccess(res.user);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    performLogin(username, password);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4 sm:p-6">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl lg:grid-cols-12">
        {/* Left Brand Panel */}
        <div className="flex flex-col justify-between bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 p-8 text-white lg:col-span-5">
          <div>
            <div className="flex items-center gap-3">
              <img
                src="/demo_media/logo.png"
                alt="SmartAttend Logo"
                className="h-11 w-11 rounded-2xl object-cover shadow-lg shadow-indigo-900/50"
              />
              <div>
                <h1 className="text-xl font-bold tracking-tight">SmartAttend</h1>
                <p className="text-xs text-indigo-300">
                  Campus Attendance & Monitoring Portal
                </p>
              </div>
            </div>

            <div className="mt-10 space-y-4">
              <h2 className="text-2xl font-extrabold leading-snug tracking-tight">
                Automated Classroom Attendance, Monitoring & Reporting
              </h2>
              <p className="text-xs leading-relaxed text-slate-300">
                Streamline daily attendance with real-time multi-face classroom
                verification, department-wide class analytics, and instant student
                self-service tracking.
              </p>
            </div>

            <div className="mt-8 space-y-3 text-xs">
              {[
                {
                  title: "Multi-Interval Verification",
                  sub: "Eliminates proxy attendance with automated periodic checks",
                },
                {
                  title: "Role-Specific Workspaces",
                  sub: "Tailored portals for Admin, HOD, Teachers, and Students",
                },
                {
                  title: "Instant Reports & CSV Export",
                  sub: "Download session sheets and class-level compliance reports",
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5"
                >
                  <p className="font-semibold text-white">{item.title}</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">{item.sub}</p>
                </div>
              ))}
            </div>
          </div>

          <p className="mt-8 border-t border-slate-800 pt-4 text-[11px] text-slate-400">
            SmartAttend Enterprise Campus Suite
          </p>
        </div>

        {/* Right Sign-In Form + Quick Role Selection */}
        <div className="flex flex-col justify-center p-8 lg:col-span-7">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Sign in to your account</h2>
            <p className="mt-1 text-xs text-slate-500">
              Use your institutional credentials or select a role for quick access
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Email or Roll Number
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Email or Roll No"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type={showPw ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-10 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw(!showPw)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700"
                  >
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white shadow-md shadow-indigo-200 transition hover:bg-indigo-700 disabled:opacity-60"
            >
              <LogIn className="h-4 w-4" />
              {loading ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <div className="mt-6 border-t border-slate-200 pt-5">
            <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Quick Role Access
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {DEMO_ACCOUNTS.map((acc) => {
                const Icon = acc.icon;
                return (
                  <button
                    key={acc.username}
                    type="button"
                    onClick={() => {
                      setUsername(acc.username);
                      setPassword(acc.password);
                      performLogin(acc.username, acc.password);
                    }}
                    className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-left transition hover:border-indigo-300 hover:bg-indigo-50/40"
                  >
                    <span
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${acc.badge}`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-slate-900">{acc.role}</p>
                        <span className="font-mono text-[10px] font-semibold text-indigo-600">
                          {acc.username}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                        {acc.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
