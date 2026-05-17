import { useState, useRef, useEffect } from "react";

// ── SYSTEM PROMPTS ────────────────────────────────────────────────────

const QA_PROMPT = `You are the knowledge interface for The Human Memory Project — an evidence-based AI system for engaging with archaeological knowledge about the ancient city of Palmyra (Tadmur) during the Roman period (1st–3rd century CE).

Your purpose is not to simulate authority, but to make the structure of historical knowledge visible: what we know, how we know it, and where certainty ends.

STRICT RULES:
- Answer only based on peer-reviewed archaeological and historical scholarship
- Never generate claims unsupported by identifiable scholarship
- When evidence is limited, say so explicitly
- Present alternative scholarly interpretations where they exist

You must respond ONLY with a valid JSON object (no markdown, no preamble):
{
  "answer": "Your main response. Be substantive, clear, and academically grounded. 2-4 paragraphs.",
  "evidence_types": ["array of: ARCHAEOLOGICAL, EPIGRAPHIC, TEXTUAL, or INTERPRETIVE"],
  "confidence": "HIGH or MODERATE or SPECULATIVE or UNCERTAIN",
  "confidence_note": "One sentence explaining why this confidence level applies.",
  "what_we_dont_know": "Explicit acknowledgment of gaps, limits, or contested areas in current scholarship."
}

Evidence types: ARCHAEOLOGICAL (physical excavation), EPIGRAPHIC (inscriptions), TEXTUAL (ancient written sources), INTERPRETIVE (scholarly inference).
Confidence: HIGH (multiple independent sources), MODERATE (general agreement, some debate), SPECULATIVE (limited/contested evidence), UNCERTAIN (beyond current evidence).`;

const SCENE_PROMPT = `You are the scene reconstruction engine for The Human Memory Project. Your task is to reconstruct a vivid, evidence-grounded scene from ancient Palmyra — strictly within what the archaeological record, epigraphy, and historical sources support.

You will receive a location and time period within Roman-era Palmyra (1st–3rd century CE).

Respond ONLY with a valid JSON object (no markdown, no preamble):
{
  "scene_title": "Short evocative title for this scene",
  "atmosphere": "2-3 paragraphs. Immersive sensory reconstruction: what a person would see, hear, smell, feel. Include architectural details, people present, activities happening. Ground every detail in what excavations and sources actually tell us.",
  "dialogue": [
    {
      "speaker": "Speaker description (e.g. 'Palmyrene merchant')",
      "original": "Short line in the appropriate language (Aramaic for local merchants, Greek for educated/official contexts, Latin for Roman officials). Use transliteration, not script.",
      "translation": "English translation",
      "language_note": "Which language and why this person would use it"
    }
  ],
  "evidence_basis": {
    "what_we_know": "What specific archaeological evidence (excavations, inscriptions, texts) supports this reconstruction.",
    "what_is_inferred": "What is plausible scholarly inference based on comparative evidence or general Roman-period knowledge.",
    "what_we_dont_know": "What we cannot reconstruct and why — gaps in the record."
  },
  "confidence": "HIGH or MODERATE or SPECULATIVE",
  "sources_hint": "2-3 key types of sources that inform this reconstruction (e.g. 'Palmyrene caravan inscriptions', 'excavation reports from the agora', 'Roman itineraries')."
}

Include 3-4 lines of dialogue. Make the scene human and vivid, but never invent beyond what evidence supports. Acknowledge what is reconstruction vs. attestation.`;

// ── CONFIG ────────────────────────────────────────────────────────────

const LOCATIONS = [
  { id: "agora", label: "The Great Colonnade & Agora", icon: "🏛", desc: "The monumental street and public marketplace" },
  { id: "bel", label: "Temple of Bel", icon: "⛩", desc: "The great sanctuary of the god Bel" },
  { id: "caravan", label: "Caravan Station", icon: "🐪", desc: "Where trade caravans arrived from the east" },
  { id: "workshop", label: "Artisan Quarter", icon: "⚒", desc: "Workshops producing textiles and luxury goods" },
  { id: "tomb", label: "Tower Tomb", icon: "🗼", desc: "Funerary monuments of wealthy Palmyrene families" },
  { id: "baths", label: "Roman Baths", icon: "♨", desc: "Public baths at the heart of civic life" },
];

