// Multilingual Web Speech API engine supporting English, Tamil, Malayalam, Kannada, and Hindi
// with automatic female voice selection and warm pitch tuning.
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
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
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

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

const FEMALE_NAME_HINTS = [
  "female",
  "woman",
  "pallavi",
  "vani",
  "kanya",
  "lekha",
  "swara",
  "neerja",
  "heera",
  "kalpana",
  "aditi",
  "ananya",
  "priya",
  "veena",
  "sobhana",
  "sapna",
  "shruti",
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
  "microsoft zira",
  "microsoft aria",
  "microsoft jenny",
  "microsoft pallavi",
  "microsoft swara",
  "microsoft neerja",
  "microsoft heera",
];

const MALE_NAME_HINTS = [
  "male",
  "man",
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
  "aaron",
  "arthur",
  "google uk english male",
];

export function isLikelyFemaleVoice(voice: SpeechSynthesisVoice): boolean {
  const name = voice.name.toLowerCase();
  if (name.includes("female") || name.includes("woman")) return true;
  if (MALE_NAME_HINTS.some((hint) => name.includes(hint) && !name.includes("female"))) {
    return false;
  }
  return FEMALE_NAME_HINTS.some((hint) => name.includes(hint));
}

export function pickPreferredFemaleVoice(
  voices: SpeechSynthesisVoice[],
  preferredURI?: string,
  targetLang: SupportedLang = "en"
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;

  // For non-English target speech, prioritize a voice matching that language first
  if (targetLang !== "en") {
    const langPrefix = targetLang.toLowerCase();
    const matching = voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
    if (matching.length > 0) {
      const scoredMatch = matching
        .map((voice) => {
          const name = voice.name.toLowerCase();
          let score = 0;
          if (isLikelyFemaleVoice(voice)) score += 60;
          if (name.includes("natural") || name.includes("neural") || name.includes("online") || name.includes("google")) {
            score += 25;
          }
          if (MALE_NAME_HINTS.some((h) => name.includes(h) && !name.includes("female"))) {
            score -= 50;
          }
          return { voice, score };
        })
        .sort((a, b) => b.score - a.score);
      return scoredMatch[0].voice;
    }
  }

  if (preferredURI) {
    const exact = voices.find((v) => v.voiceURI === preferredURI);
    if (exact && (targetLang === "en" || exact.lang.toLowerCase().startsWith(targetLang))) {
      return exact;
    }
  }

  const scored = voices.map((voice) => {
    const name = voice.name.toLowerCase();
    const lang = voice.lang.toLowerCase();
    let score = 0;

    if (lang.startsWith("en-in")) score += 35;
    else if (lang.startsWith("en-gb") || lang.startsWith("en-us")) score += 30;
    else if (lang.startsWith("en")) score += 20;

    if (name.includes("female")) score += 60;
    if (isLikelyFemaleVoice(voice)) score += 45;

    if (name.includes("natural") || name.includes("neural") || name.includes("online")) {
      score += 25;
    }
    if (
      name.includes("neerja") ||
      name.includes("samantha") ||
      name.includes("aria") ||
      name.includes("jenny") ||
      name.includes("pallavi") ||
      name.includes("google uk english female")
    ) {
      score += 20;
    }

    if (MALE_NAME_HINTS.some((h) => name.includes(h) && !name.includes("female"))) {
      score -= 80;
    }

    return { voice, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.voice || null;
}

export function getSortedFemaleFirstVoices(
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice[] {
  return [...voices].sort((a, b) => {
    const aFem = isLikelyFemaleVoice(a) ? 1 : 0;
    const bFem = isLikelyFemaleVoice(b) ? 1 : 0;
    if (aFem !== bFem) return bFem - aFem;
    return a.name.localeCompare(b.name);
  });
}

export function createVoiceRecognizer(callbacks: {
  lang?: SupportedLang;
  onTranscript: (text: string, isFinal: boolean) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}): { start: () => void; stop: () => void } | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) return null;

  const recognition = new Ctor();
  recognition.lang = callbacks.lang ? getBcp47ForLang(callbacks.lang) : navigator.language || "en-IN";
  recognition.interimResults = true;
  recognition.continuous = false;

  let finalText = "";

  recognition.onresult = (event) => {
    let interim = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      const chunk = result[0]?.transcript || "";
      if (result.isFinal) {
        finalText += chunk;
        callbacks.onTranscript(finalText.trim(), true);
      } else {
        interim += chunk;
      }
    }
    if (interim) {
      callbacks.onTranscript(`${finalText} ${interim}`.trim(), false);
    }
  };

  recognition.onerror = (event) => {
    if (event.error === "aborted" || event.error === "no-speech") {
      return;
    }
    if (event.error === "not-allowed") {
      callbacks.onError("Microphone permission denied. Allow microphone access to speak to Jarvis.");
      return;
    }
    callbacks.onError(`Voice input error: ${event.error}`);
  };

  recognition.onend = () => {
    callbacks.onEnd();
  };

  return {
    start: () => {
      finalText = "";
      recognition.start();
    },
    stop: () => {
      recognition.stop();
    },
  };
}

export function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[#>*_~-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function speakText(
  text: string,
  options: {
    voiceURI?: string;
    lang?: SupportedLang;
    rate?: number;
    pitch?: number;
    onStart?: () => void;
    onEnd?: () => void;
  }
): void {
  if (!isSpeechSynthesisSupported()) {
    options.onEnd?.();
    return;
  }
  const clean = stripMarkdownForSpeech(text);
  if (!clean) {
    options.onEnd?.();
    return;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(clean);
  const langCode = options.lang || "en";
  utterance.lang = getBcp47ForLang(langCode);
  utterance.rate = Math.min(1.5, Math.max(0.75, options.rate ?? 1.0));

  const voices = window.speechSynthesis.getVoices();
  const selected = pickPreferredFemaleVoice(voices, options.voiceURI, langCode);
  if (selected) {
    utterance.voice = selected;
    const isExplicitFemale = isLikelyFemaleVoice(selected);
    utterance.pitch = options.pitch ?? (isExplicitFemale ? 1.05 : 1.15);
  } else {
    utterance.pitch = options.pitch ?? 1.12;
  }

  utterance.onstart = () => options.onStart?.();
  utterance.onend = () => options.onEnd?.();
  utterance.onerror = () => options.onEnd?.();

  window.speechSynthesis.speak(utterance);
}

export function stopSpeaking(): void {
  if (!isSpeechSynthesisSupported()) return;
  window.speechSynthesis.cancel();
}
