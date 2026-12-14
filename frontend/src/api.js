const JSON_HEADERS = { "Content-Type": "application/json" };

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
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }).then(handleRes),
  health: () => fetch("/api/health").then(handleRes),
  getDashboard: (classId) =>
    fetch(classId ? `/api/dashboard?class_id=${classId}` : "/api/dashboard").then(handleRes),
  getClasses: () => fetch("/api/classes").then(handleRes),
  createClass: (payload) =>
    fetch("/api/classes", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }).then(handleRes),
  deleteClass: (id) =>
    fetch(`/api/classes/${id}`, { method: "DELETE" }).then(handleRes),
  getStudents: (classId) =>
    fetch(classId ? `/api/students?class_id=${classId}` : "/api/students").then(handleRes),
  getStudentAttendance: (studentId) =>
    fetch(`/api/students/${studentId}/attendance`).then(handleRes),
  enrollUpload: (formData) =>
    fetch("/api/students/enroll", { method: "POST", body: formData }).then(handleRes),
  enrollWebcam: (payload) =>
    fetch("/api/students/enroll-webcam", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }).then(handleRes),
  deleteStudent: (id) =>
    fetch(`/api/students/${id}`, { method: "DELETE" }).then(handleRes),
  getDemoFrames: () => fetch("/api/demo/frames").then(handleRes),
  runQuickDemo: (payload) =>
    fetch("/api/attendance/quick-demo", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }).then(handleRes),
  recognizeFrame: (payload) =>
    fetch("/api/attendance/recognize-frame", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }).then(handleRes),
  runWebcamSession: (payload) =>
    fetch("/api/attendance/webcam-session", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }).then(handleRes),
  uploadAttendance: (formData) =>
    fetch("/api/attendance/upload", { method: "POST", body: formData }).then(handleRes),
  getSessions: (classId) =>
    fetch(classId ? `/api/sessions?class_id=${classId}` : "/api/sessions").then(handleRes),
  getSessionDetail: (id) => fetch(`/api/sessions/${id}`).then(handleRes),
  overrideAttendance: (recordId, status) =>
    fetch(`/api/attendance/${recordId}`, {
      method: "PATCH",
      headers: JSON_HEADERS,
      body: JSON.stringify({ status }),
    }).then(handleRes),
  getAnalytics: (classId, modelType) =>
    fetch(`/api/analytics?class_id=${classId}&model_type=${modelType}`).then(handleRes),
};