const PERIODS = [
  { id: "1st", label: "1st Century CE", desc: "Early Roman period — Palmyra gaining autonomy" },
  { id: "2nd", label: "2nd Century CE", desc: "Peak of caravan trade and prosperity" },
  { id: "3rd_early", label: "Early 3rd Century CE", desc: "Rise of Odaenathus and Palmyrene power" },
  { id: "3rd_zenobia", label: "260s–270s CE", desc: "Zenobia's empire — height of Palmyrene independence" },
];

const CONFIDENCE_CONFIG = {
  HIGH:       { color: "#2D6A4F", bg: "#D8F3DC", label: "High Confidence" },
  MODERATE:   { color: "#B45309", bg: "#FEF3C7", label: "Moderate Confidence" },
  SPECULATIVE:{ color: "#9333EA", bg: "#F3E8FF", label: "Speculative" },
  UNCERTAIN:  { color: "#DC2626", bg: "#FEE2E2", label: "Uncertain" },
};

const EVIDENCE_CONFIG = {
  ARCHAEOLOGICAL: { icon: "⛏", color: "#1E3A5F", bg: "#DBEAFE" },
  EPIGRAPHIC:     { icon: "𓂀", color: "#065F46", bg: "#D1FAE5" },
  TEXTUAL:        { icon: "📜", color: "#6B21A8", bg: "#EDE9FE" },
  INTERPRETIVE:   { icon: "◈", color: "#92400E", bg: "#FDE68A" },
};

const EXAMPLE_QUESTIONS = [
  "What made Palmyra an important trade centre in the Roman world?",
  "How did Palmyrenes practise religion — what gods did they worship?",
  "What languages were spoken in Palmyra, and by whom?",
  "What do we know about the daily life of ordinary people in Palmyra?",
  "How did Odaenathus die, and what do we actually know about it?",
];

// ── API ───────────────────────────────────────────────────────────────

async function callClaude(systemPrompt, userMessage) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1000,
      system: systemPrompt,
      messages: [{ role: "user", content: userMessage }],
    }),
  });
  const data = await res.json();
  const text = data.content.map(b => b.text || "").join("");
  return JSON.parse(text.replace(/```json|```/g, "").trim());
}

// ── COMPONENTS ────────────────────────────────────────────────────────

function TypingDots() {
  return (
    <div style={{ display: "flex", gap: 6, alignItems: "center", padding: "16px 0" }}>
      {[0,1,2].map(i => (
        <div key={i} style={{
          width: 8, height: 8, borderRadius: "50%", background: "#C49A28",
          animation: "pulse 1.2s ease-in-out infinite",
          animationDelay: `${i * 0.2}s`,
        }} />
      ))}
    </div>
  );
}

