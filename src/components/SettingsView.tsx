import { useEffect, useRef, useState } from "react";
import { Download, RotateCcw, Upload, Volume2 } from "lucide-react";
import {
  getSortedFemaleFirstVoices,
  isLikelyFemaleVoice,
  isSpeechSynthesisSupported,
  speakText,
} from "../lib/voice";
import type { JarvisPreferences, ThinkingLevel } from "../types/jarvis";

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
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isSpeechSynthesisSupported()) return;
    const loadVoices = () => {
      setVoices(getSortedFemaleFirstVoices(window.speechSynthesis.getVoices()));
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
    speakText(
      `Hello${preferences.userName ? ` ${preferences.userName}` : ""}. I am ${preferences.assistantName || "Jarvis"}, ready to help you by voice.`,
      {
        voiceURI: preferences.voiceURI,
        rate: preferences.speechRate,
        pitch: preferences.speechPitch,
      }
    );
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
        <section className="space-y-4 pt-2 border-t border-slate-200 dark:border-white/[0.08]">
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
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#141820] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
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
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#141820] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </label>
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
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#141820] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500 resize-y"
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
                      ? "bg-white dark:bg-[#232A38] text-slate-900 dark:text-white shadow-sm"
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
                      ? "bg-white dark:bg-[#232A38] text-slate-900 dark:text-white shadow-sm"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Female Voice settings */}
        <section className="space-y-4 pt-4 border-t border-slate-200 dark:border-white/[0.08]">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Female voice playback
          </h2>

          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-slate-800 dark:text-slate-100">
                Hands-free conversation loop
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Automatically listen again after she finishes speaking.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={preferences.handsFree}
              onClick={() =>
                onUpdatePreferences({ handsFree: !preferences.handsFree })
              }
              className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                preferences.handsFree
                  ? "bg-blue-600"
                  : "bg-slate-300 dark:bg-white/[0.15]"
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                  preferences.handsFree ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          <div className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Voice (female voices prioritized automatically)
              </span>
              <select
                value={preferences.voiceURI}
                onChange={(e) =>
                  onUpdatePreferences({ voiceURI: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#141820] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              >
                <option value="">Auto-select best female voice</option>
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang}){isLikelyFemaleVoice(v) ? " — Female" : ""}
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

            <button
              type="button"
              onClick={handleTestVoice}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#141820] text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Preview female voice</span>
            </button>
          </div>
        </section>

        {/* Local storage backup */}
        <section className="space-y-4 pt-4 border-t border-slate-200 dark:border-white/[0.08]">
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
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#141820] text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.05] transition-colors whitespace-nowrap shrink-0"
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
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#141820] text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.05] transition-colors whitespace-nowrap shrink-0"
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
