// Hardened multilingual voice engine supporting English, Tamil, Malayalam, Kannada, and Hindi.
// Combines browser Web Speech API with automatic sentence chunking, session guards,
// Chrome anti-pause watchdog, duplicate-free continuous recognition with smart silence detection,
// and server-side neural female TTS (/api/jarvis/tts) + audio transcription (/api/jarvis/transcribe) fallbacks.
import { SUPPORTED_LANGUAGES } from "../types/jarvis";
import type { SupportedLang, VoiceEngineMode } from "../types/jarvis";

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
  "microsoft pallavi natural",
  "ta-in-pallavineural",
  "nila",
  "tamizh",
  "tamil",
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
  "nila",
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

export interface LocalVoicePackageSummary {
  totalVoices: number;
  offlineLocalVoices: number;
  tamilVoices: SpeechSynthesisVoice[];
  tamilFemaleVoices: SpeechSynthesisVoice[];
  indianFemaleVoices: SpeechSynthesisVoice[];
  hasNativeTamil: boolean;
}

export function inspectInstalledVoices(
  voices: SpeechSynthesisVoice[]
): LocalVoicePackageSummary {
  const tamilVoices = voices.filter((v) =>
    v.lang.toLowerCase().startsWith("ta")
  );
  const tamilFemaleVoices = tamilVoices.filter((v) => !isLikelyMaleVoice(v));
  const indianFemaleVoices = voices.filter((v) => isIndianFemaleVoice(v));
  const offlineLocalVoices = voices.filter((v) => v.localService).length;
  return {
    totalVoices: voices.length,
    offlineLocalVoices,
    tamilVoices,
    tamilFemaleVoices,
    indianFemaleVoices,
    hasNativeTamil: tamilVoices.length > 0,
  };
}

