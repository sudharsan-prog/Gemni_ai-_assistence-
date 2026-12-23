import { useState } from "react";
import { Pause, Play, Plus, RotateCcw, Trash2, Volume2 } from "lucide-react";
import { playTimerChime } from "../lib/audio";
import { formatTimeRemaining, parseDurationToSeconds } from "../lib/storage";
import type { TimerItem } from "../types/jarvis";

interface TimersViewProps {
  timers: TimerItem[];
  onStartTimer: (label: string, seconds: number) => void;
  onToggleTimer: (id: string) => void;
  onResetTimer: (id: string) => void;
  onDeleteTimer: (id: string) => void;
}

const PRESETS = [
  { label: "Tea", display: "3m", seconds: 180 },
  { label: "Short break", display: "5m", seconds: 300 },
  { label: "Quick sprint", display: "15m", seconds: 900 },
  { label: "Focus block", display: "25m", seconds: 1500 },
  { label: "Deep work", display: "45m", seconds: 2700 },
];

export function TimersView({
  timers,
  onStartTimer,
  onToggleTimer,
  onResetTimer,
  onDeleteTimer,
}: TimersViewProps) {
  const [label, setLabel] = useState("");
  const [durationInput, setDurationInput] = useState("10m");
  const [inputError, setInputError] = useState<string | null>(null);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseDurationToSeconds(durationInput);
    if (!parsed) {
      setInputError("Enter a valid duration like 5m, 90s, 1h 15m, or 04:30.");
      return;
    }
    setInputError(null);
    onStartTimer(label.trim() || "Timer", parsed);
    setLabel("");
  };

  return (
    <div className="h-full overflow-y-auto px-4 md:px-8 py-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Timers
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Countdowns keep running in the background and chime locally when done.
            </p>
          </div>
          <button
            type="button"
            onClick={() => playTimerChime()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.05] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>Test chime</span>
          </button>
        </div>

        {/* Custom timer form */}
        <form
          onSubmit={handleCreate}
          className="p-3 rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md space-y-2"
        >
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Timer label (e.g. Pomodoro, Coffee)"
              className="flex-1 min-w-0 bg-transparent px-3 py-2 text-[14px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
            />
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={durationInput}
                onChange={(e) => {
                  setDurationInput(e.target.value);
                  setInputError(null);
                }}
                placeholder="10m"
                aria-label="Duration"
                className="w-28 font-mono bg-slate-50 dark:bg-white/[0.04] border border-sky-200/80 dark:border-sky-400/20 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Start</span>
              </button>
            </div>
          </div>
          {inputError && (
            <p className="text-xs text-red-600 dark:text-red-400 px-3">{inputError}</p>
          )}
        </form>

        {/* Quick presets */}
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => onStartTimer(preset.label, preset.seconds)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md hover:border-slate-300 dark:hover:border-white/[0.18] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              <span>{preset.label}</span>
              <span className="font-mono tabular-nums text-slate-400 dark:text-slate-500">
                {preset.display}
              </span>
            </button>
          ))}
        </div>

        {/* Active timers grid */}
        {timers.length === 0 ? (
          <div className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md px-6 py-14 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              No active timers
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Pick a preset above or ask Jarvis to set a timer from chat.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {timers.map((timer) => {
              const progress =
                timer.durationSec > 0
                  ? Math.max(0, Math.min(1, timer.remainingSec / timer.durationSec))
                  : 0;
              const radius = 44;
              const circumference = 2 * Math.PI * radius;
              const offset = circumference * (1 - progress);

              return (
                <div
                  key={timer.id}
                  className="p-5 rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md flex flex-col items-center text-center"
                >
                  <div className="w-full flex items-center justify-between mb-3">
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {timer.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteTimer(timer.id)}
                      className="p-1 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                      aria-label={`Delete ${timer.label}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="relative w-28 h-28 flex items-center justify-center my-2">
                    <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                      <circle
                        cx="50"
                        cy="50"
                        r={radius}
                        className="stroke-slate-200 dark:stroke-white/[0.08]"
                        strokeWidth="4"
                        fill="none"
                      />
                      <circle
                        cx="50"
                        cy="50"
                        r={radius}
                        className={
                          timer.completed
                            ? "stroke-emerald-500"
                            : timer.running
                            ? "stroke-blue-500 dark:stroke-blue-400"
                            : "stroke-amber-500"
                        }
                        strokeWidth="4"
                        strokeLinecap="round"
                        fill="none"
                        strokeDasharray={circumference}
                        strokeDashoffset={offset}
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-white">
                        {formatTimeRemaining(timer.remainingSec)}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {timer.completed
                          ? "Finished"
                          : timer.running
                          ? "Running"
                          : "Paused"}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleTimer(timer.id)}
                      disabled={timer.completed}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-35 transition-colors whitespace-nowrap shrink-0"
                    >
                      {timer.running ? (
                        <>
                          <Pause className="w-3.5 h-3.5" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5" />
                          <span>Resume</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onResetTimer(timer.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
