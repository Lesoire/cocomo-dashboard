import { useState, useEffect, useCallback } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, ReferenceLine, Legend } from "recharts";

// ─── VARIANT 9 BASE DATA ────────────────────────────────────────────────────
const VARIANT = 9;
const DEFAULTS = {
  // Task 1
  M: 15500, ASLOC: 4700,
  AA: 4, SU: 26, DM: 20, CM: 15, IM: 55,
  // Task 2 SF
  PREC: 3.72, FLEX: 3.04, RESL: 2.83, TEAM: 3.29, PMAT: 3.12,
  // Task 2 EAF
  RELY: 1.26, PCAP: 0.88, PCON: 1.12, TOOL: 1.00,
  // Task 3
  risk_P: 0.15, risk_L: 50, risk_Cost: 12,
  // Task 4
  principal: 65, interest: 6,
  // Task 5/6
  staff_price: 38, limit_budget: 68000,
};

const PARAM_LIMITS = {
  AA: { min: 0, max: 8 }, SU: { min: 0, max: 50 },
  DM: { min: 0, max: 100 }, CM: { min: 0, max: 100 }, IM: { min: 0, max: 100 },
  PREC: { min: 0, max: 7 }, FLEX: { min: 0, max: 6 }, RESL: { min: 0, max: 8 },
  TEAM: { min: 0, max: 6 }, PMAT: { min: 0, max: 9 },
  RELY: { min: 0.75, max: 1.40 }, PCAP: { min: 0.70, max: 1.34 },
  PCON: { min: 0.81, max: 1.29 }, TOOL: { min: 0.78, max: 1.17 },
  risk_P: { min: 0, max: 1 }, risk_L: { min: 1, max: 500 }, risk_Cost: { min: 1, max: 200 },
  principal: { min: 1, max: 500 }, interest: { min: 1, max: 100 },
  staff_price: { min: 10, max: 200 }, M: { min: 1000, max: 100000 },
  ASLOC: { min: 500, max: 50000 },
};

// ─── CALCULATION ENGINE ──────────────────────────────────────────────────────
function calculate(p) {
  // Task 1
  const AAF = p.AA + p.SU + (0.4 * p.DM) + (0.3 * p.CM) + (0.3 * p.IM);
  const ESLOC = p.ASLOC * (AAF / 100);
  const Size = p.M + ESLOC;
  const SizeKLOC = Size / 1000;
  const savings_pct = 100 - AAF;
  const aaf_warning = AAF > 100;

  // What-if SU +20%
  const SU_worse = Math.min(p.SU * 1.2, PARAM_LIMITS.SU.max);
  const AAF_worse = p.AA + SU_worse + (0.4 * p.DM) + (0.3 * p.CM) + (0.3 * p.IM);
  const ESLOC_worse = p.ASLOC * (AAF_worse / 100);
  const Size_worse = p.M + ESLOC_worse;

  // Task 2
  const W = p.PREC + p.FLEX + p.RESL + p.TEAM + p.PMAT;
  const E = 0.91 + 0.01 * W;
  const EAF = p.RELY * p.PCAP * p.PCON * p.TOOL;
  const A = 2.94;
  const PM = A * Math.pow(SizeKLOC, E) * EAF;
  const F = 0.28 + 0.2 * (E - 0.91);
  const TDEV = 3.67 * Math.pow(PM, F);
  const AS = PM / TDEV;

  // Task 3
  const RE_before = p.risk_P * p.risk_L;
  const RE_after = (p.risk_P / 2) * p.risk_L;
  const RRL = (RE_before - RE_after) / p.risk_Cost;
  const risk_justified = RRL > 1;

  // Task 4
  const TCD = p.principal + (p.interest * 12);
  const n_BEP = p.principal / p.interest;
  const debt_toxic = n_BEP < 6;

  // Task 5
  const Cost_dev = PM * 152 * p.staff_price;
  const Cost_M = p.risk_Cost * 8 * p.staff_price;
  const Cost_P = p.principal * p.staff_price;
  const TotalBudget = Cost_dev + Cost_M + Cost_P;
  const over_budget = TotalBudget > p.limit_budget;

  // Task 7 SLIM
  const T_new = TDEV / 2;
  const ratio = Math.pow(TDEV / T_new, 4);
  const PM_new = PM * ratio;
  const AS_new = PM_new / T_new;
  const Cost_dev_new = PM_new * 152 * p.staff_price;
  const TotalBudget_new = Cost_dev_new + Cost_M + Cost_P;

  return {
    AAF, ESLOC, Size, SizeKLOC, savings_pct, aaf_warning,
    SU_worse, AAF_worse, ESLOC_worse, Size_worse,
    W, E, EAF, PM, TDEV, AS, F,
    RE_before, RE_after, RRL, risk_justified,
    TCD, n_BEP, debt_toxic,
    Cost_dev, Cost_M, Cost_P, TotalBudget, over_budget,
    T_new, ratio, PM_new, AS_new, Cost_dev_new, TotalBudget_new,
  };
}

