import { useState, useEffect, useRef, useCallback } from "react";
import { useSocket } from "./hooks/useSocket.js";

// ── Playbook Data (embedded for offline fallback) ────────────────────────────

const TARIFF_PLAYBOOK = [
  { step: 1, label: "Cryptic Post", desc: "Trump posts vague hint about incoming tariffs on a country/sector. Markets drift slightly lower. Retail still calm.", signal: "WATCH", action: "Begin scanning for affected sectors. Set GTC limit buy orders 10–15% below current price on quality names. No action yet.", assets: { equities: "NEUTRAL", oil: "NEUTRAL", gold: "SLIGHT BUY", vix: "WATCH" }, timing: "Days 1–3", color: "#f0b429" },
  { step: 2, label: "Large Rate Announced", desc: "50%+ tariff announced publicly. Market crashes to shake out weak positions. Fear spikes, VIX surges.", signal: "SELL / HEDGE", action: "Reduce equities exposure 20–30%. Buy SPY puts 2–4 weeks out. Buy gold. This is the panic phase — do NOT chase shorts here.", assets: { equities: "REDUCE", oil: "NEUTRAL", gold: "BUY", vix: "SPIKE" }, timing: "Day 3–5", color: "#e53e3e" },
  { step: 3, label: "Head-Fake Rally / Fresh Lows", desc: "Dip buyers step in. Brief rally. Then fails and makes fresh lows. Smart money begins quietly accumulating.", signal: "ACCUMULATE (DCA)", action: "Start first tranche buy (25% position). Focus on SPY, QQQ, sector ETFs affected by tariffs. This is where smart money enters.", assets: { equities: "DCA BUY", oil: "NEUTRAL", gold: "HOLD", vix: "ELEVATED" }, timing: "Day 5–10", color: "#dd6b20" },
  { step: 4, label: "Friday Night Double-Down", desc: "After market close Friday, Trump escalates further. New tariff threat or expansion. Weekend buffer begins.", signal: "HOLD / ADD", action: "Do NOT sell into Friday panic. This is a buying signal in disguise. Add second tranche over the weekend. Set weekend news alerts.", assets: { equities: "ADD", oil: "SLIGHT BUY", gold: "HOLD", vix: "ELEVATED" }, timing: "Friday Evening", color: "#d69e2e" },
  { step: 5, label: "Target Country Responds", desc: "Saturday: target nation issues counter-threat, press conference, or retaliatory announcement. Theater begins.", signal: "HOLD", action: "Hold positions. Counter-response is expected and scripted. Monitor weekend news for off-ramp language or softening. Do not react to rhetoric.", assets: { equities: "HOLD", oil: "HOLD", gold: "HOLD", vix: "WATCH" }, timing: "Saturday", color: "#d69e2e" },
  { step: 6, label: "Trump Posts 'Working on Solution'", desc: "Sunday pre-futures: Trump posts on Truth Social/X that he is 'working on something' or 'talks are happening.' Classic signal.", signal: "PREPARE TO BUY", action: "Prepare full buy. Set market-on-open orders for Monday. This is the clearest buy signal in the entire playbook. Maximum conviction entry point.", assets: { equities: "STRONG BUY", oil: "REDUCE", gold: "REDUCE", vix: "SELL" }, timing: "Sunday Pre-Futures", color: "#38a169" },
  { step: 7, label: "Futures Gap Up, Lose Momentum", desc: "Futures open sharply higher Sunday 6PM ET. Momentum fades into Monday open. Dip within the rally.", signal: "BUY THE DIP IN RALLY", action: "If you missed step 6, buy the intraday dip Monday. Futures fade is normal. The real move comes Tuesday–Wednesday when Bessent speaks.", assets: { equities: "BUY", oil: "REDUCE", gold: "HOLD", vix: "SELL" }, timing: "Sunday 6PM – Monday AM", color: "#2f855a" },
  { step: 8, label: "Bessent on TV", desc: "Treasury Secretary Bessent appears on morning TV (CNBC/Fox Business). Tone is reassuring. 'Constructive negotiations underway.'", signal: "BUY CONFIRMATION", action: "Full position. This is the institutional confirmation. If not fully loaded, add now. This historically precedes the deal announcement within 2–4 weeks.", assets: { equities: "FULL BUY", oil: "NEUTRAL", gold: "REDUCE", vix: "SELL" }, timing: "Monday–Tuesday", color: "#276749" },
  { step: 9, label: "Admin Members Tease Deal", desc: "Over 2–4 weeks, various officials (Lutnick, Navarro, etc.) appear on media teasing frameworks, timelines, positive signals.", signal: "HOLD LONGS", action: "Hold full long positions. This is the drift-higher phase. Do not overtrade. Trail stops under recent lows. Begin planning exit levels.", assets: { equities: "HOLD LONG", oil: "NEUTRAL", gold: "NEUTRAL", vix: "LOW" }, timing: "2–4 Weeks", color: "#276749" },
  { step: 10, label: "Deal Announced / Record High", desc: "Trump announces new trade deal. Market hits all-time high or major resistance. News euphoria. Retail FOMO buying.", signal: "SELL / TAKE PROFIT", action: "Sell 50–75% of position into the announcement spike. Keep a runner. This is the exit. Retail is buying your shares. Do not get greedy.", assets: { equities: "SELL", oil: "NEUTRAL", gold: "BUY", vix: "WATCH" }, timing: "Deal Day", color: "#e53e3e" },
  { step: 11, label: "RESET — Repeat Begins", desc: "Cycle complete. Trump begins hinting at next target. Pattern re-initiates within weeks to months.", signal: "RESET", action: "Full cash or minimal position. Reload GTC orders. Watch for Step 1 signals on next target. The playbook repeats.", assets: { equities: "NEUTRAL", oil: "NEUTRAL", gold: "NEUTRAL", vix: "NEUTRAL" }, timing: "Post-Deal", color: "#718096" },
];

