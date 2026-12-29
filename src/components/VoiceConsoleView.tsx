import { useRef, useState } from "react";
import {
  Camera,
  ExternalLink,
  Hand,
  HelpCircle,
  Mic,
  MicOff,
  Phone,
  Repeat,
  Send,
  Square,
  Upload,
  Volume2,
} from "lucide-react";
import { VoiceCoreOrb } from "./VoiceCoreOrb";
import { AgentActionCard } from "./AgentActionCard";
import { SUPPORTED_LANGUAGES } from "../types/jarvis";
import type {
  AgentCardPayload,
  LocalEmailDraft,
  MicStatus,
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
  micStatus: MicStatus;
  wakeBlockedReason: "mic" | "autoplay" | null;
  speechSupported: boolean;
  wakeSupported: boolean;
  isListening: boolean;
  audioLevel?: number;
  micMode?: "auto" | "hd";
  handsFree: boolean;
  airMouseActive?: boolean;
  lastSpokenInput: string;
  interimTranscript: string;
  spokenReply: string;
  replyTiming?: { firstWordMs: number; totalMs?: number } | null;
  replyError: string | null;
  voiceError: string | null;
  activeCard: AgentCardPayload | null;
  mailDraft: LocalEmailDraft;
  onChangeLanguage: (lang: SupportedLang) => void;
  onToggleMicMode?: () => void;
  onToggleAirMouse?: () => void;
  onReplayGreeting: () => void;
  onShowAbilities: () => void;
  onTriggerBriefingCall: () => void;
  onOrbPress: () => void;
  onStartJarvis: () => void;
  onRunTextCommand: (text: string) => void;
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
  micStatus,
  wakeBlockedReason,
  speechSupported,
  wakeSupported,
  isListening,
  audioLevel = 0,
  micMode = "auto",
  handsFree,
  airMouseActive = false,
  lastSpokenInput,
  interimTranscript,
  spokenReply,
  replyTiming = null,
  replyError,
  voiceError,
  activeCard,
  mailDraft,
  onChangeLanguage,
  onToggleMicMode,
  onToggleAirMouse,
  onReplayGreeting,
  onShowAbilities,
  onTriggerBriefingCall,
  onOrbPress,
  onStartJarvis,
  onRunTextCommand,
  onToggleHandsFree,
  onReplayReply,
  onStopSpeaking,
  onSpeakText,
  onUpdateMailDraft,
  onReadMailDraft,
  onNavigate,
  onDismissCard,
}: VoiceConsoleViewProps) {
  const [fallbackCmd, setFallbackCmd] = useState("");
  const [clipStatus, setClipStatus] = useState<string | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const isInIframe = typeof window !== "undefined" && window.self !== window.top;
  const currentUrl = typeof window !== "undefined" ? window.location.href : "";

  const handleAudioClipUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 12 * 1024 * 1024) {
      setClipStatus("Audio file must be under 12 MB.");
      e.target.value = "";
      return;
    }
    setClipStatus("Transcribing audio clip...");
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const res = typeof reader.result === "string" ? reader.result : "";
          const idx = res.indexOf(",");
          resolve(idx >= 0 ? res.slice(idx + 1) : res);
        };
        reader.onerror = () => reject(new Error("Could not read audio file."));
        reader.readAsDataURL(file);
      });
      const res = await fetch("/api/jarvis/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audioBase64: base64,
          mimeType: file.type || "audio/webm",
          lang: language,
        }),
      });
      const data = (await res.json()) as { transcript?: string; error?: string };
      if (!res.ok) throw new Error(data.error || "Transcription failed.");
      const clean = data.transcript?.trim() || "";
      if (!clean) {
        setClipStatus("Could not detect speech in that audio clip.");
      } else {
        setClipStatus(null);
        onRunTextCommand(clean);
      }
    } catch (err) {
      setClipStatus(err instanceof Error ? err.message : "Could not transcribe audio clip.");
    } finally {
      e.target.value = "";
    }
  };
  const displayName = userName.trim() || "Sudharsan";
  const micStatusLabel =
    micStatus === "listening"
      ? "Listening for your question..."
      : micStatus === "thinking"
      ? replyTiming && typeof replyTiming.totalMs === "number"
        ? "Preparing voice — press Stop to cancel"
        : spokenReply
        ? "Streaming reply — press Stop to cancel"
        : "Thinking — press Stop to cancel"
      : micStatus === "speaking"
      ? "Speaking — mic muted (use Stop button to cancel)"
      : micStatus === "standby"
      ? `Always-on standby · Say "Hey Jarvis" ("Stop listening" to turn off)`
      : micStatus === "off"
      ? "Mic off (saved) · Turn Wake Mic back on when ready"
      : micStatus === "blocked"
      ? wakeBlockedReason === "mic"
        ? "Microphone permission needed for always-on listening"
        : "Browser paused autoplay — click Start Jarvis once"
      : speechSupported
      ? "Wake word unavailable in this browser — tap to speak"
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
        <div className="flex flex-col items-center gap-4 relative z-20">
          <div className="relative flex items-center justify-center">
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-2 rounded-full blur-2xl transition-opacity duration-300 ${
                voicePhase === "listening"
                  ? "bg-sky-400 opacity-45"
                  : voicePhase === "speaking"
                  ? "bg-emerald-400 opacity-35"
                  : voicePhase === "thinking"
                  ? "bg-amber-400 opacity-30"
                  : "bg-sky-500 opacity-20 dark:opacity-28"
              }`}
            />
            <button
              type="button"
              onClick={onOrbPress}
              className="group relative z-20 cursor-pointer touch-manipulation rounded-full p-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 transition-transform hover:scale-[1.02] active:scale-[0.96]"
              aria-label={
                isListening
                  ? "Stop listening and send"
                  : voicePhase === "thinking"
                  ? "Cancel request"
                  : voicePhase === "speaking"
                  ? "Interrupt and start listening"
                  : "Start speaking to Jarvis"
              }
            >
              <VoiceCoreOrb phase={voicePhase} size="xl" audioLevel={audioLevel} />
            </button>
          </div>

          {micStatus === "blocked" ? (
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={onStartJarvis}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-sky-600 hover:bg-sky-500 text-white shadow-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Mic className="w-4 h-4" />
                <span>Start Jarvis</span>
              </button>
              <p className="text-xs text-slate-600 dark:text-sky-200/80 text-center">
                {micStatusLabel}
              </p>
            </div>
          ) : micStatus === "unsupported" ? (
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={onOrbPress}
                disabled={!speechSupported}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium border border-sky-200/80 dark:border-sky-400/25 bg-white/75 dark:bg-[#071936]/75 text-slate-700 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-sky-400/15 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Mic className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span>{speechSupported ? "Tap to speak" : "Voice input unavailable"}</span>
              </button>
              <p className="text-xs text-slate-500 dark:text-slate-400 text-center">
                {micStatusLabel}
              </p>
            </div>
          ) : (
            <div
              role="status"
              aria-live="polite"
              className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                micStatus === "listening" || micStatus === "standby"
                  ? "bg-sky-500/15 text-sky-900 dark:text-sky-100 border border-sky-400/45"
                  : micStatus === "speaking"
                  ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 border border-emerald-400/40"
                  : micStatus === "thinking"
                  ? "bg-amber-500/15 text-amber-800 dark:text-amber-200 border border-amber-400/40"
                  : "border border-sky-200/80 dark:border-sky-400/25 bg-white/70 dark:bg-[#071936]/70 text-slate-600 dark:text-slate-300"
              }`}
            >
              {micStatus === "off" || micStatus === "speaking" ? (
                <MicOff className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Mic className="w-3.5 h-3.5 shrink-0 text-sky-600 dark:text-sky-300" />
              )}
              <span>{micStatusLabel}</span>
            </div>
          )}

          {/* Clean voice controls */}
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

            {wakeSupported && (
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
                <span>{handsFree ? "Mic: Always-on" : "Mic: Off"}</span>
              </button>
            )}

            {onToggleMicMode && (
              <button
                type="button"
                onClick={onToggleMicMode}
                title="Switch between browser speech and direct HD Audio recording (recommended for Tamil/Malayalam/Kannada/Hindi or if mic fails)"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 backdrop-blur-sm ${
                  micMode === "hd"
                    ? "bg-sky-500/20 text-sky-900 dark:text-sky-100 border border-sky-400/50"
                    : "border border-sky-200/80 dark:border-sky-400/20 bg-white/65 dark:bg-[#071936]/62 text-slate-700 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-sky-400/15"
                }`}
                aria-pressed={micMode === "hd"}
              >
                <Mic className="w-3.5 h-3.5" />
                <span>{micMode === "hd" ? "Mic: HD Audio" : "Mic: Auto"}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate("camera")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-sky-200/80 dark:border-sky-400/20 bg-white/65 dark:bg-[#071936]/62 backdrop-blur-sm text-slate-700 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-sky-400/15 transition-colors whitespace-nowrap shrink-0"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Camera</span>
            </button>

            {onToggleAirMouse && (
              <button
                type="button"
                onClick={onToggleAirMouse}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 backdrop-blur-sm ${
                  airMouseActive
                    ? "bg-sky-500/20 text-sky-900 dark:text-sky-100 border border-sky-400/50"
                    : "border border-sky-200/80 dark:border-sky-400/20 bg-white/65 dark:bg-[#071936]/62 text-slate-700 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-sky-400/15"
                }`}
                aria-pressed={airMouseActive}
              >
                <Hand className="w-3.5 h-3.5" />
                <span>{airMouseActive ? "Air Mouse: On" : "Air Mouse"}</span>
              </button>
            )}

            {voicePhase === "speaking" || voicePhase === "thinking" ? (
              <button
                type="button"
                onClick={onStopSpeaking}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-red-500/15 border border-red-400/40 text-red-700 dark:text-red-200 hover:bg-red-500/25 transition-colors whitespace-nowrap shrink-0 backdrop-blur-sm"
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

        {/* Single-turn spoken caption & mic permission recovery (NO chat history) */}
        {(activeTranscript || spokenReply || replyError || voiceError || clipStatus) && (
          <div className="w-full max-w-2xl text-center space-y-3 px-2">
            {activeTranscript && (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                &ldquo;{activeTranscript}&rdquo;
              </p>
            )}
            {voiceError && (
              <div className="rounded-xl border border-amber-300/80 dark:border-amber-400/25 bg-white/80 dark:bg-[#071936]/80 backdrop-blur-md p-4 text-left space-y-3 techno-card-glow">
                <p className="text-xs font-medium text-amber-800 dark:text-amber-200 leading-relaxed">
                  {voiceError}
                  {isInIframe
                    ? " Embedded preview frames often block live microphone access — open Jarvis in a full browser tab to unlock your mic, or send a quick voice clip / command below."
                    : ""}
                </p>

                <div className="flex flex-wrap items-center gap-2">
                  {currentUrl && (
                    <a
                      href={currentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-sky-600 hover:bg-sky-500 text-white transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open in Browser Tab (Unlock Mic)</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={onOrbPress}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-sky-200/80 dark:border-sky-400/25 text-slate-700 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-sky-400/15 transition-colors"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>Retry Mic</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => audioInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-sky-200/80 dark:border-sky-400/25 text-slate-700 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-sky-400/15 transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Audio Clip</span>
                  </button>
                  <input
                    ref={audioInputRef}
                    type="file"
                    accept="audio/*"
                    onChange={handleAudioClipUpload}
                    className="hidden"
                  />
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const clean = fallbackCmd.trim();
                    if (!clean || voicePhase === "thinking") return;
                    setFallbackCmd("");
                    onRunTextCommand(clean);
                  }}
                  className="flex items-center gap-2 pt-1"
                >
                  <input
                    type="text"
                    value={fallbackCmd}
                    onChange={(e) => setFallbackCmd(e.target.value)}
                    placeholder="Ask Jarvis here while mic is blocked (replies aloud)..."
                    className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-sky-200/80 dark:border-sky-400/25 bg-[#F0F7FF]/80 dark:bg-[#041026]/80 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                  <button
                    type="submit"
                    disabled={!fallbackCmd.trim() || voicePhase === "thinking"}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white transition-colors shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Speak Reply</span>
                  </button>
                </form>
              </div>
            )}
            {clipStatus && (
              <p className="text-xs text-sky-700 dark:text-sky-300">{clipStatus}</p>
            )}
            {replyError ? (
              <p className="text-sm text-red-600 dark:text-red-400">{replyError}</p>
            ) : (
              spokenReply && (
                <div className="space-y-1">
                  <p className="text-[16px] sm:text-[17px] leading-[1.65] text-slate-800 dark:text-slate-100 font-normal">
                    {spokenReply}
                  </p>
                  {replyTiming && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      First word: {replyTiming.firstWordMs < 1000 ? `${replyTiming.firstWordMs} ms` : `${(replyTiming.firstWordMs / 1000).toFixed(2)} s`}
                      {" · "}
                      {typeof replyTiming.totalMs === "number"
                        ? `Total: ${replyTiming.totalMs < 1000 ? `${replyTiming.totalMs} ms` : `${(replyTiming.totalMs / 1000).toFixed(2)} s`}`
                        : "Streaming..."}
                    </p>
                  )}
                </div>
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
