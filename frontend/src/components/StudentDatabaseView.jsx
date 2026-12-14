import { useEffect, useRef, useState } from "react";
import {
  BookPlus,
  Camera,
  Eye,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  X,
} from "lucide-react";
import { api } from "../api";

const AUG_LABELS = [
  "CLAHE Enhanced",
  "Illumination +15%",
  "Rotation +10°",
  "Rotation -10°",
  "Horizontal Flip",
  "Zoom Scale (1.14x)",
  "Gaussian Noise",
  "Perspective Tilt",
];

export default function StudentDatabaseView({
  role,
  classes,
  selectedClassId,
  setSelectedClassId,
  onStudentsChanged,
}) {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [inspectStudent, setInspectStudent] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [showClassModal, setShowClassModal] = useState(false);

  // Enrollment form state
  const [rollNo, setRollNo] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [enrollMode, setEnrollMode] = useState("upload"); // upload | webcam
  const [file, setFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [errMsg, setErrMsg] = useState("");

  // New class form state
  const [clsCode, setClsCode] = useState("");
  const [clsName, setClsName] = useState("");
  const [clsFaculty, setClsFaculty] = useState("");
  const [clsRoom, setClsRoom] = useState("CCTV-LH-205");
  const [clsSchedule, setClsSchedule] = useState("Mon-Fri · 10:00 AM - 11:00 AM");
  const [clsErr, setClsErr] = useState("");

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [snapshotB64, setSnapshotB64] = useState("");

  const activeClass = classes.find((c) => c.id === selectedClassId);

  const loadStudents = async () => {
    setLoading(true);
    try {
      const list = await api.getStudents(selectedClassId);
      setStudents(list);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStudents();
  }, [selectedClassId]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  const startCamera = async () => {
    setErrMsg("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      streamRef.current = stream;
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setErrMsg("Camera unavailable. Please switch to Photo Upload.");
    }
  };

  const captureSnapshot = () => {
    if (!videoRef.current) return;
    const v = videoRef.current;
    const c = document.createElement("canvas");
    c.width = v.videoWidth || 640;
    c.height = v.videoHeight || 480;
    c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
    setSnapshotB64(c.toDataURL("image/jpeg", 0.92));
  };

  const closeModal = () => {
    stopCamera();
    setShowModal(false);
    setErrMsg("");
    setFile(null);
    setSnapshotB64("");
  };

  const handleEnrollSubmit = async (e) => {
    e.preventDefault();
    if (!rollNo.trim() || !name.trim()) {
      setErrMsg("Roll No and Full Name are required.");
      return;
    }
    setErrMsg("");
    setSubmitting(true);
    try {
      if (enrollMode === "upload") {
        if (!file) {
          setErrMsg("Please select a face photo.");
          setSubmitting(false);
          return;
        }
        const fd = new FormData();
        fd.append("class_id", String(selectedClassId));
        fd.append("roll_no", rollNo.trim());
        fd.append("name", name.trim());
        fd.append("email", email.trim());
        fd.append("file", file);
        await api.enrollUpload(fd);
      } else {
        if (!snapshotB64) {
          setErrMsg("Please capture a camera snapshot first.");
          setSubmitting(false);
          return;
        }
        await api.enrollWebcam({
          class_id: selectedClassId,
          roll_no: rollNo.trim(),
          name: name.trim(),
          email: email.trim(),
          image_base64: snapshotB64,
        });
      }
      setRollNo("");
      setName("");
      setEmail("");
      closeModal();
      await loadStudents();
      onStudentsChanged?.();
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateClass = async (e) => {
    e.preventDefault();
    setClsErr("");
    try {
      const created = await api.createClass({
        code: clsCode,
        name: clsName,
        faculty: clsFaculty,
        room: clsRoom,
        schedule: clsSchedule,
      });
      setClsCode("");
      setClsName("");
      setClsFaculty("");
      setShowClassModal(false);
      onStudentsChanged?.();
      setSelectedClassId(created.id);
    } catch (err) {
      setClsErr(err.message);
    }
  };

  const handleDeleteClass = async () => {
    if (!activeClass || classes.length <= 1) return;
    if (
      !window.confirm(
        `Delete class ${activeClass.code} (${activeClass.name}) and all its students/sessions?`
      )
    )
      return;
    try {
      await api.deleteClass(activeClass.id);
      onStudentsChanged?.();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDelete = async (st) => {
    if (!window.confirm(`Remove ${st.name} (${st.roll_no}) from database?`)) return;
    try {
      await api.deleteStudent(st.id);
      await loadStudents();
      onStudentsChanged?.();
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(Number(e.target.value))}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
          <span className="rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-600">
            {students.length} Enrolled · {students.length * 8} Augmented Samples
          </span>
          {activeClass && (
            <span className="hidden text-xs text-slate-500 xl:inline">
              {activeClass.faculty} · {activeClass.room}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {role === "admin" && (
            <>
              <button
                onClick={() => setShowClassModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <BookPlus className="h-4 w-4 text-indigo-600" />
                New Class
              </button>
              {classes.length > 1 && (
                <button
                  onClick={handleDeleteClass}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Class
                </button>
              )}
            </>
          )}
          <button
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-700"
          >
            <UserPlus className="h-4 w-4" />
            Enroll New Student
          </button>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
          Loading enrolled student gallery...
        </div>
      ) : students.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-sm font-semibold text-slate-700">
            No students enrolled in this class yet.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Click "Enroll New Student" to add student faces via photo upload or live webcam.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {students.map((st) => (
            <div
              key={st.id}
              className="group overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-indigo-200 hover:shadow-md"
            >
              <div className="flex items-start gap-4">
                <img
                  src={st.photo_path}
                  alt={st.name}
                  className="h-20 w-20 shrink-0 rounded-xl border border-slate-200 object-cover"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-indigo-700">
                      {st.roll_no}
                    </span>
                    {st.is_demo === 1 && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                        Demo
                      </span>
                    )}
                  </div>
                  <h3 className="mt-0.5 truncate text-sm font-bold text-slate-900">
                    {st.name}
                  </h3>
                  <p className="truncate text-[11px] text-slate-500">{st.email}</p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                      <Sparkles className="h-3 w-3" />
                      {st.augmentation_count} Augmentations
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <button
                  onClick={() => setInspectStudent(st)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                >
                  <Eye className="h-3.5 w-3.5" />
                  View Augmentations
                </button>
                <button
                  onClick={() => handleDelete(st)}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Augmentation Inspector Modal */}
      {inspectStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Preprocessing & Data Augmentation Pipeline — {inspectStudent.name}
                </h3>
                <p className="text-xs text-slate-500">
                  Roll No: {inspectStudent.roll_no} · Perspective alignment, CLAHE
                  illumination correction & synthetic pose/noise variants
                </p>
              </div>
              <button
                onClick={() => setInspectStudent(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {inspectStudent.augmented_paths.map((url, idx) => (
                <div
                  key={idx}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                >
                  <img
                    src={url}
                    alt={AUG_LABELS[idx] || `Aug ${idx + 1}`}
                    className="aspect-square w-full object-cover"
                  />
                  <div className="px-2 py-1.5 text-center text-[11px] font-semibold text-slate-700">
                    {AUG_LABELS[idx] || `Variant ${idx + 1}`}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Create New Class Modal */}
      {showClassModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Create New Classroom
              </h3>
              <button
                onClick={() => setShowClassModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateClass} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Class Code *
                  </label>
                  <input
                    required
                    value={clsCode}
                    onChange={(e) => setClsCode(e.target.value)}
                    placeholder="e.g. AIDS-2A"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    CCTV Room
                  </label>
                  <input
                    value={clsRoom}
                    onChange={(e) => setClsRoom(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Subject / Class Name *
                </label>
                <input
                  required
                  value={clsName}
                  onChange={(e) => setClsName(e.target.value)}
                  placeholder="e.g. Machine Learning & Vision"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Faculty Name *
                </label>
                <input
                  required
                  value={clsFaculty}
                  onChange={(e) => setClsFaculty(e.target.value)}
                  placeholder="e.g. Dr. M. Srinivas"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Schedule
                </label>
                <input
                  value={clsSchedule}
                  onChange={(e) => setClsSchedule(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
              {clsErr && (
                <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {clsErr}
                </p>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowClassModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
                >
                  Create Class
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Enroll New Student Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Enroll Student into Face Database
              </h3>
              <button
                onClick={closeModal}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleEnrollSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Roll Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={rollNo}
                    onChange={(e) => setRollNo(e.target.value)}
                    placeholder="e.g. 23481A54B1"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. K. Ananya"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Institutional Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@srgec.edu.in"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    stopCamera();
                    setEnrollMode("upload");
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold ${
                    enrollMode === "upload"
                      ? "bg-white text-indigo-700 shadow-sm"
                      : "text-slate-600"
                  }`}
                >
                  <Upload className="h-3.5 w-3.5" />
                  Photo Upload
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEnrollMode("webcam");
                    startCamera();
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold ${
                    enrollMode === "webcam"
                      ? "bg-white text-indigo-700 shadow-sm"
                      : "text-slate-600"
                  }`}
                >
                  <Camera className="h-3.5 w-3.5" />
                  Webcam Capture
                </button>
              </div>

              {enrollMode === "upload" ? (
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-5 text-center hover:border-indigo-400">
                  <Plus className="mb-1 h-5 w-5 text-indigo-600" />
                  <span className="text-xs font-semibold text-slate-700">
                    {file ? file.name : "Choose a clear front-facing student photo"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                  />
                </label>
              ) : (
                <div className="space-y-2">
                  {snapshotB64 ? (
                    <div className="overflow-hidden rounded-xl border border-slate-200">
                      <img
                        src={snapshotB64}
                        alt="Captured snapshot"
                        className="aspect-video w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setSnapshotB64("")}
                        className="w-full bg-slate-100 py-1.5 text-xs font-semibold text-slate-700"
                      >
                        Retake Photo
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className="aspect-video w-full rounded-xl bg-black object-cover"
                      />
                      <button
                        type="button"
                        onClick={captureSnapshot}
                        className="w-full rounded-xl bg-slate-900 py-2 text-xs font-bold text-white"
                      >
                        Capture Face Snapshot
                      </button>
                    </div>
                  )}
                </div>
              )}

              {errMsg && (
                <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {errMsg}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {submitting ? "Generating Embeddings..." : "Enroll & Extract Features"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
