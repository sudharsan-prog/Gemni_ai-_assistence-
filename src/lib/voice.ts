// Hardened multilingual voice engine supporting English, Tamil, Malayalam, Kannada, and Hindi.
// Combines browser Web Speech API with automatic sentence chunking, session guards,
// Chrome anti-pause watchdog, duplicate-free continuous recognition with smart silence detection,
// and server-side neural female TTS (/api/jarvis/tts) + audio transcription (/api/jarvis/transcribe) fallbacks.
import { SUPPORTED_LANGUAGES } from "../types/jarvis";
import type { SupportedLang } from "../types/jarvis";

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly 0: { readonly transcript: string };
}

interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  readonly error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  onspeechstart: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function getBcp47ForLang(lang: SupportedLang): string {
  return SUPPORTED_LANGUAGES.find((l) => l.code === lang)?.bcp47 || "en-IN";
}

export function isSpeechRecognitionSupported(): boolean {
  return Boolean(getSpeechRecognitionCtor());
}

export function isMediaRecorderSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== "undefined"
  );
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

const FEMALE_NAME_HINTS = [
  "female",
  "woman",
  "girl",
  "lady",
  "heera",
  "neerja",
  "pallavi",
  "vani",
  "kanya",
  "lekha",
  "swara",
  "kalpana",
  "aditi",
  "ananya",
  "priya",
  "veena",
  "sobhana",
  "sapna",
  "shruti",
  "kavya",
  "divya",
  "meera",
  "nisha",
  "asha",
  "isha",
  "diya",
  "samantha",
  "victoria",
  "karen",
  "tessa",
  "moira",
  "fiona",
  "ava",
  "allison",
  "susan",
  "zira",
  "aria",
  "jenny",
  "sonia",
  "libby",
  "natasha",
  "clara",
  "emma",
  "maya",
  "serena",
  "kate",
  "sara",
  "sarah",
  "emily",
  "hazel",
  "google uk english female",
  "google us english",
  "google हिन्दी",
  "google தமிழ்",
  "google മലയാളം",
  "google ಕನ್ನಡ",
  "microsoft zira",
  "microsoft aria",
  "microsoft jenny",
  "microsoft pallavi",
  "microsoft swara",
  "microsoft neerja",
  "microsoft heera",
  "microsoft sobhana",
  "microsoft sapna",
  "microsoft shruti",
  "microsoft kalpana",
];

const INDIAN_FEMALE_HINTS = [
  "heera",
  "neerja",
  "pallavi",
  "vani",
  "kanya",
  "lekha",
  "swara",
  "kalpana",
  "aditi",
  "ananya",
  "priya",
  "veena",
  "sobhana",
  "sapna",
  "shruti",
  "kavya",
  "divya",
  "meera",
  "nisha",
  "asha",
  "isha",
  "diya",
  "google हिन्दी",
  "google தமிழ்",
  "google മലയാളം",
  "google ಕನ್ನಡ",
  "google india",
];

const MALE_NAME_HINTS = [
  "male",
  "man",
  "boy",
  "valluvar",
  "david",
  "mark",
  "daniel",
  "alex",
  "fred",
  "george",
  "ryan",
  "guy",
  "thomas",
  "james",
  "oliver",
  "rishi",
  "prabhat",
  "ravi",
  "madhur",
  "midhun",
  "gagan",
  "arjun",
  "hemant",
  "aditya",
  "rohan",
  "vikram",
  "suresh",
  "kumar",
  "aaron",
  "arthur",
  "brian",
  "christopher",
  "eric",
  "jacob",
  "matthew",
  "richard",
  "sean",
  "william",
  "albert",
  "eddy",
  "reed",
  "rocko",
  "grandpa",
  "jacques",
  "jorge",
  "luca",
  "maged",
  "xander",
  "yuri",
  "google uk english male",
];