export function buildTamilVoiceSample(
  userName?: string,
  assistantName?: string
): string {
  const user = userName?.trim() || "Sudharsan";
  const bot = assistantName?.trim() || "ஜார்விஸ்";
  return `வணக்கம் ${user}! நான் உங்கள் நண்பி ${bot}. தமிழ் குரல் தொகுப்பு மற்றும் உள்ளூர் பேச்சு இயந்திரம் இப்போது தயார் நிலையில் உள்ளது.`;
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

export interface WakeMatchResult {
  matched: boolean;
  kind: "wake_only" | "wake_with_query";
  query: string;
}

const LATIN_WAKE_NAMES = [
  "jarvis",
  "jarviz",
  "jarvish",
  "jervis",
  "jarves",
  "charvis",
  "garvis",
  "javis",
];

// Phonetic & native-script transliterations Chrome/Edge SpeechRecognition produces in ta-IN, ml-IN, kn-IN, hi-IN
const MULTILINGUAL_WAKE_PHRASES = [
  // Tamil
  "ஹே ஜார்விஸ்",
  "ஹாய் ஜார்விஸ்",
  "ஹலோ ஜார்விஸ்",
  "ஏய் ஜார்விஸ்",
  "ஹெ ஜார்விஸ்",
  "வணக்கம் ஜார்விஸ்",
  "ஹே ஜர்விஸ்",
  "ஹாய் ஜர்விஸ்",
  "ஹே சார்விஸ்",
  "ஜார்விஸ்",
  // Hindi
  "हे जार्विस",
  "हाय जार्विस",
  "हाई जार्विस",
  "हेलो जार्विस",
  "ओके जार्विस",
  "ए जार्विस",
  "हे जार्विश",
  "हे जर्विस",
  "नमस्ते जार्विस",
  "अरे जार्विस",
  "जार्विस",
  // Malayalam
  "ഹേ ജാർവിസ്",
  "ഹായ് ജാർവിസ്",
  "ഹലോ ജാർവിസ്",
  "ഏയ് ജാർവിസ്",
  "ഹെ ജാർവിസ്",
  "നമസ്കാരം ജാർവിസ്",
  "ജാർവിസ്",
  // Kannada
  "ಹೇ ಜಾರ್ವಿಸ್",
  "ಹಾಯ್ ಜಾರ್ವಿಸ್",
  "ಹಲೋ ಜಾರ್ವಿಸ್",
  "ಏ ಜಾರ್ವಿಸ್",
  "ಹೆ ಜಾರ್ವಿಸ್",
  "ನಮಸ್ಕಾರ ಜಾರ್ವಿಸ್",
  "ಜಾರ್ವಿಸ್",
];

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function cleanQueryRemainder(raw: string): string {
  return raw
    .replace(/^[\s,.:;!?।॥\-–—]+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Matches "Hey Jarvis" (plus phonetic variants & native-script recognitions in English,
 * Tamil, Malayalam, Kannada, and Hindi) and returns whether a follow-up question was
 * spoken in the same breath.
 */
export function matchWakeWord(
  transcript: string,
  assistantName = "Jarvis"
): WakeMatchResult {
  const raw = transcript.replace(/\s+/g, " ").trim();
  if (!raw) return { matched: false, kind: "wake_only", query: "" };

  const cleanCustom = assistantName
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, "");
  const nameAlternation = Array.from(
    new Set([
      ...LATIN_WAKE_NAMES,
      ...(cleanCustom && cleanCustom.length >= 3 ? [escapeRegex(cleanCustom)] : []),
    ])
  ).join("|");

  // 1. Latin / English-accented wake phrase across all 5 languages
  const latinRe = new RegExp(
    `(?:^|[\\s,.:;!?।॥])(?:(?:hey|hi|hello|hai|hay|he|ok|okay|yo|eh|a)\\s+)?(?:${nameAlternation})(?=$|[\\s,.:;!?।॥])`,
    "i"
  );
  const latinMatch = latinRe.exec(raw);
  if (latinMatch) {
    const endIdx = latinMatch.index + latinMatch[0].length;
    const after = cleanQueryRemainder(raw.slice(endIdx));
    if (after) {
      return { matched: true, kind: "wake_with_query", query: after };
    }
    return { matched: true, kind: "wake_only", query: "" };
  }

  // 2. Native Tamil, Hindi, Malayalam, Kannada wake recognitions
  for (const phrase of MULTILINGUAL_WAKE_PHRASES) {
    const idx = raw.indexOf(phrase);
    if (idx !== -1) {
      const after = cleanQueryRemainder(raw.slice(idx + phrase.length));
      if (after) {
        return { matched: true, kind: "wake_with_query", query: after };
      }
      return { matched: true, kind: "wake_only", query: "" };
    }
  }

  return { matched: false, kind: "wake_only", query: "" };
}

const STOP_LISTENING_PHRASES = [
  "stop listening",
  "turn off listening",
  "turn off mic",
  "turn off microphone",
  "mute microphone",
  "mic off",
  "pause listening",
  "கேட்பதை நிறுத்து",
  "மைக் ஆஃப்",
  "மைக் ஆப்",
  "ஸ்டாப் லிசனிங்",
  "सुनना बंद करो",
  "माइक बंद करो",
  "माइक ऑफ",
  "स्टॉप लिसनिंग",
  "കേൾക്കുന്നത് നിർത്തുക",
  "മൈക്ക് ഓഫ്",
  "സ്റ്റോപ്പ് ലിസണിംഗ്",
  "ಕೇಳುವುದನ್ನು ನಿಲ್ಲಿಸಿ",
  "ಮೈಕ್ ಆಫ್",
  "ಸ್ಟಾಪ್ ಲಿಸನಿಂಗ್",
];

export function isStopListeningCommand(transcript: string): boolean {
  const normalized = transcript
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!normalized) return false;
  return STOP_LISTENING_PHRASES.some(
    (phrase) => normalized === phrase || normalized.includes(phrase)
  );
}

/**
 * Guards against speaker-to-mic bleed by checking if a recognized transcript
 * echoes words Jarvis just spoke aloud.
 */
export function isLikelySelfEcho(
  transcript: string,
  recentSpokenPhrases: string[]
): boolean {
  const normInput = transcript
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!normInput || normInput.length < 3) return false;

  for (const phrase of recentSpokenPhrases) {
    const normSpoken = phrase
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!normSpoken) continue;
    if (normSpoken === normInput) return true;
    if (normInput.length >= 6 && normSpoken.includes(normInput)) return true;
  }
  return false;
}

/**
 * Lightweight browser-only SpeechRecognition wake-word standby recognizer.
 * NEVER records MediaRecorder audio or sends standby audio to Gemini.
 */