const CONFLICT_PLAYBOOK = [
  { step: 1, label: "Information Pressure", desc: "Leaks, reports, unnamed officials. 'The US is considering...' language. Market barely reacts. Saber-rattling phase begins.", signal: "WATCH", action: "No position change. Begin monitoring oil futures, defense stocks (LMT, RTX, NOC). Set price alerts on crude.", assets: { equities: "NEUTRAL", oil: "WATCH", gold: "SLIGHT BUY", vix: "WATCH" }, timing: "Days 1–7", color: "#f0b429" },
  { step: 2, label: "Threats Ramp Up / Posturing", desc: "Trump tweets/posts directly. Military assets moved. Language becomes specific. Allies briefed. Tension visible in oil/gold.", signal: "REDUCE RISK", action: "Reduce equity exposure 15–20%. Buy OIL (USO/XLE) as hedge. Add gold (GLD). Start scaling into defensive names.", assets: { equities: "REDUCE", oil: "BUY", gold: "BUY", vix: "RISING" }, timing: "Days 7–14", color: "#d69e2e" },
  { step: 3, label: "Friday Night Strike / Action", desc: "The signature move: major action breaks after 4PM ET Friday. Airstrike, sanctions, military deployment. Weekend buffer deployed.", signal: "SELL / HEDGE", action: "CRITICAL: Sell equities into any Sunday futures gap-down. Buy crude oil hard. This is the maximum fear entry for energy. Expect DOW -500 to -1100 Monday.", assets: { equities: "SELL", oil: "STRONG BUY", gold: "STRONG BUY", vix: "SPIKE" }, timing: "Friday Night", color: "#e53e3e" },
  { step: 4, label: "Risk Premiums Priced In", desc: "Monday–Tuesday panic. Markets price in worst case. Bond yields fall. Safe havens surge. Algos amplify the move.", signal: "HOLD SHORTS / HOLD OIL", action: "Hold energy and defensive positions. Do NOT buy equities yet — this is not the bottom. Multiple 'dead cat' bounces expected. Wait for Step 5.", assets: { equities: "HOLD SHORT", oil: "HOLD", gold: "HOLD", vix: "ELEVATED" }, timing: "Days 1–5 Post-Strike", color: "#e53e3e" },
  { step: 5, label: "'Forever War' Language", desc: "Trump publicly says the conflict could last 'forever' or uses extreme language about military capability. This is the negotiation ceiling, not sincere policy.", signal: "NEAR BOTTOM — CAUTIOUS BUY", action: "Begin first equity tranche. This language historically marks the peak of escalation rhetoric. Not the last dip, but getting close. Start accumulating quality.", assets: { equities: "START BUY", oil: "HOLD", gold: "HOLD", vix: "WATCH" }, timing: "~Day 10", color: "#dd6b20" },
  { step: 6, label: "Market Prices Prolonged Conflict", desc: "Third dip. Structural position changes. Hedge funds extend shorts. Oil at extreme premium. Retail starts panic-selling. This is the structural low.", signal: "MAXIMUM OPPORTUNITY", action: "Full equity accumulation. This is the 'third dip' — the one where positions structurally change. Buy SPY/QQQ aggressively. Sell oil into further spikes.", assets: { equities: "AGGRESSIVE BUY", oil: "START SELLING", gold: "HOLD", vix: "PEAK SELL" }, timing: "Day 10–20", color: "#38a169" },
  { step: 7, label: "Conditional De-Escalation Signals", desc: "Trump hints at possible deal. Language like 'ending soon' but 'not this week.' Conditional language. Opponent signals openness to talks. NYT/WaPo report 'secret talks.'", signal: "PREPARE REVERSAL", action: "Begin rotating: reduce oil, add equities. This is the pivot signal. The deal is coming. Position ahead of it. This phase can last days to weeks.", assets: { equities: "ADD", oil: "REDUCE", gold: "REDUCE", vix: "SELL" }, timing: "Day 15–25", color: "#2f855a" },
  { step: 8, label: "Deal Framework Appears", desc: "Specific framework leaks. 'Ceasefire terms,' 'nuclear concessions,' 'security arrangement.' Sources confirm back-channel diplomacy. Oil begins falling.", signal: "BUY AGGRESSIVELY", action: "Maximum long equities. Sell remaining oil. Buy airlines, consumer discretionary, financials — all the rate-sensitive names crushed during conflict. The repricing begins.", assets: { equities: "FULL BUY", oil: "SELL", gold: "SELL", vix: "SELL" }, timing: "Day 20–30", color: "#276749" },
  { step: 9, label: "Deal Announced", desc: "Official announcement. Trump frames it as victory: 'I got a better deal than anyone thought possible.' Markets violently reprice higher.", signal: "SELL INTO SPIKE", action: "Sell 50–70% into the announcement spike. Violent repricing happens fast. Retail FOMO buys your position. Keep runner for follow-through.", assets: { equities: "SELL PARTIALLY", oil: "FLAT", gold: "FLAT", vix: "SELL" }, timing: "Deal Day", color: "#e53e3e" },
  { step: 10, label: "Market Repricing Complete", desc: "Follow-through rally. Record highs in some cases. Risk premium fully unwound. Economy reprices. Post-deal drift continues.", signal: "TAKE PROFIT / RESET", action: "Exit remaining longs at resistance. Move to cash. Reload GTC orders for next cycle. The playbook resets. Watch for new Step 1 signals.", assets: { equities: "SELL / CASH", oil: "NEUTRAL", gold: "NEUTRAL", vix: "NEUTRAL" }, timing: "Post-Deal Weeks", color: "#718096" },
];

