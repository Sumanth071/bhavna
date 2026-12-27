import {
  Activity,
  BarChart3,
  Building2,
  Camera,
  ClipboardCheck,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  UserCheck,
  UserCog,
  Users,
} from "lucide-react";

const ROLE_TABS = {
  admin: [
    { id: "dashboard", label: "Overview", icon: LayoutDashboard },
    { id: "users", label: "Users & Roles", icon: UserCog },
    { id: "students", label: "Classes & Students", icon: Users },
    { id: "class_reports", label: "Class Reports", icon: BarChart3 },
    { id: "register", label: "Attendance Reports", icon: ClipboardCheck },
    { id: "analytics", label: "System Performance", icon: Activity },
  ],
  hod: [
    { id: "class_reports", label: "Class Reports", icon: BarChart3 },
    { id: "register", label: "Attendance Reports", icon: ClipboardCheck },
  ],
  teacher: [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "live", label: "Take Attendance", icon: Camera },
    { id: "register", label: "Attendance Reports", icon: ClipboardCheck },
    { id: "students", label: "Students", icon: Users },
  ],
  student: [{ id: "student_portal", label: "My Attendance", icon: GraduationCap }],
};

const ROLE_META = {
  admin: { label: "Administrator", icon: ShieldCheck, cls: "bg-slate-900 text-white" },
  hod: { label: "Head of Department", icon: Building2, cls: "bg-indigo-600 text-white" },
  teacher: { label: "Teacher", icon: UserCheck, cls: "bg-indigo-600 text-white" },
  student: { label: "Student", icon: GraduationCap, cls: "bg-emerald-600 text-white" },
};

export default function Navbar({
  activeTab,
  setActiveTab,
  user,
  onLogout,
  health,
}) {
  const role = user?.role || "teacher";
  const tabs = ROLE_TABS[role] || ROLE_TABS.teacher;
  const meta = ROLE_META[role] || ROLE_META.teacher;
  const RoleIcon = meta.icon;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur print:hidden">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <img
            src="/demo_media/logo.png"
            alt="SmartAttend Logo"
            className="h-10 w-10 rounded-xl object-cover shadow-sm shadow-indigo-200"
          />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                SmartAttend
              </h1>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  health?.status === "ok"
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-amber-50 text-amber-700"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    health?.status === "ok" ? "bg-emerald-500" : "bg-amber-400"
                  }`}
                />
                {health?.status === "ok" ? "System Online" : "Connecting..."}
              </span>
            </div>
            <p className="hidden text-xs text-slate-500 sm:block">
              Campus Attendance & Monitoring Portal
            </p>
          </div>
        </div>

        {/* Role-based Navigation */}
        <nav className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                  active
                    ? "bg-white text-indigo-700 shadow-sm"
                    : "text-slate-600 hover:bg-white/60 hover:text-slate-900"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Signed-in User Profile & Sign Out */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-lg ${meta.cls}`}
            >
              <RoleIcon className="h-3.5 w-3.5" />
            </span>
            <div className="hidden text-left sm:block">
              <p className="max-w-[150px] truncate text-xs font-bold leading-none text-slate-900">
                {user?.full_name || "User"}
              </p>
              <p className="mt-0.5 text-[10px] font-semibold text-slate-500">
                {meta.label}
              </p>
            </div>
          </div>
          <button
            onClick={onLogout}
            title="Sign out"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Sign Out</span>
          </button>
        </div>
      </div>
    </header>
  );
}
