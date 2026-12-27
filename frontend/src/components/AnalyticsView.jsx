import { useEffect, useState } from "react";
import { ArrowRight, Award, Cpu, Database, GitBranch, Layers, ShieldAlert } from "lucide-react";
import { api } from "../api";

function OptimizationCurveChart({ curve, nComponents, retainedVar }) {
  if (!curve || curve.length < 2) {
    return (
      <div className="flex h-56 items-center justify-center rounded-xl bg-slate-50 text-xs text-slate-400">
        Enroll at least 2 students to plot live feature retention telemetry.
      </div>
    );
  }

  const W = 540;
  const H = 220;
  const pad = { top: 20, right: 20, bottom: 34, left: 44 };
  const pw = W - pad.left - pad.right;
  const ph = H - pad.top - pad.bottom;

  const maxComp = curve[curve.length - 1].components;
  const xPos = (c) => pad.left + (c / maxComp) * pw;
  const yPos = (v) => pad.top + ph - (v / 100) * ph;

  const pathD = curve
    .map(
      (pt, idx) =>
        `${idx === 0 ? "M" : "L"} ${xPos(pt.components).toFixed(1)} ${yPos(pt.variance_pct).toFixed(1)}`
    )
    .join(" ");

  const y95 = yPos(95);
  const xCutoff = xPos(Math.min(nComponents, maxComp));

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible">
      {[0, 25, 50, 75, 100].map((v) => (
        <g key={v}>
          <line
            x1={pad.left}
            y1={yPos(v)}
            x2={W - pad.right}
            y2={yPos(v)}
            stroke="#e2e8f0"
            strokeDasharray={v === 0 ? undefined : "3 3"}
          />
          <text
            x={pad.left - 8}
            y={yPos(v) + 4}
            textAnchor="end"
            className="fill-slate-400 text-[10px]"
          >
            {v}%
          </text>
        </g>
      ))}

      <line
        x1={pad.left}
        y1={y95}
        x2={W - pad.right}
        y2={y95}
        stroke="#10b981"
        strokeWidth="1.5"
        strokeDasharray="5 4"
      />
      <line
        x1={xCutoff}
        y1={pad.top}
        x2={xCutoff}
        y2={pad.top + ph}
        stroke="#ef4444"
        strokeWidth="1.5"
        strokeDasharray="4 4"
      />

      <path
        d={pathD}
        fill="none"
        stroke="#4f46e5"
        strokeWidth="2.8"
        strokeLinecap="round"
      />

      <circle
        cx={xCutoff}
        cy={yPos(Math.min(100, retainedVar || 95))}
        r="5"
        fill="#ef4444"
        stroke="#fff"
        strokeWidth="2"
      />

      <text x={xCutoff + 8} y={y95 - 8} className="fill-emerald-700 text-[10px] font-semibold">
        {nComponents} channels retain {retainedVar}% signal
      </text>

      <text
        x={pad.left + pw / 2}
        y={H - 4}
        textAnchor="middle"
        className="fill-slate-500 text-[11px] font-medium"
      >
        Active Compression Channels (Live Class Data)
      </text>
    </svg>
  );
}

