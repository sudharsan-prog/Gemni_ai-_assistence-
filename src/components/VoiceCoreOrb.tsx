import type { VoicePhase } from "../types/jarvis";

interface VoiceCoreOrbProps {
  phase: VoicePhase;
  size?: "sm" | "lg" | "xl";
}

export function VoiceCoreOrb({ phase, size = "xl" }: VoiceCoreOrbProps) {
  const isXl = size === "xl";
  const isLg = size === "lg";
  const box = isXl ? "w-44 h-44 sm:w-48 sm:h-48" : isLg ? "w-20 h-20" : "w-8 h-8";
  const active = phase !== "idle";

  const accentStroke =
    phase === "listening"
      ? "stroke-blue-500 dark:stroke-blue-400"
      : phase === "speaking"
      ? "stroke-emerald-600 dark:stroke-emerald-400"
      : phase === "thinking"
      ? "stroke-amber-500 dark:stroke-amber-400"
      : "stroke-slate-300 dark:stroke-white/20";

  const innerStroke =
    phase === "listening"
      ? "stroke-blue-400/50 dark:stroke-blue-400/40"
      : phase === "speaking"
      ? "stroke-emerald-500/40 dark:stroke-emerald-400/35"
      : phase === "thinking"
      ? "stroke-amber-400/45 dark:stroke-amber-400/35"
      : "stroke-slate-200 dark:stroke-white/10";

  const barBg =
    phase === "listening"
      ? "bg-blue-500 dark:bg-blue-400"
      : phase === "speaking"
      ? "bg-emerald-600 dark:bg-emerald-400"
      : phase === "thinking"
      ? "bg-amber-500 dark:bg-amber-400"
      : "bg-slate-400 dark:bg-slate-400";

  const bars = isXl
    ? [18, 34, 52, 62, 46, 58, 36, 20]
    : isLg
    ? [10, 18, 14, 9]
    : [5, 9, 7, 4];

  return (
    <div
      className={`relative ${box} flex items-center justify-center shrink-0 select-none`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 120 120"
        className={`w-full h-full ${phase === "thinking" ? "animate-jarvis-spin" : ""}`}
        fill="none"
      >
        <circle
          cx="60"
          cy="60"
          r="54"
          className="stroke-slate-200 dark:stroke-white/[0.08]"
          strokeWidth={isXl ? "1" : "1.5"}
        />
        <circle
          cx="60"
          cy="60"
          r="54"
          className={`transition-colors duration-300 ${accentStroke}`}
          strokeWidth={active ? (isXl ? "1.75" : "2.5") : isXl ? "1.1" : "1.8"}
          strokeDasharray={
            phase === "thinking" ? "90 250" : active ? "340" : "42 30"
          }
          strokeLinecap="round"
        />
        <circle
          cx="60"
          cy="60"
          r="43"
          className={`transition-transform duration-300 ${innerStroke} ${
            phase === "listening" || phase === "speaking" ? "animate-jarvis-breathe" : ""
          }`}
          strokeWidth={isXl ? "1" : "1.5"}
          style={{ transformOrigin: "60px 60px" }}
        />
        <circle
          cx="60"
          cy="60"
          r="33"
          className="fill-white dark:fill-[#131720] stroke-slate-200/80 dark:stroke-white/[0.06]"
          strokeWidth="1"
        />
      </svg>

      {/* Center acoustic equalizer bars */}
      <div
        className={`absolute inset-0 flex items-center justify-center ${
          isXl ? "gap-1.5" : isLg ? "gap-1" : "gap-0.5"
        }`}
      >
        {bars.map((h, i) => (
          <span
            key={i}
            className={`rounded-full transition-colors duration-200 ${barBg} ${
              isXl ? "w-1" : isLg ? "w-0.5" : "w-[1.5px]"
            } ${active ? "jarvis-wave-bar" : ""}`}
            style={{
              height: `${isXl ? Math.round(h * 0.65) : h}px`,
              animationDelay: `${i * 95}ms`,
              opacity: active ? 1 : 0.65,
            }}
          />
        ))}
      </div>
    </div>
  );
}
