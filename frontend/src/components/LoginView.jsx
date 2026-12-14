import { useState } from "react";
import {
  AlertCircle,
  Eye,
  EyeOff,
  GraduationCap,
  Lock,
  LogIn,
  ScanFace,
  ShieldCheck,
  Sparkles,
  UserCheck,
  User,
} from "lucide-react";
import { api } from "../api";

const DEMO_ACCOUNTS = [
  {
    role: "Admin / HOD",
    username: "admin@srgec.edu.in",
    password: "admin123",
    desc: "Full institution control, class CRUD & analytics",
    icon: ShieldCheck,
    badge: "bg-slate-900 text-white",
  },
  {
    role: "Faculty",
    username: "faculty@srgec.edu.in",
    password: "faculty123",
    desc: "Live webcam / CCTV demo & attendance register",
    icon: UserCheck,
    badge: "bg-indigo-600 text-white",
  },
  {
    role: "Student (M. Bhavana)",
    username: "23481A54A4",
    password: "student123",
    desc: "Personal attendance %, 5-interval verification logs",
    icon: GraduationCap,
    badge: "bg-emerald-600 text-white",
  },
];

export default function LoginView({ onLoginSuccess }) {
  const [username, setUsername] = useState("faculty@srgec.edu.in");
  const [password, setPassword] = useState("faculty123");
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
        {/* Left Brand & Architecture Panel */}
        <div className="flex flex-col justify-between bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 p-8 text-white lg:col-span-6">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-600 shadow-lg shadow-indigo-900/50">
                <ScanFace className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight">SmartAttend AI</h1>
                <p className="text-xs text-indigo-300">
                  Real-Time Multi-Face Classroom Attendance
                </p>
              </div>
            </div>

            <div className="mt-8 space-y-4">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/20 px-3 py-1 text-[11px] font-semibold text-indigo-200 ring-1 ring-indigo-400/30">
                <Sparkles className="h-3.5 w-3.5" />
                Deep Learning & Computer Vision System
              </span>
              <h2 className="text-2xl font-extrabold leading-snug tracking-tight">
                Automated Classroom Attendance via CCTV & Live Webcam
              </h2>
              <p className="text-xs leading-relaxed text-slate-300">
                Powered by YuNet multi-face detection, CLAHE & perspective alignment,
                ResNet-50 / VGG-16 / SFace deep feature extractors, PCA dimensionality
                reduction, and 5-interval cosine similarity verification.
              </p>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3 text-xs">
              {[
                { k: "Models", v: "ResNet-50 · VGG-16 · SFace" },
                { k: "Reduction", v: "PCA (95% Variance)" },
                { k: "Verification", v: "≥ 3/5 CCTV Intervals" },
                { k: "Precision", v: "96.4% (ResNet-50 + PCA)" },
              ].map((item) => (
                <div
                  key={item.k}
                  className="rounded-xl border border-slate-800 bg-slate-900/70 p-3"
                >
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {item.k}
                  </p>
                  <p className="mt-0.5 font-semibold text-white">{item.v}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-8 border-t border-slate-800 pt-4 text-[11px] text-slate-400">
            <p className="font-semibold text-slate-200">
              Seshadri Rao Gudlavalleru Engineering College · AI & DS
            </p>
            <p className="mt-0.5">
              M. Bhavana · M. SnehaVarshita · K. Aditya · K. Abhilash
            </p>
          </div>
        </div>

        {/* Right Sign-In Form + 1-Click Demo Logins */}
        <div className="flex flex-col justify-center p-8 lg:col-span-6">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Sign in to Workspace</h2>
            <p className="mt-1 text-xs text-slate-500">
              Enter your institutional credentials or choose a quick demo role below
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Email or Student Roll Number
              </label>
              <div className="relative">
                <User className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin@srgec.edu.in / faculty@srgec.edu.in / 23481A54A4"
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

          <div className="mt-7 border-t border-slate-200 pt-5">
            <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              One-Click Quick Demo Roles
            </p>
            <div className="space-y-2">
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
                    className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-left transition hover:border-indigo-300 hover:bg-indigo-50/40"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-lg ${acc.badge}`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="text-xs font-bold text-slate-900">{acc.role}</p>
                        <p className="text-[11px] text-slate-500">{acc.desc}</p>
                      </div>
                    </div>
                    <span className="font-mono text-[10px] font-semibold text-indigo-600">
                      {acc.username}
                    </span>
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
