import { useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  Check,
  Copy,
  Languages,
  Mic,
  MicOff,
  Trash2,
  Volume2,
} from "lucide-react";
import {
  createAudioFallbackRecorder,
  createVoiceRecognizer,
  isMediaRecorderSupported,
  isSpeechRecognitionSupported,
} from "../lib/voice";
import type { VoiceRecognizerHandle } from "../lib/voice";
import { SUPPORTED_LANGUAGES } from "../types/jarvis";
import type { SupportedLang, TranslationRecord } from "../types/jarvis";

interface TranslatorViewProps {
  history: TranslationRecord[];
  onSaveTranslation: (record: Omit<TranslationRecord, "id" | "createdAt">) => void;
  onDeleteTranslation: (id: string) => void;
  onSpeakText: (text: string, lang: SupportedLang) => void;
}

const SAMPLE_PHRASES: Array<{ label: string; from: SupportedLang; to: SupportedLang; text: string }> = [
  {
    label: "EN → Tamil",
    from: "en",
    to: "ta",
    text: "Hello, how are you today? Let us finish our work smoothly.",
  },
  {
    label: "Tamil → EN",
    from: "ta",
    to: "en",
    text: "வணக்கம் சுதர்சன், இன்று நீங்கள் எப்படி இருக்கிறீர்கள்?",
  },
  {
    label: "EN → Malayalam",
    from: "en",
    to: "ml",
    text: "Where is the nearest railway station?",
  },
  {
    label: "EN → Kannada",
    from: "en",
    to: "kn",
    text: "Thank you so much for your help today.",
  },
  {
    label: "EN → Hindi",
    from: "en",
    to: "hi",
    text: "Please check the pending tasks before evening.",
  },
];

function getLangLabel(code: SupportedLang): string {
  const item = SUPPORTED_LANGUAGES.find((l) => l.code === code);
  return item ? `${item.label} (${item.nativeLabel})` : code;
}

