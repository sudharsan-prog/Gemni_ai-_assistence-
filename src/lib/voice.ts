// Browser Web Speech API helpers configured with smart female voice selection.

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

export function isSpeechRecognitionSupported(): boolean {
  return Boolean(getSpeechRecognitionCtor());
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

const FEMALE_NAME_HINTS = [
  "female",
  "woman",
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
  "veena",
  "heera",
  "neerja",
  "aditi",
  "kalpana",
  "swara",
  "priya",
  "ananya",
  "sara",
  "sarah",
  "emily",
  "hazel",
  "siri",
  "google uk english female",
  "google us english",
  "microsoft zira",
  "microsoft aria",
  "microsoft jenny",
  "microsoft sonia",
  "microsoft neerja",
  "microsoft heera",
];

const MALE_NAME_HINTS = [
  "male",
  "man",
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
  preferredURI?: string
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;

  if (preferredURI) {
    const exact = voices.find((v) => v.voiceURI === preferredURI);
    if (exact) return exact;
  }

  const scored = voices.map((voice) => {
    const name = voice.name.toLowerCase();
    const lang = voice.lang.toLowerCase();
    let score = 0;

    if (lang.startsWith("en-in") || lang.startsWith("en-gb") || lang.startsWith("en-us")) {
      score += 30;
    } else if (lang.startsWith("en")) {
      score += 20;
    }

    if (name.includes("female")) score += 60;
    if (isLikelyFemaleVoice(voice)) score += 45;

    // Prefer crisp natural/neural cloud voices when available
    if (name.includes("natural") || name.includes("neural") || name.includes("online")) {
      score += 25;
    }
    if (name.includes("samantha") || name.includes("aria") || name.includes("jenny") || name.includes("neerja") || name.includes("google uk english female")) {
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
  onTranscript: (text: string, isFinal: boolean) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}): { start: () => void; stop: () => void } | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) return null;

  const recognition = new Ctor();
  recognition.lang = navigator.language || "en-US";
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
  utterance.rate = Math.min(1.5, Math.max(0.75, options.rate ?? 1.0));

  const voices = window.speechSynthesis.getVoices();
  const selected = pickPreferredFemaleVoice(voices, options.voiceURI);
  if (selected) {
    utterance.voice = selected;
    // Slight warm lift if the OS only had a neutral fallback voice
    const isExplicitFemale = isLikelyFemaleVoice(selected);
    utterance.pitch = options.pitch ?? (isExplicitFemale ? 1.05 : 1.18);
  } else {
    utterance.pitch = options.pitch ?? 1.16;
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