export function createWakeWordRecognizer(callbacks: {
  lang?: SupportedLang;
  assistantName?: string;
  shouldIgnoreTranscript?: (text: string) => boolean;
  onStopCommand: () => void;
  onWake: (kind: "wake_only" | "wake_with_query", query: string) => void;
  onBlocked: (reason: "mic") => void;
  onEnd: (reason: "stopped" | "aborted" | "ended" | "error", errorCode?: string) => void;
}): VoiceRecognizerHandle | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) return null;

  const recognition = new Ctor();
  recognition.lang = callbacks.lang ? getBcp47ForLang(callbacks.lang) : "en-IN";
  recognition.interimResults = true;
  recognition.continuous = true;
  recognition.maxAlternatives = 2;

  let closed = false;
  let intentionalStop = false;
  let endReason: "stopped" | "aborted" | "ended" | "error" = "ended";
  let lastErrorCode: string | undefined;
  let wakeTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingWakeQuery = "";
  let firedWake = false;

  const clearWakeTimer = () => {
    if (wakeTimer) {
      clearTimeout(wakeTimer);
      wakeTimer = null;
    }
  };

  recognition.onresult = (event) => {
    if (closed || intentionalStop || firedWake) return;

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      let matchedChunk = "";
      let wakeMatch: WakeMatchResult = { matched: false, kind: "wake_only", query: "" };
      let stopMatched = false;

      // Inspect alternatives returned by browser recognizer
      const altLen = (result as unknown as { length?: number }).length ?? 1;
      for (let a = 0; a < altLen; a++) {
        const altTranscript = (
          (result as unknown as Record<number, { transcript?: string }>)[a]?.transcript || ""
        ).trim();
        if (!altTranscript) continue;
        if (callbacks.shouldIgnoreTranscript?.(altTranscript)) continue;

        if (isStopListeningCommand(altTranscript)) {
          stopMatched = true;
          break;
        }
        const m = matchWakeWord(altTranscript, callbacks.assistantName);
        if (m.matched) {
          wakeMatch = m;
          matchedChunk = altTranscript;
          if (m.kind === "wake_with_query") break;
        }
      }

      if (stopMatched) {
        firedWake = true;
        clearWakeTimer();
        intentionalStop = true;
        endReason = "stopped";
        try {
          recognition.abort();
        } catch {
          // Ignore
        }
        callbacks.onStopCommand();
        return;
      }

      if (wakeMatch.matched && matchedChunk) {
        if (wakeMatch.kind === "wake_with_query" && result.isFinal) {
          firedWake = true;
          clearWakeTimer();
          intentionalStop = true;
          endReason = "stopped";
          try {
            recognition.abort();
          } catch {
            // Ignore
          }
          callbacks.onWake("wake_with_query", wakeMatch.query);
          return;
        }

        // Wait briefly in case the user is speaking a question right after "Hey Jarvis"
        pendingWakeQuery = wakeMatch.kind === "wake_with_query" ? wakeMatch.query : "";
        if (!wakeTimer || result.isFinal) {
          clearWakeTimer();
          wakeTimer = setTimeout(() => {
            if (closed || intentionalStop || firedWake) return;
            firedWake = true;
            intentionalStop = true;
            endReason = "stopped";
            try {
              recognition.abort();
            } catch {
              // Ignore
            }
            if (pendingWakeQuery) {
              callbacks.onWake("wake_with_query", pendingWakeQuery);
            } else {
              callbacks.onWake("wake_only", "");
            }
          }, result.isFinal ? 60 : 380);
        }
      }
    }
  };

  recognition.onerror = (event) => {
    const code = event.error || "unknown";
    lastErrorCode = code;
    if (code === "aborted") {
      endReason = "aborted";
      return;
    }
    if (code === "no-speech") {
      // Quiet standby is normal; onend handles seamless restart
      return;
    }
    if (code === "not-allowed" || code === "service-not-allowed") {
      intentionalStop = true;
      endReason = "error";
      clearWakeTimer();
      callbacks.onBlocked("mic");
      return;
    }
    endReason = "error";
  };

  recognition.onend = () => {
    if (closed) return;
    closed = true;
    clearWakeTimer();
    callbacks.onEnd(intentionalStop ? endReason : endReason === "error" ? "error" : "ended", lastErrorCode);
  };

  return {
    start: () => {
      closed = false;
      intentionalStop = false;
      firedWake = false;
      pendingWakeQuery = "";
      endReason = "ended";
      lastErrorCode = undefined;
      recognition.start();
    },
    stop: () => {
      intentionalStop = true;
      endReason = "stopped";
      clearWakeTimer();
      if (!closed) {
        try {
          recognition.stop();
        } catch {
          closed = true;
          callbacks.onEnd("stopped");
        }
      }
    },
    abort: () => {
      intentionalStop = true;
      endReason = "aborted";
      clearWakeTimer();
      if (!closed) {
        try {
          recognition.abort();
        } catch {
          // Ignore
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

export function normalizeSpeechUnitsForLang(
  text: string,
  lang: SupportedLang
): string {
  if (lang === "ta") {
    return text
      .replace(/₹\s*([0-9,]+(?:\.\d+)?)/g, "$1 ரூபாய்")
      .replace(/\b(\d+(?:\.\d+)?)\s*km\b/gi, "$1 கிலோமீட்டர்")
      .replace(/\b(\d+(?:\.\d+)?)\s*(?:mins?|minutes?)\b/gi, "$1 நிமிடங்கள்")
      .replace(/\b(\d+(?:\.\d+)?)\s*(?:hrs?|hours?)\b/gi, "$1 மணி நேரம்")
      .replace(/\s+-\s+/g, ", ");
  }
  return text
    .replace(/₹\s*([0-9,]+(?:\.\d+)?)/g, "$1 rupees")
    .replace(/\b(\d+(?:\.\d+)?)\s*km\b/gi, "$1 kilometers");
}

export function stripMarkdownForSpeech(text: string, lang: SupportedLang = "en"): string {
  const cleaned = text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[•·→➜➔►▪]/g, ", ")
    .replace(/[#>*_~|]+/g, " ")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return normalizeSpeechUnitsForLang(cleaned, lang);
}

const SENTENCE_END_GLOBAL_RE = /(?:(?<!\d)\.(?!\d)|[!?])(?=\s|$)|[।॥]+|\n+/g;

/**
 * Extracts completed sentences from an incoming text stream buffer without splitting
 * decimal numbers (e.g. 3.5) or domain names (e.g. example.com).
 * Supports English, Tamil, Malayalam, Kannada, and Hindi (।, ॥).
 */
export function extractCompletedSentencesFromStream(
  rawBuffer: string,
  isFinal: boolean
): { sentences: string[]; remainder: string } {
  const sentences: string[] = [];
  let searchFrom = 0;

  // Strip code blocks if complete; wait for closing fence if mid-code-block
  const openFenceCount = (rawBuffer.match(/```/g) || []).length;
  if (!isFinal && openFenceCount % 2 === 1) {
    return { sentences: [], remainder: rawBuffer };
  }

  for (let i = 0; i < rawBuffer.length; i++) {
    const ch = rawBuffer[i];
    const next = rawBuffer[i + 1] ?? "";
    const prev = i > 0 ? rawBuffer[i - 1] : "";

    let isEnd = false;

    if (ch === "\n") {
      isEnd = true;
    } else if (ch === "॥") {
      isEnd = true;
    } else if (ch === "।") {
      // If followed by another '।', wait for the second one or end-of-stream
      if (next !== "।" || isFinal) {
        isEnd = true;
      }
    } else if (ch === "!" || ch === "?") {
      if (next === "!" || next === "?") {
        isEnd = false;
      } else if (/\s/.test(next) || (isFinal && i === rawBuffer.length - 1)) {
        isEnd = true;
      }
    } else if (ch === ".") {
      const isDecimal = /\d/.test(prev) && (/\d/.test(next) || (!isFinal && next === ""));
      const isEllipsis = prev === "." || next === ".";
      if (!isDecimal && !isEllipsis) {
        if (/\s/.test(next) || (isFinal && i === rawBuffer.length - 1)) {
          isEnd = true;
        }
      }
    }

    if (isEnd) {
      const slice = rawBuffer.slice(searchFrom, i + 1).trim();
      if (slice) sentences.push(slice);
      searchFrom = i + 1;
    }
  }

  let remainder = rawBuffer.slice(searchFrom);

  // Early first-clause flush during streaming so voice starts quicker on long opening sentences
  if (!isFinal && sentences.length === 0 && remainder.length >= 48 && remainder.length <= 175) {
    const clauseMatch = remainder.match(/^(.{45,140}?[,;:\u2014])\s+/);
    if (clauseMatch) {
      const clause = clauseMatch[1].trim();
      if (clause) {
        sentences.push(clause);
        remainder = remainder.slice(clauseMatch[0].length);
      }
    }
  }

  // If streaming a very long run-on clause (> 175 chars) without punctuation, split cleanly on space/comma
  if (!isFinal && remainder.length > 175) {
    const windowSlice = remainder.slice(0, 175);
    const cutAt = Math.max(windowSlice.lastIndexOf(", "), windowSlice.lastIndexOf(" "));
    if (cutAt > 50) {
      const chunk = remainder.slice(0, cutAt + 1).trim();
      if (chunk) sentences.push(chunk);
      remainder = remainder.slice(cutAt + 1);
    }
  }

  if (isFinal) {
    const tail = remainder.trim();
    if (tail) sentences.push(tail);
    remainder = "";
  }

  return { sentences, remainder };
}

/**
 * Splits long text into natural sentence chunks (<= maxLen chars) across all 5 languages,
 * including Hindi (।, ॥) and safe decimal preservation.
 */
function chunkTextForSpeech(text: string, maxLen = 175): string[] {
  const { sentences: parts } = extractCompletedSentencesFromStream(text, true);
  if (parts.length === 0 && text.trim()) {
    parts.push(text.trim());
  }

  // Also fallback split if any extracted sentence still has multiple internal terminators
  const refinedParts = parts.flatMap((part) =>
    part
      .split(SENTENCE_END_GLOBAL_RE)
      .map((s) => s.trim())
      .filter(Boolean)
  );

  const chunks: string[] = [];
  let current = "";

  for (const part of refinedParts) {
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
const activeAbortControllers = new Set<AbortController>();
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

export function isAudioUnlocked(): boolean {
  return audioUnlocked;
}

/**
 * Probes whether browser autoplay permits unprompted audio playback right now.
 */
export async function probeAutoplayAllowed(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (audioUnlocked) return true;
  try {
    const el = getOrCreateSharedAudio();
    el.src = SILENT_WAV_DATA_URI;
    el.volume = 0.001;
    await el.play();
    el.pause();
    el.currentTime = 0;
    el.volume = 1;
    audioUnlocked = true;
    return true;
  } catch {
    if (sharedAudioEl) sharedAudioEl.volume = 1;
    return false;
  }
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
  if (activeAbortControllers.size > 0) {
    for (const ctrl of activeAbortControllers) {
      try {
        ctrl.abort();
      } catch {
        // Ignore
      }
    }
    activeAbortControllers.clear();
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

async function fetchNeuralAudioBlobUrl(
  text: string,
  lang: SupportedLang,
  sessionId: number
): Promise<string | null> {
  if (Date.now() < neuralQuotaCooldownUntil || sessionId !== activeSessionId) return null;
  const controller = new AbortController();
  activeAbortControllers.add(controller);
  const timeoutId = setTimeout(() => {
    try {
      controller.abort();
    } catch {
      // Ignore
    }
  }, 8500);

  try {
    const res = await fetch("/api/jarvis/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: text.slice(0, 750), lang }),
      signal: controller.signal,
    });
    if (sessionId !== activeSessionId) return null;
    if (res.status === 429) {
      neuralQuotaCooldownUntil = Date.now() + 60_000;
      return null;
    }
    if (!res.ok) return null;

    const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
    if (!data.audioBase64 || sessionId !== activeSessionId) return null;

    const binary = atob(data.audioBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: data.mimeType || "audio/wav" });
    return URL.createObjectURL(blob);
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
    activeAbortControllers.delete(controller);
  }
}

async function playBlobUrlSequential(
  url: string,
  rate: number,
  sessionId: number,
  onStart?: () => void,
  onAutoplayBlocked?: () => void
): Promise<boolean> {
  if (sessionId !== activeSessionId) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore
    }
    return false;
  }

  activeObjectUrl = url;
  const audio = getOrCreateSharedAudio();
  audio.src = url;
  audio.volume = 1;
  audio.playbackRate = Math.min(1.4, Math.max(0.8, rate));

  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      audio.onplay = null;
      audio.onended = null;
      audio.onerror = null;
      if (activeObjectUrl === url) {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // Ignore
        }
        activeObjectUrl = null;
      }
      resolve(ok);
    };

    audio.onplay = () => {
      if (sessionId === activeSessionId) onStart?.();
    };
    audio.onended = () => finish(true);
    audio.onerror = () => finish(false);

    audio.play().catch((err: unknown) => {
      if (err instanceof DOMException && err.name === "NotAllowedError") {
        onAutoplayBlocked?.();
      }
      finish(false);
    });
  });
}

async function speakViaNeuralServer(
  text: string,
  lang: SupportedLang,
  rate: number,
  sessionId: number,
  onStart?: () => void,
  onEnd?: () => void,
  onAutoplayBlocked?: () => void
): Promise<boolean> {
  const url = await fetchNeuralAudioBlobUrl(text, lang, sessionId);
  if (!url || sessionId !== activeSessionId) return false;
  const played = await playBlobUrlSequential(url, rate, sessionId, onStart, onAutoplayBlocked);
  if (sessionId === activeSessionId) {
    clearActiveAudio();
    onEnd?.();
  }
  return played;
}

function speakBrowserChunkSequential(
  chunk: string,
  langCode: SupportedLang,
  selectedVoice: SpeechSynthesisVoice | null,
  rate: number,
  pitch: number | undefined,
  sessionId: number,
  isFirstChunk: boolean,
  onStarted: () => void
): Promise<"ok" | "stalled" | "cancelled"> {
  if (sessionId !== activeSessionId || !isSpeechSynthesisSupported()) {
    return Promise.resolve("cancelled");
  }

  return new Promise((resolve) => {
    let settled = false;
    let chunkStarted = false;

    const cleanupTimers = () => {
      if (safetyWatchdogTimer) {
        clearTimeout(safetyWatchdogTimer);
        safetyWatchdogTimer = null;
      }
      if (startProbeTimer) {
        clearTimeout(startProbeTimer);
        startProbeTimer = null;
      }
    };

    const finish = (status: "ok" | "stalled" | "cancelled") => {
      if (settled) return;
      settled = true;
      cleanupTimers();
      resolve(status);
    };

    const utterance = new SpeechSynthesisUtterance(chunk);
    utterance.lang = getBcp47ForLang(langCode);
    utterance.rate = rate;
    if (selectedVoice) {
      utterance.voice = selectedVoice;
      const isExplicitFemale = isLikelyFemaleVoice(selectedVoice);
      utterance.pitch = pitch ?? (isExplicitFemale ? 1.04 : 1.14);
    } else {
      utterance.pitch = pitch ?? 1.1;
    }

    if (isFirstChunk) {
      startProbeTimer = setTimeout(() => {
        if (sessionId === activeSessionId && !chunkStarted) {
          try {
            window.speechSynthesis.cancel();
          } catch {
            // Ignore
          }
          finish("stalled");
        }
      }, 950);
    }

    const maxChunkMs = Math.max(7000, Math.round(chunk.length * 140));
    safetyWatchdogTimer = setTimeout(() => {
      finish(sessionId === activeSessionId ? "ok" : "cancelled");
    }, maxChunkMs);

    utterance.onstart = () => {
      if (sessionId !== activeSessionId) {
        finish("cancelled");
        return;
      }
      chunkStarted = true;
      if (startProbeTimer) {
        clearTimeout(startProbeTimer);
        startProbeTimer = null;
      }
      onStarted();
    };

    utterance.onend = () => {
      finish(sessionId === activeSessionId ? "ok" : "cancelled");
    };

    utterance.onerror = (ev) => {
      if (sessionId !== activeSessionId) {
        finish("cancelled");
        return;
      }
      const errCode = (ev as SpeechSynthesisErrorEvent).error || "";
      if (errCode === "canceled" || errCode === "interrupted") {
        finish("cancelled");
        return;
      }
      if (!chunkStarted && isFirstChunk) {
        finish("stalled");
        return;
      }
      finish("ok");
    };

    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      finish(isFirstChunk && !chunkStarted ? "stalled" : "ok");
    }
  });
}

export interface StreamingSpeakerHandle {
  pushDelta: (deltaText: string) => void;
  finish: () => void;
  cancel: () => void;
}

/**
 * Speaks streaming AI text sentence-by-sentence in strict order with zero overlap.
 * Starts speaking as soon as the first complete sentence arrives across all 5 languages.
 */
export function createStreamingSpeaker(options: {
  voiceURI?: string;
  lang?: SupportedLang;
  engine?: VoiceEngineMode;
  rate?: number;
  pitch?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onAutoplayBlocked?: () => void;
}): StreamingSpeakerHandle {
  stopSpeaking();
  const sessionId = ++activeSessionId;
  const langCode: SupportedLang = options.lang || "en";
  const engine: VoiceEngineMode = options.engine || "auto";
  const rate = Math.min(1.5, Math.max(0.75, options.rate ?? 1.0));

  let rawBuffer = "";
  let streamFinished = false;
  let cancelled = false;
  let hasStartedSpeaking = false;
  let pumping = false;

  interface QueuedSentence {
    text: string;
    prefetchPromise?: Promise<string | null>;
  }
  const queue: QueuedSentence[] = [];

  const canUseBrowser = isSpeechSynthesisSupported();
  let resolvedReady = false;
  let selectedVoice: SpeechSynthesisVoice | null = null;
  let useNeural = false;

  const initPromise = (async () => {
    const voices = canUseBrowser ? await waitForVoices(200) : [];
    if (sessionId !== activeSessionId || cancelled) {
      resolvedReady = true;
      return;
    }

    const wantsExplicitNeural =
      options.voiceURI === INDIAN_NEURAL_VOICE_URI || engine === "neural";
    const strictlyLocal = engine === "local";

    selectedVoice = pickPreferredFemaleVoice(
      voices,
      wantsExplicitNeural ? undefined : options.voiceURI,
      langCode
    );

    if (strictlyLocal && !selectedVoice && voices.length > 0) {
      const langPrefix = langCode.toLowerCase();
      selectedVoice =
        voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix) && v.localService) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix)) ||
        voices.find((v) => v.localService && !isLikelyMaleVoice(v)) ||
        voices.find((v) => !isLikelyMaleVoice(v)) ||
        voices[0] ||
        null;
    }

    const hasIndianGirlBrowserVoice = Boolean(
      selectedVoice && isIndianFemaleVoice(selectedVoice)
    );
    useNeural =
      !strictlyLocal &&
      Date.now() >= neuralQuotaCooldownUntil &&
      (wantsExplicitNeural ||
        !canUseBrowser ||
        browserTtsStalled ||
        !selectedVoice ||
        (!hasIndianGirlBrowserVoice && !options.voiceURI));

    resolvedReady = true;
  })();

  const prefetchNextIfNeural = () => {
    if (!useNeural || queue.length === 0) return;
    const head = queue[0];
    if (!head.prefetchPromise && Date.now() >= neuralQuotaCooldownUntil) {
      head.prefetchPromise = fetchNeuralAudioBlobUrl(head.text, langCode, sessionId);
    }
  };

  const pump = async () => {
    if (pumping || cancelled || sessionId !== activeSessionId) return;
    pumping = true;
    try {
      if (!resolvedReady) {
        await initPromise;
      }
      if (cancelled || sessionId !== activeSessionId) return;

      if (!useNeural && canUseBrowser && selectedVoice && !keepAliveInterval) {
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
      }

      while (queue.length > 0 && !cancelled && sessionId === activeSessionId) {
        const item = queue.shift()!;
        prefetchNextIfNeural();

        const triggerStart = () => {
          if (!hasStartedSpeaking && sessionId === activeSessionId && !cancelled) {
            hasStartedSpeaking = true;
            options.onStart?.();
          }
        };

        if (useNeural) {
          const url = item.prefetchPromise
            ? await item.prefetchPromise
            : await fetchNeuralAudioBlobUrl(item.text, langCode, sessionId);
          if (cancelled || sessionId !== activeSessionId) {
            if (url) {
              try {
                URL.revokeObjectURL(url);
              } catch {
                // Ignore
              }
            }
            break;
          }
          if (url) {
            const ok = await playBlobUrlSequential(
              url,
              rate,
              sessionId,
              triggerStart,
              options.onAutoplayBlocked
            );
            if (ok) continue;
          }
          // Fall back to browser voice if neural unavailable (even without a pinned voice object)
          if (!canUseBrowser) continue;
          useNeural = false;
        }

        if (canUseBrowser) {
          const subChunks = chunkTextForSpeech(item.text, 175);
          for (let j = 0; j < subChunks.length; j++) {
            if (cancelled || sessionId !== activeSessionId) break;
            const status = await speakBrowserChunkSequential(
              subChunks[j],
              langCode,
              selectedVoice,
              rate,
              options.pitch,
              sessionId,
              !hasStartedSpeaking && j === 0,
              triggerStart
            );
            if (status === "cancelled") break;
            if (status === "stalled") {
              browserTtsStalled = true;
              const url = await fetchNeuralAudioBlobUrl(subChunks[j], langCode, sessionId);
              if (url && sessionId === activeSessionId && !cancelled) {
                useNeural = true;
                await playBlobUrlSequential(
                  url,
                  rate,
                  sessionId,
                  triggerStart,
                  options.onAutoplayBlocked
                );
              }
            }
          }
        }
      }
    } finally {
      pumping = false;
      if (!cancelled && sessionId === activeSessionId) {
        if (queue.length > 0) {
          void pump();
        } else if (streamFinished) {
          clearActiveAudio();
          options.onEnd?.();
        }
      }
    }
  };

  const enqueueSentences = (rawSentences: string[]) => {
    for (const s of rawSentences) {
      const clean = stripMarkdownForSpeech(s, langCode);
      if (clean) {
        queue.push({ text: clean });
      }
    }
    if (queue.length > 0) {
      prefetchNextIfNeural();
      void pump();
    }
  };

  return {
    pushDelta: (deltaText: string) => {
      if (cancelled || sessionId !== activeSessionId || !deltaText) return;
      rawBuffer += deltaText;
      const { sentences, remainder } = extractCompletedSentencesFromStream(rawBuffer, false);
      rawBuffer = remainder;
      if (sentences.length > 0) {
        enqueueSentences(sentences);
      }
    },
    finish: () => {
      if (cancelled || sessionId !== activeSessionId) return;
      streamFinished = true;
      const { sentences } = extractCompletedSentencesFromStream(rawBuffer, true);
      rawBuffer = "";
      if (sentences.length > 0) {
        enqueueSentences(sentences);
      } else if (!pumping && queue.length === 0) {
        clearActiveAudio();
        options.onEnd?.();
      }
    },
    cancel: () => {
      cancelled = true;
      queue.length = 0;
      rawBuffer = "";
      if (sessionId === activeSessionId) {
        stopSpeaking();
      }
    },
  };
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
    engine?: VoiceEngineMode;
    rate?: number;
    pitch?: number;
    preferNeural?: boolean;
    onStart?: () => void;
    onEnd?: () => void;
    onAutoplayBlocked?: () => void;
  }
): void {
  const langCode: SupportedLang = options.lang || "en";
  const clean = stripMarkdownForSpeech(text, langCode);
  if (!clean) {
    options.onEnd?.();
    return;
  }

  stopSpeaking();
  const sessionId = ++activeSessionId;
  const engine: VoiceEngineMode = options.engine || "auto";
  const rate = Math.min(1.5, Math.max(0.75, options.rate ?? 1.0));

  const run = async () => {
    const canUseBrowser = isSpeechSynthesisSupported();
    const voices = canUseBrowser ? await waitForVoices(300) : [];
    if (sessionId !== activeSessionId) return;

    const wantsExplicitNeural =
      options.voiceURI === INDIAN_NEURAL_VOICE_URI || engine === "neural";
    const strictlyLocal = engine === "local";

    let selectedVoice = pickPreferredFemaleVoice(
      voices,
      wantsExplicitNeural ? undefined : options.voiceURI,
      langCode
    );

    if (strictlyLocal && !selectedVoice && voices.length > 0) {
      const langPrefix = langCode.toLowerCase();
      selectedVoice =
        voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix) && v.localService) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix)) ||
        voices.find((v) => v.localService && !isLikelyMaleVoice(v)) ||
        voices.find((v) => !isLikelyMaleVoice(v)) ||
        voices[0] ||
        null;
    }

    const hasIndianGirlBrowserVoice = Boolean(
      selectedVoice && isIndianFemaleVoice(selectedVoice)
    );

    const shouldTryNeuralFirst =
      !strictlyLocal &&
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
        options.onEnd,
        options.onAutoplayBlocked
      );
      if (ok || sessionId !== activeSessionId) return;
      if (!canUseBrowser) {
        options.onEnd?.();
        return;
      }
    }

    if (!canUseBrowser) {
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
        options.onEnd,
        options.onAutoplayBlocked
      ).then((ok) => {
        if (!ok && sessionId === activeSessionId) {
          options.onEnd?.();
        }
      });
    };

    const speakNext = async () => {
      if (sessionId !== activeSessionId) return;
      if (chunkIndex >= chunks.length) {
        clearActiveAudio();
        options.onEnd?.();
        return;
      }

      const chunk = chunks[chunkIndex++];
      const status = await speakBrowserChunkSequential(
        chunk,
        langCode,
        selectedVoice,
        rate,
        options.pitch,
        sessionId,
        !started && chunkIndex === 1,
        () => {
          if (!started && sessionId === activeSessionId) {
            started = true;
            options.onStart?.();
          }
        }
      );

      if (sessionId !== activeSessionId || status === "cancelled") {
        clearActiveAudio();
        options.onEnd?.();
        return;
      }
      if (status === "stalled") {
        recoverWithNeural();
        return;
      }
      void speakNext();
    };

    startDelayTimer = setTimeout(() => {
      if (sessionId === activeSessionId) void speakNext();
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