export function TranslatorView({
  history,
  onSaveTranslation,
  onDeleteTranslation,
  onSpeakText,
}: TranslatorViewProps) {
  const [fromLang, setFromLang] = useState<SupportedLang>("en");
  const [toLang, setToLang] = useState<SupportedLang>("ta");
  const [sourceText, setSourceText] = useState("");
  const [translatedText, setTranslatedText] = useState("");
  const [pronunciation, setPronunciation] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);

  const recognizerRef = useRef<VoiceRecognizerHandle | null>(null);
  const speechSupported = isSpeechRecognitionSupported() || isMediaRecorderSupported();

  useEffect(() => {
    return () => {
      recognizerRef.current?.abort();
    };
  }, []);

  const runTranslate = async (
    textToTranslate: string,
    src: SupportedLang,
    dst: SupportedLang
  ) => {
    const cleaned = textToTranslate.trim();
    if (!cleaned || isLoading) return;

    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/jarvis/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: cleaned,
          fromLang: src,
          toLang: dst,
        }),
      });
      const data = (await res.json()) as {
        translatedText?: string;
        pronunciation?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || `Translation failed (${res.status})`);
      }
      const out = data.translatedText || "";
      const pron = data.pronunciation || "";
      setTranslatedText(out);
      setPronunciation(pron);
      if (out) {
        onSaveTranslation({
          fromLang: src,
          toLang: dst,
          sourceText: cleaned,
          translatedText: out,
          pronunciation: pron || undefined,
        });
        if (autoSpeak) {
          onSpeakText(out, dst);
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not translate right now."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleSwap = () => {
    const nextFrom = toLang;
    const nextTo = fromLang;
    setFromLang(nextFrom);
    setToLang(nextTo);
    if (translatedText) {
      const prevOut = translatedText;
      setTranslatedText(sourceText);
      setSourceText(prevOut);
      setPronunciation("");
    }
  };

  const handleMicToggle = () => {
    if (isListening) {
      recognizerRef.current?.stop();
      return;
    }

    setError(null);
    let captured = "";
    let submitted = false;
    let shouldFallback = false;

    const translateOnce = (text: string) => {
      const clean = text.trim();
      if (!clean || submitted) return;
      submitted = true;
      void runTranslate(clean, fromLang, toLang);
    };

    const startFallback = () => {
      const fallback = createAudioFallbackRecorder({
        lang: fromLang,
        onTranscript: (text) => {
          setSourceText(text);
          translateOnce(text);
        },
        onError: (msg) => setError(msg),
        onEnd: () => {
          recognizerRef.current = null;
          setIsListening(false);
        },
      });
      if (!fallback) {
        setError("Voice input is not supported in this browser.");
        setIsListening(false);
        return;
      }
      recognizerRef.current = fallback;
      setError(null);
      setIsListening(true);
      fallback.start();
    };

    const rec = createVoiceRecognizer({
      lang: fromLang,
      silenceMs: 1600,
      onTranscript: (text) => {
        captured = text;
        setSourceText(text);
      },
      onError: (msg, code) => {
        if (
          (code === "language-not-supported" || code === "network") &&
          isMediaRecorderSupported()
        ) {
          shouldFallback = true;
          return;
        }
        setError(msg);
        if (code !== "no-speech") {
          setIsListening(false);
        }
      },
      onEnd: (finalText) => {
        recognizerRef.current = null;
        if (shouldFallback && !finalText) {
          shouldFallback = false;
          startFallback();
          return;
        }
        setIsListening(false);
        const result = (finalText || captured).trim();
        if (result) {
          translateOnce(result);
        }
      },
    });

    if (!rec) {
      startFallback();
      return;
    }

    recognizerRef.current = rec;
    try {
      setIsListening(true);
      rec.start();
    } catch {
      recognizerRef.current = null;
      startFallback();
    }
  };

  const handleCopy = async () => {
    if (!translatedText) return;
    try {
      await navigator.clipboard.writeText(translatedText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 md:px-8 py-6">
      <div className="max-w-4xl mx-auto space-y-6 pb-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Two-Way Translator
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Speak and listen both ways across English, Tamil, Malayalam, Kannada, and Hindi.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoSpeak}
              onChange={(e) => setAutoSpeak(e.target.checked)}
              className="rounded accent-blue-600"
            />
            <span>Auto-speak translation</span>
          </label>
        </div>

        {/* Language selector bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 p-3 rounded-2xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md">
          <select
            value={fromLang}
            onChange={(e) => setFromLang(e.target.value as SupportedLang)}
            className="flex-1 px-3 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-slate-50 dark:bg-white/[0.04] text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
            aria-label="Source language"
          >
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label} — {l.nativeLabel}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleSwap}
            className="inline-flex items-center justify-center p-2.5 rounded-lg border border-sky-200/85 dark:border-sky-400/22 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors shrink-0"
            aria-label="Swap languages"
            title="Swap languages"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          <select
            value={toLang}
            onChange={(e) => setToLang(e.target.value as SupportedLang)}
            className="flex-1 px-3 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-slate-50 dark:bg-white/[0.04] text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
            aria-label="Target language"
          >
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label} — {l.nativeLabel}
              </option>
            ))}
          </select>
        </div>

        {/* Dual panes */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Source */}
          <div className="rounded-2xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-4 flex flex-col gap-3 min-h-[210px]">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium">{getLangLabel(fromLang)}</span>
              <button
                type="button"
                onClick={() => sourceText.trim() && onSpeakText(sourceText, fromLang)}
                disabled={!sourceText.trim()}
                className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white disabled:opacity-40"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Listen</span>
              </button>
            </div>

            <textarea
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              rows={4}
              placeholder="Type or tap Speak to translate..."
              className="flex-1 w-full resize-none bg-transparent text-[15px] leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
            />

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-sky-200/70 dark:border-sky-400/14">
              <button
                type="button"
                onClick={handleMicToggle}
                disabled={!speechSupported}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isListening
                    ? "bg-red-600 text-white hover:bg-red-700"
                    : "border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] disabled:opacity-40"
                }`}
              >
                {isListening ? (
                  <>
                    <MicOff className="w-3.5 h-3.5" />
                    <span>Stop</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5" />
                    <span>Speak input</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void runTranslate(sourceText, fromLang, toLang)}
                disabled={!sourceText.trim() || isLoading}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
              >
                <Languages className="w-3.5 h-3.5" />
                <span>{isLoading ? "Translating..." : "Translate"}</span>
              </button>
            </div>
          </div>

          {/* Output */}
          <div className="rounded-2xl border border-sky-200/80 dark:border-sky-400/20 bg-[#F0F7FF]/75 dark:bg-[#061630]/70 backdrop-blur-md p-4 flex flex-col gap-3 min-h-[210px]">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium">{getLangLabel(toLang)}</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleCopy}
                  disabled={!translatedText}
                  className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white disabled:opacity-40"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? "Copied" : "Copy"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => translatedText && onSpeakText(translatedText, toLang)}
                  disabled={!translatedText}
                  className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-40"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Speak</span>
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-2.5">
              {translatedText ? (
                <>
                  <p className="text-[17px] leading-relaxed text-slate-900 dark:text-white whitespace-pre-wrap">
                    {translatedText}
                  </p>
                  {pronunciation && (
                    <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400 font-mono">
                      Pronunciation: {pronunciation}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-sm text-slate-400">
                  Translation and pronunciation guide will appear here.
                </p>
              )}
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-800 dark:text-red-200">
            {error}
          </div>
        )}

        {/* Quick phrase chips */}
        <div className="flex flex-wrap gap-2">
          {SAMPLE_PHRASES.map((sample) => (
            <button
              key={sample.label}
              type="button"
              onClick={() => {
                setFromLang(sample.from);
                setToLang(sample.to);
                setSourceText(sample.text);
                void runTranslate(sample.text, sample.from, sample.to);
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-medium border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/[0.2] transition-colors whitespace-nowrap shrink-0"
            >
              {sample.label}
            </button>
          ))}
        </div>

        {/* Recent translations */}
        {history.length > 0 && (
          <section className="space-y-3 pt-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Recent translations
            </h2>
            <div className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md divide-y divide-slate-200/80 dark:divide-white/[0.06]">
              {history.slice(0, 12).map((item) => (
                <div key={item.id} className="px-4 py-3.5 flex items-start justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {item.fromLang.toUpperCase()} → {item.toLang.toUpperCase()}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-300">
                      {item.sourceText}
                    </div>
                    <div className="text-sm font-medium text-slate-900 dark:text-white">
                      {item.translatedText}
                    </div>
                    {item.pronunciation && (
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {item.pronunciation}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSpeakText(item.translatedText, item.toLang)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                      aria-label="Speak translation"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTranslation(item.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                      aria-label="Delete translation"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