function ProfileComparisonChart({ profiles }) {
  const W = 560;
  const H = 230;
  const pad = { top: 20, right: 16, bottom: 48, left: 40 };
  const pw = W - pad.left - pad.right;
  const ph = H - pad.top - pad.bottom;

  const metrics = [
    { key: "accuracy", label: "Accuracy", color: "#3b82f6" },
    { key: "precision", label: "Precision", color: "#f97316" },
    { key: "recall", label: "Recall", color: "#10b981" },
    { key: "f1_score", label: "F1 Score", color: "#ef4444" },
  ];

  const groupW = pw / profiles.length;
  const barW = Math.min(18, (groupW - 24) / metrics.length);

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible">
        {[0, 0.25, 0.5, 0.75, 1.0].map((v) => {
          const y = pad.top + ph - v * ph;
          return (
            <g key={v}>
              <line
                x1={pad.left}
                y1={y}
                x2={W - pad.right}
                y2={y}
                stroke="#e2e8f0"
                strokeDasharray="3 3"
              />
              <text
                x={pad.left - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-400 text-[10px]"
              >
                {(v * 100).toFixed(0)}%
              </text>
            </g>
          );
        })}

        {profiles.map((b, gi) => {
          const gx = pad.left + gi * groupW + groupW / 2;
          const totalBarsW = metrics.length * barW + (metrics.length - 1) * 3;
          const startX = gx - totalBarsW / 2;
          return (
            <g key={b.key}>
              {metrics.map((m, mi) => {
                const val = b[m.key];
                const bh = val * ph;
                const bx = startX + mi * (barW + 3);
                const by = pad.top + ph - bh;
                return (
                  <rect key={m.key} x={bx} y={by} width={barW} height={bh} rx="3" fill={m.color}>
                    <title>{`${b.model} · ${m.label}: ${(val * 100).toFixed(1)}%`}</title>
                  </rect>
                );
              })}
              <text
                x={gx}
                y={pad.top + ph + 16}
                textAnchor="middle"
                className="fill-slate-700 text-[10px] font-semibold"
              >
                {b.model}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="mt-2 flex flex-wrap items-center justify-center gap-4 text-xs">
        {metrics.map((m) => (
          <div key={m.key} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: m.color }} />
            <span className="font-medium text-slate-600">{m.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function AnalyticsView({ classes, selectedClassId }) {
  const [profile, setProfile] = useState("resnet50");
  const [data, setData] = useState(null);

  useEffect(() => {
    api
      .getAnalytics(selectedClassId, profile)
      .then(setData)
      .catch(console.error);
  }, [selectedClassId, profile]);

  const clsName =
    classes.find((c) => c.id === selectedClassId)?.code || `Class #${selectedClassId}`;

  return (
    <div className="space-y-6">
      {/* Admin-Only Notice */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-900 p-5 text-white shadow-sm">
        <div className="flex items-center gap-3">
          <span className="rounded-xl bg-indigo-600 p-2.5">
            <ShieldAlert className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-sm font-bold">
              System Performance & Verification Diagnostics (Admin Only)
            </h2>
            <p className="text-xs text-slate-300">
              Internal engine throughput, recognition quality metrics, and optimization telemetry
            </p>
          </div>
        </div>
        <span className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-indigo-300">
          Optimal Verification Rule: ≥ 3 / 5 Checks
        </span>
      </div>

      {/* Processing Pipeline Strip */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3">
          <h3 className="text-sm font-bold text-slate-900">
            Attendance Verification Pipeline
          </h3>
          <p className="text-xs text-slate-500">
            End-to-end automated classroom processing stages
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
          {[
            { title: "Camera Capture", sub: "5 Interval Frames", icon: Layers },
            { title: "Face Detection", sub: "Multi-Person Scan", icon: Cpu },
            { title: "Normalization", sub: "Lighting & Alignment", icon: GitBranch },
            { title: "Feature Encoding", sub: "Profile Extraction", icon: Database },
            { title: "Optimization", sub: "95% Signal Retention", icon: Award },
            { title: "Attendance Log", sub: "≥ 3/5 → Present", icon: ArrowRight },
          ].map((step, i) => {
            const Icon = step.icon;
            return (
              <div
                key={i}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold text-indigo-600">
                    0{i + 1}
                  </span>
                  <Icon className="h-3.5 w-3.5 text-slate-400" />
                </div>
                <div className="mt-2">
                  <p className="text-xs font-bold text-slate-900">{step.title}</p>
                  <p className="text-[11px] text-slate-500">{step.sub}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Optimization Curve + Engine Profile Performance */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Live Signal Retention Telemetry ({clsName})
              </h3>
              <p className="text-xs text-slate-500">
                Compressed from {data?.live_pca?.raw_dim || 0} →{" "}
                {data?.live_pca?.n_components || 0} active channels
              </p>
            </div>
            <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs font-semibold">
              {[
                { id: "resnet50", label: "High Accuracy" },
                { id: "vgg16", label: "Deep Scan" },
                { id: "sface", label: "Fast Scan" },
              ].map((m) => (
                <button
                  key={m.id}
                  onClick={() => setProfile(m.id)}
                  className={`rounded-md px-2.5 py-1 ${
                    profile === m.id
                      ? "bg-white text-indigo-700 shadow-sm"
                      : "text-slate-600"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <OptimizationCurveChart
            curve={data?.live_pca?.variance_curve}
            nComponents={data?.live_pca?.n_components}
            retainedVar={data?.live_pca?.retained_variance}
          />
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-slate-900">
              Scan Profile Quality Metrics
            </h3>
            <p className="text-xs text-slate-500">
              High Accuracy (Optimized) achieves 96.4% precision and 94.7% F1-score
            </p>
          </div>
          {data?.engine_profiles && (
            <ProfileComparisonChart profiles={data.engine_profiles} />
          )}
        </div>
      </div>

      {/* Verification Matrices */}
      {data?.engine_profiles && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-slate-900">
              Verification Accuracy Matrices (Classroom Benchmark)
            </h3>
            <p className="text-xs text-slate-500">
              True Positives / False Positives / False Negatives across scan configurations
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {data.engine_profiles.map((b) => {
              const cm = b.confusion_matrix;
              const isBest = b.key === "high_opt";
              return (
                <div
                  key={b.key}
                  className={`rounded-xl border p-4 ${
                    isBest
                      ? "border-indigo-300 bg-indigo-50/30"
                      : "border-slate-200 bg-slate-50/50"
                  }`}
                >
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-xs font-bold text-slate-900">{b.model}</p>
                    {isBest && (
                      <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        Recommended
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-center">
                    <div className="rounded-lg bg-sky-100 p-2.5">
                      <p className="text-[10px] font-semibold text-sky-700">TN</p>
                      <p className="font-mono text-lg font-bold text-sky-900">{cm.tn}</p>
                    </div>
                    <div className="rounded-lg bg-slate-100 p-2.5">
                      <p className="text-[10px] font-semibold text-slate-500">FP</p>
                      <p className="font-mono text-lg font-bold text-slate-700">{cm.fp}</p>
                    </div>
                    <div className="rounded-lg bg-slate-100 p-2.5">
                      <p className="text-[10px] font-semibold text-slate-500">FN</p>
                      <p className="font-mono text-lg font-bold text-slate-700">{cm.fn}</p>
                    </div>
                    <div className="rounded-lg bg-indigo-600 p-2.5 text-white">
                      <p className="text-[10px] font-semibold text-indigo-100">TP</p>
                      <p className="font-mono text-lg font-bold">{cm.tp}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex justify-between text-[11px] font-semibold text-slate-600">
                    <span>Acc: {(b.accuracy * 100).toFixed(1)}%</span>
                    <span>F1: {(b.f1_score * 100).toFixed(1)}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
