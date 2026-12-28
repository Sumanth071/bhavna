import { useEffect, useState } from "react";
import { api } from "./api";
import LoginView from "./components/LoginView";
import Navbar from "./components/Navbar";
import DashboardView from "./components/DashboardView";
import UserManagementView from "./components/UserManagementView";
import ClassReportsView from "./components/ClassReportsView";
import LiveClassroomView from "./components/LiveClassroomView";
import AttendanceRegisterView from "./components/AttendanceRegisterView";
import StudentDatabaseView from "./components/StudentDatabaseView";
import StudentPortalView from "./components/StudentPortalView";
import AnalyticsView from "./components/AnalyticsView";

const STORAGE_KEY = "smartattend_user_v2";

function defaultTabForRole(role) {
  if (role === "student") return "student_portal";
  if (role === "hod") return "class_reports";
  return "dashboard";
}

export default function App() {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [activeTab, setActiveTab] = useState(() => defaultTabForRole(user?.role));
  const [liveInitialMode, setLiveInitialMode] = useState("webcam");
  const [health, setHealth] = useState(null);
  const [classes, setClasses] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState(1);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [rolePermissions, setRolePermissions] = useState({});

  const loadRolePermissions = () => {
    api.getRolePermissions().then(setRolePermissions).catch(console.error);
  };

  const loadClasses = () => {
    api
      .getClasses()
      .then((list) => {
        setClasses(list);
        if (list.length > 0 && !list.some((c) => c.id === selectedClassId)) {
          setSelectedClassId(list[0].id);
        }
      })
      .catch(console.error);
  };

  useEffect(() => {
    api.health().then(setHealth).catch(console.error);
    loadClasses();
    loadRolePermissions();
  }, []);

  const handleLoginSuccess = (loggedUser, perms) => {
    setUser(loggedUser);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(loggedUser));
    } catch {
      // ignore storage errors
    }
    if (loggedUser.class_id) setSelectedClassId(loggedUser.class_id);
    const allowed = perms?.allowed_tabs;
    const def = defaultTabForRole(loggedUser.role);
    setActiveTab(
      Array.isArray(allowed) && allowed.length > 0 && !allowed.includes(def)
        ? allowed[0]
        : def
    );
    loadRolePermissions();
  };

  const handleLogout = () => {
    setUser(null);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  if (!user) {
    return <LoginView onLoginSuccess={handleLoginSuccess} />;
  }

  const role = user.role || "teacher";

  const handleNavigate = (tab, mode) => {
    if (mode) setLiveInitialMode(mode);
    setActiveTab(tab);
  };

  const handleSessionComplete = (sessionId) => {
    setActiveSessionId(sessionId);
    loadClasses();
    setRefreshKey((k) => k + 1);
  };

  const handleDataChanged = () => {
    loadClasses();
    setRefreshKey((k) => k + 1);
  };

  const handleSelectSessionFromDashboard = (sessionId, classId) => {
    if (classId) setSelectedClassId(classId);
    setActiveSessionId(sessionId);
    setActiveTab("register");
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        user={user}
        onLogout={handleLogout}
        health={health}
        rolePermissions={rolePermissions}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {activeTab === "dashboard" && (role === "admin" || role === "teacher") && (
          <DashboardView
            role={role}
            classes={classes}
            selectedClassId={selectedClassId}
            setSelectedClassId={setSelectedClassId}
            onNavigate={handleNavigate}
            onSelectSession={handleSelectSessionFromDashboard}
            refreshKey={refreshKey}
          />
        )}

        {activeTab === "users" && role === "admin" && (
          <UserManagementView
            classes={classes}
            currentUser={user}
            onPermissionsChanged={loadRolePermissions}
          />
        )}

        {activeTab === "class_reports" && (role === "admin" || role === "hod") && (
          <ClassReportsView
            selectedClassId={selectedClassId}
            setSelectedClassId={setSelectedClassId}
          />
        )}

        {activeTab === "live" && role === "teacher" && (
          <LiveClassroomView
            classes={classes}
            selectedClassId={selectedClassId}
            setSelectedClassId={setSelectedClassId}
            initialMode={liveInitialMode}
            onSessionComplete={handleSessionComplete}
            onStudentsChanged={handleDataChanged}
          />
        )}

        {activeTab === "register" &&
          (role === "admin" || role === "hod" || role === "teacher") && (
            <AttendanceRegisterView
              role={role}
              classes={classes}
              selectedClassId={selectedClassId}
              setSelectedClassId={setSelectedClassId}
              activeSessionId={activeSessionId}
              setActiveSessionId={setActiveSessionId}
              onSessionDeleted={handleDataChanged}
            />
          )}

        {activeTab === "students" && (role === "admin" || role === "teacher") && (
          <StudentDatabaseView
            role={role}
            classes={classes}
            selectedClassId={selectedClassId}
            setSelectedClassId={setSelectedClassId}
            onStudentsChanged={handleDataChanged}
          />
        )}

        {activeTab === "student_portal" && role === "student" && (
          <StudentPortalView classes={classes} initialStudentId={user.student_id} />
        )}

        {activeTab === "analytics" && role === "admin" && (
          <AnalyticsView classes={classes} selectedClassId={selectedClassId} />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-400 print:hidden">
        SmartAttend · Institutional Attendance & Monitoring Suite
      </footer>
    </div>
  );
}
