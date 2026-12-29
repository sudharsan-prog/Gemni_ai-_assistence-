import { memo } from "react";
import type { VoicePhase } from "../types/jarvis";

interface VoiceCoreOrbProps {
  phase: VoicePhase;
  size?: "sm" | "lg" | "xl";
  audioLevel?: number;
}

export const VoiceCoreOrb = memo(function VoiceCoreOrb({ phase, size = "xl", audioLevel = 0 }: VoiceCoreOrbProps) {
  const isXl = size === "xl";
  const isLg = size === "lg";
  const box = isXl ? "w-44 h-44 sm:w-48 sm:h-48" : isLg ? "w-20 h-20" : "w-8 h-8";
  const active = phase !== "idle";

  const accentStroke =
    phase === "listening"
      ? "stroke-sky-500 dark:stroke-sky-300"
      : phase === "speaking"
      ? "stroke-emerald-500 dark:stroke-emerald-300"
      : phase === "thinking"
      ? "stroke-amber-500 dark:stroke-amber-300"
      : "stroke-sky-500/70 dark:stroke-sky-400/70";

  const innerStroke =
    phase === "listening"
      ? "stroke-cyan-500/60 dark:stroke-cyan-300/60"
      : phase === "speaking"
      ? "stroke-emerald-500/45 dark:stroke-emerald-400/45"
      : phase === "thinking"
      ? "stroke-amber-400/50 dark:stroke-amber-400/45"
      : "stroke-sky-400/45 dark:stroke-sky-400/35";

  const barBg =
    phase === "listening"
      ? "bg-sky-500 dark:bg-sky-300"
      : phase === "speaking"
      ? "bg-emerald-500 dark:bg-emerald-300"
      : phase === "thinking"
      ? "bg-amber-500 dark:bg-amber-300"
      : "bg-sky-600 dark:bg-sky-400";

  const bars = isXl
    ? [18, 34, 52, 62, 46, 58, 36, 20]
    : isLg
    ? [10, 18, 14, 9]
    : [5, 9, 7, 4];

  const reactiveScale = phase === "listening" && audioLevel > 0.02 ? 1 + Math.min(0.28, audioLevel * 0.9) : 1;

  return (
    <div
      className={`relative ${box} rounded-full flex items-center justify-center shrink-0 select-none pointer-events-none ${
        isXl ? "techno-orb-halo" : ""
      }`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 120 120"
        className={`w-full h-full pointer-events-none ${phase === "thinking" ? "animate-jarvis-spin" : ""}`}
        fill="none"
      >
        <circle
          cx="60"
          cy="60"
          r="54"
          className="stroke-sky-400/25 dark:stroke-sky-400/20"
          strokeWidth={isXl ? "1" : "1.5"}
        />
        <circle
          cx="60"
          cy="60"
          r="54"
          className={`transition-colors duration-300 ${accentStroke}`}
          strokeWidth={active ? (isXl ? "2" : "2.5") : isXl ? "1.35" : "1.8"}
          strokeDasharray={
            phase === "thinking" ? "90 250" : active ? "340" : "44 26"
          }
          strokeLinecap="round"
        />
        <circle
          cx="60"
          cy="60"
          r="43"
          className={`transition-transform duration-150 ${innerStroke} ${
            phase === "speaking" || (phase === "listening" && audioLevel <= 0.02)
              ? "animate-jarvis-breathe"
              : ""
          }`}
          strokeWidth={isXl ? "1" : "1.5"}
          style={{
            transformOrigin: "60px 60px",
            transform: phase === "listening" && audioLevel > 0.02 ? `scale(${reactiveScale.toFixed(3)})` : undefined,
          }}
        />
        <circle
          cx="60"
          cy="60"
          r="33"
          className="fill-white/85 dark:fill-[#071936]/85 stroke-sky-300/60 dark:stroke-sky-400/35"
          strokeWidth="1"
        />
      </svg>

      {/* Center acoustic equalizer bars */}
      <div
        className={`absolute inset-0 pointer-events-none flex items-center justify-center ${
          isXl ? "gap-1.5" : isLg ? "gap-1" : "gap-0.5"
        }`}
      >
        {bars.map((h, i) => {
          const boost =
            phase === "listening" && audioLevel > 0.02
              ? 1 + Math.min(0.85, audioLevel * 2.2)
              : 1;
          const basePx = isXl ? Math.round(h * 0.65) : h;
          return (
            <span
              key={i}
              className={`rounded-full transition-colors duration-200 ${barBg} ${
                isXl ? "w-1" : isLg ? "w-0.5" : "w-[1.5px]"
              } ${active ? "jarvis-wave-bar" : ""}`}
              style={{
                height: `${Math.round(basePx * boost)}px`,
                animationDelay: `${i * 95}ms`,
                opacity: active ? 1 : 0.78,
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