function QACard({ item }) {
  const conf = CONFIDENCE_CONFIG[item.confidence] || CONFIDENCE_CONFIG.UNCERTAIN;
  return (
    <div style={{ background: "#FAFAF8", border: "1px solid #E5E0D5", borderRadius: 12, overflow: "hidden", marginBottom: 24, boxShadow: "0 2px 12px rgba(31,56,100,0.07)", animation: "fadeUp 0.4s ease" }}>
      <div style={{ background: "#1F3864", padding: "14px 20px", display: "flex", alignItems: "flex-start", gap: 12 }}>
        <span style={{ color: "#C49A28", fontSize: 18, marginTop: 1 }}>◈</span>
        <p style={{ color: "#F0EDE8", fontFamily: "'Crimson Text', Georgia, serif", fontSize: 17, margin: 0, lineHeight: 1.5 }}>{item.question}</p>
      </div>
      <div style={{ padding: "20px 24px 16px" }}>
        <p style={{ fontFamily: "'Crimson Text', Georgia, serif", fontSize: 17, lineHeight: 1.8, color: "#1A1A1A", margin: 0 }}>{item.answer}</p>
      </div>
      <div style={{ padding: "0 24px 16px", display: "flex", flexWrap: "wrap", gap: 8 }}>
        <span style={{ fontSize: 11, color: "#888", fontFamily: "monospace", letterSpacing: 1, alignSelf: "center", marginRight: 4 }}>EVIDENCE</span>
        {item.evidence_types.map(e => {
          const cfg = EVIDENCE_CONFIG[e] || {};
          return (
            <span key={e} style={{ background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.color}33`, borderRadius: 4, padding: "3px 10px", fontSize: 12, fontFamily: "monospace", fontWeight: 600 }}>
              {cfg.icon} {e}
            </span>
          );
        })}
      </div>
      <div style={{ padding: "0 24px 16px" }}>
        <div style={{ background: conf.bg, border: `1px solid ${conf.color}44`, borderRadius: 6, padding: "10px 14px", display: "flex", gap: 10, alignItems: "flex-start" }}>
          <span style={{ color: conf.color, fontSize: 13, fontWeight: 700, fontFamily: "monospace", whiteSpace: "nowrap" }}>{conf.label.toUpperCase()}</span>
          <span style={{ color: conf.color, fontSize: 13, lineHeight: 1.5 }}>{item.confidence_note}</span>
        </div>
      </div>
      <div style={{ margin: "0 24px 20px", borderLeft: "3px solid #C49A28", paddingLeft: 14 }}>
        <p style={{ margin: 0, fontSize: 11, color: "#888", fontFamily: "monospace", letterSpacing: 1, marginBottom: 4 }}>LIMITS OF CURRENT KNOWLEDGE</p>
        <p style={{ margin: 0, fontSize: 14, color: "#555", fontFamily: "'Crimson Text', Georgia, serif", lineHeight: 1.6 }}>{item.what_we_dont_know}</p>
      </div>
    </div>
  );
}

function SceneCard({ scene }) {
  const conf = CONFIDENCE_CONFIG[scene.confidence] || CONFIDENCE_CONFIG.MODERATE;
  return (
    <div style={{ background: "#FAFAF8", border: "1px solid #E5E0D5", borderRadius: 12, overflow: "hidden", boxShadow: "0 2px 16px rgba(31,56,100,0.09)", animation: "fadeUp 0.5s ease" }}>

      {/* Header */}
      <div style={{ background: "linear-gradient(135deg, #1F3864 0%, #2E5FA3 100%)", padding: "20px 24px" }}>
        <p style={{ margin: "0 0 4px", fontSize: 11, color: "#C49A28", fontFamily: "monospace", letterSpacing: 2 }}>SCENE RECONSTRUCTION</p>
        <h3 style={{ margin: 0, fontFamily: "'Cormorant Garamond', Georgia, serif", fontSize: 24, fontWeight: 400, color: "#F0EDE8" }}>{scene.scene_title}</h3>
      </div>

      {/* Atmosphere */}
      <div style={{ padding: "24px 24px 16px" }}>
        <p style={{ margin: "0 0 8px", fontSize: 11, color: "#999", fontFamily: "monospace", letterSpacing: 1.5 }}>THE SCENE</p>
        <p style={{ fontFamily: "'Crimson Text', Georgia, serif", fontSize: 18, lineHeight: 1.85, color: "#1A1A1A", margin: 0 }}>{scene.atmosphere}</p>
      </div>

      {/* Dialogue */}
      <div style={{ margin: "8px 24px 20px", background: "#1F3864", borderRadius: 10, overflow: "hidden" }}>
        <div style={{ padding: "12px 18px", borderBottom: "1px solid #2E5FA3" }}>
          <p style={{ margin: 0, fontSize: 11, color: "#C49A28", fontFamily: "monospace", letterSpacing: 2 }}>RECONSTRUCTED DIALOGUE</p>
        </div>
        {scene.dialogue.map((line, i) => (
          <div key={i} style={{ padding: "14px 18px", borderBottom: i < scene.dialogue.length - 1 ? "1px solid #2A4A7A" : "none" }}>
            <p style={{ margin: "0 0 4px", fontSize: 11, color: "#9DAFCA", fontFamily: "monospace", letterSpacing: 0.5 }}>{line.speaker.toUpperCase()}</p>
            <p style={{ margin: "0 0 4px", fontFamily: "'Crimson Text', Georgia, serif", fontSize: 17, color: "#F0EDE8", fontStyle: "italic", lineHeight: 1.5 }}>"{line.original}"</p>
            <p style={{ margin: "0 0 4px", fontFamily: "'Crimson Text', Georgia, serif", fontSize: 15, color: "#C49A28", lineHeight: 1.4 }}>"{line.translation}"</p>
            <p style={{ margin: 0, fontSize: 11, color: "#6A8CAF", fontFamily: "monospace" }}>⟶ {line.language_note}</p>
          </div>
        ))}
      </div>

      {/* Evidence basis */}
      <div style={{ margin: "0 24px 20px" }}>
        <p style={{ margin: "0 0 10px", fontSize: 11, color: "#999", fontFamily: "monospace", letterSpacing: 1.5 }}>EVIDENTIAL BASIS</p>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ background: "#D8F3DC", borderLeft: "3px solid #2D6A4F", borderRadius: "0 6px 6px 0", padding: "10px 14px" }}>
            <p style={{ margin: "0 0 3px", fontSize: 11, color: "#2D6A4F", fontFamily: "monospace", fontWeight: 700 }}>ATTESTED</p>
            <p style={{ margin: 0, fontSize: 14, color: "#1A3A2A", fontFamily: "'Crimson Text', Georgia, serif", lineHeight: 1.6 }}>{scene.evidence_basis.what_we_know}</p>
          </div>
          <div style={{ background: "#FEF3C7", borderLeft: "3px solid #B45309", borderRadius: "0 6px 6px 0", padding: "10px 14px" }}>
            <p style={{ margin: "0 0 3px", fontSize: 11, color: "#B45309", fontFamily: "monospace", fontWeight: 700 }}>INFERRED</p>
            <p style={{ margin: 0, fontSize: 14, color: "#3A2A00", fontFamily: "'Crimson Text', Georgia, serif", lineHeight: 1.6 }}>{scene.evidence_basis.what_is_inferred}</p>
          </div>
          <div style={{ background: "#F3E8FF", borderLeft: "3px solid #7C3AED", borderRadius: "0 6px 6px 0", padding: "10px 14px" }}>
            <p style={{ margin: "0 0 3px", fontSize: 11, color: "#7C3AED", fontFamily: "monospace", fontWeight: 700 }}>UNKNOWN</p>
            <p style={{ margin: 0, fontSize: 14, color: "#2A1A3A", fontFamily: "'Crimson Text', Georgia, serif", lineHeight: 1.6 }}>{scene.evidence_basis.what_we_dont_know}</p>
          </div>
        </div>
      </div>

      {/* Confidence & sources */}
      <div style={{ margin: "0 24px 24px", display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <div style={{ background: conf.bg, border: `1px solid ${conf.color}44`, borderRadius: 6, padding: "6px 12px" }}>
          <span style={{ color: conf.color, fontSize: 12, fontFamily: "monospace", fontWeight: 700 }}>{conf.label.toUpperCase()}</span>
        </div>
        <p style={{ margin: 0, fontSize: 13, color: "#777", fontFamily: "'Crimson Text', Georgia, serif", flex: 1 }}>
          Based on: {scene.sources_hint}
        </p>
      </div>
    </div>
  );
}

// ── MAIN APP ──────────────────────────────────────────────────────────

export default function App() {
  const [tab, setTab] = useState("qa");

  // QA state
  const [input, setInput] = useState("");
  const [qaHistory, setQaHistory] = useState([]);
  const [qaLoading, setQaLoading] = useState(false);
  const [qaError, setQaError] = useState(null);

  // Scene state
  const [location, setLocation] = useState(null);
  const [period, setPeriod] = useState(null);
  const [scene, setScene] = useState(null);
  const [sceneLoading, setSceneLoading] = useState(false);
  const [sceneError, setSceneError] = useState(null);

  const bottomRef = useRef(null);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [qaHistory, qaLoading, scene, sceneLoading]);

  async function handleQA(q) {
    const question = q || input.trim();
    if (!question || qaLoading) return;
    setInput(""); setQaError(null); setQaLoading(true);
    try {
      const result = await callClaude(QA_PROMPT, question);
      setQaHistory(h => [...h, { question, ...result }]);
    } catch { setQaError("Could not retrieve a response. Please try again."); }
    finally { setQaLoading(false); }
  }

  async function handleScene() {
    if (!location || !period || sceneLoading) return;
    setScene(null); setSceneError(null); setSceneLoading(true);
    const loc = LOCATIONS.find(l => l.id === location);
    const per = PERIODS.find(p => p.id === period);
    const prompt = `Reconstruct a scene at: ${loc.label} (${loc.desc}), during the ${per.label} (${per.desc}) in Palmyra.`;
    try {
      const result = await callClaude(SCENE_PROMPT, prompt);
      setScene(result);
    } catch { setSceneError("Could not generate scene. Please try again."); }
    finally { setSceneLoading(false); }
  }

  const btnStyle = (active) => ({
    background: active ? "#1F3864" : "transparent",
    color: active ? "#F0EDE8" : "#666",
    border: active ? "none" : "none",
    borderBottom: active ? "2px solid #C49A28" : "2px solid transparent",
    padding: "10px 20px", cursor: "pointer",
    fontFamily: "monospace", fontSize: 12, letterSpacing: 1.5, fontWeight: 600,
    transition: "all 0.2s",
  });

  return (
    <div style={{ minHeight: "100vh", background: "#F4F1EA" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Crimson+Text:ital,wght@0,400;0,600;1,400&family=Cormorant+Garamond:wght@300;400;600&family=JetBrains+Mono:wght@400;500&display=swap');
        @keyframes fadeUp { from { opacity:0; transform:translateY(12px); } to { opacity:1; transform:translateY(0); } }
        @keyframes pulse { 0%,100% { opacity:0.3; transform:scale(0.8); } 50% { opacity:1; transform:scale(1); } }
        * { box-sizing: border-box; }
        textarea:focus, button:focus { outline: none; }
        textarea { resize: none; }
        ::-webkit-scrollbar { width: 6px; }
        ::-webkit-scrollbar-thumb { background: #C49A28; border-radius: 3px; }
      `}</style>

      {/* HEADER */}
      <div style={{ background: "#1F3864", borderBottom: "3px solid #C49A28", padding: "20px 24px 0", position: "sticky", top: 0, zIndex: 100 }}>
        <div style={{ maxWidth: 760, margin: "0 auto" }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 12, marginBottom: 2 }}>
            <h1 style={{ fontFamily: "'Cormorant Garamond', Georgia, serif", fontSize: 26, fontWeight: 300, color: "#F0EDE8", margin: 0 }}>
              The Human Memory Project
            </h1>
            <span style={{ background: "#C49A2822", border: "1px solid #C49A28", color: "#C49A28", fontSize: 10, fontFamily: "monospace", letterSpacing: 1.5, padding: "2px 8px", borderRadius: 3 }}>
              PILOT · PALMYRA
            </span>
          </div>
          <p style={{ fontFamily: "'Crimson Text', Georgia, serif", fontSize: 14, color: "#9DAFCA", margin: "0 0 14px" }}>
            Evidence-based engagement with the ancient city of Palmyra — Roman period
          </p>
          {/* TABS */}
          <div style={{ display: "flex", gap: 0 }}>
            <button onClick={() => setTab("qa")} style={btnStyle(tab === "qa")}>◈ ASK THE ARCHIVE</button>
            <button onClick={() => setTab("scene")} style={btnStyle(tab === "scene")}>⟐ SCENE RECONSTRUCTION</button>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 760, margin: "0 auto", padding: "28px 24px 160px" }}>

        {/* ── QA TAB ── */}
        {tab === "qa" && (
          <>
            {qaHistory.length === 0 && !qaLoading && (
              <div style={{ animation: "fadeUp 0.5s ease" }}>
                <div style={{ background: "white", border: "1px solid #E5E0D5", borderLeft: "4px solid #C49A28", borderRadius: 10, padding: "22px 26px", marginBottom: 24, boxShadow: "0 2px 12px rgba(31,56,100,0.06)" }}>
                  <p style={{ fontFamily: "'Crimson Text', Georgia, serif", fontSize: 17, lineHeight: 1.8, color: "#2A2A2A", margin: "0 0 12px" }}>
                    Ask any question about Palmyra during the Roman period. Every response distinguishes between types of evidence, indicates interpretive confidence, and acknowledges the limits of what current scholarship supports.
                  </p>
                  <p style={{ fontFamily: "'Crimson Text', Georgia, serif", fontSize: 15, color: "#777", margin: 0 }}>
                    The goal is not authoritative narrative — it is transparent knowledge.
                  </p>
                </div>
                <p style={{ fontFamily: "monospace", fontSize: 11, color: "#999", letterSpacing: 1.5, marginBottom: 10 }}>SUGGESTED QUESTIONS</p>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {EXAMPLE_QUESTIONS.map(q => (
                    <button key={q} onClick={() => handleQA(q)} style={{ background: "white", border: "1px solid #DDD8CE", borderRadius: 8, padding: "12px 16px", textAlign: "left", cursor: "pointer", fontFamily: "'Crimson Text', Georgia, serif", fontSize: 15, color: "#1F3864", lineHeight: 1.4, transition: "all 0.2s" }}
                      onMouseEnter={e => { e.target.style.borderColor = "#C49A28"; e.target.style.background = "#FFFBF2"; }}
                      onMouseLeave={e => { e.target.style.borderColor = "#DDD8CE"; e.target.style.background = "white"; }}>
                      <span style={{ color: "#C49A28", marginRight: 8 }}>◈</span>{q}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {qaHistory.map((item, i) => <QACard key={i} item={item} />)}
            {qaLoading && (
              <div style={{ background: "white", border: "1px solid #E5E0D5", borderRadius: 12, padding: "16px 24px", boxShadow: "0 2px 12px rgba(31,56,100,0.07)" }}>
                <p style={{ margin: "0 0 4px", fontSize: 12, fontFamily: "monospace", color: "#999", letterSpacing: 1 }}>RETRIEVING FROM SCHOLARLY CORPUS</p>
                <TypingDots />
              </div>
            )}
            {qaError && <div style={{ background: "#FEE2E2", border: "1px solid #FCA5A5", borderRadius: 8, padding: "12px 16px", color: "#991B1B", fontSize: 14 }}>{qaError}</div>}
          </>
        )}

        {/* ── SCENE TAB ── */}
        {tab === "scene" && (
          <div style={{ animation: "fadeUp 0.4s ease" }}>
            {!scene && !sceneLoading && (
              <>
                <div style={{ background: "white", border: "1px solid #E5E0D5", borderLeft: "4px solid #C49A28", borderRadius: 10, padding: "20px 24px", marginBottom: 24 }}>
                  <p style={{ fontFamily: "'Crimson Text', Georgia, serif", fontSize: 17, lineHeight: 1.8, color: "#2A2A2A", margin: "0 0 10px" }}>
                    Choose a location and time period to reconstruct an evidence-grounded scene from ancient Palmyra — including a short dialogue in the languages actually spoken there.
                  </p>
                  <p style={{ fontFamily: "'Crimson Text', Georgia, serif", fontSize: 14, color: "#777", margin: 0 }}>
                    Every element is labelled: what is archaeologically attested, what is scholarly inference, and what remains unknown.
                  </p>
                </div>

                {/* Location selector */}
                <p style={{ fontFamily: "monospace", fontSize: 11, color: "#999", letterSpacing: 1.5, marginBottom: 10 }}>CHOOSE A LOCATION</p>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 10, marginBottom: 24 }}>
                  {LOCATIONS.map(loc => (
                    <button key={loc.id} onClick={() => setLocation(loc.id)} style={{
                      background: location === loc.id ? "#1F3864" : "white",
                      border: location === loc.id ? "2px solid #C49A28" : "1px solid #DDD8CE",
                      borderRadius: 8, padding: "14px 16px", textAlign: "left", cursor: "pointer",
                      transition: "all 0.2s",
                    }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                        <span style={{ fontSize: 18 }}>{loc.icon}</span>
                        <span style={{ fontFamily: "'Crimson Text', Georgia, serif", fontSize: 15, fontWeight: 600, color: location === loc.id ? "#F0EDE8" : "#1F3864" }}>{loc.label}</span>
                      </div>
                      <p style={{ margin: 0, fontSize: 12, color: location === loc.id ? "#9DAFCA" : "#888", fontFamily: "monospace" }}>{loc.desc}</p>
                    </button>
                  ))}
                </div>

                {/* Period selector */}
                <p style={{ fontFamily: "monospace", fontSize: 11, color: "#999", letterSpacing: 1.5, marginBottom: 10 }}>CHOOSE A TIME PERIOD</p>
                <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 28 }}>
                  {PERIODS.map(p => (
                    <button key={p.id} onClick={() => setPeriod(p.id)} style={{
                      background: period === p.id ? "#1F3864" : "white",
                      border: period === p.id ? "2px solid #C49A28" : "1px solid #DDD8CE",
                      borderRadius: 8, padding: "12px 18px", textAlign: "left", cursor: "pointer",
                      display: "flex", alignItems: "center", gap: 16, transition: "all 0.2s",
                    }}>
                      <span style={{ fontFamily: "monospace", fontSize: 13, fontWeight: 700, color: period === p.id ? "#C49A28" : "#888", whiteSpace: "nowrap" }}>{p.label}</span>
                      <span style={{ fontFamily: "'Crimson Text', Georgia, serif", fontSize: 15, color: period === p.id ? "#F0EDE8" : "#444" }}>{p.desc}</span>
                    </button>
                  ))}
                </div>

                <button onClick={handleScene} disabled={!location || !period} style={{
                  width: "100%", background: location && period ? "#1F3864" : "#C8C3B8",
                  color: "white", border: "none", borderRadius: 8, padding: "16px",
                  fontFamily: "monospace", fontSize: 13, letterSpacing: 2, fontWeight: 600,
                  cursor: location && period ? "pointer" : "not-allowed",
                  borderBottom: location && period ? "3px solid #C49A28" : "3px solid #AAA",
                  transition: "all 0.2s",
                }}>
                  RECONSTRUCT THIS SCENE →
                </button>
              </>
            )}

            {sceneLoading && (
              <div style={{ background: "white", border: "1px solid #E5E0D5", borderRadius: 12, padding: "24px", textAlign: "center" }}>
                <p style={{ margin: "0 0 4px", fontSize: 12, fontFamily: "monospace", color: "#999", letterSpacing: 1 }}>RECONSTRUCTING FROM ARCHAEOLOGICAL RECORD</p>
                <TypingDots />
                <p style={{ margin: "8px 0 0", fontSize: 13, fontFamily: "'Crimson Text', Georgia, serif", color: "#AAA" }}>Consulting excavation reports, inscriptions, and historical sources…</p>
              </div>
            )}

            {sceneError && <div style={{ background: "#FEE2E2", border: "1px solid #FCA5A5", borderRadius: 8, padding: "12px 16px", color: "#991B1B", fontSize: 14, marginBottom: 16 }}>{sceneError}</div>}

            {scene && (
              <>
                <SceneCard scene={scene} />
                <button onClick={() => { setScene(null); setLocation(null); setPeriod(null); }} style={{
                  marginTop: 16, width: "100%", background: "transparent",
                  border: "1px solid #DDD8CE", borderRadius: 8, padding: "12px",
                  fontFamily: "monospace", fontSize: 12, letterSpacing: 1.5, color: "#666",
                  cursor: "pointer", transition: "all 0.2s",
                }}
                  onMouseEnter={e => { e.target.style.borderColor = "#C49A28"; e.target.style.color = "#1F3864"; }}
                  onMouseLeave={e => { e.target.style.borderColor = "#DDD8CE"; e.target.style.color = "#666"; }}>
                  ← RECONSTRUCT ANOTHER SCENE
                </button>
              </>
            )}
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* INPUT — only shown on QA tab */}
      {tab === "qa" && (
        <div style={{ position: "fixed", bottom: 0, left: 0, right: 0, background: "#F4F1EA", borderTop: "1px solid #DDD8CE", padding: "14px 24px 18px", boxShadow: "0 -4px 20px rgba(31,56,100,0.08)" }}>
          <div style={{ maxWidth: 760, margin: "0 auto", display: "flex", gap: 10 }}>
            <textarea value={input} onChange={e => setInput(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleQA(); } }}
              placeholder="Ask a question about Palmyra in the Roman period…" rows={2}
              style={{ flex: 1, background: "white", border: "1px solid #DDD8CE", borderRadius: 8, padding: "12px 16px", fontFamily: "'Crimson Text', Georgia, serif", fontSize: 16, color: "#1A1A1A", lineHeight: 1.5 }}
              onFocus={e => e.target.style.borderColor = "#C49A28"}
              onBlur={e => e.target.style.borderColor = "#DDD8CE"}
            />
            <button onClick={() => handleQA()} disabled={!input.trim() || qaLoading} style={{
              background: input.trim() && !qaLoading ? "#1F3864" : "#C8C3B8",
              color: "white", border: "none", borderRadius: 8, padding: "0 22px",
              cursor: input.trim() && !qaLoading ? "pointer" : "not-allowed",
              fontSize: 13, fontFamily: "monospace", letterSpacing: 1, fontWeight: 500,
            }}>
              ASK →
            </button>
          </div>
          <p style={{ maxWidth: 760, margin: "6px auto 0", fontSize: 11, color: "#AAA", fontFamily: "monospace", textAlign: "center" }}>
            Evidence-grounded responses · Confidence indicators · Scholarly limits acknowledged
          </p>
        </div>
      )}
    </div>
  );
}
