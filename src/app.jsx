// src/App.jsx
import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import "./App.css";
import { URL } from "./constants";
import Answer from "./components/Answer";
import MindMap from "./components/MindMap"; // <-- MindMap import (ensure this file exists)
import { jsPDF } from "jspdf";
import { saveAs } from "file-saver";
import * as Papa from "papaparse";
import Sentiment from "sentiment";
import { franc } from "franc-min";

const sentiment = new Sentiment();

// LOCALSTORAGE KEYS
const LS_MEMORY_KEY = "chat_memory_v1";
const LS_MEMORY_SETTINGS = "chat_memory_settings_v1";
const LS_LANG_SETTINGS = "chat_language_settings_v1";

function App() {
  // chat UI state
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState([]);
  const [historyItems, setHistoryItems] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [listening, setListening] = useState(false);

  // show/hide mindmap
  const [showMindMap, setShowMindMap] = useState(false);

  // MEMORY state
  const [memory, setMemory] = useState([]);
  const [memoryEnabled, setMemoryEnabled] = useState(true);
  const [memorySize, setMemorySize] = useState(20);

  // LANGUAGE state
  const [selectedLang, setSelectedLang] = useState("auto");

  const recognitionRef = useRef(null);
  const chatEndRef = useRef(null);

  // ---------- load settings & memory on mount ----------
  useEffect(() => {
    const savedMemory = JSON.parse(localStorage.getItem(LS_MEMORY_KEY) || "null");
    if (Array.isArray(savedMemory)) setMemory(savedMemory);

    const savedSettings = JSON.parse(localStorage.getItem(LS_MEMORY_SETTINGS) || "null");
    if (savedSettings) {
      if (typeof savedSettings.memoryEnabled === "boolean") setMemoryEnabled(savedSettings.memoryEnabled);
      if (typeof savedSettings.memorySize === "number") setMemorySize(savedSettings.memorySize);
    }

    const savedLang = localStorage.getItem(LS_LANG_SETTINGS);
    if (savedLang) setSelectedLang(savedLang);

    setHistoryItems(JSON.parse(localStorage.getItem("history")) || []);
    setTasks(JSON.parse(localStorage.getItem("tasks")) || []);
  }, []);

  // Auto-scroll when result updates
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [result]);

  // Save language setting persistently
  useEffect(() => {
    localStorage.setItem(LS_LANG_SETTINGS, selectedLang);
  }, [selectedLang]);

  // ---------- memory helpers ----------
  const persistMemory = (mem) => {
    setMemory(mem);
    try {
      localStorage.setItem(LS_MEMORY_KEY, JSON.stringify(mem));
    } catch (err) {
      console.error("persistMemory error:", err);
    }
  };

  const trimMemory = (mem) => {
    if (!Array.isArray(mem)) return [];
    if (mem.length <= memorySize) return mem;
    return mem.slice(-memorySize);
  };

  const appendToMemory = (role, text) => {
    if (!memoryEnabled || !text) return;
    const entry = { role, text, ts: Date.now() };
    const newMem = trimMemory([...memory, entry]);
    persistMemory(newMem);
  };

  const clearMemory = () => persistMemory([]);

  const saveMemorySettings = (enabled, size) => {
    const settings = { memoryEnabled: enabled, memorySize: size };
    localStorage.setItem(LS_MEMORY_SETTINGS, JSON.stringify(settings));
  };

  // ---------- summarization helper ----------
  async function summarizeOldMemory(keepLast = 4) {
    if (memory.length <= keepLast) return;
    const toSummarize = memory.slice(0, memory.length - keepLast);
    const textToSummarize = toSummarize
      .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.text}`)
      .join("\n");

    const prompt = `Summarize the conversation below in 1-2 short bullet points preserving important user preferences or facts. Output only the summary.\n\n${textToSummarize}`;

    try {
      const resp = await fetch(URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
      });
      if (!resp.ok) throw new Error(`Summarize error ${resp.status}`);

      const data = await resp.json();
      const summary = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();

      if (summary) {
        const newMem = [
          { role: "assistant", text: `Summary: ${summary}`, ts: Date.now() },
          ...memory.slice(-keepLast),
        ];
        persistMemory(trimMemory(newMem));
      }
    } catch (err) {
      console.error("summarizeOldMemory error:", err);
    }
  }

  // ---------- helper used to build conversation context ----------
  const getContextForAPI = () => {
    if (!memoryEnabled || memory.length === 0) return "";
    return memory
      .slice(-memorySize)
      .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.text}`)
      .join("\n");
  };

  // ---------- language detection ----------
  const detectLanguage = (text) => {
    if (!text) return "en";
    const code = franc(text);
    const map = {
      eng: "en",
      hin: "hi",
      spa: "es",
      fra: "fr",
      deu: "de",
      rus: "ru",
      cmn: "zh",
    };
    return map[code] || "en";
  };

  // ---------- main askQuestion ----------
  const askQuestion = async () => {
    if (!question.trim()) return;

    const analysis = sentiment.analyze(question);

    let empathyMsg = "";
    if (analysis.score < -2) empathyMsg = "😔 I sense you're upset. Want to talk about it?";
    else if (analysis.score < 0) empathyMsg = "I hear some frustration. Remember, it's okay to take a break.";
    else if (analysis.score === 0) empathyMsg = "Hmm, I get you. Tell me more!";
    else if (analysis.score > 2) empathyMsg = "😊 That sounds great! I'm happy for you!";
    else empathyMsg = "Got it! Thanks for sharing.";

    const contextText = getContextForAPI();
    const systemInstruction = `You are a helpful assistant. Use the conversation history to answer the user's question.`;

    let lang = selectedLang;
    if (lang === "auto") lang = detectLanguage(question);
    const langInstruction = `Always reply in ${lang} language.`;

    const fullPrompt = contextText
      ? `${systemInstruction}\n${langInstruction}\n\nConversation history:\n${contextText}\n\nUser: ${question}`
      : `${systemInstruction}\n${langInstruction}\n\nUser: ${question}`;

    const payload = { contents: [{ parts: [{ text: fullPrompt }] }] };

    try {
      const response = await fetch(URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) throw new Error(`Server error: ${response.status}`);

      const data = await response.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || "No response returned.";
      const answerText = text.trim();

      const updatedResult = [
        ...result,
        { type: "q", text: question, sentiment: analysis.score },
        { type: "a", text: `${empathyMsg} ${answerText}` },
      ];
      setResult(updatedResult);
      setQuestion("");
      extractTasks(answerText);

      const updatedHistory = [question, ...historyItems].slice(0, 10);
      setHistoryItems(updatedHistory);
      localStorage.setItem("history", JSON.stringify(updatedHistory));

      appendToMemory("user", question);
      appendToMemory("assistant", answerText);
    } catch (err) {
      console.error("askQuestion error:", err);
      setResult((prev) => [
        ...prev,
        { type: "q", text: question },
        { type: "a", text: "Something went wrong. Please try again." },
      ]);
      setQuestion("");
    }
  };

  const extractTasks = (text) => {
    const lines = text.split("\n");
    const newTasks = lines
      .filter((line) => line.startsWith("- [ ]") || line.startsWith("- [x]"))
      .map((line) => ({ text: line.slice(5).trim(), done: line.startsWith("- [x]") }));

    if (newTasks.length > 0) {
      const updatedTasks = [...tasks, ...newTasks];
      setTasks(updatedTasks);
      localStorage.setItem("tasks", JSON.stringify(updatedTasks));
    }
  };

  // ---------- exports ----------
  const exportPDF = () => {
    const doc = new jsPDF();
    result.forEach((item, i) => {
      const text = item.type === "q" ? `Q: ${item.text}` : `A: ${item.text}`;
      doc.text(typeof text === "object" ? JSON.stringify(text) : text, 10, 10 + i * 10);
    });
    doc.save("chat.pdf");
  };

  const exportMarkdown = () => {
    const md = result
      .map((item) =>
        item.type === "q"
          ? `**Q:** ${typeof item.text === "object" ? JSON.stringify(item.text) : item.text}`
          : `**A:** ${typeof item.text === "object" ? JSON.stringify(item.text) : item.text}`
      )
      .join("\n\n");
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    saveAs(blob, "chat.md");
  };

  const exportCSV = () => {
    const csv = Papa.unparse(
      result.map((item) => ({
        Type: item.type,
        Text: typeof item.text === "object" ? JSON.stringify(item.text) : item.text,
        Sentiment: item.sentiment ?? "",
      }))
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    saveAs(blob, "chat.csv");
  };

  const summarizeChat = () => {
    const allText = result.map((item) => (typeof item.text === "object" ? JSON.stringify(item.text) : item.text)).join(" ");
    alert("Summary Feature Coming Soon! \n\n" + allText.slice(0, 300) + "...");
  };

  // ---------- speech ----------
  const toggleListening = () => {
    if (!("webkitSpeechRecognition" in window)) return alert("Speech recognition not supported");

    if (listening) {
      recognitionRef.current.stop();
      setListening(false);
    } else {
      const recognition = new window.webkitSpeechRecognition();
      recognition.lang = "en-US";
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onresult = (event) => setQuestion(event.results[0][0].transcript);
      recognition.onend = () => setListening(false);
      recognition.start();
      recognitionRef.current = recognition;
      setListening(true);
    }
  };

  const speakText = (text) => {
    const utterance = new SpeechSynthesisUtterance(typeof text === "object" ? JSON.stringify(text) : text);
    utterance.lang = "en-US";
    window.speechSynthesis.speak(utterance);
  };

  useEffect(() => {
    saveMemorySettings(memoryEnabled, memorySize);
  }, [memoryEnabled, memorySize]);


  // ============================
  // Emotion-Adaptive UI Section
  // ============================
  // Theme map & new state
  const THEMES = {
    neutral: { bg: "#0f172a", accent: "#2563eb", textColor: "#ffffff" }, // default (dark slate)
    sad: { bg: "#0b3d91", accent: "#60a5fa", textColor: "#ffffff" },     // calming blue
    excited: { bg: "#0b1220", accent: "#f59e0b", textColor: "#fff7ed" }, // bright accent
    frustrated: { bg: "#2b0c0c", accent: "#ef4444", textColor: "#ffffff" } // tense (red)
  };

  const [emotion, setEmotion] = useState("neutral");
  const [theme, setTheme] = useState(THEMES.neutral);
  const [isOnBreak, setIsOnBreak] = useState(false);
  const [breakSecondsLeft, setBreakSecondsLeft] = useState(0);
  const breakTimerRef = useRef(null);
  const breathingRef = useRef(null);
  const [breathPhase, setBreathPhase] = useState("");

  // Map sentiment average to an emotion label
  const getEmotionFromScore = (score) => {
    if (score <= -3) return "frustrated";
    if (score < 0) return "sad";
    if (score > 2) return "excited";
    return "neutral";
  };

  // Smooth emotion over the last few user questions (moving average)
  useEffect(() => {
    const qItems = result.filter((r) => r.type === "q" && typeof r.sentiment === "number");
    if (qItems.length === 0) {
      setEmotion("neutral");
      setTheme(THEMES.neutral);
      return;
    }
    const N = 5; // window size
    const recent = qItems.slice(-N).map((q) => q.sentiment);
    const avg = recent.reduce((a, b) => a + b, 0) / recent.length;
    const newEmotion = getEmotionFromScore(avg);
    setEmotion(newEmotion);
    setTheme(THEMES[newEmotion] || THEMES.neutral);
  }, [result]);

  // AccentButton helper that uses current theme accent color
  const AccentButton = ({ children, onClick, className = "", style = {}, ...props }) => (
    <button
      onClick={onClick}
      className={`px-3 py-2 rounded ${className}`}
      style={{ backgroundColor: theme.accent, color: theme.textColor, ...style }}
      {...props}
    >
      {children}
    </button>
  );

  // Break timer and breathing helpers
  const startBreak = (seconds = 180) => {
    if (breakTimerRef.current) clearInterval(breakTimerRef.current);
    setBreakSecondsLeft(seconds);
    setIsOnBreak(true);

    breakTimerRef.current = setInterval(() => {
      setBreakSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(breakTimerRef.current);
          breakTimerRef.current = null;
          setIsOnBreak(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  useEffect(() => {
    return () => {
      if (breakTimerRef.current) clearInterval(breakTimerRef.current);
      if (breathingRef.current) clearInterval(breathingRef.current);
    };
  }, []);

  const startBreathing = () => {
    if (breathingRef.current) clearInterval(breathingRef.current);
    const sequence = ["Breathe in — 4s", "Hold — 4s", "Breathe out — 6s"];
    let idx = 0;
    setBreathPhase(sequence[idx]);
    breathingRef.current = setInterval(() => {
      idx = (idx + 1) % sequence.length;
      setBreathPhase(sequence[idx]);
    }, 4000);

    // Stop after 4 cycles
    setTimeout(() => {
      if (breathingRef.current) clearInterval(breathingRef.current);
      breathingRef.current = null;
      setBreathPhase("");
    }, 4000 * 4);
  };

  // Emotion banner component (rendered in-chat)
  const EmotionBanner = () => {
    if (emotion === "neutral") return null;

    const base = "p-3 rounded mb-2 text-sm text-white";
    if (emotion === "excited") {
      return <div className={`${base}`} style={{ backgroundColor: "rgba(255,255,255,0.06)" }}>🎉 You sound excited — want a short challenge or a celebratory tip?</div>;
    }
    if (emotion === "sad") {
      return (
        <div className={`${base}`} style={{ backgroundColor: "rgba(255,255,255,0.06)" }}>
          😔 I sense you're feeling down. Would you like a short breathing exercise?
          <div className="mt-2 flex space-x-2">
            <AccentButton onClick={() => startBreathing()} className="text-xs">Start breathing</AccentButton>
            <AccentButton onClick={() => startBreak(60)} className="text-xs">1-min break</AccentButton>
          </div>
        </div>
      );
    }
    // frustrated
    return (
      <div className={`${base} flex items-center justify-between`} style={{ backgroundColor: "rgba(255,255,255,0.06)" }}>
        <div>😤 I notice some frustration — want a 3-min break or a breathing exercise?</div>
        <div className="flex space-x-2">
          <AccentButton onClick={() => startBreak(180)} className="text-xs">3-min break</AccentButton>
          <AccentButton onClick={() => startBreathing()} className="text-xs">Start breathing</AccentButton>
        </div>
      </div>
    );
  };

  // ============================
  // ========== RENDER =========
  // ============================
  return (
    <motion.div
      className="h-screen flex text-white"
      animate={{ backgroundColor: theme.bg }}
      transition={{ duration: 0.6 }}
      style={{ minHeight: "100vh" }}
    >
      {/* Sidebar */}
      <div className="w-72 bg-gray-800 p-4 flex flex-col space-y-4 overflow-y-auto" style={{ backgroundColor: "rgba(31,41,55,0.85)" }}>
        <h2 className="text-lg font-bold">Language 🌍</h2>
        <select
          value={selectedLang}
          onChange={(e) => setSelectedLang(e.target.value)}
          className="w-full p-2 bg-gray-700 rounded"
        >
          <option value="auto">Auto Detect</option>
          <option value="en">English</option>
          <option value="hi">Hindi</option>
          <option value="es">Spanish</option>
          <option value="fr">French</option>
          <option value="de">German</option>
          <option value="zh">Chinese</option>
        </select>

        <h2 className="text-lg font-bold">Memory</h2>
        <div className="flex items-center space-x-2">
          <label className="text-sm">Enable Memory</label>
          <input
            type="checkbox"
            checked={memoryEnabled}
            onChange={(e) => setMemoryEnabled(e.target.checked)}
            className="ml-auto"
          />
        </div>

        <div>
          <label className="text-sm">Memory size (messages)</label>
          <select
            value={memorySize}
            onChange={(e) => setMemorySize(Number(e.target.value))}
            className="w-full p-2 bg-gray-700 rounded mt-1"
          >
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={40}>40</option>
            <option value={80}>80</option>
          </select>
          <p className="text-xs text-gray-400 mt-1">Smaller keeps payload short & faster responses.</p>
        </div>

        <div className="flex space-x-2">
          <button onClick={() => { clearMemory(); alert("Memory cleared"); }} className="bg-red-600 px-3 py-2 rounded">Clear Memory</button>
          <button onClick={() => summarizeOldMemory(4)} className="bg-yellow-600 px-3 py-2 rounded">Summarize Old Memory</button>
        </div>

        <h2 className="text-lg font-bold mt-4">Memory preview</h2>
        <div className="bg-gray-900 p-2 rounded h-48 overflow-auto text-xs">
          {memory.length === 0 && <div className="text-gray-500">No memory stored yet.</div>}
          {memory.slice(-20).map((m, idx) => (
            <div key={m.ts + idx} className="mb-2">
              <div className="text-gray-300 font-semibold">{m.role === "user" ? "User" : "Assistant"}</div>
              <div className="text-gray-200">
                {typeof m.text === "object" ? JSON.stringify(m.text) : m.text.length > 200 ? m.text.slice(0, 200) + "..." : m.text}
              </div>
            </div>
          ))}
        </div>

        <h2 className="text-lg font-bold mt-4">History</h2>
        <ul className="space-y-2">
          {historyItems.map((item, i) => (
            <li key={i} className="text-gray-300 hover:text-white cursor-pointer">
              {typeof item === "object" ? JSON.stringify(item) : item}
            </li>
          ))}
        </ul>

        <h2 className="text-lg font-bold">Tasks</h2>
        <ul className="space-y-2">
          {tasks.map((task, i) => (
            <li key={i} className={task.done ? "line-through text-green-400" : ""}>
              {typeof task.text === "object" ? JSON.stringify(task.text) : task.text}
            </li>
          ))}
        </ul>

        <div className="space-y-2">
          <AccentButton onClick={exportPDF} className="w-full">Export PDF</AccentButton>
          <AccentButton onClick={exportMarkdown} className="w-full">Export MD</AccentButton>
          <AccentButton onClick={exportCSV} className="w-full">Export CSV</AccentButton>
          <AccentButton onClick={summarizeChat} className="w-full">Summarize</AccentButton>
        </div>

        <div className="mt-2">
          <button
            onClick={() => setShowMindMap((s) => !s)}
            className="w-full px-3 py-2 rounded bg-indigo-600 hover:bg-indigo-700"
          >
            {showMindMap ? "Hide Conversation Graph" : "Show Conversation Graph"}
          </button>
        </div>

        <p className="text-xs text-gray-400 mt-2">
          Privacy: memory is stored locally in your browser. Do not store sensitive personal information here.
        </p>
      </div>

      {/* Chat Section */}
      <div className="flex-1 flex flex-col">
        {/* Emotion Banner */}
        <div className="p-4">
          <EmotionBanner />
          {breathPhase && (
            <div className="mt-2 p-2 rounded text-sm bg-white/10 text-white">{breathPhase}</div>
          )}
        </div>

        <ul className="flex-1 overflow-y-auto p-4 space-y-4">
          {result.map((item, index) =>
            item.type === "q" ? (
              <li key={`q-${index}`} className="flex justify-end">
                <div
                  className="px-4 py-2 rounded-2xl max-w-[70%] text-left"
                  style={{ backgroundColor: theme.accent, color: theme.textColor }}
                >
                  <Answer ans={typeof item.text === "object" ? JSON.stringify(item.text) : item.text} totalResult={1} index={index} />
                  {item.sentiment !== undefined && <p className="text-xs text-gray-300 mt-1">Sentiment: {item.sentiment}</p>}
                </div>
              </li>
            ) : (
              item.type === "a" && (
                <li key={`a-${index}`} className="flex justify-start">
                  <div className="bg-gray-700 px-4 py-2 rounded-2xl max-w-[70%] text-left">
                    <Answer ans={typeof item.text === "object" ? JSON.stringify(item.text) : item.text} totalResult={1} index={index} />
                    <button onClick={() => speakText(item.text)} className="text-xs mt-2 bg-gray-500 px-2 py-1 rounded">🔊 Listen</button>
                  </div>
                </li>
              )
            )
          )}
          <div ref={chatEndRef}></div>
        </ul>

        {/* Input */}
        <div className="p-4 bg-gray-800 flex space-x-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") askQuestion(); }}
            placeholder="Type your question..."
            className="flex-1 p-2 rounded bg-gray-700 text-white focus:outline-none"
          />
          <AccentButton onClick={askQuestion} className="px-4 py-2 rounded hover:brightness-95">Send</AccentButton>
          <button
            onClick={toggleListening}
            className={`px-4 py-2 rounded ${listening ? "bg-red-600" : "bg-green-600"}`}
          >
            {listening ? "Stop 🎤" : "Speak 🎙️"}
          </button>
        </div>

        {/* MindMap section (collapsible) */}
        {showMindMap && (
          <div className="p-4 bg-gray-900 border-t border-gray-800 overflow-auto">
            <h3 className="text-lg font-semibold mb-3">Conversation Graph</h3>
            <div style={{ height: 720 }}>
              <MindMap result={result} tasks={tasks} />
            </div>
          </div>
        )}
      </div>

      {/* Break overlay */}
      {isOnBreak && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="bg-black/70 p-6 rounded text-center">
            <h3 className="text-lg font-bold mb-2">Take a short break</h3>
            <p className="mb-4">Relax for <strong>{breakSecondsLeft}s</strong>. Stretch or close your eyes.</p>
            <div className="flex items-center justify-center space-x-2">
              <button
                onClick={() => { if (breakTimerRef.current) clearInterval(breakTimerRef.current); setIsOnBreak(false); setBreakSecondsLeft(0); }}
                className="px-4 py-2 rounded bg-white text-black"
              >
                End Break
              </button>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}

export default App;