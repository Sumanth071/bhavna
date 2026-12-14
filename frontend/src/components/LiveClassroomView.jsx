import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Layers,
  Pause,
  Play,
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
  initialMode = "quick_demo",
  onSessionComplete,
  onStudentsChanged,
}) {
  const [modelType, setModelType] = useState("resnet50");
  const [usePca, setUsePca] = useState(true);
  const [threshold, setThreshold] = useState(0.65);
  const [minIntervals, setMinIntervals] = useState(3);
  const [captureMode, setCaptureMode] = useState(initialMode); // quick_demo | webcam | upload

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

  // Quick inline enroll from live webcam
  const [showQuickEnroll, setShowQuickEnroll] = useState(false);
  const [quickSnap, setQuickSnap] = useState("");
  const [quickRoll, setQuickRoll] = useState("");
  const [quickName, setQuickName] = useState("");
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

  const stopWebcam = () => {
    stopScanLoop();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setWebcamActive(false);
    setLiveDetections(null);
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

    // Match canvas size to rendered element box so object-contain maps cleanly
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

      // Corner ticks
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
        : `Unknown (${(d.similarity * 100).toFixed(0)}%)`;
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
        "Camera permission denied or no webcam found. You can still use Quick CCTV Demo or Upload Photo/Video."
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
    setProgressText("Marking attendance from live webcam snapshot...");
    try {
      const res = await api.runWebcamSession({
        class_id: selectedClassId,
        frames_base64: [b64],
        model_type: modelType,
        use_pca: usePca,
        threshold,
        min_intervals: 1,
        title: "Live Webcam Snapshot Attendance",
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
    setProgressText("Extracting CNN features & running PCA cosine matching across 5 webcam intervals...");
    try {
      const res = await api.runWebcamSession({
        class_id: selectedClassId,
        frames_base64: frames,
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

  const handleOpenQuickEnroll = () => {
    const snap = grabWebcamBase64();
    if (!snap) return;
    setQuickSnap(snap);
    setShowQuickEnroll(true);
  };

  const handleQuickEnrollSubmit = async (e) => {
    e.preventDefault();
    if (!quickRoll.trim() || !quickName.trim() || !quickSnap) return;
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
      // Immediately re-scan so user sees themselves recognized right away!
      runOneLiveTick();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setQuickSaving(false);
    }
  };

  const handleRunQuickDemo = async () => {
    setErrorMsg("");
    setRunning(true);
    setProgressText(
      "Running 5-interval CCTV multi-face detection, CNN extraction & PCA matching..."
    );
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
      setErrorMsg("Please choose 1–5 classroom images or a CCTV video file.");
      return;
    }
    setErrorMsg("");
    setRunning(true);
    setProgressText("Processing uploaded classroom media through deep learning pipeline...");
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

  const activeFrame = sessionResult?.frames?.[activeIntervalIdx] || null;
  const presentRecords =
    sessionResult?.records?.filter((r) => r.status === "Present") || [];
  const absentRecords =
    sessionResult?.records?.filter((r) => r.status === "Absent") || [];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Teacher Console */}
      <aside className="space-y-5 lg:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Teacher Attendance Console
              </h2>
              <p className="text-xs text-slate-500">
                Select class & model, then detect via Webcam or Quick Demo
              </p>
            </div>
            <span className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
              <Sliders className="h-4 w-4" />
            </span>
          </div>

          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Target Classroom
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
                Deep Feature Extractor
              </label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setModelType("resnet50")}
                  className={`rounded-xl border px-2.5 py-2.5 text-left transition ${
                    modelType === "resnet50"
                      ? "border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600"
                      : "border-slate-200 bg-white hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-slate-900">ResNet-50</span>
                    <span className="rounded bg-emerald-100 px-1 py-0.5 text-[9px] font-bold text-emerald-700">
                      96.4%
                    </span>
                  </div>
                  <p className="mt-0.5 text-[10px] text-slate-500">2176-D</p>
                </button>

                <button
                  type="button"
                  onClick={() => setModelType("vgg16")}
                  className={`rounded-xl border px-2.5 py-2.5 text-left transition ${
                    modelType === "vgg16"
                      ? "border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600"
                      : "border-slate-200 bg-white hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-slate-900">VGG-16</span>
                    <span className="rounded bg-amber-100 px-1 py-0.5 text-[9px] font-bold text-amber-700">
                      92.9%
                    </span>
                  </div>
                  <p className="mt-0.5 text-[10px] text-slate-500">4224-D</p>
                </button>

                <button
                  type="button"
                  onClick={() => setModelType("sface")}
                  className={`rounded-xl border px-2.5 py-2.5 text-left transition ${
                    modelType === "sface"
                      ? "border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600"
                      : "border-slate-200 bg-white hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-slate-900">SFace</span>
                    <span className="rounded bg-slate-100 px-1 py-0.5 text-[9px] font-bold text-slate-600">
                      Fast
                    </span>
                  </div>
                  <p className="mt-0.5 text-[10px] text-slate-500">128-D</p>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <div>
                <p className="text-xs font-semibold text-slate-800">
                  PCA Feature Reduction
                </p>
                <p className="text-[11px] text-slate-500">
                  Retain 95% variance · faster cosine match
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
                  Cosine Similarity Threshold (τ)
                </label>
                <span className="font-mono text-xs font-bold text-indigo-700">
                  {threshold.toFixed(2)}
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
                <span>0.30 (Lenient)</span>
                <span>0.65 (Optimal)</span>
                <span>0.85 (Strict)</span>
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">
                  Min Intervals Required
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

        {/* Capture Mode Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500">
            Input Camera Source
          </label>
          <div className="mb-4 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
            {[
              { id: "quick_demo", label: "Quick Demo", icon: Sparkles },
              { id: "webcam", label: "Live Webcam", icon: Video },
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
                Simulates a 60-minute lecture by running real YuNet face detection,
                CLAHE enhancement,{" "}
                <span className="font-semibold text-slate-800">
                  {modelType === "resnet50"
                    ? "ResNet-50 + SFace"
                    : modelType === "vgg16"
                    ? "VGG-16 + SFace"
                    : "SFace CNN"}
                </span>{" "}
                feature extraction, and PCA cosine matching across 5 CCTV intervals.
              </p>
              <button
                type="button"
                disabled={running}
                onClick={handleRunQuickDemo}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white shadow-md shadow-indigo-200 transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Play className="h-4 w-4 fill-current" />
                {running ? "Processing CCTV Frames..." : "Mark Attendance (Quick Demo)"}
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
                  Start Live Webcam Detection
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
                    Mark Now (Live Frame)
                  </button>

                  <button
                    type="button"
                    disabled={running || autoCapturing}
                    onClick={handleRunWebcam5Interval}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    {autoCapturing
                      ? `Capturing Interval ${capturedCount}/5...`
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
                    onClick={stopWebcam}
                    className="w-full rounded-xl border border-rose-200 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                  >
                    Stop Camera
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
                  Upload Classroom Photos (1–5) or MP4 Video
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
                {running ? "Analyzing Media..." : "Detect & Mark Attendance"}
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

      {/* Right: Real-Time Webcam / CCTV Viewport & Multi-Face Inspector */}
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
                    ? "LIVE MULTI-FACE DETECTION ACTIVE"
                    : "CAMERA ACTIVE (SCAN PAUSED)"
                  : "WEBCAM STANDBY"}
              </span>
              {liveDetections && (
                <span className="font-mono text-emerald-400">
                  {liveDetections.faces_detected} face(s) · {liveDetections.faces_recognized} recognized ·{" "}
                  {liveDetections.inference_ms} ms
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

                {/* Live Detected Faces Strip */}
                {liveDetections?.detections?.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-800 bg-slate-900 px-4 py-3">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Live Frame:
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
                        {d.matched ? `${d.name} (${d.roll_no})` : "Unknown Face"} ·{" "}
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
                    Live Webcam Multi-Face Detection
                  </p>
                  <p className="mt-1 max-w-md text-xs text-slate-400">
                    Click <strong>Start Live Webcam Detection</strong> to detect multiple faces
                    in real time, enroll your face in 1 click, or capture a 5-interval attendance session.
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

        {/* Session Output Viewport */}
        {sessionResult ? (
          <>
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {sessionResult.title}
                  </h3>
                  <p className="text-xs text-slate-500">
                    PCA Reduced: {sessionResult.pca_analysis?.raw_dim}D →{" "}
                    {sessionResult.pca_components}D ({sessionResult.pca_variance}% variance) ·
                    Avg {sessionResult.avg_inference_ms} ms/frame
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
                      Int {fr.interval_idx}
                    </button>
                  ))}
                </div>
              </div>

              {activeFrame && (
                <div className="p-4">
                  <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
                    <img
                      src={activeFrame.annotated_path}
                      alt={`CCTV Interval ${activeFrame.interval_idx}`}
                      className="max-h-[430px] w-full object-contain"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900/95 px-4 py-2 text-xs text-slate-200">
                      <span>
                        Detected:{" "}
                        <strong className="text-white">
                          {activeFrame.faces_detected}
                        </strong>{" "}
                        · Recognized:{" "}
                        <strong className="text-emerald-400">
                          {activeFrame.faces_recognized}
                        </strong>{" "}
                        · Unregistered:{" "}
                        <strong className="text-rose-400">
                          {activeFrame.faces_detected - activeFrame.faces_recognized}
                        </strong>
                      </span>
                      <span className="font-mono text-indigo-300">
                        {activeFrame.inference_ms} ms total
                      </span>
                    </div>
                  </div>

                  {/* Per-Face Crop & Similarity Breakdown */}
                  <div className="mt-4">
                    <h4 className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                      <Layers className="h-3.5 w-3.5" />
                      Detected Faces in Interval {activeFrame.interval_idx} (Aligned & Enhanced Crops)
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
                              {det.name}
                            </p>
                            <p className="font-mono text-[11px] text-slate-500">
                              {det.matched ? det.roll_no : "Not in DB"}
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
                                {det.similarity.toFixed(2)}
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

            {/* Instant Attendance Outcome Strip */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm">
                <div className="mb-3 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    Marked Present ({presentRecords.length})
                  </span>
                  <span className="text-[11px] text-slate-400">
                    ≥ {sessionResult.min_intervals}/{sessionResult.intervals_total} intervals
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
                        {r.intervals_matched}/{r.total_intervals} · {(r.max_similarity * 100).toFixed(0)}%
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
                    Below {sessionResult.min_intervals}/{sessionResult.intervals_total} rule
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
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                    <Sparkles className="h-3.5 w-3.5" />
                    Ready for One-Click Classroom Attendance
                  </span>
                  <h3 className="mt-3 text-lg font-bold text-slate-900">
                    5-Interval Classroom CCTV Feed Preview
                  </h3>
                  <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-600">
                    Click <strong className="text-indigo-700">Mark Attendance (Quick Demo)</strong>{" "}
                    on the left to run simultaneous multi-face detection (YuNet ONNX),
                    perspective alignment & CLAHE illumination enhancement, deep CNN embedding
                    extraction (ResNet-50 / SFace), and PCA cosine similarity matching across
                    all 5 lecture intervals — or switch to <strong>Live Webcam</strong> for real-time camera detection.
                  </p>
                </div>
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
                        alt={`Demo Interval ${f.interval}`}
                        className="aspect-video w-full object-cover"
                      />
                      <div className="px-2.5 py-1.5 text-center text-[11px] font-semibold text-slate-300">
                        CCTV Interval {f.interval}/5
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        )}
      </section>

      {/* Quick Enroll Modal from Live Webcam */}
      {showQuickEnroll && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Quick Enroll from Live Webcam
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
                  alt="Webcam snapshot"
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
                    placeholder="e.g. 23481A54B9"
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
                  {quickSaving ? "Enrolling..." : "Enroll & Recognize Now"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