const SIGNAL_COLORS = {
  "WATCH": "#f0b429", "SELL / HEDGE": "#e53e3e", "SELL / TAKE PROFIT": "#e53e3e",
  "SELL": "#e53e3e", "ACCUMULATE (DCA)": "#ed8936", "HOLD / ADD": "#ed8936",
  "HOLD": "#718096", "HOLD LONGS": "#48bb78", "PREPARE TO BUY": "#48bb78",
  "BUY THE DIP IN RALLY": "#48bb78", "BUY CONFIRMATION": "#38a169",
  "BUY AGGRESSIVELY": "#38a169", "NEAR BOTTOM — CAUTIOUS BUY": "#ed8936",
  "MAXIMUM OPPORTUNITY": "#38a169", "PREPARE REVERSAL": "#48bb78",
  "REDUCE RISK": "#e53e3e", "HOLD SHORTS / HOLD OIL": "#718096",
  "SELL INTO SPIKE": "#e53e3e", "TAKE PROFIT / RESET": "#e53e3e",
  "RESET": "#718096", "START BUY": "#ed8936", "SELL PARTIALLY": "#e53e3e",
  "FULL BUY": "#38a169", "NEUTRAL": "#718096",
};

// ── API helpers ──────────────────────────────────────────────────────────────

async function api(path, opts = {}) {
  try {
    const res = await fetch(`/api${path}`, {
      headers: { "Content-Type": "application/json" },
      ...opts,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    return await res.json();
  } catch {
    return null;
  }
}

// ── Main App ─────────────────────────────────────────────────────────────────

export default function App() {
  const [activePlaybook, setActivePlaybook] = useState("CONFLICT");
  const [tariffStep, setTariffStep] = useState(1);
  const [conflictStep, setConflictStep] = useState(1);
  const [events, setEvents] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [account, setAccount] = useState(null);
  const [macroData, setMacroData] = useState([]);
  const [newsFeed, setNewsFeed] = useState([]);
  const [marketStatus, setMarketStatus] = useState(null);
  const [recommendations, setRecommendations] = useState(null);
  const [newEvent, setNewEvent] = useState({ type: "CONFLICT", source: "Manual", text: "", step: 1 });
  const [showAddEvent, setShowAddEvent] = useState(false);
  const [showAlerts, setShowAlerts] = useState(false);
  const [time, setTime] = useState(new Date());
  const eventsEndRef = useRef(null);

  const { connected, lastEvent, lastAlert, stateUpdate, quotes: wsQuotes, vix: wsVix, requestNotifications } = useSocket();

  // Clock
  useEffect(() => {
    const t = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // Initial data load
  useEffect(() => {
    requestNotifications();
    api("/playbook/state").then((s) => { if (s) { setTariffStep(s.tariff_step); setConflictStep(s.conflict_step); } });
    api("/events?limit=50").then((e) => { if (e) setEvents(e.reverse()); });
    api("/alerts?limit=20").then((a) => { if (a) setAlerts(a); });
    api("/playbook/recommend").then((r) => { if (r) setRecommendations(r); });
    refreshMarket();
    refreshNews();
    const marketInterval = setInterval(refreshMarket, 30000);
    const newsInterval = setInterval(refreshNews, 120000);
    return () => { clearInterval(marketInterval); clearInterval(newsInterval); };
  }, []);

  // WebSocket events
  useEffect(() => { if (lastEvent) setEvents((prev) => [...prev, lastEvent]); }, [lastEvent]);
  useEffect(() => { if (lastAlert) setAlerts((prev) => [lastAlert, ...prev]); }, [lastAlert]);
  useEffect(() => {
    if (stateUpdate) {
      setTariffStep(stateUpdate.tariff_step);
      setConflictStep(stateUpdate.conflict_step);
      api("/playbook/recommend").then((r) => { if (r) setRecommendations(r); });
    }
  }, [stateUpdate]);

  async function refreshMarket() {
    const macro = await api("/market/macro");
    if (macro) setMacroData(macro.macro || []);
    const a = await api("/market/account");
    if (a) setAccount(a);
    const status = await api("/market/status");
    if (status) setMarketStatus(status);
  }

  async function refreshNews() {
    const news = await api("/market/news");
    if (news) setNewsFeed(news.slice(0, 30));
  }

  // Merge WebSocket real-time quotes with REST data
  const allQuotes = (() => {
    const merged = new Map();
    // REST macro data as base
    for (const m of macroData) {
      merged.set(m.symbol, m);
    }
    // WebSocket real-time overlay (higher priority)
    for (const [sym, q] of wsQuotes) {
      merged.set(sym, q);
    }
    return [...merged.values()];
  })();

  // VIX from WebSocket or fallback to REST
  const currentVix = wsVix || allQuotes.find((q) => q.symbol === "VIX" || q.rawSymbol === "^VIX");
  const vixPrice = currentVix?.price;
  const vixLevel = !vixPrice ? "OFFLINE" : vixPrice < 15 ? "CALM" : vixPrice < 20 ? "NORMAL" : vixPrice < 25 ? "ELEVATED" : vixPrice < 30 ? "HIGH" : vixPrice < 40 ? "EXTREME" : "PANIC";
  const vixColor = { CALM: "#48bb78", NORMAL: "#48bb78", ELEVATED: "#f0b429", HIGH: "#ed8936", EXTREME: "#e53e3e", PANIC: "#e53e3e", OFFLINE: "#4a5568" }[vixLevel];

  const playbook = activePlaybook === "TARIFF" ? TARIFF_PLAYBOOK : CONFLICT_PLAYBOOK;
  const currentStepNum = activePlaybook === "TARIFF" ? tariffStep : conflictStep;
  const currentStepIndex = currentStepNum - 1;
  const currentStep = playbook[currentStepIndex];

  const updateStep = useCallback(async (newStep) => {
    const field = activePlaybook === "TARIFF" ? "tariff_step" : "conflict_step";
    if (activePlaybook === "TARIFF") setTariffStep(newStep);
    else setConflictStep(newStep);
    await api("/playbook/state", { method: "PUT", body: { [field]: newStep } });
    api("/playbook/recommend").then((r) => { if (r) setRecommendations(r); });
  }, [activePlaybook]);

  const addEvent = async () => {
    if (!newEvent.text.trim()) return;
    const result = await api("/events", {
      method: "POST",
      body: { type: newEvent.type, step: parseInt(newEvent.step), source: newEvent.source, text: newEvent.text },
    });
    if (result) {
      setEvents((prev) => [...prev, result]);
    }
    setNewEvent({ type: "CONFLICT", source: "Manual", text: "", step: 1 });
    setShowAddEvent(false);
  };

  const dismissAlertHandler = async (id) => {
    await api(`/alerts/${id}/dismiss`, { method: "PUT" });
    setAlerts((prev) => prev.filter((a) => a.id !== id));
  };

  const assetColor = (val) => {
    if (!val) return "#718096";
    if (val.includes("BUY") || val.includes("ADD")) return "#48bb78";
    if (val.includes("SELL") || val.includes("REDUCE") || val.includes("SHORT")) return "#fc8181";
    if (val.includes("HOLD")) return "#f0b429";
    return "#718096";
  };

  const activeRec = recommendations?.[activePlaybook.toLowerCase()];

  return (
    <div style={{ fontFamily: "'IBM Plex Mono', 'Courier New', monospace", background: "#0a0c0f", minHeight: "100vh", color: "#c9d1d9", padding: 0, margin: 0 }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@300;400;500;600;700&family=Bebas+Neue&display=swap');
        * { box-sizing: border-box; }
        ::-webkit-scrollbar { width: 4px; height: 4px; }
        ::-webkit-scrollbar-track { background: #0a0c0f; }
        ::-webkit-scrollbar-thumb { background: #2d3748; border-radius: 2px; }
        .step-pill:hover { border-color: #f0b429 !important; background: #1a1c1f !important; cursor: pointer; }
        .step-pill.active { border-color: #f0b429 !important; background: #1a1c1f !important; }
        @keyframes pulse-red { 0%,100% { opacity:1; } 50% { opacity:0.4; } }
        .blink { animation: pulse-red 1.5s ease-in-out infinite; }
        input, textarea, select { outline: none; }
        input::placeholder, textarea::placeholder { color: #4a5568; }
      `}</style>

      {/* ── Top Bar ── */}
      <div style={{ background: "#0d1117", borderBottom: "1px solid #1c2028", padding: "10px 20px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: "22px", letterSpacing: "3px", color: "#f0b429" }}>TACO INTEL</div>
          <div style={{ fontSize: "9px", color: "#4a5568", letterSpacing: "2px", paddingTop: "2px" }}>CONFLICT PLAYBOOK TRACKER v2.0</div>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <div className="blink" style={{ width: "7px", height: "7px", borderRadius: "50%", background: connected ? "#48bb78" : "#e53e3e" }} />
            <span style={{ fontSize: "10px", color: connected ? "#48bb78" : "#e53e3e", letterSpacing: "1px" }}>{connected ? "LIVE" : "OFFLINE"}</span>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          {/* Alert bell */}
          <div onClick={() => setShowAlerts(!showAlerts)} style={{ cursor: "pointer", position: "relative", padding: "4px 8px", borderRadius: "3px", border: "1px solid #2d3748", fontSize: "10px", color: alerts.length > 0 ? "#f0b429" : "#718096" }}>
            {alerts.length > 0 && <span style={{ position: "absolute", top: "-4px", right: "-4px", background: "#e53e3e", color: "#fff", borderRadius: "50%", width: "14px", height: "14px", fontSize: "8px", display: "flex", alignItems: "center", justifyContent: "center" }}>{alerts.length}</span>}
            ALERTS
          </div>
          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
            <div onClick={() => setActivePlaybook("TARIFF")} style={{ cursor: "pointer", padding: "4px 10px", borderRadius: "3px", border: activePlaybook === "TARIFF" ? "1px solid #f0b429" : "1px solid #2d3748", background: activePlaybook === "TARIFF" ? "rgba(240,180,41,0.1)" : "transparent", fontSize: "10px", color: activePlaybook === "TARIFF" ? "#f0b429" : "#718096", letterSpacing: "1px" }}>
              TARIFF {tariffStep}/11
            </div>
            <div onClick={() => setActivePlaybook("CONFLICT")} style={{ cursor: "pointer", padding: "4px 10px", borderRadius: "3px", border: activePlaybook === "CONFLICT" ? "1px solid #e53e3e" : "1px solid #2d3748", background: activePlaybook === "CONFLICT" ? "rgba(229,62,62,0.1)" : "transparent", fontSize: "10px", color: activePlaybook === "CONFLICT" ? "#e53e3e" : "#718096", letterSpacing: "1px" }}>
              CONFLICT {conflictStep}/10
            </div>
          </div>
          <div style={{ fontSize: "11px", color: "#4a5568", fontVariantNumeric: "tabular-nums" }}>
            {time.toISOString().replace("T", " ").slice(0, 19)} UTC
          </div>
        </div>
      </div>

      {/* ── Alert Dropdown ── */}
      {showAlerts && alerts.length > 0 && (
        <div style={{ position: "absolute", top: "50px", right: "20px", width: "400px", maxHeight: "400px", overflow: "auto", background: "#0d1117", border: "1px solid #f0b429", borderRadius: "4px", zIndex: 100, padding: "8px" }}>
          <div style={{ fontSize: "9px", color: "#f0b429", letterSpacing: "2px", marginBottom: "8px" }}>ACTIVE ALERTS</div>
          {alerts.map((a) => (
            <div key={a.id} style={{ padding: "8px", marginBottom: "4px", background: "#060809", border: "1px solid #1c2028", borderRadius: "3px", borderLeft: "2px solid #f0b429" }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
                <span style={{ fontSize: "9px", color: "#f0b429", letterSpacing: "1px" }}>{a.type}</span>
                <span onClick={() => dismissAlertHandler(a.id)} style={{ fontSize: "9px", color: "#4a5568", cursor: "pointer" }}>DISMISS</span>
              </div>
              <div style={{ fontSize: "10px", color: "#a0aec0", lineHeight: "1.5" }}>{a.message}</div>
              <div style={{ fontSize: "8px", color: "#4a5568", marginTop: "4px" }}>{a.ts}</div>
            </div>
          ))}
        </div>
      )}

      {/* ── Main Layout ── */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 340px", gap: 0, height: "calc(100vh - 50px)" }}>

        {/* ── Left Column ── */}
        <div style={{ overflow: "auto", padding: "16px", display: "flex", flexDirection: "column", gap: "14px" }}>

          {/* Playbook Selector + Step Rail */}
          <div style={{ background: "#0d1117", border: "1px solid #1c2028", borderRadius: "4px", padding: "14px" }}>
            <div style={{ display: "flex", gap: "8px", marginBottom: "14px" }}>
              {["TARIFF", "CONFLICT"].map((p) => (
                <button key={p} onClick={() => setActivePlaybook(p)} style={{ padding: "6px 16px", borderRadius: "3px", border: "1px solid", borderColor: activePlaybook === p ? (p === "TARIFF" ? "#f0b429" : "#e53e3e") : "#2d3748", background: activePlaybook === p ? (p === "TARIFF" ? "rgba(240,180,41,0.12)" : "rgba(229,62,62,0.12)") : "transparent", color: activePlaybook === p ? (p === "TARIFF" ? "#f0b429" : "#e53e3e") : "#718096", fontSize: "11px", letterSpacing: "2px", cursor: "pointer", fontFamily: "inherit" }}>
                  {p === "TARIFF" ? "TARIFF PLAYBOOK (11-STEP)" : "CONFLICT PLAYBOOK (10-STEP)"}
                </button>
              ))}
            </div>
            <div style={{ display: "flex", gap: "5px", flexWrap: "wrap" }}>
              {playbook.map((s, i) => {
                const isActive = i === currentStepIndex;
                const isPast = i < currentStepIndex;
                return (
                  <div key={s.step} className={`step-pill${isActive ? " active" : ""}`} onClick={() => updateStep(s.step)} style={{ padding: "5px 10px", borderRadius: "3px", border: "1px solid", borderColor: isActive ? s.color : isPast ? "#2d3748" : "#1c2028", background: isActive ? `${s.color}15` : isPast ? "#141820" : "transparent", fontSize: "10px", color: isActive ? s.color : isPast ? "#4a5568" : "#2d3748", cursor: "pointer", whiteSpace: "nowrap", letterSpacing: "0.5px", transition: "all 0.15s" }}>
                    {isPast ? "✓ " : isActive ? "▶ " : ""}{s.step}. {s.label}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Current Step Detail */}
          <div style={{ background: "#0d1117", border: `1px solid ${currentStep.color}40`, borderRadius: "4px", padding: "16px", borderLeft: `3px solid ${currentStep.color}` }}>
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: "12px" }}>
              <div>
                <div style={{ fontSize: "10px", color: "#4a5568", letterSpacing: "2px", marginBottom: "4px" }}>{activePlaybook} PLAYBOOK — STEP {currentStep.step}/{playbook.length}</div>
                <div style={{ fontSize: "18px", color: currentStep.color, fontFamily: "'Bebas Neue', sans-serif", letterSpacing: "2px" }}>{currentStep.label.toUpperCase()}</div>
                <div style={{ fontSize: "11px", color: "#a0aec0", marginTop: "6px", lineHeight: "1.6" }}>{currentStep.desc}</div>
              </div>
              <div style={{ padding: "6px 14px", borderRadius: "3px", background: `${SIGNAL_COLORS[currentStep.signal] || "#718096"}20`, border: `1px solid ${SIGNAL_COLORS[currentStep.signal] || "#718096"}50`, color: SIGNAL_COLORS[currentStep.signal] || "#718096", fontSize: "11px", letterSpacing: "1.5px", whiteSpace: "nowrap", marginLeft: "16px" }}>{currentStep.signal}</div>
            </div>
            <div style={{ background: "#060809", border: "1px solid #1c2028", borderRadius: "3px", padding: "12px", marginBottom: "12px" }}>
              <div style={{ fontSize: "9px", color: "#4a5568", letterSpacing: "2px", marginBottom: "6px" }}>ACTION RECOMMENDATION</div>
              <div style={{ fontSize: "12px", color: "#e2e8f0", lineHeight: "1.7" }}>{currentStep.action}</div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "8px", marginBottom: "12px" }}>
              {Object.entries(currentStep.assets).map(([asset, val]) => (
                <div key={asset} style={{ background: "#060809", border: "1px solid #1c2028", borderRadius: "3px", padding: "8px 10px" }}>
                  <div style={{ fontSize: "9px", color: "#4a5568", letterSpacing: "1px", marginBottom: "4px" }}>{asset.toUpperCase()}</div>
                  <div style={{ fontSize: "11px", color: assetColor(val), letterSpacing: "0.5px", fontWeight: "600" }}>{val}</div>
                </div>
              ))}
              <div style={{ background: "#060809", border: "1px solid #1c2028", borderRadius: "3px", padding: "8px 10px" }}>
                <div style={{ fontSize: "9px", color: "#4a5568", letterSpacing: "1px", marginBottom: "4px" }}>TIMING</div>
                <div style={{ fontSize: "11px", color: "#a0aec0" }}>{currentStep.timing}</div>
              </div>
            </div>
            <div style={{ display: "flex", gap: "8px" }}>
              <button onClick={() => updateStep(Math.max(1, currentStepNum - 1))} disabled={currentStepIndex === 0} style={{ padding: "6px 14px", borderRadius: "3px", border: "1px solid #2d3748", background: "transparent", color: currentStepIndex === 0 ? "#2d3748" : "#718096", fontSize: "10px", cursor: currentStepIndex === 0 ? "not-allowed" : "pointer", fontFamily: "inherit", letterSpacing: "1px" }}>PREV STEP</button>
              <button onClick={() => updateStep(Math.min(playbook.length, currentStepNum + 1))} disabled={currentStepIndex === playbook.length - 1} style={{ padding: "6px 14px", borderRadius: "3px", border: `1px solid ${currentStep.color}50`, background: `${currentStep.color}10`, color: currentStepIndex === playbook.length - 1 ? "#2d3748" : currentStep.color, fontSize: "10px", cursor: currentStepIndex === playbook.length - 1 ? "not-allowed" : "pointer", fontFamily: "inherit", letterSpacing: "1px" }}>ADVANCE STEP</button>
            </div>
          </div>

          {/* Trade Recommendations */}
          {activeRec && activeRec.recommendations && activeRec.recommendations.length > 0 && (
            <div style={{ background: "#0d1117", border: "1px solid #1c2028", borderRadius: "4px", padding: "14px" }}>
              <div style={{ fontSize: "9px", color: "#f0b429", letterSpacing: "2px", marginBottom: "10px" }}>TRADE RECOMMENDATIONS — {activePlaybook} STEP {currentStepNum}</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: "8px" }}>
                {activeRec.recommendations.map((rec, i) => (
                  <div key={i} style={{ background: "#060809", border: `1px solid ${rec.action === "BUY" ? "#38a16940" : rec.action === "SELL" ? "#e53e3e40" : "#2d3748"}`, borderRadius: "3px", padding: "10px", borderLeft: `3px solid ${rec.action === "BUY" ? "#38a169" : rec.action === "SELL" ? "#e53e3e" : rec.action === "HOLD" ? "#f0b429" : "#718096"}` }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
                      <span style={{ fontSize: "13px", fontWeight: "700", color: "#e2e8f0" }}>{rec.asset}</span>
                      <span style={{ fontSize: "10px", fontWeight: "600", color: rec.action === "BUY" ? "#48bb78" : rec.action === "SELL" ? "#fc8181" : "#f0b429", letterSpacing: "1px" }}>{rec.action}</span>
                    </div>
                    <div style={{ fontSize: "9px", color: "#4a5568", marginBottom: "2px" }}>CONVICTION: {rec.conviction}</div>
                    <div style={{ fontSize: "9px", color: "#a0aec0", lineHeight: "1.4" }}>{rec.note}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── VIX Gauge + Market Ticker ── */}
          <div style={{ display: "grid", gridTemplateColumns: "200px 1fr", gap: "14px" }}>
            {/* VIX Gauge */}
            <div style={{ background: "#0d1117", border: `1px solid ${vixColor}40`, borderRadius: "4px", padding: "14px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
              <div style={{ fontSize: "9px", color: "#4a5568", letterSpacing: "2px", marginBottom: "8px" }}>CBOE VIX</div>
              <div style={{ fontSize: "32px", fontFamily: "'Bebas Neue', sans-serif", color: vixColor, letterSpacing: "2px" }}>
                {vixPrice ? vixPrice.toFixed(2) : "—"}
              </div>
              <div style={{ fontSize: "10px", color: vixColor, letterSpacing: "1px", marginTop: "4px", padding: "2px 8px", borderRadius: "2px", border: `1px solid ${vixColor}40`, background: `${vixColor}10` }}>
                {vixLevel}
              </div>
              {currentVix?.percentChange != null && (
                <div style={{ fontSize: "10px", color: currentVix.percentChange >= 0 ? "#fc8181" : "#48bb78", marginTop: "6px" }}>
                  {currentVix.percentChange >= 0 ? "+" : ""}{currentVix.percentChange.toFixed(2)}%
                </div>
              )}
              <div style={{ fontSize: "8px", color: "#4a5568", marginTop: "6px" }}>
                {currentVix?.source === "yahoo" ? "YAHOO" : currentVix?.source === "finnhub-ws" ? "FINNHUB LIVE" : "—"}
              </div>
            </div>

            {/* Market Ticker Grid */}
            <div style={{ background: "#0d1117", border: "1px solid #1c2028", borderRadius: "4px", padding: "14px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                <div style={{ fontSize: "9px", color: "#4a5568", letterSpacing: "2px" }}>MARKET DATA — LIVE</div>
                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  {marketStatus && (
                    <span style={{ fontSize: "8px", color: marketStatus.isOpen ? "#48bb78" : "#f0b429", letterSpacing: "1px", padding: "2px 6px", borderRadius: "2px", border: `1px solid ${marketStatus.isOpen ? "#48bb78" : "#f0b429"}30` }}>
                      {marketStatus.isOpen ? "MARKET OPEN" : "MARKET CLOSED"}
                    </span>
                  )}
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))", gap: "6px" }}>
                {allQuotes.filter((q) => q.price != null).map((q) => {
                  const changeColor = (q.change || 0) >= 0 ? "#48bb78" : "#fc8181";
                  const isWs = q.source === "finnhub-ws";
                  return (
                    <div key={q.symbol} style={{ background: "#060809", border: "1px solid #1c2028", borderRadius: "3px", padding: "8px", position: "relative" }}>
                      {isWs && <div style={{ position: "absolute", top: "4px", right: "4px", width: "5px", height: "5px", borderRadius: "50%", background: "#48bb78" }} />}
                      <div style={{ fontSize: "10px", color: "#a0aec0", marginBottom: "2px", display: "flex", justifyContent: "space-between" }}>
                        <span>{q.symbol}</span>
                        <span style={{ fontSize: "7px", color: "#4a5568" }}>{isWs ? "RT" : q.source === "yahoo" ? "YF" : "FH"}</span>
                      </div>
                      <div style={{ fontSize: "14px", color: "#e2e8f0", fontWeight: "600" }}>${q.price.toFixed(2)}</div>
                      {q.change != null && (
                        <div style={{ fontSize: "9px", color: changeColor, marginTop: "2px" }}>
                          {q.change >= 0 ? "+" : ""}{q.change.toFixed(2)} ({q.percentChange >= 0 ? "+" : ""}{q.percentChange?.toFixed(2)}%)
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* ── Finnhub News Feed ── */}
          {newsFeed.length > 0 && (
            <div style={{ background: "#0d1117", border: "1px solid #1c2028", borderRadius: "4px", padding: "14px" }}>
              <div style={{ fontSize: "9px", color: "#4a5568", letterSpacing: "2px", marginBottom: "10px" }}>NEWS FEED — FINNHUB</div>
              <div style={{ display: "flex", flexDirection: "column", gap: "4px", maxHeight: "200px", overflow: "auto" }}>
                {newsFeed.map((n) => (
                  <div key={n.id} style={{ display: "grid", gridTemplateColumns: "70px 1fr 60px", gap: "8px", alignItems: "center", padding: "5px 8px", borderRadius: "3px", background: "#060809", border: "1px solid #1c2028" }}>
                    <div style={{ fontSize: "8px", color: "#4a5568" }}>
                      {new Date(n.datetime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </div>
                    <div style={{ fontSize: "10px", color: "#a0aec0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {n.headline}
                    </div>
                    <div style={{ fontSize: "8px", color: "#4a5568", textAlign: "right", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {n.source}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Full Playbook Reference */}
          <div style={{ background: "#0d1117", border: "1px solid #1c2028", borderRadius: "4px", padding: "14px" }}>
            <div style={{ fontSize: "9px", color: "#4a5568", letterSpacing: "2px", marginBottom: "10px" }}>FULL PLAYBOOK REFERENCE</div>
            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              {playbook.map((s, i) => {
                const isActive = i === currentStepIndex;
                const isPast = i < currentStepIndex;
                return (
                  <div key={s.step} onClick={() => updateStep(s.step)} style={{ display: "grid", gridTemplateColumns: "24px 110px 1fr 110px", gap: "10px", alignItems: "center", padding: "5px 8px", borderRadius: "3px", cursor: "pointer", background: isActive ? `${s.color}08` : "transparent", border: `1px solid ${isActive ? s.color + "30" : "transparent"}`, opacity: isPast ? 0.5 : 1, transition: "all 0.15s" }}>
                    <div style={{ fontSize: "10px", color: isPast ? "#4a5568" : isActive ? s.color : "#718096", textAlign: "right" }}>{isPast ? "✓" : isActive ? "▶" : s.step}</div>
                    <div style={{ fontSize: "10px", color: isPast ? "#4a5568" : isActive ? s.color : "#a0aec0", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.label}</div>
                    <div style={{ fontSize: "9px", color: "#4a5568", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.desc.slice(0, 60)}...</div>
                    <div style={{ fontSize: "9px", color: SIGNAL_COLORS[s.signal] || "#718096", textAlign: "right", whiteSpace: "nowrap" }}>{s.signal}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* ── Right Sidebar ── */}
        <div style={{ borderLeft: "1px solid #1c2028", overflow: "auto", display: "flex", flexDirection: "column" }}>

          {/* Account / Status */}
          <div style={{ borderBottom: "1px solid #1c2028", padding: "12px 14px" }}>
            <div style={{ fontSize: "9px", color: "#4a5568", letterSpacing: "2px", marginBottom: "8px" }}>ALPACA API — ACCOUNT</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
              {[
                { label: "STATUS", val: account?.status || "OFFLINE", color: account?.status === "ACTIVE" ? "#48bb78" : "#f0b429" },
                { label: "MODE", val: "ALERT ONLY", color: "#48bb78" },
                { label: "SIGNAL", val: currentStep.signal.slice(0, 12), color: SIGNAL_COLORS[currentStep.signal] || "#718096" },
                { label: "EQUITY", val: account?.equity ? `$${account.equity.toLocaleString()}` : "—", color: "#a0aec0" },
              ].map((item) => (
                <div key={item.label} style={{ background: "#060809", border: "1px solid #1c2028", borderRadius: "3px", padding: "6px 8px" }}>
                  <div style={{ fontSize: "8px", color: "#4a5568", letterSpacing: "1px" }}>{item.label}</div>
                  <div style={{ fontSize: "11px", color: item.color, marginTop: "2px", fontWeight: "600", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.val}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Both Playbooks Status */}
          <div style={{ borderBottom: "1px solid #1c2028", padding: "12px 14px" }}>
            <div style={{ fontSize: "9px", color: "#4a5568", letterSpacing: "2px", marginBottom: "8px" }}>ACTIVE SCENARIOS</div>
            {[
              { type: "TARIFF", step: tariffStep, pb: TARIFF_PLAYBOOK, color: "#f0b429" },
              { type: "CONFLICT", step: conflictStep, pb: CONFLICT_PLAYBOOK, color: "#e53e3e" },
            ].map((s) => {
              const sData = s.pb[s.step - 1];
              return (
                <div key={s.type} onClick={() => setActivePlaybook(s.type)} style={{ cursor: "pointer", padding: "8px", borderRadius: "3px", border: `1px solid ${activePlaybook === s.type ? s.color + "40" : "#1c2028"}`, background: activePlaybook === s.type ? `${s.color}08` : "transparent", marginBottom: "6px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
                    <span style={{ fontSize: "9px", color: s.color, letterSpacing: "1px" }}>{s.type}</span>
                    <span style={{ fontSize: "9px", color: "#4a5568" }}>STEP {s.step}/{s.pb.length}</span>
                  </div>
                  <div style={{ fontSize: "10px", color: "#a0aec0", marginBottom: "3px" }}>{sData.label}</div>
                  <div style={{ fontSize: "9px", color: SIGNAL_COLORS[sData.signal] || "#718096" }}>{sData.signal}</div>
                  <div style={{ marginTop: "6px", background: "#1c2028", borderRadius: "2px", height: "3px", overflow: "hidden" }}>
                    <div style={{ width: `${(s.step / s.pb.length) * 100}%`, height: "100%", background: s.color, borderRadius: "2px" }} />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Event Log */}
          <div style={{ flex: 1, padding: "12px 14px", overflow: "auto", minHeight: 0 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
              <div style={{ fontSize: "9px", color: "#4a5568", letterSpacing: "2px" }}>EVENT LOG</div>
              <button onClick={() => setShowAddEvent(!showAddEvent)} style={{ padding: "3px 8px", borderRadius: "3px", border: "1px solid #2d3748", background: "transparent", color: "#f0b429", fontSize: "9px", cursor: "pointer", fontFamily: "inherit", letterSpacing: "1px" }}>+ ADD</button>
            </div>

            {showAddEvent && (
              <div style={{ background: "#060809", border: "1px solid #2d3748", borderRadius: "3px", padding: "10px", marginBottom: "10px" }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px", marginBottom: "6px" }}>
                  <select value={newEvent.type} onChange={(e) => setNewEvent((p) => ({ ...p, type: e.target.value }))} style={{ background: "#0a0c0f", border: "1px solid #2d3748", color: "#c9d1d9", fontSize: "10px", padding: "4px 6px", borderRadius: "2px", fontFamily: "inherit" }}>
                    <option value="TARIFF">TARIFF</option>
                    <option value="CONFLICT">CONFLICT</option>
                  </select>
                  <input type="text" placeholder="Source" value={newEvent.source} onChange={(e) => setNewEvent((p) => ({ ...p, source: e.target.value }))} style={{ background: "#0a0c0f", border: "1px solid #2d3748", color: "#c9d1d9", fontSize: "10px", padding: "4px 6px", borderRadius: "2px", fontFamily: "inherit" }} />
                </div>
                <div style={{ display: "flex", gap: "6px", marginBottom: "6px", alignItems: "center" }}>
                  <span style={{ fontSize: "9px", color: "#4a5568", whiteSpace: "nowrap" }}>STEP</span>
                  <input type="number" min={1} max={newEvent.type === "TARIFF" ? 11 : 10} value={newEvent.step} onChange={(e) => setNewEvent((p) => ({ ...p, step: parseInt(e.target.value) || 1 }))} style={{ width: "50px", background: "#0a0c0f", border: "1px solid #2d3748", color: "#c9d1d9", fontSize: "10px", padding: "4px 6px", borderRadius: "2px", fontFamily: "inherit" }} />
                </div>
                <textarea rows={2} placeholder="Event description..." value={newEvent.text} onChange={(e) => setNewEvent((p) => ({ ...p, text: e.target.value }))} style={{ width: "100%", background: "#0a0c0f", border: "1px solid #2d3748", color: "#c9d1d9", fontSize: "10px", padding: "6px", borderRadius: "2px", fontFamily: "inherit", resize: "none", marginBottom: "6px" }} />
                <div style={{ display: "flex", gap: "6px" }}>
                  <button onClick={addEvent} style={{ flex: 1, padding: "5px", borderRadius: "2px", border: "1px solid #38a169", background: "rgba(56,161,105,0.1)", color: "#48bb78", fontSize: "10px", cursor: "pointer", fontFamily: "inherit", letterSpacing: "1px" }}>LOG EVENT</button>
                  <button onClick={() => setShowAddEvent(false)} style={{ padding: "5px 10px", borderRadius: "2px", border: "1px solid #2d3748", background: "transparent", color: "#718096", fontSize: "10px", cursor: "pointer", fontFamily: "inherit" }}>x</button>
                </div>
              </div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              {events.slice().reverse().slice(0, 50).map((ev) => (
                <div key={ev.id} style={{ background: "#060809", border: "1px solid #1c2028", borderRadius: "3px", padding: "8px", borderLeft: `2px solid ${ev.type === "TARIFF" ? "#f0b429" : "#e53e3e"}40` }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "3px" }}>
                    <span style={{ fontSize: "9px", color: ev.type === "TARIFF" ? "#f0b429" : "#e53e3e", letterSpacing: "1px" }}>{ev.type} · S{ev.step}{ev.auto_classified ? " · AUTO" : ""}</span>
                    <span style={{ fontSize: "8px", color: "#4a5568" }}>{ev.source}</span>
                  </div>
                  <div style={{ fontSize: "9px", color: "#a0aec0", lineHeight: "1.5", marginBottom: "3px" }}>{ev.text}</div>
                  <div style={{ fontSize: "8px", color: "#4a5568" }}>{ev.ts}</div>
                </div>
              ))}
              <div ref={eventsEndRef} />
            </div>
          </div>

          {/* Data Sources */}
          <div style={{ borderTop: "1px solid #1c2028", padding: "10px 14px" }}>
            <div style={{ fontSize: "9px", color: "#4a5568", letterSpacing: "2px", marginBottom: "6px" }}>DATA SOURCES</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
              {[
                { label: "Server", status: connected ? "LIVE" : "OFFLINE", color: connected ? "#48bb78" : "#e53e3e" },
                { label: "Finnhub WS", status: wsQuotes.size > 0 ? "STREAMING" : "PENDING", color: wsQuotes.size > 0 ? "#48bb78" : "#f0b429" },
                { label: "Yahoo", status: vixPrice ? "ACTIVE" : "PENDING", color: vixPrice ? "#48bb78" : "#f0b429" },
                { label: "Finnhub News", status: newsFeed.length > 0 ? "ACTIVE" : "POLLING", color: newsFeed.length > 0 ? "#48bb78" : "#f0b429" },
                { label: "RSS", status: "POLLING", color: "#48bb78" },
                { label: "Alpaca", status: account?.status === "ACTIVE" ? "LIVE" : "BACKUP", color: account?.status === "ACTIVE" ? "#48bb78" : "#718096" },
                { label: "X/Twitter", status: "CONFIG", color: "#718096" },
                { label: "Manual", status: "ACTIVE", color: "#48bb78" },
              ].map((src) => (
                <div key={src.label} style={{ padding: "3px 7px", borderRadius: "2px", border: `1px solid ${src.color}30`, background: `${src.color}08`, fontSize: "8px", color: src.color, letterSpacing: "0.5px" }}>{src.label} · {src.status}</div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
