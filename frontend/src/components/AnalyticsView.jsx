import { useEffect, useState } from "react";
import { ArrowRight, Award, Cpu, Database, GitBranch, Layers } from "lucide-react";
import { api } from "../api";

function PcaVarianceChart({ curve, nComponents, retainedVar }) {
  if (!curve || curve.length < 2) {
    return (
      <div className="flex h-56 items-center justify-center rounded-xl bg-slate-50 text-xs text-slate-400">
        Enroll at least 2 students to plot live PCA cumulative variance.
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
    .map((pt, idx) => `${idx === 0 ? "M" : "L"} ${xPos(pt.components).toFixed(1)} ${yPos(pt.variance_pct).toFixed(1)}`)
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

      {/* 95% Variance Threshold Line */}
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

      <path d={pathD} fill="none" stroke="#4f46e5" strokeWidth="2.8" strokeLinecap="round" />

      <circle
        cx={xCutoff}
        cy={yPos(Math.min(100, retainedVar || 95))}
        r="5"
        fill="#ef4444"
        stroke="#fff"
        strokeWidth="2"
      />

      <text x={xCutoff + 8} y={y95 - 8} className="fill-emerald-700 text-[10px] font-semibold">
        {nComponents} components retain {retainedVar}% variance
      </text>

      <text
        x={pad.left + pw / 2}
        y={H - 4}
        textAnchor="middle"
        className="fill-slate-500 text-[11px] font-medium"
      >
        Principal Components (Live Dataset)
      </text>
    </svg>
  );
}

function BenchmarkBarChart({ benchmarks }) {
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

  const groupW = pw / benchmarks.length;
  const barW = Math.min(18, (groupW - 24) / metrics.length);

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible">
        {[0, 0.25, 0.5, 0.75, 1.0].map((v) => {
          const y = pad.top + ph - v * ph;
          return (
            <g key={v}>
              <line x1={pad.left} y1={y} x2={W - pad.right} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
              <text x={pad.left - 6} y={y + 3} textAnchor="end" className="fill-slate-400 text-[10px]">
                {(v * 100).toFixed(0)}%
              </text>
            </g>
          );
        })}

        {benchmarks.map((b, gi) => {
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
                  <g key={m.key}>
                    <rect x={bx} y={by} width={barW} height={bh} rx="3" fill={m.color}>
                      <title>{`${b.model} · ${m.label}: ${(val * 100).toFixed(1)}%`}</title>
                    </rect>
                  </g>
                );
              })}
              <text
                x={gx}
                y={pad.top + ph + 16}
                textAnchor="middle"
                className="fill-slate-700 text-[10px] font-semibold"
              >
                {b.model.replace(" without ", " (Raw)").replace(" with ", " + ")}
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

export default function AnalyticsView({ classes, selectedClassId, health }) {
  const [modelType, setModelType] = useState("resnet50");
  const [data, setData] = useState(null);

  useEffect(() => {
    api
      .getAnalytics(selectedClassId, modelType)
      .then(setData)
      .catch(console.error);
  }, [selectedClassId, modelType]);

  const clsName =
    classes.find((c) => c.id === selectedClassId)?.code || `Class #${selectedClassId}`;

  return (
    <div className="space-y-6">
      {/* Architecture Pipeline Strip (Fig. 1) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              System Architecture Pipeline (Fig. 1)
            </h2>
            <p className="text-xs text-slate-500">
              Dual-branch deep learning pipeline for enrollment and real-time CCTV attendance
            </p>
          </div>
          <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700">
            Optimal Cosine Threshold τ = 0.40 · 3/5 Interval Rule
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
          {[
            { title: "CCTV Frame Capture", sub: "5 Equal Intervals", icon: Layers },
            { title: "Multi-Face Detection", sub: "YuNet CNN / YOLO", icon: Cpu },
            { title: "Preprocessing", sub: "CLAHE + Perspective", icon: GitBranch },
            { title: "Feature Extraction", sub: "ResNet-50 / VGG-16", icon: Database },
            { title: "PCA Reduction", sub: "95% Variance SVD", icon: Award },
            { title: "Cosine Matching", sub: "≥ 3/5 → Present", icon: ArrowRight },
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

      {/* Live PCA Curve + Paper Benchmarks */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Live PCA Variance vs. Components ({clsName})
              </h3>
              <p className="text-xs text-slate-500">
                Computed live from enrolled student embeddings ({data?.live_pca?.raw_dim || 2048}D →{" "}
                {data?.live_pca?.n_components || 0}D)
              </p>
            </div>
            <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs font-semibold">
              {["resnet50", "vgg16", "sface"].map((m) => (
                <button
                  key={m}
                  onClick={() => setModelType(m)}
                  className={`rounded-md px-2.5 py-1 uppercase ${
                    modelType === m
                      ? "bg-white text-indigo-700 shadow-sm"
                      : "text-slate-600"
                  }`}
                >
                  {m === "resnet50" ? "ResNet-50" : m === "vgg16" ? "VGG-16" : "SFace"}
                </button>
              ))}
            </div>
          </div>

          <PcaVarianceChart
            curve={data?.live_pca?.variance_curve}
            nComponents={data?.live_pca?.n_components}
            retainedVar={data?.live_pca?.retained_variance}
          />
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-slate-900">
              Model Benchmark Comparison (Table 1 & Fig. 10)
            </h3>
            <p className="text-xs text-slate-500">
              ResNet-50 with PCA achieves 96.4% precision, 93.1% recall, and 94.7% F1-score
            </p>
          </div>
          {data?.paper_benchmarks && (
            <BenchmarkBarChart benchmarks={data.paper_benchmarks} />
          )}
        </div>
      </div>

      {/* Confusion Matrices (Fig. 9) */}
      {data?.paper_benchmarks && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-slate-900">
              Classroom Evaluation Confusion Matrices (Fig. 9 — 41 Enrolled, 28 Present)
            </h3>
            <p className="text-xs text-slate-500">
              ResNet-50 with PCA accurately recognized 27 of 28 present students with only 1 false positive
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {data.paper_benchmarks.map((b) => {
              const cm = b.confusion_matrix;
              const isBest = b.key === "resnet50_pca";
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
                        Best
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

      {/* Team & Project Credits Footer Card */}
      {health?.project && (
        <div className="rounded-2xl border border-slate-200 bg-slate-900 p-5 text-slate-200 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
                {health.project.institution} · {health.project.department}
              </p>
              <h4 className="mt-1 text-sm font-bold text-white">
                {health.project.title}
              </h4>
              <p className="mt-1 text-xs text-slate-400">
                Reference: {health.project.paper_reference}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {health.project.team.map((m) => (
                <div
                  key={m.roll_no}
                  className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs"
                >
                  <span className="font-semibold text-white">{m.name}</span>{" "}
                  <span className="font-mono text-[11px] text-indigo-300">
                    ({m.roll_no})
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
