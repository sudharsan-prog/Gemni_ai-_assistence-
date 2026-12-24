import { Hand, Monitor, Square } from "lucide-react";
import type { AirMouseState } from "../hooks/useAirMouse";
import type { ViewId } from "../types/jarvis";

interface AirMouseOverlayProps {
  state: AirMouseState;
  showMiniPip: boolean;
  activeView: ViewId;
  attachPipCanvas: (el: HTMLCanvasElement | null) => void;
  onNavigate: (view: ViewId) => void;
  onOpenScreenVision: () => void;
  onStop: () => void;
}

const QUICK_TAB_SHORTCUTS: Array<{ id: ViewId; label: string }> = [
  { id: "voice", label: "Voice" },
  { id: "news", label: "News" },
  { id: "tasks", label: "Tasks" },
  { id: "notes", label: "Notes" },
  { id: "finance", label: "Gold" },
  { id: "settings", label: "Settings" },
];

export function AirMouseOverlay({
  state,
  showMiniPip,
  activeView,
  attachPipCanvas,
  onNavigate,
  onOpenScreenVision,
  onStop,
}: AirMouseOverlayProps) {
  if (!state.active) return null;

  const isPinching = state.gesture === "pinching";
  const isScrolling = state.gesture === "scrolling";
  const recentClick = state.clickPulseAt > 0 && performance.now() - state.clickPulseAt < 360;

  const ringRadius = 15;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const progress = state.dwellProgress > 0 ? state.dwellProgress : state.pinchStrength;
  const dashOffset = ringCircumference * (1 - progress);

  return (
    <>
      {/* Global screen virtual pointer driven by index fingertip across all tabs */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed left-0 top-0 z-[9999]"
        style={{
          transform: `translate3d(${Math.round(state.cursorX)}px, ${Math.round(state.cursorY)}px, 0)`,
        }}
      >
        <div className="relative -translate-x-1/2 -translate-y-1/2 flex items-center justify-center">
          {/* Pinch / Click pulse halo */}
          {recentClick && (
            <span className="absolute w-11 h-11 rounded-full border-2 border-emerald-400 animate-ping opacity-80" />
          )}

          {/* Progress ring (pinch tightness or dwell countdown) */}
          <svg width="38" height="38" className="-rotate-90 drop-shadow-[0_0_8px_rgba(56,189,248,0.65)]">
            <circle
              cx="19"
              cy="19"
              r={ringRadius}
              fill="none"
              stroke={state.pinchLocked ? "rgba(16,185,129,0.45)" : "rgba(56,189,248,0.28)"}
              strokeWidth="2.5"
            />
            <circle
              cx="19"
              cy="19"
              r={ringRadius}
              fill="none"
              stroke={isPinching ? "#10B981" : isScrolling ? "#FBBF24" : "#38BDF8"}
              strokeWidth="2.75"
              strokeDasharray={ringCircumference}
              strokeDashoffset={dashOffset}
              strokeLinecap="round"
            />
          </svg>

          {/* Center glowing reticle dot */}
          <span
            className={`absolute w-2.5 h-2.5 rounded-full transition-transform ${
              isPinching
                ? "scale-125 bg-emerald-400 shadow-[0_0_10px_#34D399]"
                : isScrolling
                ? "scale-110 bg-amber-300 shadow-[0_0_10px_#FBBF24]"
                : state.pinchLocked
                ? "scale-110 bg-emerald-300 shadow-[0_0_10px_#34D399]"
                : "bg-sky-400 shadow-[0_0_10px_#38BDF8]"
            }`}
          />

          {/* Hovered option tooltip */}
          {state.hoveredLabel && (
            <div className="absolute left-6 top-5 whitespace-nowrap rounded-lg border border-sky-400/40 bg-[#05142B]/92 px-2 py-0.5 text-[11px] font-medium text-sky-100 shadow-lg backdrop-blur-md">
              {isPinching ? "Selecting: " : state.pinchLocked ? "Locked: " : ""}
              {state.hoveredLabel}
            </div>
          )}
        </div>
      </div>

      {/* Compact floating webcam PIP + cross-tab finger dock when navigating other screens */}
      {showMiniPip && (
        <div className="fixed bottom-4 right-4 z-[9990] w-56 rounded-2xl border border-sky-400/35 bg-[#061833]/92 backdrop-blur-md p-2.5 shadow-2xl space-y-2">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-medium text-sky-100 truncate">
              <Hand className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="truncate">
                {!state.handDetected
                  ? "Show hand"
                  : isPinching
                  ? "Pinch Click"
                  : isScrolling
                  ? "Scrolling"
                  : state.pinchLocked
                  ? "Target Lock"
                  : "One-Euro Air Mouse"}
              </span>
            </span>
            <button
              type="button"
              onClick={onStop}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-red-500/20 text-red-200 hover:bg-red-500/35 transition-colors shrink-0"
              aria-label="Stop Finger Air Mouse"
            >
              <Square className="w-2.5 h-2.5 fill-current" />
              <span>Stop</span>
            </button>
          </div>
          <canvas
            ref={attachPipCanvas}
            width={208}
            height={144}
            className="w-full aspect-[4/3] rounded-xl bg-slate-950 border border-sky-400/20"
          />
          <div className="grid grid-cols-3 gap-1">
            {QUICK_TAB_SHORTCUTS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onNavigate(tab.id)}
                className={`px-1.5 py-1 rounded-md text-[10px] font-medium transition-colors truncate ${
                  activeView === tab.id
                    ? "bg-sky-500 text-white"
                    : "bg-white/[0.06] text-sky-100/85 hover:bg-sky-400/20"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onOpenScreenVision}
            className="w-full inline-flex items-center justify-center gap-1.5 px-2 py-1 rounded-lg text-[10px] font-medium bg-sky-500/20 text-sky-100 hover:bg-sky-500/35 border border-sky-400/30 transition-colors"
          >
            <Monitor className="w-3 h-3" />
            <span>Full Screen Analyzer</span>
          </button>
          {state.lastClickedLabel && (
            <div className="text-[10px] text-emerald-300 truncate">
              Selected: {state.lastClickedLabel}
            </div>
          )}
        </div>
      )}
    </>
  );
}
