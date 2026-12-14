import { useEffect, useState } from "react";
import { api } from "./api";
import LoginView from "./components/LoginView";
import Navbar from "./components/Navbar";
import DashboardView from "./components/DashboardView";
import LiveClassroomView from "./components/LiveClassroomView";
import AttendanceRegisterView from "./components/AttendanceRegisterView";
import StudentDatabaseView from "./components/StudentDatabaseView";
import StudentPortalView from "./components/StudentPortalView";
import AnalyticsView from "./components/AnalyticsView";

const STORAGE_KEY = "smartattend_user_v1";

export default function App() {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [activeTab, setActiveTab] = useState(() =>
    user?.role === "student" ? "student_portal" : "dashboard"
  );
  const [liveInitialMode, setLiveInitialMode] = useState("quick_demo");
  const [health, setHealth] = useState(null);
  const [classes, setClasses] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState(1);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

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
  }, []);

  const handleLoginSuccess = (loggedUser) => {
    setUser(loggedUser);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(loggedUser));
    } catch {
      // ignore storage errors
    }
    if (loggedUser.class_id) setSelectedClassId(loggedUser.class_id);
    setActiveTab(loggedUser.role === "student" ? "student_portal" : "dashboard");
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
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        user={user}
        onLogout={handleLogout}
        health={health}
      />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {activeTab === "dashboard" && role !== "student" && (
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

        {activeTab === "live" && role !== "student" && (
          <LiveClassroomView
            classes={classes}
            selectedClassId={selectedClassId}
            setSelectedClassId={setSelectedClassId}
            initialMode={liveInitialMode}
            onSessionComplete={handleSessionComplete}
            onStudentsChanged={handleDataChanged}
          />
        )}

        {activeTab === "register" && role !== "student" && (
          <AttendanceRegisterView
            classes={classes}
            selectedClassId={selectedClassId}
            setSelectedClassId={setSelectedClassId}
            activeSessionId={activeSessionId}
            setActiveSessionId={setActiveSessionId}
          />
        )}

        {activeTab === "students" && role !== "student" && (
          <StudentDatabaseView
            role={role}
            classes={classes}
            selectedClassId={selectedClassId}
            setSelectedClassId={setSelectedClassId}
            onStudentsChanged={handleDataChanged}
          />
        )}

        {activeTab === "student_portal" && (
          <StudentPortalView
            classes={classes}
            initialStudentId={user.student_id}
          />
        )}

        {activeTab === "analytics" && (
          <AnalyticsView
            classes={classes}
            selectedClassId={selectedClassId}
            health={health}
          />
        )}
      </main>
    </div>
  );
}
