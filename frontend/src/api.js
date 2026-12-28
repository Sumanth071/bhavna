function getAuthHeaders(extra = {}) {
  const headers = { ...extra };
  try {
    const raw = localStorage.getItem("smartattend_user_v2");
    if (raw) {
      const u = JSON.parse(raw);
      if (u?.role) headers["X-User-Role"] = u.role;
    }
  } catch {
    // ignore storage errors
  }
  return headers;
}

async function handleRes(res) {
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) msg = data.detail;
    } catch {
      // ignore parse error
    }
    throw new Error(msg);
  }
  return res.json();
}

export const api = {
  login: (payload) =>
    fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).then(handleRes),

  changePassword: (payload) =>
    fetch("/api/auth/change-password", {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    }).then(handleRes),

  getRolePermissions: () =>
    fetch("/api/roles/permissions", { headers: getAuthHeaders() }).then(handleRes),

  updateRolePermission: (role, payload) =>
    fetch(`/api/roles/permissions/${role}`, {
      method: "PUT",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    }).then(handleRes),

  health: () => fetch("/api/health", { headers: getAuthHeaders() }).then(handleRes),
  getDashboard: (classId) =>
    fetch(classId ? `/api/dashboard?class_id=${classId}` : "/api/dashboard", {
      headers: getAuthHeaders(),
    }).then(handleRes),
  getClassReports: (classId) =>
    fetch(
      classId ? `/api/reports/classes?class_id=${classId}` : "/api/reports/classes",
      { headers: getAuthHeaders() }
    ).then(handleRes),

  // Users CRUD (Admin)
  getUsers: () => fetch("/api/users", { headers: getAuthHeaders() }).then(handleRes),
  createUser: (payload) =>
    fetch("/api/users", {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    }).then(handleRes),
  updateUser: (id, payload) =>
    fetch(`/api/users/${id}`, {
      method: "PUT",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    }).then(handleRes),
  deleteUser: (id) =>
    fetch(`/api/users/${id}`, {
      method: "DELETE",
      headers: getAuthHeaders(),
    }).then(handleRes),

  // Classes CRUD
  getClasses: () => fetch("/api/classes", { headers: getAuthHeaders() }).then(handleRes),
  createClass: (payload) =>
    fetch("/api/classes", {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    }).then(handleRes),
  updateClass: (id, payload) =>
    fetch(`/api/classes/${id}`, {
      method: "PUT",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    }).then(handleRes),
  deleteClass: (id) =>
    fetch(`/api/classes/${id}`, {
      method: "DELETE",
      headers: getAuthHeaders(),
    }).then(handleRes),

  getStudentAccounts: () =>
    fetch("/api/students/accounts", { headers: getAuthHeaders() }).then(handleRes),
  resetStudentPassword: (studentId, newPassword) =>
    fetch(`/api/students/${studentId}/reset-password`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ new_password: newPassword }),
    }).then(handleRes),
  enrollExistingToClass: (classId, studentIds) =>
    fetch(`/api/classes/${classId}/enroll-existing`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ student_ids: studentIds }),
    }).then(handleRes),

  // Students CRUD
  getStudents: (classId) =>
    fetch(classId ? `/api/students?class_id=${classId}` : "/api/students", {
      headers: getAuthHeaders(),
    }).then(handleRes),
  getStudentAttendance: (studentId) =>
    fetch(`/api/students/${studentId}/attendance`, {
      headers: getAuthHeaders(),
    }).then(handleRes),
  enrollUpload: (formData) =>
    fetch("/api/students/enroll", {
      method: "POST",
      headers: getAuthHeaders(),
      body: formData,
    }).then(handleRes),
  enrollWebcam: (payload) =>
    fetch("/api/students/enroll-webcam", {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    }).then(handleRes),
  updateStudent: (id, payload) =>
    fetch(`/api/students/${id}`, {
      method: "PUT",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    }).then(handleRes),
  deleteStudent: (id) =>
    fetch(`/api/students/${id}`, {
      method: "DELETE",
      headers: getAuthHeaders(),
    }).then(handleRes),

  // Attendance & Sessions CRUD
  getDemoFrames: () =>
    fetch("/api/demo/frames", { headers: getAuthHeaders() }).then(handleRes),
  runQuickDemo: (payload) =>
    fetch("/api/attendance/quick-demo", {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    }).then(handleRes),
  recognizeFrame: (payload) =>
    fetch("/api/attendance/recognize-frame", {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    }).then(handleRes),
  runWebcamSession: (payload) =>
    fetch("/api/attendance/webcam-session", {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    }).then(handleRes),
  saveCustomReport: (payload) =>
    fetch("/api/attendance/save-report", {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    }).then(handleRes),
  submitSession: (id) =>
    fetch(`/api/sessions/${id}/submit`, {
      method: "POST",
      headers: getAuthHeaders(),
    }).then(handleRes),
  uploadAttendance: (formData) =>
    fetch("/api/attendance/upload", {
      method: "POST",
      headers: getAuthHeaders(),
      body: formData,
    }).then(handleRes),
  getSessions: (classId) =>
    fetch(classId ? `/api/sessions?class_id=${classId}` : "/api/sessions", {
      headers: getAuthHeaders(),
    }).then(handleRes),
  getSessionDetail: (id) =>
    fetch(`/api/sessions/${id}`, { headers: getAuthHeaders() }).then(handleRes),
  deleteSession: (id) =>
    fetch(`/api/sessions/${id}`, {
      method: "DELETE",
      headers: getAuthHeaders(),
    }).then(handleRes),
  overrideAttendance: (recordId, status) =>
    fetch(`/api/attendance/${recordId}`, {
      method: "PATCH",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ status }),
    }).then(handleRes),
  getAnalytics: (classId, modelType) =>
    fetch(`/api/analytics?class_id=${classId}&model_type=${modelType}`, {
      headers: getAuthHeaders(),
    }).then(handleRes),
};