// ─── SLIM CURVE DATA ─────────────────────────────────────────────────────────
function getSlimCurve(pm, tdev) {
  const points = [];
  const tMin = tdev * 0.5;
  const tMax = tdev * 2.0;
  for (let t = tMin; t <= tMax; t += (tMax - tMin) / 30) {
    const ratio = Math.pow(tdev / t, 4);
    const pmT = pm * ratio;
    points.push({ TDEV: parseFloat(t.toFixed(2)), PM: parseFloat(pmT.toFixed(2)), region: t < tdev * 0.75 ? "impossible" : "possible" });
  }
  return points;
}

// ─── COMPONENTS ─────────────────────────────────────────────────────────────
const fmt = (n, dec = 2) => typeof n === "number" ? n.toFixed(dec) : n;
const fmtMoney = (n) => "$" + Math.round(n).toLocaleString("en-US");

function Slider({ label, param, value, onChange, limits, step = 0.01, unit = "", hint = "" }) {
  const lim = limits[param] || { min: 0, max: 100 };
  const pct = ((value - lim.min) / (lim.max - lim.min)) * 100;
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 4 }}>
        <label style={{ fontSize: 11, letterSpacing: "0.08em", color: "#8fa3b1", textTransform: "uppercase", fontFamily: "'Space Mono', monospace" }}>
          {label}
          {hint && <span style={{ fontSize: 9, color: "#4a6070", marginLeft: 4, textTransform: "none", letterSpacing: 0 }}>{hint}</span>}
        </label>
        <span style={{ fontSize: 13, fontWeight: 700, color: "#e2f0fb", fontFamily: "'Space Mono', monospace" }}>
          {typeof value === "number" && value % 1 !== 0 ? value.toFixed(2) : value}{unit}
        </span>
      </div>
      <div style={{ position: "relative", height: 6, background: "#0d1f2d", borderRadius: 3 }}>
        <div style={{ position: "absolute", left: 0, top: 0, height: "100%", width: pct + "%", background: "linear-gradient(90deg,#0fa3b1,#5ef7d4)", borderRadius: 3, transition: "width 0.1s" }} />
        <input type="range" min={lim.min} max={lim.max} step={step}
          value={value}
          onChange={e => onChange(param, parseFloat(e.target.value))}
          style={{ position: "absolute", inset: 0, width: "100%", opacity: 0, cursor: "pointer", height: "100%", margin: 0 }} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 2 }}>
        <span style={{ fontSize: 9, color: "#2a4050" }}>{lim.min}{unit}</span>
        <span style={{ fontSize: 9, color: "#2a4050" }}>{lim.max}{unit}</span>
      </div>
    </div>
  );
}

function MetricCard({ label, value, sub, highlight, warning, good }) {
  const bg = warning ? "rgba(255,80,80,0.08)" : good ? "rgba(94,247,212,0.06)" : "rgba(15,163,177,0.06)";
  const border = warning ? "#ff5050" : good ? "#5ef7d4" : "#0fa3b1";
  return (
    <div style={{ background: bg, border: `1px solid ${border}22`, borderLeft: `3px solid ${border}`, padding: "12px 14px", borderRadius: 6, flex: 1, minWidth: 110 }}>
      <div style={{ fontSize: 9, color: "#4a7080", textTransform: "uppercase", letterSpacing: "0.1em", fontFamily: "'Space Mono', monospace", marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 800, color: warning ? "#ff7070" : good ? "#5ef7d4" : "#e2f0fb", fontFamily: "'Space Mono', monospace", lineHeight: 1.1 }}>{value}</div>
      {sub && <div style={{ fontSize: 10, color: "#4a7080", marginTop: 3 }}>{sub}</div>}
    </div>
  );
}

function Section({ title, icon, children }) {
  return (
    <div style={{ marginBottom: 28 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14, paddingBottom: 8, borderBottom: "1px solid #0d2535" }}>
        <span style={{ fontSize: 16 }}>{icon}</span>
        <h3 style={{ margin: 0, fontSize: 12, letterSpacing: "0.15em", textTransform: "uppercase", color: "#0fa3b1", fontFamily: "'Space Mono', monospace", fontWeight: 700 }}>{title}</h3>
      </div>
      {children}
    </div>
  );
}

const TABS = ["Reuse / ESLOC", "Бюджет", "Ризики", "SLIM Крива"];

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: "#071520", border: "1px solid #0fa3b133", padding: "8px 12px", borderRadius: 6, fontFamily: "'Space Mono', monospace", fontSize: 11 }}>
      <div style={{ color: "#5ef7d4", marginBottom: 4 }}>{label}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ color: p.color || "#e2f0fb" }}>{p.name}: {typeof p.value === "number" ? p.value.toFixed(2) : p.value}</div>
      ))}
    </div>
  );
};

// ─── EXPORT ──────────────────────────────────────────────────────────────────
function exportJSON(params, calc) {
  const data = { variant: VARIANT, timestamp: new Date().toISOString(), inputs: params, results: calc };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = `cocomo_v${VARIANT}.json`; a.click();
  URL.revokeObjectURL(url);
}

