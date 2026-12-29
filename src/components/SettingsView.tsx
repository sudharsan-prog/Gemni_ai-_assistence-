import { useEffect, useMemo, useRef, useState } from "react";
import { Download, RefreshCw, RotateCcw, Upload, Volume2 } from "lucide-react";
import { downloadTextFile } from "../lib/storage";
import {
  buildTamilVoiceSample,
  getFemaleOnlyVoices,
  INDIAN_NEURAL_VOICE_URI,
  inspectInstalledVoices,
  isIndianFemaleVoice,
  isLikelyFemaleVoice,
  isSpeechSynthesisSupported,
  speakText,
  unlockVoicePlayback,
} from "../lib/voice";
import { SUPPORTED_LANGUAGES } from "../types/jarvis";
import type {
  AIProvider,
  GeminiTextModel,
  JarvisPreferences,
  SupportedLang,
  ThinkingLevel,
  VoiceEngineMode,
} from "../types/jarvis";

interface SettingsViewProps {
  preferences: JarvisPreferences;
  onUpdatePreferences: (patch: Partial<JarvisPreferences>) => void;
  onExportSnapshot: () => void;
  onImportSnapshot: (file: File) => Promise<{ ok: boolean; message: string }>;
  onResetAllData: () => void;
}

export function SettingsView({
  preferences,
  onUpdatePreferences,
  onExportSnapshot,
  onImportSnapshot,
  onResetAllData,
}: SettingsViewProps) {
  const [allBrowserVoices, setAllBrowserVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [agentHealth, setAgentHealth] = useState<{
    online: boolean;
    messages?: number;
    integrations?: Record<string, { configured: boolean; provider?: string; note?: string }>;
  } | null>(null);

  useEffect(() => {
    fetch("/api/jarvis/agent/health")
      .then(async (r) => {
        if (!r.ok) {
          setAgentHealth({ online: false });
          return;
        }
        const d = (await r.json()) as {
          ok?: boolean;
          memory?: { messages?: number };
          integrations?: Record<string, { configured: boolean; provider?: string; note?: string }>;
        };
        setAgentHealth({
          online: Boolean(d.ok),
          messages: d.memory?.messages ?? 0,
          integrations: d.integrations,
        });
      })
      .catch(() => setAgentHealth({ online: false }));
  }, []);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [downloadingBridge, setDownloadingBridge] = useState(false);
  const [ollamaChecking, setOllamaChecking] = useState(false);
  const [ollamaStatus, setOllamaStatus] = useState<{
    ok: boolean;
    message: string;
    models: string[];
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const voicePackageSummary = useMemo(
    () => inspectInstalledVoices(allBrowserVoices),
    [allBrowserVoices]
  );

  const refreshBrowserVoices = () => {
    if (!isSpeechSynthesisSupported()) return;
    const raw = window.speechSynthesis.getVoices();
    setAllBrowserVoices(raw);
    setVoices(getFemaleOnlyVoices(raw));
  };

  const handleCheckOllama = async () => {
    setOllamaChecking(true);
    setOllamaStatus(null);
    try {
      const res = await fetch("/api/jarvis/ollama/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ollamaUrl: preferences.ollamaUrl }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        models?: string[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setOllamaStatus({
          ok: false,
          message: data.error || "Could not connect to local Ollama.",
          models: [],
        });
      } else {
        const models = Array.isArray(data.models) ? data.models : [];
        setOllamaStatus({
          ok: true,
          message:
            models.length > 0
              ? `Connected! Found ${models.length} local model${models.length === 1 ? "" : "s"}.`
              : "Connected to Ollama, no models pulled yet. Run: ollama pull llama3.2",
          models,
        });
        if (models.length > 0 && !models.includes(preferences.ollamaModel)) {
          onUpdatePreferences({ ollamaModel: models[0] });
        }
      }
    } catch {
      setOllamaStatus({
        ok: false,
        message: "Failed to reach server while checking Ollama.",
        models: [],
      });
    } finally {
      setOllamaChecking(false);
    }
  };

  useEffect(() => {
    if (!isSpeechSynthesisSupported()) return;
    const loadVoices = () => {
      const raw = window.speechSynthesis.getVoices();
      setAllBrowserVoices(raw);
      setVoices(getFemaleOnlyVoices(raw));
    };
    loadVoices();
    window.speechSynthesis.addEventListener("voiceschanged", loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", loadVoices);
    };
  }, []);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await onImportSnapshot(file);
    setStatusNote(res.message);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleTestVoice = () => {
    unlockVoicePlayback();
    const name = preferences.userName.trim() || "Sudharsan";
    const sample =
      preferences.language === "ta"
        ? buildTamilVoiceSample(name, preferences.assistantName)
        : preferences.language === "ml"
        ? `നമസ്കാരം ${name}! ഞാൻ ${preferences.assistantName || "ജാർവിസ്"} ആണ്.`
        : preferences.language === "kn"
        ? `ನಮಸ್ಕಾರ ${name}! ನಾನು ನಿಮ್ಮ ಸ್ನೇಹಿತೆ ${preferences.assistantName || "ಜಾರ್ವಿಸ್"}.`
        : preferences.language === "hi"
        ? `नमस्ते ${name}! मैं आपकी दोस्त ${preferences.assistantName || "जार्विस"} हूँ।`
        : `Hi ${name}! I am ${preferences.assistantName || "Jarvis"}, ready to help you by voice.`;

    speakText(sample, {
      voiceURI: preferences.voiceURI,
      lang: preferences.language,
      engine: preferences.voiceEngine || "auto",
      rate: preferences.speechRate,
      pitch: preferences.speechPitch,
    });
  };

  const handleTestTamilVoice = () => {
    unlockVoicePlayback();
    const sample = buildTamilVoiceSample(
      preferences.userName,
      preferences.assistantName
    );
    speakText(sample, {
      voiceURI: preferences.voiceURI,
      lang: "ta",
      engine: preferences.voiceEngine || "auto",
      rate: preferences.speechRate,
      pitch: preferences.speechPitch,
    });
  };

  const handleDownloadLocalSpeechBridge = async () => {
    setDownloadingBridge(true);
    try {
      const res = await fetch("/api/jarvis/local-bridge-script");
      const data = (await res.json()) as {
        filename?: string;
        script?: string;
      };
      if (res.ok && data.script) {
        downloadTextFile(
          data.filename || "jarvis_local_bridge.py",
          data.script,
          "text/x-python;charset=utf-8"
        );
        setStatusNote(
          "Downloaded jarvis_local_bridge.py with offline Tamil/local speech commands (voices & speak)."
        );
      }
    } catch {
      setStatusNote("Failed to download jarvis_local_bridge.py.");
    } finally {
      setDownloadingBridge(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 md:px-8 py-6">
      <div className="max-w-3xl mx-auto space-y-8 pb-10">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Settings
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Tune the female voice, agent defaults, Amazon store region, and local backups.
          </p>
        </div>

        {/* Identity & Agent */}
        <section className="space-y-4 pt-2 border-t border-sky-200/80 dark:border-sky-400/20">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white pt-4">
            Assistant persona
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Assistant name
              </span>
              <input
                type="text"
                value={preferences.assistantName}
                onChange={(e) =>
                  onUpdatePreferences({ assistantName: e.target.value })
                }
                placeholder="Jarvis"
                className="w-full px-3 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Your name
              </span>
              <input
                type="text"
                value={preferences.userName}
                onChange={(e) =>
                  onUpdatePreferences({ userName: e.target.value })
                }
                placeholder="Optional"
                className="w-full px-3 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Primary voice language
              </span>
              <select
                value={preferences.language}
                onChange={(e) =>
                  onUpdatePreferences({ language: e.target.value as SupportedLang })
                }
                className="w-full px-3 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label} — {l.nativeLabel}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Your iPhone number (for briefing calls)
              </span>
              <input
                type="tel"
                value={preferences.iosPhoneNumber}
                onChange={(e) =>
                  onUpdatePreferences({ iosPhoneNumber: e.target.value })
                }
                placeholder="+91 98765 43210"
                className="w-full px-3 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md font-mono text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </label>
          </div>

          <div className="flex items-center justify-between gap-4 pt-1">
            <div>
              <div className="text-sm font-medium text-slate-800 dark:text-slate-100">
                Greet on every open or refresh
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Say &ldquo;Hi {preferences.userName.trim() || "Sudharsan"}&rdquo; aloud whenever Jarvis loads.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={preferences.greetOnOpen}
              onClick={() =>
                onUpdatePreferences({ greetOnOpen: !preferences.greetOnOpen })
              }
              className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                preferences.greetOnOpen
                  ? "bg-blue-600"
                  : "bg-slate-300 dark:bg-white/[0.15]"
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                  preferences.greetOnOpen ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Custom instructions
            </span>
            <textarea
              value={preferences.customInstructions}
              onChange={(e) =>
                onUpdatePreferences({ customInstructions: e.target.value })
              }
              rows={3}
              placeholder="Example: Keep spoken answers under 3 sentences. Use Celsius and Indian Rupees."
              className="w-full px-3 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500 resize-y"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <div>
              <div className="text-sm font-medium text-slate-800 dark:text-slate-100">
                Amazon store region
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Used when searching for low-cost products.
              </div>
            </div>
            <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-white/[0.06]">
              {(["amazon.in", "amazon.com"] as const).map((store) => (
                <button
                  key={store}
                  type="button"
                  onClick={() => onUpdatePreferences({ defaultMarketplace: store })}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    preferences.defaultMarketplace === store
                      ? "bg-white dark:bg-[#0D2B54]/85 text-slate-900 dark:text-white shadow-sm"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  {store}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <div>
              <div className="text-sm font-medium text-slate-800 dark:text-slate-100">
                Reasoning depth
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Quick gives faster voice responses.
              </div>
            </div>
            <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-white/[0.06]">
              {(
                [
                  { id: "low", label: "Quick" },
                  { id: "medium", label: "Balanced" },
                  { id: "high", label: "Deep" },
                ] as Array<{ id: ThinkingLevel; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdatePreferences({ thinkingLevel: opt.id })}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    preferences.thinkingLevel === opt.id
                      ? "bg-white dark:bg-[#0D2B54]/85 text-slate-900 dark:text-white shadow-sm"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* AI Brain Engine (Cloud Gemini vs Local Ollama) */}
        <section className="space-y-4 pt-4 border-t border-sky-200/80 dark:border-sky-400/20">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              AI brain engine (Cloud Gemini / Local Ollama)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
              Use Gemini Cloud for live web search &amp; agent tools, or switch to Local Ollama when running Jarvis locally in VS Code on your laptop.
            </p>
          </div>

          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-white/[0.06]">
            {(
              [
                { id: "gemini", label: "Gemini (Cloud + Tools)" },
                { id: "ollama", label: "Local Ollama" },
              ] as Array<{ id: AIProvider; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdatePreferences({ aiProvider: opt.id })}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  preferences.aiProvider === opt.id
                    ? "bg-white dark:bg-[#0D2B54]/85 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Gemini model (also selectable in the top header bar)
            </span>
            <select
              value={preferences.geminiModel || "gemini-3.5-flash-lite"}
              onChange={(e) =>
                onUpdatePreferences({ geminiModel: e.target.value as GeminiTextModel })
              }
              className="w-full px-3 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
            >
              <option value="gemini-3.5-flash-lite">
                Gemini 3.5 Flash-Lite — Fastest everyday voice &amp; tools
              </option>
              <option value="gemini-helium">
                Gemini Helium — Deeper coding, vision &amp; full-screen analysis
              </option>
              <option value="gemini-4-hydrogen">
                Gemini 4 Hydrogen — Highest capability &amp; full-screen reasoning
              </option>
            </select>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Ollama server URL
              </span>
              <input
                type="text"
                value={preferences.ollamaUrl}
                onChange={(e) => onUpdatePreferences({ ollamaUrl: e.target.value })}
                placeholder="http://localhost:11434"
                className="w-full px-3 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Local model name
              </span>
              <input
                type="text"
                value={preferences.ollamaModel}
                onChange={(e) => onUpdatePreferences({ ollamaModel: e.target.value })}
                placeholder="qwen3:8b"
                className="w-full px-3 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {[
                  { model: "qwen3:8b", hint: "Tamil/Tanglish (your repo)" },
                  { model: "llama3.2", hint: "Fast general" },
                ].map((preset) => (
                  <button
                    key={preset.model}
                    type="button"
                    onClick={() => onUpdatePreferences({ ollamaModel: preset.model })}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-mono border transition-colors ${
                      preferences.ollamaModel === preset.model
                        ? "border-blue-500 bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300"
                        : "border-sky-200/85 dark:border-sky-400/22 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    {preset.model} · {preset.hint}
                  </button>
                ))}
              </div>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void handleCheckOllama()}
              disabled={ollamaChecking}
              className="px-4 py-2 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.06] disabled:opacity-40"
            >
              {ollamaChecking ? "Checking Ollama..." : "Check Ollama connection"}
            </button>
            {ollamaStatus && (
              <span
                className={`text-xs ${
                  ollamaStatus.ok
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-amber-600 dark:text-amber-400"
                }`}
              >
                {ollamaStatus.message}
              </span>
            )}
          </div>

          {ollamaStatus && ollamaStatus.models.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {ollamaStatus.models.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onUpdatePreferences({ ollamaModel: m, aiProvider: "ollama" })}
                  className={`px-2.5 py-1 rounded-md font-mono text-[11px] border transition-colors ${
                    preferences.ollamaModel === m
                      ? "border-blue-500 bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300"
                      : "border-sky-200/85 dark:border-sky-400/22 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Female Voice settings */}
        <section className="space-y-4 pt-4 border-t border-sky-200/80 dark:border-sky-400/20">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Indian girl voice playback
          </h2>

          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-slate-800 dark:text-slate-100">
                Always-on wake listening (&ldquo;Hey Jarvis&rdquo;)
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Listen for &ldquo;Hey Jarvis&rdquo; automatically. Turning this off saves Mic off across reloads.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={!preferences.wakeMicOff}
              onClick={() =>
                onUpdatePreferences({
                  wakeMicOff: !preferences.wakeMicOff,
                  handsFree: preferences.wakeMicOff,
                })
              }
              className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                !preferences.wakeMicOff
                  ? "bg-blue-600"
                  : "bg-slate-300 dark:bg-white/[0.15]"
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                  !preferences.wakeMicOff ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          <div className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Voice (Indian girl voices only — all male voices excluded)
              </span>
              <select
                value={preferences.voiceURI}
                onChange={(e) =>
                  onUpdatePreferences({ voiceURI: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              >
                <option value="">Auto-select best Indian girl voice (Recommended)</option>
                <option value={INDIAN_NEURAL_VOICE_URI}>
                  Indian Girl Neural Voice (Gemini Kore — Natural Female)
                </option>
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                    {isIndianFemaleVoice(v)
                      ? " — Indian Girl"
                      : isLikelyFemaleVoice(v)
                      ? " — Female"
                      : ""}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <label className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                  <span>Speed</span>
                  <span className="font-mono tabular-nums">
                    {preferences.speechRate.toFixed(1)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.8}
                  max={1.4}
                  step={0.05}
                  value={preferences.speechRate}
                  onChange={(e) =>
                    onUpdatePreferences({ speechRate: Number(e.target.value) })
                  }
                  className="w-full accent-blue-600"
                />
              </label>

              <label className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                  <span>Pitch</span>
                  <span className="font-mono tabular-nums">
                    {preferences.speechPitch.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0.9}
                  max={1.3}
                  step={0.05}
                  value={preferences.speechPitch}
                  onChange={(e) =>
                    onUpdatePreferences({ speechPitch: Number(e.target.value) })
                  }
                  className="w-full accent-blue-600"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <div>
                <div className="text-sm font-medium text-slate-800 dark:text-slate-100">
                  Speech engine mode
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Choose Auto (best available), Local Device Speech (offline zero-quota), or Cloud Neural Female.
                </div>
              </div>
              <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-white/[0.06]">
                {(
                  [
                    { id: "auto", label: "Auto" },
                    { id: "local", label: "Local Device" },
                    { id: "neural", label: "Neural Cloud" },
                  ] as Array<{ id: VoiceEngineMode; label: string }>
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => onUpdatePreferences({ voiceEngine: mode.id })}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      (preferences.voiceEngine || "auto") === mode.id
                        ? "bg-white dark:bg-[#0D2B54]/85 text-slate-900 dark:text-white shadow-sm"
                        : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/60 dark:bg-[#071936]/55 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-medium text-slate-900 dark:text-white">
                    Tamil (ta-IN) &amp; Local Voice Packages
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {voicePackageSummary.tamilVoices.length} Tamil voices ·{" "}
                    {voicePackageSummary.offlineLocalVoices} offline device voices ·{" "}
                    {voicePackageSummary.totalVoices} total browser voices
                  </div>
                </div>
                <button
                  type="button"
                  onClick={refreshBrowserVoices}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Refresh voices</span>
                </button>
              </div>

              <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {voicePackageSummary.tamilFemaleVoices.length > 0 ? (
                  <span>
                    Active Tamil female voices:{" "}
                    <strong className="text-slate-900 dark:text-white">
                      {voicePackageSummary.tamilFemaleVoices.map((v) => v.name).join(", ")}
                    </strong>
                    .
                  </span>
                ) : (
                  <span>
                    No native browser Tamil voice detected on this OS yet — Neural Cloud fallback (Gemini Kore ta-IN) handles Tamil automatically, or install Windows Tamil Speech (Pallavi) / run our Python local speech bridge.
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleTestVoice}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Preview active voice</span>
                </button>

                <button
                  type="button"
                  onClick={handleTestTamilVoice}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-sky-600 text-white hover:bg-sky-700 transition-colors whitespace-nowrap shrink-0"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Test Tamil (ta-IN) voice</span>
                </button>

                <button
                  type="button"
                  disabled={downloadingBridge}
                  onClick={() => void handleDownloadLocalSpeechBridge()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 bg-white/75 dark:bg-[#071936]/68 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.06] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {downloadingBridge ? "Downloading..." : "Download Python local speech bridge"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Desktop Agent & External Integrations */}
        <section className="space-y-3 pt-4 border-t border-sky-200/80 dark:border-sky-400/20">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Desktop Agent &amp; External Integrations
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {agentHealth?.online
                ? `Python FastAPI Agent online · ${agentHealth.messages ?? 0} SQLite memory messages stored locally.`
                : "Python FastAPI Agent offline — start with .venv\\Scripts\\python -m python_agent.main"}
            </p>
          </div>
          {agentHealth?.integrations && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              {Object.entries(agentHealth.integrations).map(([key, info]) => (
                <div
                  key={key}
                  className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 px-3.5 py-2.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-900 dark:text-white capitalize">
                      {key.replace("_", " ")}
                    </span>
                    <span
                      className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
                        info.configured
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "bg-slate-200/80 dark:bg-white/10 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {info.configured ? "Ready" : "Env needed"}
                    </span>
                  </div>
                  {info.note && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                      {info.note}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Local storage backup */}
        <section className="space-y-4 pt-4 border-t border-sky-200/80 dark:border-sky-400/20">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Local data
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Contacts, tasks, notes, and voice settings stay in this browser.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onExportSnapshot}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border border-sky-200/85 dark:border-sky-400/22 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.05] transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>Export backup</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border border-sky-200/85 dark:border-sky-400/22 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.05] transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-4 h-4" />
              <span>Import backup</span>
            </button>

            {confirmClear ? (
              <div className="inline-flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetAllData();
                    setConfirmClear(false);
                    setStatusNote("All local workspace data cleared.");
                  }}
                  className="px-4 py-2 rounded-lg text-sm font-medium bg-red-600 text-white hover:bg-red-700 transition-colors whitespace-nowrap shrink-0"
                >
                  Confirm reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-3 py-2 rounded-lg text-sm font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Clear local data</span>
              </button>
            )}
          </div>

          {statusNote && (
            <p className="text-xs text-slate-600 dark:text-slate-300">{statusNote}</p>
          )}
        </section>
      </div>
    </div>
  );
}
