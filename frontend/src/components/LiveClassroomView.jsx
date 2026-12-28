import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
  Layers,
  Pause,
  Play,
  Save,
  Sliders,
  Sparkles,
  Upload,
  UserPlus,
  Video,
  X,
  XCircle,
} from "lucide-react";
import { api } from "../api";

export default function LiveClassroomView({
  classes,
  selectedClassId,
  setSelectedClassId,
  initialMode = "webcam",
  onSessionComplete,
  onStudentsChanged,
}) {
  const [modelType, setModelType] = useState("resnet50");
  const [usePca, setUsePca] = useState(true);
  const [threshold, setThreshold] = useState(0.65);
  const [minIntervals, setMinIntervals] = useState(3);
  const [captureMode, setCaptureMode] = useState(initialMode); // webcam | quick_demo | upload

  const [running, setRunning] = useState(false);
  const [progressText, setProgressText] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [sessionResult, setSessionResult] = useState(null);
  const [activeIntervalIdx, setActiveIntervalIdx] = useState(0);

  const [demoPreviewFrames, setDemoPreviewFrames] = useState([]);

  // Live Webcam state
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const scanTimerRef = useRef(null);
  const isScanningRef = useRef(false);
  const paramsRef = useRef({ selectedClassId, modelType, usePca, threshold });

  const [webcamActive, setWebcamActive] = useState(false);
  const [liveScanEnabled, setLiveScanEnabled] = useState(true);
  const [liveDetections, setLiveDetections] = useState(null);
  const [autoCapturing, setAutoCapturing] = useState(false);
  const [capturedCount, setCapturedCount] = useState(0);

  // Auto-generated editable report after stopping camera
  const liveFramesRef = useRef([]);
  const liveMatchedRef = useRef({});
  const [draftReport, setDraftReport] = useState(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState("");

  // Quick inline enroll from live webcam
  const [showQuickEnroll, setShowQuickEnroll] = useState(false);
  const [quickSnap, setQuickSnap] = useState("");
  const [quickRoll, setQuickRoll] = useState("");
  const [quickName, setQuickName] = useState("");
  const [quickErr, setQuickErr] = useState("");
  const [quickSaving, setQuickSaving] = useState(false);

  // Upload state
  const [selectedFiles, setSelectedFiles] = useState([]);

  useEffect(() => {
    paramsRef.current = { selectedClassId, modelType, usePca, threshold };
  }, [selectedClassId, modelType, usePca, threshold]);

  useEffect(() => {
    setCaptureMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    api.getDemoFrames().then(setDemoPreviewFrames).catch(() => {});
    return () => stopWebcam();
  }, []);

  const stopScanLoop = () => {
    if (scanTimerRef.current) {
      clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    setLiveScanEnabled(false);
  };

  const stopWebcam = async (generateReport = false) => {
    const finalSnap = generateReport ? grabWebcamBase64() : null;
    stopScanLoop();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setWebcamActive(false);
    setLiveDetections(null);

    if (generateReport) {
      const frames = [...liveFramesRef.current];
      if (frames.length === 0 && finalSnap) frames.push(finalSnap);
      const matchedMap = { ...liveMatchedRef.current };
      const nowStr = new Date().toLocaleString([], {
        dateStyle: "medium",
        timeStyle: "short",
      });
      try {
        const roster = await api.getStudents(paramsRef.current.selectedClassId);
        const records = roster.map((st) => {
          const hit = matchedMap[st.id];
          return {
            student_id: st.id,
            roll_no: st.roll_no,
            student_name: st.name,
            photo_path: st.photo_path,
            status: hit && hit.hits > 0 ? "Present" : "Absent",
            similarity: hit ? hit.maxSim : 0,
            manual_override: false,
          };
        });
        setDraftReport({
          class_id: paramsRef.current.selectedClassId,
          title: `Live Camera Session · ${nowStr}`,
          sessionTime: nowStr,
          frames,
          records,
        });
        setSaveSuccessMsg("");
      } catch (err) {
        setErrorMsg(err.message);
      }
    }
  };

  const grabWebcamBase64 = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth || !v.videoHeight) return null;
    const off = document.createElement("canvas");
    off.width = v.videoWidth;
    off.height = v.videoHeight;
    off.getContext("2d").drawImage(v, 0, 0, off.width, off.height);
    return off.toDataURL("image/jpeg", 0.9);
  };

  const drawOverlayBoxes = (detections) => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video || !video.videoWidth || !video.videoHeight) return;

    const cw = video.clientWidth || video.videoWidth;
    const ch = video.clientHeight || video.videoHeight;
    canvas.width = cw;
    canvas.height = ch;

    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, cw, ch);
    if (!detections || detections.length === 0) return;

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const scale = Math.min(cw / vw, ch / vh);
    const offsetX = (cw - vw * scale) / 2;
    const offsetY = (ch - vh * scale) / 2;

    detections.forEach((d) => {
      const [bx, by, bw, bh] = d.bbox;
      const x = offsetX + bx * scale;
      const y = offsetY + by * scale;
      const w = bw * scale;
      const h = bh * scale;

      const color = d.matched ? "#22c55e" : "#ef4444";
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, w, h);

      const tick = Math.max(8, Math.min(w, h) * 0.2);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x, y + tick);
      ctx.lineTo(x, y);
      ctx.lineTo(x + tick, y);
      ctx.moveTo(x + w - tick, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w, y + tick);
      ctx.moveTo(x, y + h - tick);
      ctx.lineTo(x, y + h);
      ctx.lineTo(x + tick, y + h);
      ctx.moveTo(x + w - tick, y + h);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x + w, y + h - tick);
      ctx.stroke();

      const label = d.matched
        ? `${d.name} (${(d.similarity * 100).toFixed(0)}%)`
        : `Unrecognized (${(d.similarity * 100).toFixed(0)}%)`;
      ctx.font = "700 13px Inter, sans-serif";
      const tw = ctx.measureText(label).width + 14;
      const ly = Math.max(24, y);
      ctx.fillStyle = d.matched ? "rgba(22,163,74,0.92)" : "rgba(220,38,38,0.92)";
      ctx.fillRect(x, ly - 24, tw, 24);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(label, x + 7, ly - 7);
    });
  };

  const runOneLiveTick = async () => {
    if (isScanningRef.current) return;
    const b64 = grabWebcamBase64();
    if (!b64) return;
    isScanningRef.current = true;
    try {
      const p = paramsRef.current;
      const res = await api.recognizeFrame({
        class_id: p.selectedClassId,
        image_base64: b64,
        model_type: p.modelType,
        use_pca: p.usePca,
        threshold: p.threshold,
      });
      setLiveDetections(res);
      drawOverlayBoxes(res.detections);
      if (liveFramesRef.current.length < 5) {
        liveFramesRef.current.push(b64);
      }
      (res.detections || []).forEach((d) => {
        if (d.matched && d.student_id) {
          const prev = liveMatchedRef.current[d.student_id] || { hits: 0, maxSim: 0 };
          liveMatchedRef.current[d.student_id] = {
            hits: prev.hits + 1,
            maxSim: Math.max(prev.maxSim, d.similarity || 0),
          };
        }
      });
    } catch (err) {
      console.error("Live scan error:", err);
    } finally {
      isScanningRef.current = false;
    }
  };

  const startScanLoop = () => {
    if (scanTimerRef.current) clearInterval(scanTimerRef.current);
    setLiveScanEnabled(true);
    runOneLiveTick();
    scanTimerRef.current = setInterval(runOneLiveTick, 950);
  };

  const startWebcam = async () => {
    setErrorMsg("");
    setDraftReport(null);
    setSaveSuccessMsg("");
    liveFramesRef.current = [];
    liveMatchedRef.current = {};
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
        audio: false,
      });
      streamRef.current = stream;
      setWebcamActive(true);
      setTimeout(() => {
        const v = videoRef.current;
        if (v) {
          v.srcObject = stream;
          v.onloadedmetadata = () => {
            v.play()
              .then(() => startScanLoop())
              .catch(() => startScanLoop());
          };
        }
      }, 60);
    } catch {
      setErrorMsg(
        "Camera access unavailable or denied. Use Quick Simulation or Upload Photo/Video."
      );
    }
  };

  const handleToggleLiveScan = () => {
    if (scanTimerRef.current) {
      stopScanLoop();
    } else {
      startScanLoop();
    }
  };

  const handleWebcamSingleMark = async () => {
    const b64 = grabWebcamBase64();
    if (!b64) return;
    setErrorMsg("");
    setRunning(true);
    setProgressText("Recording attendance from live camera snapshot...");
    try {
      const res = await api.runWebcamSession({
        class_id: selectedClassId,
        frames_base64: [b64],
        model_type: modelType,
        use_pca: usePca,
        threshold,
        min_intervals: 1,
        title: "Live Camera Check-In",
      });
      setSessionResult(res);
      setActiveIntervalIdx(0);
      onSessionComplete?.(res.id);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setRunning(false);
      setProgressText("");
    }
  };

  const handleRunWebcam5Interval = async () => {
    if (!webcamActive) return;
    setErrorMsg("");
    setAutoCapturing(true);
    setCapturedCount(0);
    const frames = [];
    for (let i = 1; i <= 5; i++) {
      setCapturedCount(i);
      const b64 = grabWebcamBase64();
      if (b64) frames.push(b64);
      if (i < 5) await new Promise((r) => setTimeout(r, 850));
    }
    setAutoCapturing(false);
    setRunning(true);
    setProgressText("Verifying faces across 5 captured camera intervals...");
    try {
      const res = await api.runWebcamSession({
        class_id: selectedClassId,
        frames_base64: frames,
        model_type: modelType,
        use_pca: usePca,
        threshold,
        min_intervals: minIntervals,
        title: "Live Camera 5-Interval Check-In",
      });
      setSessionResult(res);
      setActiveIntervalIdx(0);
      onSessionComplete?.(res.id);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setRunning(false);
      setProgressText("");
    }
  };

  const handleOpenQuickEnroll = () => {
    const snap = grabWebcamBase64();
    if (!snap) return;
    setQuickSnap(snap);
    setQuickErr("");
    setShowQuickEnroll(true);
  };

  const handleQuickEnrollSubmit = async (e) => {
    e.preventDefault();
    if (!quickRoll.trim() || !quickName.trim() || !quickSnap) return;
    setQuickErr("");
    setQuickSaving(true);
    try {
      await api.enrollWebcam({
        class_id: selectedClassId,
        roll_no: quickRoll.trim(),
        name: quickName.trim(),
        email: "",
        image_base64: quickSnap,
      });
      setQuickRoll("");
      setQuickName("");
      setShowQuickEnroll(false);
      onStudentsChanged?.();
      runOneLiveTick();
    } catch (err) {
      setQuickErr(err.message);
    } finally {
      setQuickSaving(false);
    }
  };

  const handleRunQuickDemo = async () => {
    setErrorMsg("");
    setRunning(true);
    setProgressText("Scanning 5 classroom camera intervals and verifying student roster...");
    try {
      const res = await api.runQuickDemo({
        class_id: selectedClassId,
        model_type: modelType,
        use_pca: usePca,
        threshold,
        min_intervals: minIntervals,
      });
      setSessionResult(res);
      setActiveIntervalIdx(0);
      onSessionComplete?.(res.id);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setRunning(false);
      setProgressText("");
    }
  };

  const handleUploadSubmit = async () => {
    if (selectedFiles.length === 0) {
      setErrorMsg("Please select 1–5 classroom photos or a classroom video file.");
      return;
    }
    setErrorMsg("");
    setRunning(true);
    setProgressText("Processing uploaded classroom media and verifying attendance...");
    try {
      const fd = new FormData();
      fd.append("class_id", String(selectedClassId));
      fd.append("model_type", modelType);
      fd.append("use_pca", String(usePca));
      fd.append("threshold", String(threshold));
      fd.append("min_intervals", String(minIntervals));
      selectedFiles.forEach((f) => fd.append("files", f));
      const res = await api.uploadAttendance(fd);
      setSessionResult(res);
      setActiveIntervalIdx(0);
      onSessionComplete?.(res.id);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setRunning(false);
      setProgressText("");
    }
  };

  const handleToggleDraftStatus = (studentId) => {
    setDraftReport((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        records: prev.records.map((r) =>
          r.student_id === studentId
            ? {
                ...r,
                status: r.status === "Present" ? "Absent" : "Present",
                manual_override: true,
              }
            : r
        ),
      };
    });
  };

  const handleSaveDraftReport = async () => {
    if (!draftReport) return;
    setErrorMsg("");
    setSavingDraft(true);
    try {
      const customStatuses = {};
      draftReport.records.forEach((r) => {
        customStatuses[String(r.student_id)] = {
          status: r.status,
          manual_override: r.manual_override,
        };
      });
      const saved = await api.saveCustomReport({
        class_id: draftReport.class_id,
        title: draftReport.title.trim() || `Live Camera Session · ${draftReport.sessionTime}`,
        frames_base64: draftReport.frames,
        model_type: modelType,
        use_pca: usePca,
        threshold,
        min_intervals: 1,
        custom_statuses: customStatuses,
      });
      setSessionResult(saved);
      setActiveIntervalIdx(0);
      setDraftReport(null);
      setSaveSuccessMsg(
        `Report "${saved.title}" saved to Attendance Reports!`
      );
      onSessionComplete?.(saved.id);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSavingDraft(false);
    }
  };

  const activeFrame = sessionResult?.frames?.[activeIntervalIdx] || null;
  const presentRecords =
    sessionResult?.records?.filter((r) => r.status === "Present") || [];
  const absentRecords =
    sessionResult?.records?.filter((r) => r.status === "Absent") || [];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Take Attendance Controls */}
      <aside className="space-y-5 lg:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Take Classroom Attendance
              </h2>
              <p className="text-xs text-slate-500">
                Choose your class and verification settings
              </p>
            </div>
            <span className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
              <Sliders className="h-4 w-4" />
            </span>
          </div>

          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Select Class
              </label>
              <select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} · {c.name} ({c.student_count} enrolled)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Scan Accuracy Profile
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: "resnet50", title: "High Accuracy", sub: "Recommended" },
                  { id: "vgg16", title: "Deep Scan", sub: "Dense match" },
                  { id: "sface", title: "Fast Scan", sub: "Low latency" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setModelType(opt.id)}
                    className={`rounded-xl border px-2.5 py-2.5 text-left transition ${
                      modelType === opt.id
                        ? "border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <p className="text-xs font-bold text-slate-900">{opt.title}</p>
                    <p className="mt-0.5 text-[10px] text-slate-500">{opt.sub}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <div>
                <p className="text-xs font-semibold text-slate-800">
                  Lighting & Angle Optimization
                </p>
                <p className="text-[11px] text-slate-500">
                  Improves accuracy in uneven classroom lighting
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUsePca(!usePca)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
                  usePca ? "bg-indigo-600" : "bg-slate-300"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                    usePca ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">
                  Match Sensitivity
                </label>
                <span className="font-mono text-xs font-bold text-indigo-700">
                  {(threshold * 100).toFixed(0)}%
                </span>
              </div>
              <input
                type="range"
                min="0.30"
                max="0.85"
                step="0.01"
                value={threshold}
                onChange={(e) => setThreshold(parseFloat(e.target.value))}
                className="w-full accent-indigo-600"
              />
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>Lenient</span>
                <span>Balanced (65%)</span>
                <span>Strict</span>
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">
                  Minimum Verified Checks
                </label>
                <span className="font-mono text-xs font-bold text-slate-800">
                  {minIntervals} / 5
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setMinIntervals(n)}
                    className={`rounded-lg py-1.5 text-xs font-bold transition ${
                      minIntervals === n
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {n}/5
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Capture Source Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500">
            Camera / Input Source
          </label>
          <div className="mb-4 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
            {[
              { id: "webcam", label: "Live Camera", icon: Video },
              { id: "quick_demo", label: "Quick Demo", icon: Sparkles },
              { id: "upload", label: "Upload", icon: Upload },
            ].map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    if (m.id !== "webcam") stopWebcam();
                    setCaptureMode(m.id);
                    setErrorMsg("");
                  }}
                  className={`flex items-center justify-center gap-1 rounded-lg py-2 text-xs font-semibold transition ${
                    captureMode === m.id
                      ? "bg-white text-indigo-700 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {m.label}
                </button>
              );
            })}
          </div>

          {captureMode === "quick_demo" && (
            <div className="space-y-3">
              <p className="text-xs leading-relaxed text-slate-600">
                Runs an automated 5-interval classroom camera check-in on sample
                classroom footage to verify attendance and filter unrecognized visitors.
              </p>
              <button
                type="button"
                disabled={running}
                onClick={handleRunQuickDemo}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white shadow-md shadow-indigo-200 transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Play className="h-4 w-4 fill-current" />
                {running ? "Verifying Classroom..." : "Mark Attendance (Quick Demo)"}
              </button>
            </div>
          )}

          {captureMode === "webcam" && (
            <div className="space-y-2.5">
              {!webcamActive ? (
                <button
                  type="button"
                  onClick={startWebcam}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-md shadow-emerald-100 hover:bg-emerald-700"
                >
                  <Camera className="h-4 w-4" />
                  Start Live Camera
                </button>
              ) : (
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={running || autoCapturing}
                    onClick={handleWebcamSingleMark}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Mark Now (Instant Frame)
                  </button>

                  <button
                    type="button"
                    disabled={running || autoCapturing}
                    onClick={handleRunWebcam5Interval}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    {autoCapturing
                      ? `Capturing Check ${capturedCount}/5...`
                      : "Run 5-Interval Auto-Capture"}
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleToggleLiveScan}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      {liveScanEnabled ? (
                        <>
                          <Pause className="h-3.5 w-3.5" /> Pause Scan
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" /> Resume Scan
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenQuickEnroll}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                    >
                      <UserPlus className="h-3.5 w-3.5" /> Enroll Face
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => stopWebcam(true)}
                    className="w-full rounded-xl border border-rose-200 bg-rose-50 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
                  >
                    Stop Camera & Generate Report
                  </button>
                </div>
              )}
            </div>
          )}

          {captureMode === "upload" && (
            <div className="space-y-3">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-5 text-center transition hover:border-indigo-400 hover:bg-indigo-50/30">
                <Upload className="mb-2 h-6 w-6 text-indigo-600" />
                <span className="text-xs font-semibold text-slate-800">
                  Upload Classroom Photos (1–5) or Video
                </span>
                <span className="mt-1 text-[11px] text-slate-500">
                  JPG, PNG, MP4 supported
                </span>
                <input
                  type="file"
                  multiple
                  accept="image/*,video/*"
                  className="hidden"
                  onChange={(e) => setSelectedFiles(Array.from(e.target.files || []))}
                />
              </label>
              {selectedFiles.length > 0 && (
                <p className="text-xs font-medium text-indigo-700">
                  Selected: {selectedFiles.map((f) => f.name).join(", ")}
                </p>
              )}
              <button
                type="button"
                disabled={running}
                onClick={handleUploadSubmit}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white shadow-md shadow-indigo-200 hover:bg-indigo-700 disabled:opacity-60"
              >
                <Play className="h-4 w-4 fill-current" />
                {running ? "Processing Media..." : "Scan & Mark Attendance"}
              </button>
            </div>
          )}

          {progressText && (
            <div className="mt-3 flex items-center gap-2 rounded-xl bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-700">
              <span className="h-2 w-2 animate-ping rounded-full bg-indigo-600" />
              {progressText}
            </div>
          )}

          {errorMsg && (
            <div className="mt-3 flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>
      </aside>

      {/* Right: Live Camera / Classroom Feed Viewport */}
      <section className="space-y-5 lg:col-span-8">
        {captureMode === "webcam" && (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-2.5 text-xs text-slate-300">
              <span className="flex items-center gap-2 font-semibold">
                <span
                  className={`h-2 w-2 rounded-full ${
                    webcamActive && liveScanEnabled
                      ? "animate-pulse bg-emerald-400"
                      : webcamActive
                      ? "bg-amber-400"
                      : "bg-slate-500"
                  }`}
                />
                {webcamActive
                  ? liveScanEnabled
                    ? "LIVE CLASSROOM CAMERA ACTIVE"
                    : "CAMERA ACTIVE (SCAN PAUSED)"
                  : "CAMERA STANDBY"}
              </span>
              {liveDetections && (
                <span className="font-mono text-emerald-400">
                  {liveDetections.faces_detected} detected ·{" "}
                  {liveDetections.faces_recognized} verified
                </span>
              )}
            </div>

            {webcamActive ? (
              <>
                <div className="relative aspect-video w-full bg-black">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="h-full w-full object-contain"
                  />
                  <canvas
                    ref={canvasRef}
                    className="pointer-events-none absolute inset-0 h-full w-full"
                  />
                </div>

                {liveDetections?.detections?.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-800 bg-slate-900 px-4 py-3">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Detected Now:
                    </span>
                    {liveDetections.detections.map((d) => (
                      <span
                        key={d.face_idx}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                          d.matched
                            ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
                            : "bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40"
                        }`}
                      >
                        {d.matched ? `${d.name} (${d.roll_no})` : "Unrecognized"} ·{" "}
                        {(d.similarity * 100).toFixed(0)}%
                      </span>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="flex aspect-video flex-col items-center justify-center gap-3 p-8 text-center">
                <div className="rounded-2xl bg-slate-800 p-4 text-emerald-400">
                  <Video className="h-8 w-8" />
                </div>
                <div>
                  <p className="text-sm font-bold text-white">
                    Live Camera Attendance Check-In
                  </p>
                  <p className="mt-1 max-w-md text-xs text-slate-400">
                    Turn on your camera to detect and verify multiple students in real
                    time, enroll new students directly, or record a 5-interval check-in.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={startWebcam}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  <Camera className="h-4 w-4" />
                  Turn On Camera
                </button>
              </div>
            )}
          </div>
        )}

        {saveSuccessMsg && (
          <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-3.5 text-xs font-semibold text-emerald-800">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              {saveSuccessMsg}
            </span>
          </div>
        )}

        {/* Auto-Generated Editable Report after Stopping Camera */}
        {draftReport && (
          <div className="overflow-hidden rounded-2xl border border-indigo-200 bg-white shadow-md">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-indigo-100 bg-indigo-50/60 px-5 py-4">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                  Auto-Generated Report · Editable
                </span>
                <h3 className="mt-1 text-sm font-bold text-slate-900">
                  Review & Edit Attendance Before Saving
                </h3>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                  <Clock className="h-3.5 w-3.5 text-indigo-600" />
                  Session Time: {draftReport.sessionTime}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDraftReport(null)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Discard
                </button>
                <button
                  type="button"
                  disabled={savingDraft}
                  onClick={handleSaveDraftReport}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  {savingDraft ? "Saving Report..." : "Save Report"}
                </button>
              </div>
            </div>

            <div className="border-b border-slate-100 px-5 py-3">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Session Title
              </label>
              <input
                type="text"
                value={draftReport.title}
                onChange={(e) =>
                  setDraftReport((prev) => ({ ...prev, title: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Student</th>
                    <th className="px-4 py-3">Roll No</th>
                    <th className="px-4 py-3">Camera Match</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Edit Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {draftReport.records.map((rec) => {
                    const isPresent = rec.status === "Present";
                    return (
                      <tr key={rec.student_id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <img
                              src={rec.photo_path}
                              alt={rec.student_name}
                              className="h-8 w-8 rounded-lg border border-slate-200 object-cover"
                            />
                            <span className="font-semibold text-slate-900">
                              {rec.student_name}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 font-mono font-semibold text-slate-700">
                          {rec.roll_no}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-slate-600">
                          {rec.similarity > 0
                            ? `${(rec.similarity * 100).toFixed(0)}%`
                            : "Not detected"}
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              isPresent
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-rose-100 text-rose-700"
                            }`}
                          >
                            {rec.status}
                          </span>
                          {rec.manual_override && (
                            <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              Edited
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleToggleDraftStatus(rec.student_id)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            Mark {isPresent ? "Absent" : "Present"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {sessionResult ? (
          <>
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {sessionResult.title}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Session #{sessionResult.id} · {sessionResult.intervals_total} intervals
                    verified
                  </p>
                </div>

                <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
                  {sessionResult.frames.map((fr, idx) => (
                    <button
                      key={fr.id}
                      onClick={() => setActiveIntervalIdx(idx)}
                      className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                        activeIntervalIdx === idx
                          ? "bg-indigo-600 text-white shadow-sm"
                          : "text-slate-600 hover:bg-white"
                      }`}
                    >
                      Check {fr.interval_idx}
                    </button>
                  ))}
                </div>
              </div>

              {activeFrame && (
                <div className="p-4">
                  <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
                    <img
                      src={activeFrame.annotated_path}
                      alt={`Classroom Check ${activeFrame.interval_idx}`}
                      className="max-h-[430px] w-full object-contain"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900/95 px-4 py-2 text-xs text-slate-200">
                      <span>
                        Detected:{" "}
                        <strong className="text-white">
                          {activeFrame.faces_detected}
                        </strong>{" "}
                        · Verified:{" "}
                        <strong className="text-emerald-400">
                          {activeFrame.faces_recognized}
                        </strong>{" "}
                        · Unrecognized:{" "}
                        <strong className="text-rose-400">
                          {activeFrame.faces_detected - activeFrame.faces_recognized}
                        </strong>
                      </span>
                      <span className="text-slate-400">
                        Check {activeFrame.interval_idx} of {sessionResult.intervals_total}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4">
                    <h4 className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                      <Layers className="h-3.5 w-3.5" />
                      Verified Faces — Check {activeFrame.interval_idx}
                    </h4>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {activeFrame.detections.map((det) => (
                        <div
                          key={det.face_idx}
                          className={`flex items-center gap-3 rounded-xl border p-2.5 ${
                            det.matched
                              ? "border-emerald-200 bg-emerald-50/40"
                              : "border-rose-200 bg-rose-50/40"
                          }`}
                        >
                          {det.crop_url && (
                            <img
                              src={det.crop_url}
                              alt={det.name}
                              className="h-14 w-14 shrink-0 rounded-lg border border-slate-200 object-cover"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-slate-900">
                              {det.matched ? det.name : "Unrecognized"}
                            </p>
                            <p className="font-mono text-[11px] text-slate-500">
                              {det.matched ? det.roll_no : "Not in class roster"}
                            </p>
                            <div className="mt-1 flex items-center gap-1.5">
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200">
                                <div
                                  className={`h-full rounded-full ${
                                    det.matched ? "bg-emerald-500" : "bg-rose-500"
                                  }`}
                                  style={{
                                    width: `${Math.min(100, det.similarity * 100)}%`,
                                  }}
                                />
                              </div>
                              <span className="font-mono text-[11px] font-semibold text-slate-700">
                                {(det.similarity * 100).toFixed(0)}%
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm">
                <div className="mb-3 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    Marked Present ({presentRecords.length})
                  </span>
                  <span className="text-[11px] text-slate-400">
                    ≥ {sessionResult.min_intervals}/{sessionResult.intervals_total} checks
                  </span>
                </div>
                <div className="space-y-2">
                  {presentRecords.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between rounded-xl bg-emerald-50/60 px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5">
                        <img
                          src={r.photo_path}
                          alt={r.student_name}
                          className="h-8 w-8 rounded-lg object-cover"
                        />
                        <div>
                          <p className="text-xs font-bold text-slate-900">
                            {r.student_name}
                          </p>
                          <p className="font-mono text-[10px] text-slate-500">
                            {r.roll_no}
                          </p>
                        </div>
                      </div>
                      <span className="rounded-md bg-emerald-100 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-800">
                        {r.intervals_matched}/{r.total_intervals} ·{" "}
                        {(r.max_similarity * 100).toFixed(0)}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-rose-200 bg-white p-4 shadow-sm">
                <div className="mb-3 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-rose-700">
                    <XCircle className="h-4 w-4" />
                    Marked Absent ({absentRecords.length})
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Below {sessionResult.min_intervals}/{sessionResult.intervals_total} checks
                  </span>
                </div>
                <div className="space-y-2">
                  {absentRecords.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between rounded-xl bg-rose-50/50 px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5">
                        <img
                          src={r.photo_path}
                          alt={r.student_name}
                          className="h-8 w-8 rounded-lg object-cover"
                        />
                        <div>
                          <p className="text-xs font-bold text-slate-900">
                            {r.student_name}
                          </p>
                          <p className="font-mono text-[10px] text-slate-500">
                            {r.roll_no}
                          </p>
                        </div>
                      </div>
                      <span className="rounded-md bg-rose-100 px-2 py-0.5 font-mono text-[11px] font-bold text-rose-800">
                        {r.intervals_matched}/{r.total_intervals}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        ) : (
          captureMode !== "webcam" && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                  <Sparkles className="h-3.5 w-3.5" />
                  Automated Classroom Check-In
                </span>
                <h3 className="mt-3 text-lg font-bold text-slate-900">
                  5-Interval Classroom Camera Preview
                </h3>
                <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-600">
                  Click{" "}
                  <strong className="text-indigo-700">
                    Mark Attendance (Quick Demo)
                  </strong>{" "}
                  to verify attendance across 5 classroom camera captures, or switch to{" "}
                  <strong>Live Camera</strong> to scan students directly from your webcam.
                </p>
              </div>

              {demoPreviewFrames.length > 0 && (
                <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  {demoPreviewFrames.map((f) => (
                    <div
                      key={f.interval}
                      className="overflow-hidden rounded-xl border border-slate-200 bg-slate-900"
                    >
                      <img
                        src={f.url}
                        alt={`Camera Check ${f.interval}`}
                        className="aspect-video w-full object-cover"
                      />
                      <div className="px-2.5 py-1.5 text-center text-[11px] font-semibold text-slate-300">
                        Interval {f.interval}/5
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        )}
      </section>

      {/* Quick Enroll Modal */}
      {showQuickEnroll && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Enroll Student from Live Camera
              </h3>
              <button
                onClick={() => setShowQuickEnroll(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleQuickEnrollSubmit} className="space-y-3">
              {quickSnap && (
                <img
                  src={quickSnap}
                  alt="Camera snapshot"
                  className="aspect-video w-full rounded-xl border border-slate-200 object-cover"
                />
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Roll Number *
                  </label>
                  <input
                    required
                    value={quickRoll}
                    onChange={(e) => setQuickRoll(e.target.value)}
                    placeholder="e.g. 24CS107"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Full Name *
                  </label>
                  <input
                    required
                    value={quickName}
                    onChange={(e) => setQuickName(e.target.value)}
                    placeholder="Student Name"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>
              {quickErr && (
                <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {quickErr}
                </p>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowQuickEnroll(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={quickSaving}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {quickSaving ? "Enrolling..." : "Enroll & Recognize"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