function containsWord(haystack: string, needle: string): boolean {
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z])${escaped}([^a-z]|$)`, "i").test(haystack);
}

export function isLikelyMaleVoice(voice: SpeechSynthesisVoice): boolean {
  const name = voice.name.toLowerCase();
  if (/\b(female|woman|girl|lady)\b/i.test(name)) return false;
  return MALE_NAME_HINTS.some((hint) =>
    hint.includes(" ") ? name.includes(hint) : containsWord(name, hint)
  );
}

export function isLikelyFemaleVoice(voice: SpeechSynthesisVoice): boolean {
  if (isLikelyMaleVoice(voice)) return false;
  const name = voice.name.toLowerCase();
  if (/\b(female|woman|girl|lady)\b/i.test(name)) return true;
  return FEMALE_NAME_HINTS.some((hint) =>
    hint.includes(" ") ? name.includes(hint) : containsWord(name, hint)
  );
}

export function isIndianFemaleVoice(voice: SpeechSynthesisVoice): boolean {
  if (isLikelyMaleVoice(voice)) return false;
  const name = voice.name.toLowerCase();
  const lang = voice.lang.toLowerCase();
  if (INDIAN_FEMALE_HINTS.some((hint) => (hint.includes(" ") ? name.includes(hint) : containsWord(name, hint)))) {
    return true;
  }
  return lang.endsWith("-in") && isLikelyFemaleVoice(voice);
}

export function findMatchingLangVoice(
  voices: SpeechSynthesisVoice[],
  targetLang: SupportedLang
): SpeechSynthesisVoice | null {
  const femalePool = voices.filter((v) => !isLikelyMaleVoice(v));
  if (!femalePool.length) return null;

  const prefix = targetLang.toLowerCase();
  const matching = femalePool.filter((v) => v.lang.toLowerCase().startsWith(prefix));
  if (!matching.length) return null;

  const scored = matching
    .map((voice) => {
      const name = voice.name.toLowerCase();
      const lang = voice.lang.toLowerCase();
      let score = 0;
      if (lang === getBcp47ForLang(targetLang).toLowerCase()) score += 35;
      if (lang.endsWith("-in")) score += 45;
      if (isIndianFemaleVoice(voice)) score += 90;
      if (isLikelyFemaleVoice(voice)) score += 60;
      if (
        name.includes("natural") ||
        name.includes("neural") ||
        name.includes("online") ||
        name.includes("google")
      ) {
        score += 25;
      }
      return { voice, score };
    })
    .sort((a, b) => b.score - a.score);

  return scored[0]?.voice || null;
}

export function pickPreferredFemaleVoice(
  voices: SpeechSynthesisVoice[],
  preferredURI?: string,
  targetLang: SupportedLang = "en"
): SpeechSynthesisVoice | null {
  const femalePool = voices.filter((v) => !isLikelyMaleVoice(v));
  if (!femalePool.length) return null;

  if (preferredURI) {
    const exact = femalePool.find((v) => v.voiceURI === preferredURI);
    if (exact && (targetLang === "en" || exact.lang.toLowerCase().startsWith(targetLang))) {
      return exact;
    }
  }

  // For non-English target speech, strictly prefer a real matching Indian language female voice
  if (targetLang !== "en") {
    return findMatchingLangVoice(femalePool, targetLang);
  }

  const scored = femalePool.map((voice) => {
    const name = voice.name.toLowerCase();
    const lang = voice.lang.toLowerCase();
    let score = 0;

    if (lang.startsWith("en-in")) score += 110;
    else if (lang.startsWith("en-gb") || lang.startsWith("en-us")) score += 25;
    else if (lang.startsWith("en")) score += 15;

    if (isIndianFemaleVoice(voice)) score += 120;
    if (/\b(female|woman|girl|lady)\b/i.test(name)) score += 55;
    if (isLikelyFemaleVoice(voice)) score += 45;

    if (name.includes("natural") || name.includes("neural") || name.includes("online")) {
      score += 30;
    }
    if (
      containsWord(name, "neerja") ||
      containsWord(name, "heera") ||
      containsWord(name, "veena") ||
      containsWord(name, "aditi") ||
      containsWord(name, "priya") ||
      containsWord(name, "pallavi")
    ) {
      score += 45;
    }

    return { voice, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.voice || null;
}

export function getFemaleOnlyVoices(
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice[] {
  return voices
    .filter((v) => !isLikelyMaleVoice(v))
    .sort((a, b) => {
      const aInd = isIndianFemaleVoice(a) ? 1 : 0;
      const bInd = isIndianFemaleVoice(b) ? 1 : 0;
      if (aInd !== bInd) return bInd - aInd;
      const aFem = isLikelyFemaleVoice(a) ? 1 : 0;
      const bFem = isLikelyFemaleVoice(b) ? 1 : 0;
      if (aFem !== bFem) return bFem - aFem;
      return a.name.localeCompare(b.name);
    });
}

export function getSortedFemaleFirstVoices(
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice[] {
  return getFemaleOnlyVoices(voices);
}

/**
 * Waits briefly for browser voices to finish loading after page refresh.
 */
export function waitForVoices(timeoutMs = 700): Promise<SpeechSynthesisVoice[]> {
  if (!isSpeechSynthesisSupported()) return Promise.resolve([]);
  const existing = window.speechSynthesis.getVoices();
  if (existing.length > 0) return Promise.resolve(existing);

  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.speechSynthesis.removeEventListener("voiceschanged", onChanged);
      clearTimeout(timer);
      resolve(window.speechSynthesis.getVoices());
    };
    const onChanged = () => {
      if (window.speechSynthesis.getVoices().length > 0) finish();
    };
    const timer = setTimeout(finish, timeoutMs);
    window.speechSynthesis.addEventListener("voiceschanged", onChanged);
  });
}

export interface VoiceRecognizerHandle {
  start: () => void;
  stop: () => void;
  abort: () => void;
}

/**
 * Creates a glitch-free continuous Web Speech recognizer with:
 * - Full-array final transcript rebuild (zero duplicate words on Chrome/Android)
 * - Smart silence auto-finalize timer (lets users speak full sentences in all 5 languages)
 * - Clean abort() vs stop() handling
 * - Actionable error codes for automatic transcription fallback
 */
export function createVoiceRecognizer(callbacks: {
  lang?: SupportedLang;
  silenceMs?: number;
  onTranscript: (text: string, isFinal: boolean) => void;
  onError: (message: string, code: string) => void;
  onEnd: (finalCaptured: string) => void;
  onSpeechDetected?: () => void;
}): VoiceRecognizerHandle | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) return null;

  const recognition = new Ctor();
  recognition.lang = callbacks.lang ? getBcp47ForLang(callbacks.lang) : "en-IN";
  recognition.interimResults = true;
  recognition.continuous = true;
  recognition.maxAlternatives = 1;

  const silenceMs = callbacks.silenceMs ?? 1700;
  let ended = false;
  let aborted = false;
  let latestCombined = "";
  let silenceTimer: ReturnType<typeof setTimeout> | null = null;
  let hasReceivedSpeech = false;

  const clearSilenceTimer = () => {
    if (silenceTimer) {
      clearTimeout(silenceTimer);
      silenceTimer = null;
    }
  };

  const scheduleAutoStop = () => {
    clearSilenceTimer();
    silenceTimer = setTimeout(() => {
      if (!ended && !aborted && latestCombined.trim()) {
        try {
          recognition.stop();
        } catch {
          // Already stopped
        }
      }
    }, silenceMs);
  };

  recognition.onspeechstart = () => {
    hasReceivedSpeech = true;
    callbacks.onSpeechDetected?.();
  };

  recognition.onresult = (event) => {
    hasReceivedSpeech = true;
    const finals: string[] = [];
    const interims: string[] = [];

    // Rebuild full transcript from 0 to eliminate Chrome duplicate-chunk glitches
    for (let i = 0; i < event.results.length; i++) {
      const result = event.results[i];
      const chunk = (result[0]?.transcript || "").trim();
      if (!chunk) continue;
      if (result.isFinal) {
        finals.push(chunk);
      } else {
        interims.push(chunk);
      }
    }

    const finalText = finals.join(" ").trim();
    const interimText = interims.join(" ").trim();
    latestCombined = [finalText, interimText].filter(Boolean).join(" ").trim();

    if (latestCombined) {
      callbacks.onTranscript(latestCombined, interims.length === 0 && finals.length > 0);
      scheduleAutoStop();
    }
  };

  recognition.onerror = (event) => {
    clearSilenceTimer();
    const code = event.error || "unknown";
    if (code === "aborted") {
      aborted = true;
      return;
    }
    if (code === "no-speech") {
      if (!hasReceivedSpeech) {
        callbacks.onError(
          "No speech heard. Tap the orb and speak clearly near your microphone.",
          code
        );
      }
      return;
    }
    if (code === "not-allowed" || code === "service-not-allowed") {
      callbacks.onError(
        "Microphone permission denied. Allow microphone access in your browser address bar.",
        code
      );
      return;
    }
    if (code === "audio-capture") {
      callbacks.onError(
        "No microphone detected. Please plug in or select an active microphone.",
        code
      );
      return;
    }
    if (code === "language-not-supported") {
      callbacks.onError(
        "This browser does not support voice input for the selected language. Switching to audio recording fallback.",
        code
      );
      return;
    }
    if (code === "network") {
      callbacks.onError(
        "Browser speech recognition had a network glitch. Retrying with audio recording fallback.",
        code
      );
      return;
    }
    callbacks.onError(`Voice input error: ${code}`, code);
  };

  recognition.onend = () => {
    if (ended) return;
    ended = true;
    clearSilenceTimer();
    callbacks.onEnd(aborted ? "" : latestCombined.trim());
  };

  return {
    start: () => {
      ended = false;
      aborted = false;
      latestCombined = "";
      hasReceivedSpeech = false;
      clearSilenceTimer();
      recognition.start();
    },
    stop: () => {
      clearSilenceTimer();
      if (!ended) {
        try {
          recognition.stop();
        } catch {
          ended = true;
          callbacks.onEnd(latestCombined.trim());
        }
      }
    },
    abort: () => {
      aborted = true;
      clearSilenceTimer();
      if (!ended) {
        try {
          recognition.abort();
        } catch {
          // Ignore teardown errors
        }
      }
    },
  };
}

/**
 * Fallback microphone recorder with Web Audio Voice Activity Detection (VAD) and live volume meter.
 * Automatically stops ~1.5s after you finish speaking and transcribes via /api/jarvis/transcribe
 * (works even when browser SpeechRecognition fails or in iframe/Firefox/Brave/regional languages).
 */
export function createAudioFallbackRecorder(callbacks: {
  lang: SupportedLang;
  onStatus?: (msg: string) => void;
  onAudioLevel?: (level: number) => void;
  onTranscript: (text: string) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}): VoiceRecognizerHandle | null {
  if (!isMediaRecorderSupported()) return null;

  let mediaRecorder: MediaRecorder | null = null;
  let stream: MediaStream | null = null;
  let audioCtx: AudioContext | null = null;
  let vadRaf: number | null = null;
  let chunks: BlobPart[] = [];
  let aborted = false;
  let stopped = false;
  let maxTimer: ReturnType<typeof setTimeout> | null = null;

  const cleanupStream = () => {
    if (vadRaf !== null) {
      window.cancelAnimationFrame(vadRaf);
      vadRaf = null;
    }
    if (maxTimer) {
      clearTimeout(maxTimer);
      maxTimer = null;
    }
    if (audioCtx) {
      void audioCtx.close().catch(() => {});
      audioCtx = null;
    }
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    callbacks.onAudioLevel?.(0);
  };

  const blobToBase64 = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = typeof reader.result === "string" ? reader.result : "";
        const comma = result.indexOf(",");
        resolve(comma >= 0 ? result.slice(comma + 1) : result);
      };
      reader.onerror = () => reject(new Error("Could not read recorded audio."));
      reader.readAsDataURL(blob);
    });

  return {
    start: () => {
      aborted = false;
      stopped = false;
      chunks = [];
      void navigator.mediaDevices
        .getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        })
        .then((micStream) => {
          if (aborted || stopped) {
            micStream.getTracks().forEach((t) => t.stop());
            return;
          }
          stream = micStream;
          const preferredTypes = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
          const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t));
          const recorder = mimeType
            ? new MediaRecorder(micStream, { mimeType })
            : new MediaRecorder(micStream);
          mediaRecorder = recorder;

          recorder.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) chunks.push(ev.data);
          };

          recorder.onstop = async () => {
            cleanupStream();
            if (aborted || chunks.length === 0) {
              callbacks.onEnd();
              return;
            }
            const finalMime = recorder.mimeType || "audio/webm";
            const blob = new Blob(chunks, { type: finalMime });
            if (blob.size < 600) {
              callbacks.onError("No voice audio captured. Please speak closer to your mic.");
              callbacks.onEnd();
              return;
            }
            try {
              callbacks.onStatus?.("Transcribing your voice...");
              const base64 = await blobToBase64(blob);
              const res = await fetch("/api/jarvis/transcribe", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  audioBase64: base64,
                  mimeType: finalMime.split(";")[0],
                  lang: callbacks.lang,
                }),
              });
              const data = (await res.json()) as { transcript?: string; error?: string };
              if (!res.ok) {
                throw new Error(data.error || "Transcription failed.");
              }
              const text = data.transcript?.trim() || "";
              if (text) {
                callbacks.onTranscript(text);
              } else {
                callbacks.onError("Did not catch any words. Tap Speak and try again.");
              }
            } catch (err) {
              callbacks.onError(
                err instanceof Error ? err.message : "Could not transcribe audio."
              );
            } finally {
              callbacks.onEnd();
            }
          };

          // Start live volume meter + silence auto-stop
          try {
            const Ctx =
              window.AudioContext ||
              (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
            if (Ctx) {
              const ctx = new Ctx();
              audioCtx = ctx;
              const source = ctx.createMediaStreamSource(micStream);
              const analyser = ctx.createAnalyser();
              analyser.fftSize = 512;
              source.connect(analyser);
              const dataArray = new Uint8Array(analyser.fftSize);
              let heardSpeech = false;
              let lastLoudAt = Date.now();
              const startedAt = Date.now();

              const monitor = () => {
                if (aborted || stopped || recorder.state !== "recording") return;
                analyser.getByteTimeDomainData(dataArray);
                let sum = 0;
                for (let i = 0; i < dataArray.length; i++) {
                  const v = (dataArray[i] - 128) / 128;
                  sum += v * v;
                }
                const rms = Math.sqrt(sum / dataArray.length);
                callbacks.onAudioLevel?.(Math.min(1, rms * 4.5));

                const now = Date.now();
                if (rms > 0.025) {
                  heardSpeech = true;
                  lastLoudAt = now;
                  callbacks.onStatus?.("Hearing you — keep speaking...");
                } else if (heardSpeech && now - lastLoudAt > 1550) {
                  // Automatically finish once user stops talking after speaking
                  stopped = true;
                  recorder.stop();
                  return;
                } else if (!heardSpeech && now - startedAt > 6500) {
                  // Avoid hanging forever if user didn't speak
                  stopped = true;
                  recorder.stop();
                  return;
                }
                vadRaf = window.requestAnimationFrame(monitor);
              };
              vadRaf = window.requestAnimationFrame(monitor);
            }
          } catch {
            // AudioContext optional; manual tap-to-stop and 15s cap still work
          }

          recorder.start(250);
          maxTimer = setTimeout(() => {
            if (recorder.state === "recording") {
              stopped = true;
              recorder.stop();
            }
          }, 15000);
        })
        .catch((err: unknown) => {
          cleanupStream();
          const name = err instanceof Error ? err.name : "";
          if (name === "NotAllowedError" || name === "PermissionDeniedError") {
            callbacks.onError(
              "Microphone permission is blocked. Click the lock/mic icon in your browser bar (or allow mic in the preview) and try again."
            );
          } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
            callbacks.onError("No microphone found on this device.");
          } else {
            callbacks.onError("Could not access microphone audio.");
          }
          callbacks.onEnd();
        });
    },
    stop: () => {
      stopped = true;
      if (maxTimer) {
        clearTimeout(maxTimer);
        maxTimer = null;
      }
      if (mediaRecorder && mediaRecorder.state === "recording") {
        mediaRecorder.stop();
      } else {
        cleanupStream();
        callbacks.onEnd();
      }
    },
    abort: () => {
      aborted = true;
      stopped = true;
      if (mediaRecorder && mediaRecorder.state === "recording") {
        try {
          mediaRecorder.stop();
        } catch {
          // Ignore
        }
      }
      cleanupStream();
    },
  };
}

export function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[•·→➜➔►▪]/g, ", ")
    .replace(/[#>*_~|]+/g, " ")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Splits long text into natural sentence chunks (<= maxLen chars)
 * so Chrome/Edge never cuts off speech after ~15 seconds.
 */
function chunkTextForSpeech(text: string, maxLen = 175): string[] {
  const parts = text
    .split(/(?<=[.!?।;\n])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = "";

  for (const part of parts) {
    if (!current) {
      current = part;
    } else if (current.length + part.length + 1 <= maxLen) {
      current += ` ${part}`;
    } else {
      chunks.push(current);
      current = part;
    }
    // Split exceptionally long single sentence on commas/spaces
    while (current.length > maxLen) {
      const slice = current.slice(0, maxLen);
      const cutAt = Math.max(slice.lastIndexOf(", "), slice.lastIndexOf(" "));
      const splitIdx = cutAt > 40 ? cutAt + 1 : maxLen;
      chunks.push(current.slice(0, splitIdx).trim());
      current = current.slice(splitIdx).trim();
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

// Active playback session state (prevents overlapping audio & stale callbacks)
let activeSessionId = 0;
let sharedAudioEl: HTMLAudioElement | null = null;
let audioUnlocked = false;
let browserTtsStalled = false;
let neuralQuotaCooldownUntil = 0;
let activeObjectUrl: string | null = null;
export const INDIAN_NEURAL_VOICE_URI = "__indian_girl_neural__";
let activeAbort: AbortController | null = null;
let keepAliveInterval: ReturnType<typeof setInterval> | null = null;
let startDelayTimer: ReturnType<typeof setTimeout> | null = null;
let safetyWatchdogTimer: ReturnType<typeof setTimeout> | null = null;
let startProbeTimer: ReturnType<typeof setTimeout> | null = null;

// Minimal valid 44-byte + 1-sample silent WAV to unlock HTMLAudioElement inside user gesture
const SILENT_WAV_DATA_URI =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

function getOrCreateSharedAudio(): HTMLAudioElement {
  if (!sharedAudioEl) {
    sharedAudioEl = new Audio();
  }
  return sharedAudioEl;
}

/**
 * Call synchronously inside user click/tap handlers so async TTS <audio> playback
 * after fetch() is never blocked by browser autoplay restrictions.
 */
export function unlockVoicePlayback(): void {
  if (typeof window === "undefined") return;
  if (!audioUnlocked) {
    try {
      const el = getOrCreateSharedAudio();
      el.src = SILENT_WAV_DATA_URI;
      el.volume = 0.001;
      const p = el.play();
      if (p && typeof p.then === "function") {
        p.then(() => {
          el.pause();
          el.currentTime = 0;
          el.volume = 1;
          audioUnlocked = true;
        }).catch(() => {
          el.volume = 1;
        });
      }
    } catch {
      // Ignore
    }
  }
  if (isSpeechSynthesisSupported()) {
    try {
      window.speechSynthesis.resume();
    } catch {
      // Ignore
    }
  }
}

function clearActiveAudio() {
  if (keepAliveInterval) {
    clearInterval(keepAliveInterval);
    keepAliveInterval = null;
  }
  if (startDelayTimer) {
    clearTimeout(startDelayTimer);
    startDelayTimer = null;
  }
  if (safetyWatchdogTimer) {
    clearTimeout(safetyWatchdogTimer);
    safetyWatchdogTimer = null;
  }
  if (startProbeTimer) {
    clearTimeout(startProbeTimer);
    startProbeTimer = null;
  }
  if (activeAbort) {
    activeAbort.abort();
    activeAbort = null;
  }
  if (sharedAudioEl) {
    try {
      sharedAudioEl.onplay = null;
      sharedAudioEl.onended = null;
      sharedAudioEl.onerror = null;
      sharedAudioEl.pause();
    } catch {
      // Ignore cleanup errors
    }
  }
  if (activeObjectUrl) {
    try {
      URL.revokeObjectURL(activeObjectUrl);
    } catch {
      // Ignore
    }
    activeObjectUrl = null;
  }
}

async function speakViaNeuralServer(
  text: string,
  lang: SupportedLang,
  rate: number,
  sessionId: number,
  onStart?: () => void,
  onEnd?: () => void
): Promise<boolean> {
  if (Date.now() < neuralQuotaCooldownUntil) return false;
  const controller = new AbortController();
  activeAbort = controller;

  try {
    const res = await fetch("/api/jarvis/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: text.slice(0, 750), lang }),
      signal: controller.signal,
    });
    if (sessionId !== activeSessionId) return false;
    if (res.status === 429) {
      neuralQuotaCooldownUntil = Date.now() + 60_000;
      return false;
    }
    if (!res.ok) return false;

    const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
    if (!data.audioBase64 || sessionId !== activeSessionId) return false;

    const binary = atob(data.audioBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: data.mimeType || "audio/wav" });
    const url = URL.createObjectURL(blob);
    activeObjectUrl = url;

    const audio = getOrCreateSharedAudio();
    audio.src = url;
    audio.volume = 1;
    audio.playbackRate = Math.min(1.4, Math.max(0.8, rate));

    audio.onplay = () => {
      if (sessionId === activeSessionId) onStart?.();
    };
    audio.onended = () => {
      if (sessionId === activeSessionId) {
        clearActiveAudio();
        onEnd?.();
      }
    };
    audio.onerror = () => {
      if (sessionId === activeSessionId) {
        clearActiveAudio();
        onEnd?.();
      }
    };

    await audio.play();
    return true;
  } catch {
    return false;
  } finally {
    if (activeAbort === controller) activeAbort = null;
  }
}

/**
 * Dual-engine multilingual Indian female speech synthesizer:
 * - Never selects male browser voices (David, Ravi, Mark, Rishi, Valluvar, etc.).
 * - Uses native Indian female voices (Neerja, Heera, Veena, Pallavi, Swara, etc.) when present.
 * - Automatically uses /api/jarvis/tts (warm Indian girl voice 'Kore') when an Indian female
 *   voice is missing on the device or if browser speechSynthesis stalls, with safe 429 fallback.
 */
export function speakText(
  text: string,
  options: {
    voiceURI?: string;
    lang?: SupportedLang;
    rate?: number;
    pitch?: number;
    preferNeural?: boolean;
    onStart?: () => void;
    onEnd?: () => void;
  }
): void {
  const clean = stripMarkdownForSpeech(text);
  if (!clean) {
    options.onEnd?.();
    return;
  }

  stopSpeaking();
  const sessionId = ++activeSessionId;
  const langCode: SupportedLang = options.lang || "en";
  const rate = Math.min(1.5, Math.max(0.75, options.rate ?? 1.0));

  const run = async () => {
    const canUseBrowser = isSpeechSynthesisSupported();
    const voices = canUseBrowser ? await waitForVoices(650) : [];
    if (sessionId !== activeSessionId) return;

    const wantsExplicitNeural = options.voiceURI === INDIAN_NEURAL_VOICE_URI;
    const selectedVoice = pickPreferredFemaleVoice(
      voices,
      wantsExplicitNeural ? undefined : options.voiceURI,
      langCode
    );
    const hasIndianGirlBrowserVoice = Boolean(
      selectedVoice && isIndianFemaleVoice(selectedVoice)
    );
    const canUseNonMaleBrowserFallback = Boolean(selectedVoice);

    // Prefer our warm Indian girl neural voice when:
    // - explicitly requested or selected in Settings,
    // - no Indian female voice exists on this device (prevents robotic US/UK or male voices),
    // - regional Indian language voice is missing, or browser TTS previously stalled.
    const shouldTryNeuralFirst =
      Date.now() >= neuralQuotaCooldownUntil &&
      (options.preferNeural ||
        wantsExplicitNeural ||
        !canUseBrowser ||
        browserTtsStalled ||
        !selectedVoice ||
        (!hasIndianGirlBrowserVoice && !options.voiceURI));

    if (shouldTryNeuralFirst) {
      const ok = await speakViaNeuralServer(
        clean,
        langCode,
        rate,
        sessionId,
        options.onStart,
        options.onEnd
      );
      if (ok || sessionId !== activeSessionId) return;
      // Neural TTS unavailable or 429 cooldown: fall back ONLY to a non-male female browser voice
      if (!canUseBrowser || !canUseNonMaleBrowserFallback) {
        options.onEnd?.();
        return;
      }
    }

    if (!canUseBrowser || !selectedVoice) {
      options.onEnd?.();
      return;
    }

    const chunks = chunkTextForSpeech(clean, 175);
    if (!chunks.length) {
      options.onEnd?.();
      return;
    }

    let started = false;
    let chunkIndex = 0;

    // Chrome anti-pause watchdog keeps long multi-chunk replies flowing smoothly
    keepAliveInterval = setInterval(() => {
      if (sessionId !== activeSessionId) {
        clearActiveAudio();
        return;
      }
      if (window.speechSynthesis.paused) {
        try {
          window.speechSynthesis.resume();
        } catch {
          // Ignore
        }
      }
    }, 3500);

    const recoverWithNeural = () => {
      if (sessionId !== activeSessionId) return;
      browserTtsStalled = true;
      clearActiveAudio();
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
      void speakViaNeuralServer(
        clean,
        langCode,
        rate,
        sessionId,
        options.onStart,
        options.onEnd
      ).then((ok) => {
        if (!ok && sessionId === activeSessionId) {
          options.onEnd?.();
        }
      });
    };

    const speakNext = () => {
      if (sessionId !== activeSessionId) return;
      if (safetyWatchdogTimer) {
        clearTimeout(safetyWatchdogTimer);
        safetyWatchdogTimer = null;
      }
      if (startProbeTimer) {
        clearTimeout(startProbeTimer);
        startProbeTimer = null;
      }
      if (chunkIndex >= chunks.length) {
        clearActiveAudio();
        options.onEnd?.();
        return;
      }

      const chunk = chunks[chunkIndex++];
      const utterance = new SpeechSynthesisUtterance(chunk);
      utterance.lang = getBcp47ForLang(langCode);
      utterance.rate = rate;

      if (selectedVoice) {
        utterance.voice = selectedVoice;
        const isExplicitFemale = isLikelyFemaleVoice(selectedVoice);
        utterance.pitch = options.pitch ?? (isExplicitFemale ? 1.04 : 1.14);
      } else {
        utterance.pitch = options.pitch ?? 1.1;
      }

      // If first chunk does NOT actually start speaking within 950ms, Chrome TTS is stalled — switch to neural WAV!
      if (!started && chunkIndex === 1) {
        startProbeTimer = setTimeout(() => {
          if (sessionId === activeSessionId && !started) {
            recoverWithNeural();
          }
        }, 950);
      }

      // Safety watchdog in case browser drops speechSynthesis silently without onend/onerror
      const maxChunkMs = Math.max(7000, Math.round(chunk.length * 140));
      safetyWatchdogTimer = setTimeout(() => {
        if (sessionId === activeSessionId) {
          speakNext();
        }
      }, maxChunkMs);

      utterance.onstart = () => {
        if (sessionId !== activeSessionId) return;
        if (startProbeTimer) {
          clearTimeout(startProbeTimer);
          startProbeTimer = null;
        }
        if (!started) {
          started = true;
          options.onStart?.();
        }
      };

      utterance.onend = () => {
        if (sessionId !== activeSessionId) return;
        speakNext();
      };

      utterance.onerror = (ev) => {
        if (sessionId !== activeSessionId) return;
        const errCode = (ev as SpeechSynthesisErrorEvent).error || "";
        if (errCode === "canceled" || errCode === "interrupted") {
          clearActiveAudio();
          options.onEnd?.();
          return;
        }
        if (!started) {
          recoverWithNeural();
          return;
        }
        speakNext();
      };

      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        if (!started) {
          recoverWithNeural();
        } else {
          clearActiveAudio();
          options.onEnd?.();
        }
      }
    };

    // Short delay after cancel() avoids Chrome's silent-drop bug when switching languages quickly
    startDelayTimer = setTimeout(() => {
      if (sessionId === activeSessionId) speakNext();
    }, 60);
  };

  void run();
}

export function stopSpeaking(): void {
  activeSessionId++;
  clearActiveAudio();
  if (!isSpeechSynthesisSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore
  }
}

export function isCurrentlySpeaking(): boolean {
  if (sharedAudioEl && !sharedAudioEl.paused && sharedAudioEl.src !== SILENT_WAV_DATA_URI) {
    return true;
  }
  if (isSpeechSynthesisSupported() && window.speechSynthesis.speaking) return true;
  return false;
}
