import {
  Camera,
  HelpCircle,
  Mic,
  MicOff,
  Phone,
  Repeat,
  Square,
  Volume2,
} from "lucide-react";
import { VoiceCoreOrb } from "./VoiceCoreOrb";
import { AgentActionCard } from "./AgentActionCard";
import { SUPPORTED_LANGUAGES } from "../types/jarvis";
import type {
  AgentCardPayload,
  LocalEmailDraft,
  SupportedLang,
  ViewId,
  VoicePhase,
} from "../types/jarvis";

interface VoiceConsoleViewProps {
  assistantName: string;
  userName: string;
  language: SupportedLang;
  openTasksCount: number;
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
  onChangeLanguage: (lang: SupportedLang) => void;
  onReplayGreeting: () => void;
  onShowAbilities: () => void;
  onTriggerBriefingCall: () => void;
  onOrbPress: () => void;
  onToggleHandsFree: () => void;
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
  language,
  openTasksCount,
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
  onChangeLanguage,
  onReplayGreeting,
  onShowAbilities,
  onTriggerBriefingCall,
  onOrbPress,
  onToggleHandsFree,
  onReplayReply,
  onStopSpeaking,
  onSpeakText,
  onUpdateMailDraft,
  onReadMailDraft,
  onNavigate,
  onDismissCard,
}: VoiceConsoleViewProps) {
  const displayName = userName.trim() || "Sudharsan";
  const phaseLabel =
    voicePhase === "listening"
      ? "Listening — tap to stop"
      : voicePhase === "thinking"
      ? "Thinking..."
      : voicePhase === "speaking"
      ? "Speaking — tap to interrupt"
      : speechSupported
      ? "Tap orb or press Space to speak"
      : "Voice input unavailable in this browser";

  const activeTranscript = isListening
    ? interimTranscript || "Listening for your command..."
    : lastSpokenInput;

  const greetingLine =
    language === "ta"
      ? `வணக்கம் ${displayName}!`
      : language === "ml"
      ? `നമസ്കാരം ${displayName}!`
      : language === "kn"
      ? `ನಮಸ್ಕಾರ ${displayName}!`
      : language === "hi"
      ? `नमस्ते ${displayName}!`
      : `Hi ${displayName}!`;

  return (
    <div className="h-full overflow-y-auto px-4 md:px-8 relative">
      <div className="max-w-3xl mx-auto min-h-full flex flex-col items-center justify-center py-6 sm:py-10 gap-6">
        {/* Compact language switch bar */}
        <div
          className="inline-flex flex-wrap items-center justify-center p-1 rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#061833]/72 backdrop-blur-md gap-0.5 techno-card-glow"
          role="group"
          aria-label="Voice language"
        >
          {SUPPORTED_LANGUAGES.map((lang) => {
            const active = language === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => onChangeLanguage(lang.code)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? "bg-sky-600 dark:bg-sky-500 text-white shadow-sm"
                    : "text-slate-700 dark:text-sky-100/80 hover:text-slate-950 dark:hover:text-white hover:bg-sky-500/10 dark:hover:bg-sky-400/12"
                }`}
              >
                {lang.code === "en" ? "EN" : lang.nativeLabel}
              </button>
            );
          })}
        </div>

        {/* Personal greeting for Sudharsan */}
        {!activeCard && !spokenReply && !activeTranscript && (
          <div className="text-center space-y-2">
            <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-sky-50">
              {greetingLine}
            </h1>
            <p className="text-sm text-slate-600 dark:text-sky-200/75 max-w-lg mx-auto leading-relaxed">
              {assistantName || "Jarvis"} is ready by voice.{" "}
              {openTasksCount > 0
                ? `You have ${openTasksCount} pending ${openTasksCount === 1 ? "task" : "tasks"} today.`
                : "Your task list is all clear right now."}
            </p>
          </div>
        )}

        {/* Primary interactive Voice Orb */}
        <div className="flex flex-col items-center gap-4">
          <div className="relative flex items-center justify-center">
            <div
              aria-hidden="true"
              className={`absolute inset-2 rounded-full blur-2xl transition-opacity duration-300 ${
                voicePhase === "listening"
                  ? "bg-sky-400 opacity-40"
                  : voicePhase === "speaking"
                  ? "bg-emerald-400 opacity-35"
                  : voicePhase === "thinking"
                  ? "bg-amber-400 opacity-30"
                  : "bg-sky-500 opacity-18 dark:opacity-25"
              }`}
            />
            <button
              type="button"
              onClick={onOrbPress}
              className="group relative rounded-full p-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 transition-transform active:scale-[0.97]"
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
          </div>

          <div className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-sky-200/80">
            {isListening ? (
              <MicOff className="w-3.5 h-3.5 text-sky-600 dark:text-sky-300" />
            ) : (
              <Mic className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            )}
            <span>{phaseLabel}</span>
          </div>

          {/* Clean voice controls (no quick command tabs below) */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={onReplayGreeting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-sky-200/80 dark:border-sky-400/20 bg-white/65 dark:bg-[#071936]/62 backdrop-blur-sm text-slate-700 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-sky-400/15 transition-colors whitespace-nowrap shrink-0"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Say Hi</span>
            </button>

            <button
              type="button"
              onClick={onShowAbilities}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-sky-200/80 dark:border-sky-400/20 bg-white/65 dark:bg-[#071936]/62 backdrop-blur-sm text-slate-700 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-sky-400/15 transition-colors whitespace-nowrap shrink-0"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>What can you do?</span>
            </button>

            <button
              type="button"
              onClick={onTriggerBriefingCall}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-sky-200/80 dark:border-sky-400/20 bg-white/65 dark:bg-[#071936]/62 backdrop-blur-sm text-slate-700 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-sky-400/15 transition-colors whitespace-nowrap shrink-0"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Briefing call</span>
            </button>

            <button
              type="button"
              onClick={onToggleHandsFree}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 backdrop-blur-sm ${
                handsFree
                  ? "bg-sky-500/20 text-sky-900 dark:text-sky-100 border border-sky-400/50"
                  : "border border-sky-200/80 dark:border-sky-400/20 bg-white/65 dark:bg-[#071936]/62 text-slate-700 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-sky-400/15"
              }`}
              aria-pressed={handsFree}
            >
              <Repeat className="w-3.5 h-3.5" />
              <span>Hands-free</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("camera")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-sky-200/80 dark:border-sky-400/20 bg-white/65 dark:bg-[#071936]/62 backdrop-blur-sm text-slate-700 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-sky-400/15 transition-colors whitespace-nowrap shrink-0"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Camera</span>
            </button>

            {voicePhase === "speaking" ? (
              <button
                type="button"
                onClick={onStopSpeaking}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-500/20 border border-emerald-400/40 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-500/30 transition-colors whitespace-nowrap shrink-0 backdrop-blur-sm"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>Stop</span>
              </button>
            ) : (
              spokenReply && (
                <button
                  type="button"
                  onClick={onReplayReply}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-sky-200/80 dark:border-sky-400/20 bg-white/65 dark:bg-[#071936]/62 backdrop-blur-sm text-slate-700 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-sky-400/15 transition-colors whitespace-nowrap shrink-0"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Replay</span>
                </button>
              )
            )}
          </div>
        </div>

        {/* Single-turn spoken caption (NO chat history) */}
        {(activeTranscript || spokenReply || replyError || voiceError) && (
          <div className="w-full max-w-2xl text-center space-y-2.5 px-2">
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

        {/* Active interactive result card */}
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
      </div>
    </div>
  );
}
