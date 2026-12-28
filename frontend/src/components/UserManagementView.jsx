import { useEffect, useMemo, useState } from "react";
import {
  Building2,
  Edit3,
  GraduationCap,
  KeyRound,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  Sliders,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { api } from "../api";

const ROLE_BADGE = {
  admin: { label: "Admin", cls: "bg-slate-900 text-white", icon: ShieldCheck },
  hod: { label: "HOD", cls: "bg-indigo-100 text-indigo-800", icon: Building2 },
  teacher: { label: "Teacher", cls: "bg-sky-100 text-sky-800", icon: UserCheck },
};

const ROLE_TAB_CATALOG = {
  hod: [
    { id: "class_reports", label: "Class Reports" },
    { id: "register", label: "Attendance Reports" },
  ],
  teacher: [
    { id: "dashboard", label: "Dashboard" },
    { id: "live", label: "Take Attendance" },
    { id: "register", label: "Attendance Reports" },
    { id: "students", label: "Students" },
  ],
  student: [{ id: "student_portal", label: "My Attendance Portal" }],
};

export default function UserManagementView({
  classes,
  currentUser,
  onPermissionsChanged,
}) {
  const [subTab, setSubTab] = useState("staff"); // staff | students | roles
  const [users, setUsers] = useState([]);
  const [studentAccounts, setStudentAccounts] = useState([]);
  const [rolePerms, setRolePerms] = useState({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");

  // Staff modal
  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState("teacher");
  const [classId, setClassId] = useState("");
  const [password, setPassword] = useState("");
  const [errMsg, setErrMsg] = useState("");
  const [saving, setSaving] = useState(false);

  // Student password reset modal
  const [resetStudent, setResetStudent] = useState(null);
  const [resetPw, setResetPw] = useState("");
  const [resetErr, setResetErr] = useState("");
  const [resetSaving, setResetSaving] = useState(false);

  const loadAll = () => {
    setLoading(true);
    Promise.all([
      api.getUsers(),
      api.getStudentAccounts(),
      api.getRolePermissions(),
    ])
      .then(([uList, sList, rp]) => {
        setUsers(uList);
        setStudentAccounts(sList);
        setRolePerms(rp);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadAll();
  }, []);

  const openCreate = () => {
    setEditingUser(null);
    setUsername("");
    setFullName("");
    setRole("teacher");
    setClassId(classes[0]?.id ? String(classes[0].id) : "");
    setPassword("");
    setErrMsg("");
    setShowModal(true);
  };

  const openEdit = (u) => {
    setEditingUser(u);
    setUsername(u.username);
    setFullName(u.full_name);
    setRole(u.role);
    setClassId(u.class_id ? String(u.class_id) : "");
    setPassword("");
    setErrMsg("");
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrMsg("");
    setSaving(true);
    try {
      const payload = {
        username: username.trim(),
        full_name: fullName.trim(),
        role,
        class_id: role === "teacher" && classId ? Number(classId) : null,
      };
      if (editingUser) {
        if (password.trim()) payload.password = password.trim();
        await api.updateUser(editingUser.id, payload);
      } else {
        if (!password.trim()) {
          setErrMsg("Password is required for new users.");
          setSaving(false);
          return;
        }
        payload.password = password.trim();
        await api.createUser(payload);
      }
      setShowModal(false);
      loadAll();
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (u) => {
    if (u.id === currentUser?.id) {
      alert("You cannot delete your currently signed-in account.");
      return;
    }
    if (!window.confirm(`Delete user ${u.full_name} (${u.username})?`)) return;
    try {
      await api.deleteUser(u.id);
      loadAll();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleResetStudentPw = async (e) => {
    e.preventDefault();
    if (!resetStudent || !resetPw.trim()) return;
    setResetErr("");
    setResetSaving(true);
    try {
      await api.resetStudentPassword(resetStudent.id, resetPw.trim());
      setResetStudent(null);
      setResetPw("");
      loadAll();
    } catch (err) {
      setResetErr(err.message);
    } finally {
      setResetSaving(false);
    }
  };

  const handleToggleRoleEnabled = async (roleKey) => {
    const cur = rolePerms[roleKey];
    if (!cur) return;
    try {
      const updated = await api.updateRolePermission(roleKey, {
        is_enabled: !cur.is_enabled,
        allowed_tabs: cur.allowed_tabs,
        can_change_password: cur.can_change_password,
      });
      setRolePerms((prev) => ({ ...prev, [roleKey]: updated }));
      onPermissionsChanged?.();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleToggleRoleTab = async (roleKey, tabId) => {
    const cur = rolePerms[roleKey];
    if (!cur) return;
    const has = cur.allowed_tabs.includes(tabId);
    const nextTabs = has
      ? cur.allowed_tabs.filter((t) => t !== tabId)
      : [...cur.allowed_tabs, tabId];
    try {
      const updated = await api.updateRolePermission(roleKey, {
        is_enabled: cur.is_enabled,
        allowed_tabs: nextTabs,
        can_change_password: cur.can_change_password,
      });
      setRolePerms((prev) => ({ ...prev, [roleKey]: updated }));
      onPermissionsChanged?.();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleToggleRoleChangePw = async (roleKey) => {
    const cur = rolePerms[roleKey];
    if (!cur) return;
    try {
      const updated = await api.updateRolePermission(roleKey, {
        is_enabled: cur.is_enabled,
        allowed_tabs: cur.allowed_tabs,
        can_change_password: !cur.can_change_password,
      });
      setRolePerms((prev) => ({ ...prev, [roleKey]: updated }));
      onPermissionsChanged?.();
    } catch (err) {
      alert(err.message);
    }
  };

  const filtered = useMemo(() => {
    return users.filter((u) => {
      const matchRole = roleFilter === "all" || u.role === roleFilter;
      const q = search.trim().toLowerCase();
      const matchQ =
        !q ||
        u.full_name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q);
      return matchRole && matchQ;
    });
  }, [users, search, roleFilter]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return studentAccounts.filter(
      (s) =>
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.roll_no.toLowerCase().includes(q) ||
        (s.class_code || "").toLowerCase().includes(q)
    );
  }, [studentAccounts, search]);

  const counts = useMemo(() => {
    return {
      total: users.length,
      admin: users.filter((u) => u.role === "admin").length,
      hod: users.filter((u) => u.role === "hod").length,
      teacher: users.filter((u) => u.role === "teacher").length,
      students: studentAccounts.length,
    };
  }, [users, studentAccounts]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            System Admin · Users, Passwords & Role Access Control
          </h2>
          <p className="text-xs text-slate-500">
            Manage all staff & student login credentials, monitor last login activity,
            reset passwords, and control role permissions
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
            {[
              { id: "staff", label: "Staff Accounts", icon: Users },
              { id: "students", label: "Student Logins", icon: GraduationCap },
              { id: "roles", label: "Role Access Control", icon: Sliders },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  onClick={() => setSubTab(t.id)}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                    subTab === t.id
                      ? "bg-white text-indigo-700 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
          {subTab === "staff" && (
            <button
              onClick={openCreate}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              Add Staff Account
            </button>
          )}
        </div>
      </div>

      {/* Role Summary Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Staff Accounts</p>
            <Users className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-slate-900">{counts.total}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Administrators</p>
            <ShieldCheck className="h-4 w-4 text-slate-700" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-slate-900">{counts.admin}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">HOD Accounts</p>
            <Building2 className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-slate-900">{counts.hod}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Teachers</p>
            <UserCheck className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-slate-900">{counts.teacher}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Student Logins</p>
            <GraduationCap className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-slate-900">{counts.students}</p>
        </div>
      </div>

      {/* Staff Accounts Table */}
      {subTab === "staff" && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div className="relative w-full max-w-xs">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or email..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
              {["all", "admin", "hod", "teacher"].map((r) => (
                <button
                  key={r}
                  onClick={() => setRoleFilter(r)}
                  className={`rounded-lg px-3 py-1.5 uppercase transition ${
                    roleFilter === r
                      ? "bg-white text-indigo-700 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="p-8 text-center text-xs text-slate-500">Loading users...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Full Name</th>
                    <th className="px-4 py-3">Email / Username</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Primary Class</th>
                    <th className="px-4 py-3">Last Login</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((u) => {
                    const badge = ROLE_BADGE[u.role] || ROLE_BADGE.teacher;
                    const Icon = badge.icon;
                    return (
                      <tr key={u.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5 font-semibold text-slate-900">
                          {u.full_name}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-slate-600">
                          {u.username}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}
                          >
                            <Icon className="h-3 w-3" />
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-slate-600">
                          {u.class_code
                            ? `${u.class_code} · ${u.class_name}`
                            : "All / Department"}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-[11px] text-slate-500">
                          {u.last_login_at
                            ? new Date(u.last_login_at).toLocaleString()
                            : "Never"}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              onClick={() => openEdit(u)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              <Edit3 className="h-3 w-3" />
                              Edit / Reset PW
                            </button>
                            <button
                              onClick={() => handleDelete(u)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3 w-3" />
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Student Logins Monitoring & Password Reset */}
      {subTab === "students" && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div className="relative w-full max-w-xs">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student name, roll no, class..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
            </div>
            <span className="text-xs text-slate-500">
              {filteredStudents.length} student login accounts
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Roll No (Login ID)</th>
                  <th className="px-4 py-3">Student Name</th>
                  <th className="px-4 py-3">Class</th>
                  <th className="px-4 py-3">Current / Initial Password</th>
                  <th className="px-4 py-3">Last Login</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStudents.map((st) => (
                  <tr key={st.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-mono font-bold text-indigo-700">
                      {st.roll_no}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {st.name}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {st.class_code} · {st.class_name}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-700">
                      <span className="rounded bg-slate-100 px-2 py-0.5">
                        {st.initial_password || "student123"}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                      {st.last_login_at
                        ? new Date(st.last_login_at).toLocaleString()
                        : "Never"}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        onClick={() => {
                          setResetStudent(st);
                          setResetPw("");
                          setResetErr("");
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                      >
                        <KeyRound className="h-3 w-3" />
                        Reset Password
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Role Access Control */}
      {subTab === "roles" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {["hod", "teacher", "student"].map((rKey) => {
            const rp = rolePerms[rKey] || {
              is_enabled: true,
              allowed_tabs: [],
              can_change_password: true,
            };
            const catalog = ROLE_TAB_CATALOG[rKey] || [];
            return (
              <div
                key={rKey}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div>
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="text-sm font-bold uppercase tracking-wide text-slate-900">
                        {rKey} Role
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Control login & module access
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleRoleEnabled(rKey)}
                      className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                        rp.is_enabled
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-rose-100 text-rose-700"
                      }`}
                    >
                      {rp.is_enabled ? "Login Enabled" : "Login Disabled"}
                    </button>
                  </div>

                  <div className="mt-4 space-y-2.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Allowed Modules
                    </p>
                    {catalog.map((tab) => {
                      const checked = rp.allowed_tabs?.includes(tab.id);
                      return (
                        <label
                          key={tab.id}
                          className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <span>{tab.label}</span>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleRoleTab(rKey, tab.id)}
                            className="h-4 w-4 accent-indigo-600"
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-4 border-t border-slate-100 pt-3">
                  <label className="flex cursor-pointer items-center justify-between text-xs font-semibold text-slate-700">
                    <span className="flex items-center gap-1.5">
                      <Lock className="h-3.5 w-3.5 text-indigo-600" />
                      Allow Self Password Change
                    </span>
                    <input
                      type="checkbox"
                      checked={rp.can_change_password}
                      onChange={() => handleToggleRoleChangePw(rKey)}
                      className="h-4 w-4 accent-indigo-600"
                    />
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Reset Student Password Modal */}
      {resetStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Reset Student Password
                </h3>
                <p className="text-xs text-slate-500">
                  {resetStudent.name} ({resetStudent.roll_no})
                </p>
              </div>
              <button
                onClick={() => setResetStudent(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleResetStudentPw} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  New Password *
                </label>
                <input
                  type="text"
                  required
                  value={resetPw}
                  onChange={(e) => setResetPw(e.target.value)}
                  placeholder="Enter new password"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
              {resetErr && (
                <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {resetErr}
                </p>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResetStudent(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetSaving}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {resetSaving ? "Resetting..." : "Reset Password"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create / Edit User Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingUser ? "Edit User Account" : "Create User Account"}
              </h3>
              <button
                onClick={() => setShowModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Full Name *
                </label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Prof. R. Venkatesh"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Login Email / Username *
                </label>
                <input
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. venkatesh@campus.edu"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Role *
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="teacher">Teacher</option>
                    <option value="hod">HOD</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>

                {role === "teacher" && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Assigned Class
                    </label>
                    <select
                      value={classId}
                      onChange={(e) => setClassId(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="">All Classes</option>
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {editingUser ? "New Password (leave blank to keep current)" : "Password *"}
                </label>
                <input
                  type="password"
                  required={!editingUser}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              {errMsg && (
                <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {errMsg}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {saving ? "Saving..." : editingUser ? "Save Changes" : "Create User"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
