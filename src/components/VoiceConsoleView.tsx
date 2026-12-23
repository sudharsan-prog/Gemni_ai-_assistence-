import { Camera, Mic, MicOff, Repeat, Square, Volume2 } from "lucide-react";
import { VoiceCoreOrb } from "./VoiceCoreOrb";
import { AgentActionCard } from "./AgentActionCard";
import type {
  AgentCardPayload,
  LocalEmailDraft,
  QuickCommand,
  ViewId,
  VoicePhase,
} from "../types/jarvis";

interface VoiceConsoleViewProps {
  assistantName: string;
  userName: string;
  voicePhase: VoicePhase;
  speechSupported: boolean;
  isListening: boolean;
  handsFree: boolean;
  lastSpokenInput: string;
  interimTranscript: string;
  spokenReply: string;
  replyError: string | null;
  voiceError: string | null;
  activeCard: AgentCardPayload | null;
  mailDraft: LocalEmailDraft;
  quickCommands: QuickCommand[];
  onOrbPress: () => void;
  onToggleHandsFree: () => void;
  onRunCommand: (spokenText: string) => void;
  onReplayReply: () => void;
  onStopSpeaking: () => void;
  onSpeakText: (text: string) => void;
  onUpdateMailDraft: (draft: LocalEmailDraft) => void;
  onReadMailDraft: (draft: LocalEmailDraft) => void;
  onNavigate: (view: ViewId) => void;
  onDismissCard: () => void;
}

export function VoiceConsoleView({
  assistantName,
  userName,
  voicePhase,
  speechSupported,
  isListening,
  handsFree,
  lastSpokenInput,
  interimTranscript,
  spokenReply,
  replyError,
  voiceError,
  activeCard,
  mailDraft,
  quickCommands,
  onOrbPress,
  onToggleHandsFree,
  onRunCommand,
  onReplayReply,
  onStopSpeaking,
  onSpeakText,
  onUpdateMailDraft,
  onReadMailDraft,
  onNavigate,
  onDismissCard,
}: VoiceConsoleViewProps) {
  const phaseLabel =
    voicePhase === "listening"
      ? "Listening — tap to stop"
      : voicePhase === "thinking"
      ? "Thinking..."
      : voicePhase === "speaking"
      ? "Speaking — tap to interrupt"
      : speechSupported
      ? "Tap to speak"
      : "Voice input unavailable in this browser";

  const activeTranscript = isListening
    ? interimTranscript || "Listening for your command..."
    : lastSpokenInput;

  return (
    <div className="h-full overflow-y-auto px-4 md:px-8">
      <div className="max-w-3xl mx-auto min-h-full flex flex-col items-center justify-center py-8 sm:py-12 gap-7">
        {/* Heading only when idle with no active answer yet */}
        {!spokenReply && !activeTranscript && !activeCard && (
          <div className="text-center space-y-1.5">
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
              {userName.trim()
                ? `Listening whenever you are, ${userName.trim()}`
                : `${assistantName || "Jarvis"} voice console`}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Speak naturally or press Space to scan objects, check health tips, weather, rules, Amazon deals, mail, or calls.
            </p>
          </div>
        )}

        {/* Primary interactive Voice Orb */}
        <div className="flex flex-col items-center gap-4">
          <button
            type="button"
            onClick={onOrbPress}
            className="group relative rounded-full p-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 transition-transform active:scale-[0.97]"
            aria-label={
              isListening
                ? "Stop listening"
                : voicePhase === "speaking"
                ? "Stop speaking"
                : "Start speaking to Jarvis"
            }
          >
            <VoiceCoreOrb phase={voicePhase} size="xl" />
          </button>

          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            {isListening ? (
              <MicOff className="w-3.5 h-3.5 text-blue-500 dark:text-blue-400" />
            ) : (
              <Mic className="w-3.5 h-3.5" />
            )}
            <span>{phaseLabel}</span>
          </div>

          {/* Secondary voice interaction controls */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={onToggleHandsFree}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                handsFree
                  ? "bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300"
                  : "border border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.05]"
              }`}
              aria-pressed={handsFree}
            >
              <Repeat className="w-3.5 h-3.5" />
              <span>Hands-free</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("camera")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors whitespace-nowrap shrink-0"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Camera</span>
            </button>

            {voicePhase === "speaking" ? (
              <button
                type="button"
                onClick={onStopSpeaking}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 transition-colors whitespace-nowrap shrink-0"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>Stop voice</span>
              </button>
            ) : (
              spokenReply && (
                <button
                  type="button"
                  onClick={onReplayReply}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors whitespace-nowrap shrink-0"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Replay</span>
                </button>
              )
            )}
          </div>
        </div>

        {/* Live single-turn spoken caption (NO chat history) */}
        {(activeTranscript || spokenReply || replyError || voiceError) && (
          <div className="w-full max-w-2xl text-center space-y-3 px-2">
            {activeTranscript && (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                &ldquo;{activeTranscript}&rdquo;
              </p>
            )}
            {voiceError && (
              <p className="text-xs text-red-600 dark:text-red-400">{voiceError}</p>
            )}
            {replyError ? (
              <p className="text-sm text-red-600 dark:text-red-400">{replyError}</p>
            ) : (
              spokenReply && (
                <p className="text-[16px] sm:text-[17px] leading-[1.65] text-slate-800 dark:text-slate-100 font-normal">
                  {spokenReply}
                </p>
              )
            )}
          </div>
        )}

        {/* Active interactive agent result card */}
        {activeCard && (
          <AgentActionCard
            card={activeCard}
            mailDraft={mailDraft}
            onUpdateMailDraft={onUpdateMailDraft}
            onReadMailDraft={onReadMailDraft}
            onSpeakText={onSpeakText}
            onNavigate={onNavigate}
            onDismiss={onDismissCard}
          />
        )}

        {/* One-tap spoken command triggers */}
        <div className="w-full max-w-2xl pt-2">
          <div className="flex flex-wrap items-center justify-center gap-2">
            {quickCommands.map((cmd) => (
              <button
                key={cmd.id}
                type="button"
                onClick={() => onRunCommand(cmd.spoken)}
                className="px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#131720] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/[0.2] hover:bg-slate-50 dark:hover:bg-[#181D28] transition-colors whitespace-nowrap shrink-0"
              >
                {cmd.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