function exportCSV(params, calc) {
  const rows = [
    ["Parameter", "Value"],
    ["Variant", VARIANT],
    ["=== TASK 1 ===", ""],
    ["M (new LOC)", params.M],
    ["ASLOC", params.ASLOC],
    ["AA", params.AA], ["SU", params.SU], ["DM%", params.DM], ["CM%", params.CM], ["IM%", params.IM],
    ["AAF", calc.AAF.toFixed(2)],
    ["ESLOC", calc.ESLOC.toFixed(0)],
    ["Size (LOC)", calc.Size.toFixed(0)],
    ["Size (KLOC)", calc.SizeKLOC.toFixed(4)],
    ["Savings %", calc.savings_pct.toFixed(2)],
    ["=== TASK 2 ===", ""],
    ["W (SF sum)", calc.W.toFixed(2)],
    ["E (exponent)", calc.E.toFixed(4)],
    ["EAF", calc.EAF.toFixed(4)],
    ["PM (person-months)", calc.PM.toFixed(2)],
    ["TDEV (months)", calc.TDEV.toFixed(2)],
    ["AS (people)", calc.AS.toFixed(2)],
    ["=== TASK 3 ===", ""],
    ["RE_before (days)", calc.RE_before.toFixed(2)],
    ["RE_after (days)", calc.RE_after.toFixed(2)],
    ["RRL", calc.RRL.toFixed(3)],
    ["=== TASK 4 ===", ""],
    ["TCD (hours)", calc.TCD.toFixed(0)],
    ["Break-even (months)", calc.n_BEP.toFixed(2)],
    ["=== TASK 5 ===", ""],
    ["Cost_dev ($)", calc.Cost_dev.toFixed(2)],
    ["Cost_M ($)", calc.Cost_M.toFixed(2)],
    ["Cost_P ($)", calc.Cost_P.toFixed(2)],
    ["TotalBudget ($)", calc.TotalBudget.toFixed(2)],
    ["Limit Budget ($)", params.limit_budget],
    ["=== TASK 7 ===", ""],
    ["T_new (months)", calc.T_new.toFixed(2)],
    ["PM_new", calc.PM_new.toFixed(2)],
    ["AS_new", calc.AS_new.toFixed(2)],
    ["TotalBudget_new ($)", calc.TotalBudget_new.toFixed(2)],
  ];
  const csv = rows.map(r => r.map(c => `"${c}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = `cocomo_v${VARIANT}.csv`; a.click();
  URL.revokeObjectURL(url);
}

// ─── MAIN DASHBOARD ──────────────────────────────────────────────────────────
export default function CocomoDashboard() {
  const [params, setParams] = useState({ ...DEFAULTS });
  const [activeTab, setActiveTab] = useState(0);
  const [showWhatIf, setShowWhatIf] = useState(false);

  const calc = calculate(params);

  const handleChange = useCallback((key, val) => {
    setParams(prev => ({ ...prev, [key]: val }));
  }, []);

  // Chart data
  const reuseData = [
    { name: "Новий код M", value: params.M, fill: "#0fa3b1" },
    { name: "ASLOC (запозичений)", value: params.ASLOC, fill: "#1a4a6a" },
    { name: "ESLOC (еквів.)", value: Math.round(calc.ESLOC), fill: "#5ef7d4" },
    { name: "Size Total", value: Math.round(calc.Size), fill: "#e2b96f" },
    ...(showWhatIf ? [{ name: "Size (SU+20%)", value: Math.round(calc.Size_worse), fill: "#ff7070" }] : []),
  ];

  const budgetData = [
    { name: "Dev Cost", value: Math.round(calc.Cost_dev), fill: "#0fa3b1" },
    { name: "+ Risk Fund", value: Math.round(calc.Cost_dev + calc.Cost_M), fill: "#5ef7d4" },
    { name: "Total Budget", value: Math.round(calc.TotalBudget), fill: calc.over_budget ? "#ff5050" : "#e2b96f" },
    { name: "Ліміт", value: params.limit_budget, fill: "#ff505050" },
  ];

  const riskData = [
    { name: "RE_before", value: parseFloat(calc.RE_before.toFixed(2)), fill: "#ff5050" },
    { name: "RE_after", value: parseFloat(calc.RE_after.toFixed(2)), fill: "#e2b96f" },
    { name: "Cost_mitigation", value: params.risk_Cost, fill: "#0fa3b1" },
  ];

  const slimData = getSlimCurve(calc.PM, calc.TDEV);

  return (
    <div style={{
      minHeight: "100vh", background: "#040e18",
      fontFamily: "'Inter', 'Segoe UI', sans-serif",
      color: "#c8dce8",
    }}>
      {/* Google Fonts */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Mono:wght@400;700&family=Syne:wght@700;800&family=Inter:wght@400;500&display=swap');
        * { box-sizing: border-box; }
        ::-webkit-scrollbar { width: 4px; background: #040e18; }
        ::-webkit-scrollbar-thumb { background: #0fa3b133; border-radius: 2px; }
        input[type=range] { -webkit-appearance: none; appearance: none; }
      `}</style>

      {/* HEADER */}
      <div style={{ background: "linear-gradient(135deg, #071a2e 0%, #041020 100%)", borderBottom: "1px solid #0fa3b133", padding: "20px 28px" }}>
        <div style={{ maxWidth: 1400, margin: "0 auto", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <div>
            <div style={{ fontFamily: "'Syne', sans-serif", fontSize: 22, fontWeight: 800, color: "#e2f0fb", letterSpacing: "-0.02em" }}>
              COCOMO II <span style={{ color: "#0fa3b1" }}>Dashboard</span>
            </div>
            <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 10, color: "#2a6070", letterSpacing: "0.15em", marginTop: 2 }}>
              ВАРІАНТ №{VARIANT} · Модуль аналітики продажів · Post-Architecture
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={() => exportJSON(params, calc)} style={{ padding: "8px 16px", background: "transparent", border: "1px solid #0fa3b144", color: "#0fa3b1", borderRadius: 6, cursor: "pointer", fontSize: 11, fontFamily: "'Space Mono', monospace", letterSpacing: "0.05em" }}>
              ↓ JSON
            </button>
            <button onClick={() => exportCSV(params, calc)} style={{ padding: "8px 16px", background: "transparent", border: "1px solid #5ef7d444", color: "#5ef7d4", borderRadius: 6, cursor: "pointer", fontSize: 11, fontFamily: "'Space Mono', monospace", letterSpacing: "0.05em" }}>
              ↓ CSV
            </button>
            <button onClick={() => setParams({ ...DEFAULTS })} style={{ padding: "8px 16px", background: "transparent", border: "1px solid #e2b96f44", color: "#e2b96f", borderRadius: 6, cursor: "pointer", fontSize: 11, fontFamily: "'Space Mono', monospace" }}>
              ↺ Reset
            </button>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 1400, margin: "0 auto", padding: "24px 28px", display: "grid", gridTemplateColumns: "320px 1fr", gap: 24 }}>

        {/* LEFT PANEL — SLIDERS */}
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>

          {/* Task 1 */}
          <div style={{ background: "#071520", border: "1px solid #0d2535", borderRadius: 10, padding: "18px 16px" }}>
            <Section title="Завдання 1 · REUSE" icon="🔁">
              <Slider label="Новий код M" param="M" value={params.M} onChange={handleChange} limits={PARAM_LIMITS} step={500} unit=" LOC" />
              <Slider label="ASLOC (Reuse)" param="ASLOC" value={params.ASLOC} onChange={handleChange} limits={PARAM_LIMITS} step={100} unit=" LOC" />
              <Slider label="AA" param="AA" value={params.AA} onChange={handleChange} limits={PARAM_LIMITS} step={0.5} hint="0–8 балів" />
              <Slider label="SU (розуміння коду)" param="SU" value={params.SU} onChange={handleChange} limits={PARAM_LIMITS} step={1} hint="0–50" />
              <Slider label="DM% (зміна архіт.)" param="DM" value={params.DM} onChange={handleChange} limits={PARAM_LIMITS} step={1} unit="%" />
              <Slider label="CM% (зміна коду)" param="CM" value={params.CM} onChange={handleChange} limits={PARAM_LIMITS} step={1} unit="%" />
              <Slider label="IM% (інтеграція)" param="IM" value={params.IM} onChange={handleChange} limits={PARAM_LIMITS} step={1} unit="%" />
            </Section>
          </div>

          {/* Task 2 SF */}
          <div style={{ background: "#071520", border: "1px solid #0d2535", borderRadius: 10, padding: "18px 16px" }}>
            <Section title="Завдання 2 · Scale Factors" icon="📐">
              <Slider label="PREC" param="PREC" value={params.PREC} onChange={handleChange} limits={PARAM_LIMITS} step={0.01} />
              <Slider label="FLEX" param="FLEX" value={params.FLEX} onChange={handleChange} limits={PARAM_LIMITS} step={0.01} />
              <Slider label="RESL" param="RESL" value={params.RESL} onChange={handleChange} limits={PARAM_LIMITS} step={0.01} />
              <Slider label="TEAM" param="TEAM" value={params.TEAM} onChange={handleChange} limits={PARAM_LIMITS} step={0.01} />
              <Slider label="PMAT" param="PMAT" value={params.PMAT} onChange={handleChange} limits={PARAM_LIMITS} step={0.01} />
            </Section>
            <Section title="EAF Множники" icon="⚙️">
              <Slider label="RELY" param="RELY" value={params.RELY} onChange={handleChange} limits={PARAM_LIMITS} step={0.01} hint="надійність" />
              <Slider label="PCAP" param="PCAP" value={params.PCAP} onChange={handleChange} limits={PARAM_LIMITS} step={0.01} hint="здібності" />
              <Slider label="PCON" param="PCON" value={params.PCON} onChange={handleChange} limits={PARAM_LIMITS} step={0.01} hint="стабільність" />
              <Slider label="TOOL" param="TOOL" value={params.TOOL} onChange={handleChange} limits={PARAM_LIMITS} step={0.01} hint="інструменти" />
            </Section>
          </div>

          {/* Task 3 */}
          <div style={{ background: "#071520", border: "1px solid #0d2535", borderRadius: 10, padding: "18px 16px" }}>
            <Section title="Завдання 3 · Ризики" icon="⚠️">
              <Slider label="Ймовірність P" param="risk_P" value={params.risk_P} onChange={handleChange} limits={PARAM_LIMITS} step={0.01} />
              <Slider label="Збитки L (днів)" param="risk_L" value={params.risk_L} onChange={handleChange} limits={PARAM_LIMITS} step={1} unit=" д" />
              <Slider label="Вартість запоб. (днів)" param="risk_Cost" value={params.risk_Cost} onChange={handleChange} limits={PARAM_LIMITS} step={1} unit=" д" />
            </Section>
          </div>

          {/* Task 4 */}
          <div style={{ background: "#071520", border: "1px solid #0d2535", borderRadius: 10, padding: "18px 16px" }}>
            <Section title="Завдання 4 · Техборг" icon="💳">
              <Slider label="Principal (годин)" param="principal" value={params.principal} onChange={handleChange} limits={PARAM_LIMITS} step={1} unit=" г" />
              <Slider label="Interest (год/міс)" param="interest" value={params.interest} onChange={handleChange} limits={PARAM_LIMITS} step={1} unit=" г" />
            </Section>
          </div>

          {/* Task 5/6 */}
          <div style={{ background: "#071520", border: "1px solid #0d2535", borderRadius: 10, padding: "18px 16px" }}>
            <Section title="Завдання 5–6 · Фінанси" icon="💰">
              <Slider label="Ставка ($/год)" param="staff_price" value={params.staff_price} onChange={handleChange} limits={PARAM_LIMITS} step={1} unit=" $" />
            </Section>
          </div>
        </div>

        {/* RIGHT PANEL */}
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>

          {/* KPI ROW */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <MetricCard label="AAF" value={fmt(calc.AAF) + "%"} sub="коеф. адаптації" warning={calc.aaf_warning} />
            <MetricCard label="Size" value={Math.round(calc.Size).toLocaleString()} sub="LOC фінальний" />
            <MetricCard label="PM" value={fmt(calc.PM)} sub="людино-місяців" />
            <MetricCard label="TDEV" value={fmt(calc.TDEV)} sub="місяців" />
            <MetricCard label="AS" value={Math.ceil(calc.AS)} sub="людей в команді" />
            <MetricCard label="Budget" value={fmtMoney(calc.TotalBudget)} sub={`ліміт ${fmtMoney(params.limit_budget)}`} warning={calc.over_budget} good={!calc.over_budget} />
          </div>

          {/* ALERT BANNERS */}
          {calc.aaf_warning && (
            <div style={{ background: "#ff505015", border: "1px solid #ff505055", borderRadius: 8, padding: "10px 16px", fontSize: 12, color: "#ff8080", fontFamily: "'Space Mono', monospace" }}>
              ⚠️ AAF = {fmt(calc.AAF)}% &gt; 100% — Адаптація НЕДОЦІЛЬНА! Рекомендується писати код з нуля. Вартість тестування (IM={params.IM}%) перевищує економію.
            </div>
          )}
          {calc.over_budget && (
            <div style={{ background: "#ff505015", border: "1px solid #ff505055", borderRadius: 8, padding: "10px 16px", fontSize: 12, color: "#ff8080", fontFamily: "'Space Mono', monospace" }}>
              🚨 PROJECT OVERBUDGET! Перевищення: {fmtMoney(calc.TotalBudget - params.limit_budget)}
            </div>
          )}
          {calc.debt_toxic && (
            <div style={{ background: "#e2b96f15", border: "1px solid #e2b96f55", borderRadius: 8, padding: "10px 16px", fontSize: 12, color: "#e2b96f", fontFamily: "'Space Mono', monospace" }}>
              💳 ТОКСИЧНИЙ БОРГ! Break-even = {fmt(calc.n_BEP)} міс. (&lt;6) — рефакторинг необхідний негайно!
            </div>
          )}

          {/* CHARTS TABS */}
          <div style={{ background: "#071520", border: "1px solid #0d2535", borderRadius: 10, overflow: "hidden" }}>
            <div style={{ display: "flex", borderBottom: "1px solid #0d2535" }}>
              {TABS.map((t, i) => (
                <button key={i} onClick={() => setActiveTab(i)} style={{
                  flex: 1, padding: "12px 8px", background: activeTab === i ? "#0d1f2d" : "transparent",
                  border: "none", borderBottom: activeTab === i ? "2px solid #0fa3b1" : "2px solid transparent",
                  color: activeTab === i ? "#0fa3b1" : "#3a5060", cursor: "pointer",
                  fontSize: 10, fontFamily: "'Space Mono', monospace", letterSpacing: "0.05em",
                  textTransform: "uppercase", transition: "all 0.2s"
                }}>{t}</button>
              ))}
            </div>

            <div style={{ padding: "20px 16px" }}>
              {/* TAB 0: REUSE */}
              {activeTab === 0 && (
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                    <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 10, color: "#4a7080" }}>
                      Reuse економія: <span style={{ color: calc.savings_pct < 0 ? "#ff7070" : "#5ef7d4", fontWeight: 700 }}>{fmt(calc.savings_pct)}%</span>
                      <span style={{ marginLeft: 16 }}>ESLOC = {Math.round(calc.ESLOC).toLocaleString()} LOC</span>
                    </div>
                    <button onClick={() => setShowWhatIf(v => !v)} style={{
                      padding: "5px 12px", background: showWhatIf ? "#ff707030" : "transparent",
                      border: `1px solid ${showWhatIf ? "#ff7070" : "#0fa3b144"}`,
                      color: showWhatIf ? "#ff7070" : "#0fa3b1", borderRadius: 4, cursor: "pointer",
                      fontSize: 10, fontFamily: "'Space Mono', monospace"
                    }}>
                      {showWhatIf ? "✗" : "+"} What-if SU+20%
                    </button>
                  </div>
                  {showWhatIf && (
                    <div style={{ background: "#ff707010", border: "1px solid #ff707033", borderRadius: 6, padding: "8px 12px", marginBottom: 12, fontSize: 11, fontFamily: "'Space Mono', monospace", color: "#ff9090" }}>
                      SU: {params.SU} → {fmt(calc.SU_worse, 1)} | AAF: {fmt(calc.AAF)}% → {fmt(calc.AAF_worse)}% | Size: {Math.round(calc.Size).toLocaleString()} → {Math.round(calc.Size_worse).toLocaleString()} LOC (+{Math.round(calc.Size_worse - calc.Size).toLocaleString()})
                    </div>
                  )}
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={reuseData} margin={{ top: 5, right: 10, bottom: 20, left: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#0d2535" />
                      <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#4a7080", fontFamily: "Space Mono" }} angle={-15} textAnchor="end" />
                      <YAxis tick={{ fontSize: 10, fill: "#4a7080", fontFamily: "Space Mono" }} tickFormatter={v => (v/1000).toFixed(1)+"K"} />
                      <Tooltip content={<CustomTooltip />} />
                      <Bar dataKey="value" name="LOC" radius={[3, 3, 0, 0]}>
                        {reuseData.map((entry, i) => (
                          <rect key={i} fill={entry.fill} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                  <div style={{ marginTop: 16, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                    <MetricCard label="AAF" value={fmt(calc.AAF) + "%"} warning={calc.aaf_warning} />
                    <MetricCard label="ESLOC" value={Math.round(calc.ESLOC).toLocaleString()} sub="еквівалентних LOC" />
                    <MetricCard label="Реальна економія" value={fmt(Math.max(0, calc.savings_pct)) + "%"} good={calc.savings_pct > 0} warning={calc.savings_pct <= 0} />
                    <MetricCard label="Size Total" value={(calc.SizeKLOC).toFixed(3) + " KLOC"} />
                  </div>
                </div>
              )}

              {/* TAB 1: BUDGET */}
              {activeTab === 1 && (
                <div>
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={budgetData} margin={{ top: 5, right: 10, bottom: 5, left: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#0d2535" />
                      <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#4a7080", fontFamily: "Space Mono" }} />
                      <YAxis tick={{ fontSize: 10, fill: "#4a7080", fontFamily: "Space Mono" }} tickFormatter={v => "$" + (v/1000).toFixed(0) + "K"} />
                      <Tooltip content={<CustomTooltip />} formatter={(v) => fmtMoney(v)} />
                      <ReferenceLine y={params.limit_budget} stroke="#ff505077" strokeDasharray="5 5" label={{ value: "Ліміт", fill: "#ff5050", fontSize: 10 }} />
                      <Bar dataKey="value" name="$" radius={[3, 3, 0, 0]}>
                        {budgetData.map((entry, i) => (
                          <rect key={i} fill={entry.fill} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                  <div style={{ marginTop: 16, display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 8 }}>
                    <MetricCard label="Dev Cost" value={fmtMoney(calc.Cost_dev)} />
                    <MetricCard label="Risk Fund" value={fmtMoney(calc.Cost_M)} />
                    <MetricCard label="Debt Cost" value={fmtMoney(calc.Cost_P)} />
                    <MetricCard label="TOTAL" value={fmtMoney(calc.TotalBudget)} warning={calc.over_budget} good={!calc.over_budget} />
                  </div>
                  <div style={{ marginTop: 12, background: "#0d1f2d", borderRadius: 8, padding: "12px 16px", fontFamily: "'Space Mono', monospace", fontSize: 11, color: "#5a8090" }}>
                    <div style={{ marginBottom: 4 }}>PM = {fmt(calc.PM)} · 152 год · ${params.staff_price}/год = <span style={{ color: "#e2f0fb" }}>{fmtMoney(calc.Cost_dev)}</span></div>
                    <div style={{ marginBottom: 4 }}>Risk: {params.risk_Cost} днів · 8год · ${params.staff_price} = <span style={{ color: "#e2f0fb" }}>{fmtMoney(calc.Cost_M)}</span></div>
                    <div>TechDebt: {params.principal}год · ${params.staff_price} = <span style={{ color: "#e2f0fb" }}>{fmtMoney(calc.Cost_P)}</span></div>
                  </div>
                </div>
              )}

              {/* TAB 2: RISKS */}
              {activeTab === 2 && (
                <div>
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={riskData} margin={{ top: 5, right: 10, bottom: 5, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#0d2535" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#4a7080", fontFamily: "Space Mono" }} />
                      <YAxis tick={{ fontSize: 10, fill: "#4a7080", fontFamily: "Space Mono" }} unit=" д" />
                      <Tooltip content={<CustomTooltip />} />
                      <Bar dataKey="value" name="днів" radius={[3, 3, 0, 0]}>
                        {riskData.map((entry, i) => (
                          <rect key={i} fill={entry.fill} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                  <div style={{ marginTop: 16, display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
                    <MetricCard label="RE_before" value={fmt(calc.RE_before) + " д"} warning />
                    <MetricCard label="RE_after" value={fmt(calc.RE_after) + " д"} />
                    <MetricCard label="RRL" value={fmt(calc.RRL)} sub="&gt;1 = вигідно" good={calc.risk_justified} warning={!calc.risk_justified} />
                  </div>
                  <div style={{ marginTop: 12, background: "#0d1f2d", borderRadius: 8, padding: "12px 16px", fontFamily: "'Space Mono', monospace", fontSize: 11, color: "#5a8090" }}>
                    <div>RE_before = {params.risk_P} × {params.risk_L} = <span style={{ color: "#ff7070" }}>{fmt(calc.RE_before)} дн.</span></div>
                    <div>RE_after = ({params.risk_P}/2) × {params.risk_L} = <span style={{ color: "#e2b96f" }}>{fmt(calc.RE_after)} дн.</span></div>
                    <div>RRL = ({fmt(calc.RE_before)} − {fmt(calc.RE_after)}) / {params.risk_Cost} = <span style={{ color: calc.risk_justified ? "#5ef7d4" : "#ff7070", fontWeight: 700 }}>{fmt(calc.RRL)}</span></div>
                    <div style={{ marginTop: 8, color: calc.risk_justified ? "#5ef7d4" : "#ff7070", fontWeight: 700 }}>
                      {calc.risk_justified ? "✓ Контрзахід ЕКОНОМІЧНО ВИГІДНИЙ" : "✗ Контрзахід не окупається"}
                    </div>
                    <div style={{ marginTop: 8, borderTop: "1px solid #0d2535", paddingTop: 8 }}>
                      <div style={{ color: "#8a9ca8", marginBottom: 4 }}>Техборг:</div>
                      <div>TCD = {params.principal} + ({params.interest}×12) = <span style={{ color: "#e2f0fb" }}>{calc.TCD} год</span></div>
                      <div>Break-even = {params.principal}/{params.interest} = <span style={{ color: calc.debt_toxic ? "#ff7070" : "#5ef7d4", fontWeight: 700 }}>{fmt(calc.n_BEP)} міс.</span>
                        {calc.debt_toxic && <span style={{ color: "#ff7070" }}> ← ТОКСИЧНИЙ!</span>}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: SLIM */}
              {activeTab === 3 && (
                <div>
                  <div style={{ marginBottom: 12, display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 8 }}>
                    <MetricCard label="TDEV" value={fmt(calc.TDEV) + " міс"} />
                    <MetricCard label="T_new (÷2)" value={fmt(calc.T_new) + " міс"} warning />
                    <MetricCard label="PM_new" value={fmt(calc.PM_new)} sub={`×${fmt(calc.ratio, 0)} разів`} warning />
                    <MetricCard label="AS_new" value={Math.ceil(calc.AS_new)} sub="людей!" warning />
                  </div>
                  <ResponsiveContainer width="100%" height={250}>
                    <LineChart data={slimData} margin={{ top: 5, right: 20, bottom: 20, left: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#0d2535" />
                      <XAxis dataKey="TDEV" label={{ value: "TDEV (міс)", position: "insideBottom", offset: -10, fill: "#4a7080", fontSize: 10 }} tick={{ fontSize: 9, fill: "#4a7080" }} />
                      <YAxis label={{ value: "PM", angle: -90, position: "insideLeft", fill: "#4a7080", fontSize: 10 }} tick={{ fontSize: 9, fill: "#4a7080" }} />
                      <Tooltip content={<CustomTooltip />} />
                      <ReferenceLine x={calc.TDEV} stroke="#5ef7d4" strokeDasharray="4 4" label={{ value: "Норма", fill: "#5ef7d4", fontSize: 9 }} />
                      <ReferenceLine x={calc.T_new} stroke="#ff5050" strokeDasharray="4 4" label={{ value: "Impossible!", fill: "#ff5050", fontSize: 9 }} />
                      <Line type="monotone" dataKey="PM" stroke="#0fa3b1" strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                  <div style={{ background: "#ff505010", border: "1px solid #ff505033", borderRadius: 8, padding: "12px 16px", marginTop: 12, fontFamily: "'Space Mono', monospace", fontSize: 11 }}>
                    <div style={{ color: "#ff8080", fontWeight: 700, marginBottom: 6 }}>📊 Закон 4-го ступеня Патнама:</div>
                    <div style={{ color: "#8a9ca8" }}>PM_new / PM_old = (TDEV / T_new)⁴ = (2)⁴ = <span style={{ color: "#ff7070", fontWeight: 700 }}>16×</span></div>
                    <div style={{ marginTop: 4, color: "#8a9ca8" }}>Budget_new = <span style={{ color: "#ff7070", fontWeight: 700 }}>{fmtMoney(calc.TotalBudget_new)}</span> (vs {fmtMoney(calc.TotalBudget)})</div>
                    <div style={{ marginTop: 4, color: "#8a9ca8" }}>Потрібно людей: <span style={{ color: "#ff7070", fontWeight: 700 }}>{Math.ceil(calc.AS_new)}</span> → неможливо!</div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* DETAIL TABLES */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>

            {/* Task 1+2 formulas */}
            <div style={{ background: "#071520", border: "1px solid #0d2535", borderRadius: 10, padding: "16px" }}>
              <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 10, color: "#0fa3b1", letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 12 }}>⚙️ Розрахунки</div>
              {[
                ["AAF", `${params.AA} + ${params.SU} + 0.4·${params.DM} + 0.3·${params.CM} + 0.3·${params.IM}`, fmt(calc.AAF) + "%"],
                ["ESLOC", `${params.ASLOC} × (${fmt(calc.AAF)}% / 100)`, Math.round(calc.ESLOC).toLocaleString()],
                ["Size", `${params.M.toLocaleString()} + ${Math.round(calc.ESLOC).toLocaleString()}`, Math.round(calc.Size).toLocaleString() + " LOC"],
                ["W (SF)", `${params.PREC}+${params.FLEX}+${params.RESL}+${params.TEAM}+${params.PMAT}`, fmt(calc.W)],
                ["E", `0.91 + 0.01 × ${fmt(calc.W)}`, fmt(calc.E, 4)],
                ["EAF", `${params.RELY}×${params.PCAP}×${params.PCON}×${params.TOOL}`, fmt(calc.EAF, 4)],
                ["PM", `2.94 × ${fmt(calc.SizeKLOC, 4)}^${fmt(calc.E, 4)} × ${fmt(calc.EAF, 4)}`, fmt(calc.PM) + " PM"],
                ["F", `0.28 + 0.2×(${fmt(calc.E, 4)}−0.91)`, fmt(calc.F, 4)],
                ["TDEV", `3.67 × ${fmt(calc.PM)}^${fmt(calc.F, 4)}`, fmt(calc.TDEV) + " міс"],
                ["AS", `${fmt(calc.PM)} / ${fmt(calc.TDEV)}`, fmt(calc.AS) + " осіб"],
              ].map(([label, formula, result], i) => (
                <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "5px 0", borderBottom: "1px solid #0d1f2d", fontSize: 10, fontFamily: "'Space Mono', monospace" }}>
                  <span style={{ color: "#0fa3b1", minWidth: 50 }}>{label}</span>
                  <span style={{ color: "#2a4050", flex: 1, padding: "0 8px", fontSize: 9 }}>{formula}</span>
                  <span style={{ color: "#e2f0fb", fontWeight: 700, textAlign: "right" }}>{result}</span>
                </div>
              ))}
            </div>

            {/* Verdict panel */}
            <div style={{ background: "#071520", border: "1px solid #0d2535", borderRadius: 10, padding: "16px", display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 10, color: "#0fa3b1", letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 4 }}>🧾 Вердикти PM</div>

              {[
                {
                  label: "Reuse аналіз",
                  ok: !calc.aaf_warning,
                  text: calc.aaf_warning
                    ? `AAF=${fmt(calc.AAF)}% > 100%! Відмовтесь від Reuse.`
                    : `Реальна економія ${fmt(calc.savings_pct)}%. Reuse доцільний.`
                },
                {
                  label: "RRL ризику",
                  ok: calc.risk_justified,
                  text: calc.risk_justified
                    ? `RRL=${fmt(calc.RRL)} > 1. Витрати ${params.risk_Cost} дн. виправдані.`
                    : `RRL=${fmt(calc.RRL)} < 1. Контрзахід не окупається.`
                },
                {
                  label: "Техборг",
                  ok: !calc.debt_toxic,
                  text: calc.debt_toxic
                    ? `Break-even ${fmt(calc.n_BEP)} міс. ТОКСИЧНИЙ борг!`
                    : `Break-even ${fmt(calc.n_BEP)} міс. — допустимо.`
                },
                {
                  label: "Бюджет",
                  ok: !calc.over_budget,
                  text: calc.over_budget
                    ? `PROJECT OVERBUDGET! +${fmtMoney(calc.TotalBudget - params.limit_budget)}`
                    : `В межах ліміту. Залишок: ${fmtMoney(params.limit_budget - calc.TotalBudget)}`
                },
                {
                  label: "SLIM стиск",
                  ok: false,
                  text: `T/2 = ×16 PM. Бюджет ${fmtMoney(calc.TotalBudget_new)}, ${Math.ceil(calc.AS_new)} людей — НЕМОЖЛИВО.`
                },
              ].map((v, i) => (
                <div key={i} style={{ background: v.ok ? "#5ef7d410" : "#ff505010", border: `1px solid ${v.ok ? "#5ef7d433" : "#ff505033"}`, borderRadius: 6, padding: "8px 12px", fontSize: 10, fontFamily: "'Space Mono', monospace" }}>
                  <div style={{ color: v.ok ? "#5ef7d4" : "#ff7070", fontWeight: 700, marginBottom: 2 }}>
                    {v.ok ? "✓" : "✗"} {v.label}
                  </div>
                  <div style={{ color: "#7a9aaa" }}>{v.text}</div>
                </div>
              ))}
            </div>
          </div>

        </div>
      </div>

      <div style={{ textAlign: "center", padding: "16px", fontFamily: "'Space Mono', monospace", fontSize: 9, color: "#1a3040", borderTop: "1px solid #0d2535" }}>
        COCOMO II Post-Architecture · Варіант {VARIANT} · Модуль аналітики продажів · A=2.94
      </div>
    </div>
  );
}