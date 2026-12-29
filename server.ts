import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

const LANG_NAMES: Record<string, string> = {
  en: "English",
  ta: "Tamil (தமிழ்)",
  ml: "Malayalam (മലയാളം)",
  kn: "Kannada (ಕನ್ನಡ)",
  hi: "Hindi (हिन्दी)",
};

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    const err = new Error(
      "GEMINI_API_KEY is not configured. Open Settings > Secrets to set your API key."
    );
    (err as Error & { status?: number }).status = 500;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

// Audio transcription and TTS require v1beta (SDK 3.0+ defaults to v1).
let cachedAudioAi: GoogleGenAI | null = null;
let cachedAudioAiKey = "";

function getAudioGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    const err = new Error(
      "GEMINI_API_KEY is not configured. Open Settings > Secrets to set your API key."
    );
    (err as Error & { status?: number }).status = 500;
    throw err;
  }
  if (!cachedAudioAi || cachedAudioAiKey !== apiKey) {
    cachedAudioAi = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
    cachedAudioAiKey = apiKey;
  }
  return cachedAudioAi;
}

const LANG_BCP47: Record<string, string> = {
  en: "en-IN",
  ta: "ta-IN",
  ml: "ml-IN",
  kn: "kn-IN",
  hi: "hi-IN",
};

const ttsCache = new Map<string, string>();
const ttsInFlight = new Map<string, Promise<string>>();
const TTS_CACHE_MAX = 80;
let cachedPackagesPayload: ReturnType<typeof buildInstalledPackagesPayload> | null = null;
let pythonAgentOfflineUntil = 0;

function makeReqId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function logPerf(entry: Record<string, unknown>): void {
  console.log(JSON.stringify({ perf: true, ts: new Date().toISOString(), ...entry }));
}

function buildInstalledPackagesPayload() {
  let dependencies: Record<string, string> = {};
  let devDependencies: Record<string, string> = {};
  try {
    const pkgPath = path.resolve(__dirname, "package.json");
    const raw = fs.readFileSync(pkgPath, "utf8");
    const parsed = JSON.parse(raw) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    dependencies = parsed.dependencies || {};
    devDependencies = parsed.devDependencies || {};
  } catch {
    // Ignore read errors
  }
  return { dependencies, devDependencies };
}

function extractSources(steps: unknown[]): Array<{ url: string; title?: string }> {
  const map = new Map<string, { url: string; title?: string }>();
  for (const rawStep of steps) {
    const step = rawStep as {
      type?: string;
      content?: Array<{
        type?: string;
        annotations?: Array<{ type?: string; url?: string; title?: string }>;
      }>;
    };
    if (step && step.type === "model_output" && Array.isArray(step.content)) {
      for (const block of step.content) {
        if (block && block.type === "text" && Array.isArray(block.annotations)) {
          for (const ann of block.annotations) {
            if (
              (ann.type === "url_citation" || ann.type === "place_citation") &&
              ann.url &&
              !map.has(ann.url)
            ) {
              map.set(ann.url, { url: ann.url, title: ann.title });
            }
          }
        }
      }
    }
  }
  return Array.from(map.values());
}

function extractGoogleMapsPlaces(
  steps: unknown[]
): Array<{ title: string; url: string; reviewSnippets: string[] }> {
  const placeMap = new Map<
    string,
    { title: string; url: string; reviewSnippets: string[] }
  >();

  for (const rawStep of steps) {
    if (!rawStep || typeof rawStep !== "object") continue;
    const step = rawStep as {
      type?: string;
      places?: Array<{
        name?: string;
        title?: string;
        url?: string;
        uri?: string;
        review_snippets?: string[];
      }>;
      content?: Array<{
        type?: string;
        annotations?: Array<{
          type?: string;
          url?: string;
          title?: string;
          name?: string;
        }>;
      }>;
    };

    if (step.type === "google_maps_result" && Array.isArray(step.places)) {
      for (const p of step.places) {
        const url = (p.url || p.uri || "").trim();
        const title = (p.name || p.title || "Google Maps Place").trim();
        if (!url || !/^https?:\/\//i.test(url)) continue;
        const snippets = Array.isArray(p.review_snippets)
          ? p.review_snippets.map((s) => String(s).trim()).filter(Boolean).slice(0, 3)
          : [];
        const existing = placeMap.get(url);
        if (!existing) {
          placeMap.set(url, { title, url, reviewSnippets: snippets });
        } else if (snippets.length > 0 && existing.reviewSnippets.length === 0) {
          existing.reviewSnippets = snippets;
        }
      }
    }

    if (step.type === "model_output" && Array.isArray(step.content)) {
      for (const block of step.content) {
        if (block && block.type === "text" && Array.isArray(block.annotations)) {
          for (const ann of block.annotations) {
            if (
              (ann.type === "place_citation" || ann.type === "url_citation") &&
              ann.url &&
              /^https?:\/\//i.test(ann.url)
            ) {
              if (!placeMap.has(ann.url)) {
                placeMap.set(ann.url, {
                  title: (ann.title || ann.name || "Google Maps Place").trim(),
                  url: ann.url,
                  reviewSnippets: [],
                });
              }
            }
          }
        }
      }
    }
  }

  return Array.from(placeMap.values());
}

function redactServerSecrets(text: string): string {
  return text
    .replace(/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g, "[REDACTED_PRIVATE_KEY]")
    .replace(/\bAIza[0-9A-Za-z_-]{30,45}\b/g, "[REDACTED_GOOGLE_KEY]")
    .replace(/\bsk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{20,}\b/g, "[REDACTED_API_KEY]")
    .replace(/\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b|\bgithub_pat_[A-Za-z0-9_]{20,}\b/g, "[REDACTED_GITHUB_TOKEN]")
    .replace(/\bxox[baprs]-[A-Za-z0-9-]{10,}\b|\bAKIA[0-9A-Z]{16}\b/g, "[REDACTED_CLOUD_TOKEN]")
    .replace(/\bBearer\s+[A-Za-z0-9._-]{16,}\b/gi, "Bearer [REDACTED_TOKEN]")
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, "[REDACTED_JWT]");
}

function sanitizeInputPayload(raw: unknown): unknown {
  if (typeof raw === "string") return redactServerSecrets(raw);
  if (!Array.isArray(raw)) return raw;
  return raw.map((item) => {
    if (!item || typeof item !== "object") return item;
    const step = item as { type?: string; content?: Array<{ type?: string; text?: string }> };
    if (step.type === "user_input" && Array.isArray(step.content)) {
      return {
        ...step,
        content: step.content.map((part) =>
          part && part.type === "text" && typeof part.text === "string"
            ? { ...part, text: redactServerSecrets(part.text) }
            : part
        ),
      };
    }
    return item;
  });
}

const JARVIS_AGENT_TOOLS = [
  { type: "google_search" as const },
  {
    type: "function" as const,
    name: "study_tn_land",
    description:
      "Research and store a Tamil Nadu legal land documentation guide inside Jarvis's local Brain (Patta, Chitta, EC, FMB, Sale Deed, TNREGINET, DTCP/CMDA, Legal Heir, etc.) with YouTube study videos and official portal links.",
    parameters: {
      type: "object",
      properties: {
        topic: { type: "string", description: "Specific Tamil Nadu land legal topic." },
        summary: { type: "string", description: "Clear spoken summary (2-4 sentences)." },
        steps: {
          type: "array",
          items: { type: "string" },
          description: "Step-by-step official documentation process.",
        },
        documentsRequired: {
          type: "array",
          items: { type: "string" },
          description: "List of required documents.",
        },
        officialPortalUrl: {
          type: "string",
          description: "Official Tamil Nadu government portal URL if applicable.",
        },
        officialPortalLabel: {
          type: "string",
          description: "Label for the portal link.",
        },
        videoQueries: {
          type: "array",
          items: {
            type: "object",
            properties: {
              title: { type: "string" },
              query: { type: "string" },
              reason: { type: "string" },
            },
            required: ["title", "query"],
          },
        },
      },
      required: ["topic", "summary", "steps", "documentsRequired"],
    },
  },
  {
    type: "function" as const,
    name: "plan_windows_action",
    description:
      "Plan a multi-step Windows laptop application workflow (e.g. open WhatsApp, search Mom, send message; or open VS Code, Notepad, YouTube, Spotify) with a direct launch link and downloadable PowerShell/Python automation script.",
    parameters: {
      type: "object",
      properties: {
        appName: { type: "string", description: "Target application name, e.g., 'WhatsApp'." },
        goal: { type: "string", description: "Short description of the requested task." },
        steps: {
          type: "array",
          items: { type: "string" },
          description: "Ordered human-readable steps.",
        },
        launchUrl: {
          type: "string",
          description: "Direct web or protocol launch URL (e.g. https://web.whatsapp.com/send?text=...).",
        },
        launchLabel: { type: "string", description: "Button label for launching." },
        scriptLanguage: { type: "string", description: "'powershell' or 'python'." },
        scriptCode: { type: "string", description: "Safe, clean Windows automation script." },
        summary: { type: "string", description: "Short spoken summary." },
      },
      required: ["appName", "goal", "steps", "scriptCode", "summary"],
    },
  },
  {
    type: "function" as const,
    name: "identify_camera_object",
    description: "Open the live camera scanner to identify an object in front of the camera.",
    parameters: {
      type: "object",
      properties: {
        prompt: { type: "string" },
      },
    },
  },
  {
    type: "function" as const,
    name: "analyze_full_screen",
    description:
      "Open the Full-Screen End-to-End Analyzer so Jarvis can see the user's entire screen, opened apps, browser tabs, running processes, and errors.",
    parameters: {
      type: "object",
      properties: {
        question: { type: "string" },
      },
    },
  },
  {
    type: "function" as const,
    name: "get_health_tips",
    description:
      "Provide doctor-style preventive health tips, a spoken summary, when to see a doctor, and YouTube video recommendations.",
    parameters: {
      type: "object",
      properties: {
        topic: { type: "string" },
        summary: { type: "string" },
        tips: { type: "array", items: { type: "string" } },
        whenToSeeDoctor: { type: "string" },
        videoQueries: {
          type: "array",
          items: {
            type: "object",
            properties: {
              title: { type: "string" },
              query: { type: "string" },
              reason: { type: "string" },
            },
            required: ["title", "query"],
          },
        },
      },
      required: ["topic", "summary", "tips", "videoQueries"],
    },
  },
  {
    type: "function" as const,
    name: "get_weather",
    description: "Display a live weather and climate card for a city or local area.",
    parameters: {
      type: "object",
      properties: {
        location: { type: "string" },
        temperature: { type: "string" },
        condition: { type: "string" },
        humidity: { type: "string" },
        wind: { type: "string" },
        summary: { type: "string" },
      },
      required: ["location", "summary"],
    },
  },
  {
    type: "function" as const,
    name: "search_amazon",
    description: "Generate an Amazon low-cost product search card sorted lowest price first.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string" },
        maxPrice: { type: "number" },
        currency: { type: "string" },
        marketplace: { type: "string" },
        summary: { type: "string" },
      },
      required: ["query", "summary"],
    },
  },
  {
    type: "function" as const,
    name: "search_jobs",
    description: "Search jobs and open direct apply links across LinkedIn, Indeed, Naukri, and Glassdoor.",
    parameters: {
      type: "object",
      properties: {
        role: { type: "string" },
        location: { type: "string" },
        experience: { type: "string" },
        summary: { type: "string" },
      },
      required: ["role", "summary"],
    },
  },
  {
    type: "function" as const,
    name: "show_info_card",
    description: "Present structured reference info (rules, motivation, guides) on screen.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string" },
        category: { type: "string" },
        highlights: { type: "array", items: { type: "string" } },
      },
      required: ["title", "highlights"],
    },
  },
  {
    type: "function" as const,
    name: "make_phone_call",
    description:
      "Prepare an iOS/mobile phone call card with tel:, SMS, and WhatsApp pending-task briefing options.",
    parameters: {
      type: "object",
      properties: {
        recipient: { type: "string" },
        phoneNumber: { type: "string" },
        includePendingBriefing: { type: "boolean" },
      },
      required: ["recipient"],
    },
  },
  {
    type: "function" as const,
    name: "read_mail",
    description: "Open or read the local Mail Reader panel (Gmail is not connected).",
    parameters: {
      type: "object",
      properties: {
        action: { type: "string" },
      },
      required: ["action"],
    },
  },
  {
    type: "function" as const,
    name: "add_task",
    description: "Add a new task to the local task list.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string" },
        priority: { type: "string" },
        dueLabel: { type: "string" },
      },
      required: ["title"],
    },
  },
  {
    type: "function" as const,
    name: "complete_task",
    description: "Mark a local task complete or active.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string" },
        completed: { type: "boolean" },
      },
      required: ["query"],
    },
  },
  {
    type: "function" as const,
    name: "delete_task",
    description: "Remove a task from the local task list.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string" },
      },
      required: ["query"],
    },
  },
  {
    type: "function" as const,
    name: "save_note",
    description: "Save a local note or memory entry.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string" },
        content: { type: "string" },
        category: { type: "string" },
      },
      required: ["title", "content"],
    },
  },
  {
    type: "function" as const,
    name: "set_timer",
    description: "Start a live local countdown timer.",
    parameters: {
      type: "object",
      properties: {
        label: { type: "string" },
        seconds: { type: "number" },
      },
      required: ["label", "seconds"],
    },
  },
  {
    type: "function" as const,
    name: "calculate",
    description: "Evaluate a math expression locally.",
    parameters: {
      type: "object",
      properties: {
        expression: { type: "string" },
      },
      required: ["expression"],
    },
  },
  {
    type: "function" as const,
    name: "set_theme",
    description: "Switch between dark and light interface theme.",
    parameters: {
      type: "object",
      properties: {
        theme: { type: "string" },
      },
      required: ["theme"],
    },
  },
  {
    type: "function" as const,
    name: "teach_lesson",
    description:
      "Act as Sudharsan's personal professor to teach Python, Power BI, SQL, or any topic with explanation, runnable code example, practice task, and quick quiz.",
    parameters: {
      type: "object",
      properties: {
        track: { type: "string", description: "Subject track, e.g., Python, Power BI, SQL, or Custom." },
        level: { type: "string", description: "Beginner, Intermediate, or Advanced." },
        title: { type: "string" },
        summary: { type: "string" },
        explanation: { type: "string" },
        codeExample: { type: "string" },
        codeLanguage: { type: "string" },
        steps: { type: "array", items: { type: "string" } },
        practiceTask: { type: "string" },
        quizQuestion: { type: "string" },
        quizOptions: { type: "array", items: { type: "string" } },
        quizAnswerIndex: { type: "number" },
        quizExplanation: { type: "string" },
      },
      required: ["track", "title", "summary", "explanation", "codeExample"],
    },
  },
  {
    type: "function" as const,
    name: "update_package",
    description:
      "Learn a new topic, library, or capability when Sudharsan says 'update your package'. Saves knowledge into Jarvis's local brain and prepares a downloadable VS Code patch file and optional npm install command.",
    parameters: {
      type: "object",
      properties: {
        topic: { type: "string" },
        summary: { type: "string" },
        knowledgeNote: { type: "string" },
        targetFilePath: { type: "string" },
        installCommand: { type: "string" },
        codePatch: { type: "string" },
        skillName: { type: "string" },
        triggerPhrase: { type: "string" },
      },
      required: ["topic", "summary", "knowledgeNote", "codePatch"],
    },
  },
  {
    type: "function" as const,
    name: "get_cooking_recipe",
    description:
      "Provide cooking intel: a complete step-by-step recipe with ingredients, cook time, chef tips, nutrition note, and YouTube tutorial queries.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string" },
        cuisine: { type: "string" },
        prepTime: { type: "string" },
        cookTime: { type: "string" },
        servings: { type: "string" },
        difficulty: { type: "string" },
        summary: { type: "string" },
        ingredients: { type: "array", items: { type: "string" } },
        steps: { type: "array", items: { type: "string" } },
        chefTips: { type: "array", items: { type: "string" } },
        nutritionNote: { type: "string" },
      },
      required: ["title", "summary", "ingredients", "steps"],
    },
  },
  {
    type: "function" as const,
    name: "get_gold_price",
    description:
      "Fetch live XAU/XAG gold and silver spot prices converted to INR (24K, 22K, 18K, 8g sovereign) and open the Finance & Gold live panel.",
    parameters: {
      type: "object",
      properties: {
        summary: { type: "string" },
      },
      required: ["summary"],
    },
  },
  {
    type: "function" as const,
    name: "prepare_booking",
    description:
      "Help Sudharsan with personal bookings like Rapido auto, Uber/Ola rides, BookMyShow movie tickets, RedBus/IRCTC travel, or Swiggy/Zomato food. Prepares ready-to-open booking links and saves a trackable booking item plus task.",
    parameters: {
      type: "object",
      properties: {
        category: { type: "string", description: "One of: ride, movie, travel, food, other" },
        title: { type: "string" },
        provider: { type: "string" },
        fromLocation: { type: "string" },
        toLocation: { type: "string" },
        dateTimeLabel: { type: "string" },
        guestsOrSeats: { type: "string" },
        notes: { type: "string" },
      },
      required: ["category", "title", "provider"],
    },
  },
  {
    type: "function" as const,
    name: "summarize_video",
    description:
      "Open the multi-language Video Summarizer (English, Tamil, Malayalam, Kannada, Hindi) when Sudharsan wants to upload or paste a video link for summary.",
    parameters: {
      type: "object",
      properties: {
        url: { type: "string" },
      },
    },
  },
  {
    type: "function" as const,
    name: "get_today_news",
    description:
      "Fetch today's live top news headlines (India, Tamil Nadu, World, Tech & AI, Business & Gold, Sports, Health) using Google Search.",
    parameters: {
      type: "object",
      properties: {
        category: {
          type: "string",
          description: "Category such as India, Tamil Nadu, World, Tech & AI, Business & Gold, Sports, or Health.",
        },
        summary: { type: "string" },
      },
      required: ["category"],
    },
  },
  {
    type: "function" as const,
    name: "open_view",
    description:
      "Navigate to a workspace section: voice, professor, research, news, cooking, finance, bookings, video, buddy, translator, camera, land, health, jobs, windows, code, contacts, tasks, notes, timers, or settings.",
    parameters: {
      type: "object",
      properties: {
        view: { type: "string" },
      },
      required: ["view"],
    },
  },
];

function sanitizeThinkingLevel(level: unknown): "low" | "medium" | "high" {
  if (level === "low" || level === "medium" || level === "high") return level;
  return "low";
}

const VALID_GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-helium",
  "gemini-4-hydrogen",
] as const;
type ValidGeminiModel = (typeof VALID_GEMINI_MODELS)[number];

function sanitizeGeminiModel(model: unknown): ValidGeminiModel {
  if (
    model === "gemini-3.5-flash-lite" ||
    model === "gemini-helium" ||
    model === "gemini-4-hydrogen"
  ) {
    return model;
  }
  return "gemini-3.5-flash-lite";
}

function buildModelFallbackChain(preferred?: unknown): ValidGeminiModel[] {
  const first = sanitizeGeminiModel(preferred);
  const defaults: ValidGeminiModel[] = [
    "gemini-3.5-flash-lite",
    "gemini-helium",
    "gemini-4-hydrogen",
  ];
  return [first, ...defaults.filter((m) => m !== first)];
}

function formatApiError(err: unknown): { status: number; message: string } {
  const anyErr = err as {
    status?: number;
    code?: number;
    message?: string;
    error?: { message?: string };
  };
  const rawMessage =
    anyErr?.message || anyErr?.error?.message || "Failed to contact Gemini API.";
  const statusCode = Number(anyErr?.status || anyErr?.code || 500);

  if (
    rawMessage.includes("API_KEY_INVALID") ||
    rawMessage.includes("PERMISSION_DENIED") ||
    rawMessage.includes("GEMINI_API_KEY is not configured") ||
    statusCode === 401 ||
    statusCode === 403
  ) {
    return {
      status: statusCode === 401 || statusCode === 403 ? statusCode : 400,
      message:
        "Your Gemini API key appears missing or invalid. Please check it in Settings > Secrets.",
    };
  }

  if (rawMessage.includes("RESOURCE_EXHAUSTED") || statusCode === 429) {
    return {
      status: 429,
      message:
        "Rate limit or quota reached for your current API key. Wait a moment for the quota reset, update GEMINI_API_KEY in Settings > Secrets, or switch to Local Ollama in Settings.",
    };
  }

  if (
    rawMessage.includes("timed out") ||
    rawMessage.includes("DEADLINE_EXCEEDED") ||
    statusCode === 504
  ) {
    return {
      status: 504,
      message:
        "The AI model took too long to respond even after trying faster backup models. Please try again in a moment.",
    };
  }

  return {
    status: statusCode >= 400 && statusCode < 600 ? statusCode : 500,
    message: rawMessage,
  };
}

function isRateLimitError(err: unknown): boolean {
  const anyErr = err as { status?: number; code?: number; message?: string; error?: { message?: string } };
  const status = Number(anyErr?.status || anyErr?.code || 0);
  const msg = String(anyErr?.message || anyErr?.error?.message || "");
  return status === 429 || msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED");
}

function isRetryableUpstreamError(err: unknown): boolean {
  if (isRateLimitError(err)) return true;
  const anyErr = err as { status?: number; code?: number; message?: string; error?: { message?: string } };
  const status = Number(anyErr?.status || anyErr?.code || 0);
  const msg = String(anyErr?.message || anyErr?.error?.message || "").toLowerCase();
  return (
    status === 502 ||
    status === 503 ||
    status === 504 ||
    msg.includes("timed out") ||
    msg.includes("timeout") ||
    msg.includes("deadline_exceeded") ||
    msg.includes("unavailable") ||
    msg.includes("econnreset") ||
    msg.includes("etimedout") ||
    msg.includes("fetch failed")
  );
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  message = "Upstream model timed out."
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const TEXT_FALLBACK_MODELS = [
  "gemini-helium",
  "gemini-3.5-flash-lite",
  "gemini-4-hydrogen",
] as const;

async function createInteractionWithFallback(
  ai: GoogleGenAI,
  params: Record<string, unknown>,
  options?: {
    models?: readonly string[];
    timeoutMs?: number;
  }
) {
  const models = options?.models || TEXT_FALLBACK_MODELS;
  const baseTimeoutMs = options?.timeoutMs ?? 28000;
  let lastErr: unknown = null;

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    const genCfg = params.generation_config as Record<string, unknown> | undefined;
    const supportsThinking = model === "gemini-helium" || model === "gemini-4-hydrogen";
    const reqParams = {
      ...params,
      model,
      stream: false as const,
      ...(genCfg
        ? (() => {
            const restCfg = { ...genCfg };
            if (!supportsThinking) {
              delete restCfg.thinking_level;
            }
            return Object.keys(restCfg).length > 0 ? { generation_config: restCfg } : {};
          })()
        : {}),
    };

    try {
      const attemptTimeoutMs = i === 0 ? baseTimeoutMs : Math.min(baseTimeoutMs, 20000);
      return await withTimeout(
        ai.interactions.create(
          reqParams as Parameters<typeof ai.interactions.create>[0] & { stream: false }
        ),
        attemptTimeoutMs,
        "Upstream model timed out."
      );
    } catch (err) {
      lastErr = err;
      if (!isRetryableUpstreamError(err) || i === models.length - 1) {
        break;
      }
      await sleepMs(isRateLimitError(err) ? 550 + i * 350 : 250);
    }
  }

  throw lastErr || new Error("Unable to contact Gemini API.");
}

function shouldUseWebSearch(rawInputText: string, hasToolResultStep: boolean): boolean {
  if (hasToolResultStep) return false;
  const text = rawInputText.toLowerCase();

  // Explicit request to search the web or check live/current external facts
  if (
    /\b(search (?:the )?(?:web|google|online)|look up online|google this|latest news|breaking news|current price|right now|live rate|live price|live score)\b/i.test(
      text
    )
  ) {
    return true;
  }

  // Skip search for strictly local / offline / evergreen conceptual tasks
  const clearlyEvergreenOrLocal =
    /\b(pending tasks?|add (?:a )?task|complete task|delete task|set (?:a )?timer|countdown|alarm|calculate|convert\s+\d|how many \w+ in \d|unit conversion|base64|sha-?256|format json|python|power\s?bi|sql|dax|javascript|typescript|recipe|cook|biryani|sambar|dosa|chutney)\b/i.test(
      text
    ) && !/\b(latest|today'?s news|current version|2025|2026|release|weather|gold|silver|rate|price)\b/i.test(text);
  if (clearlyEvergreenOrLocal) {
    return false;
  }

  // Domains that genuinely require current / real-time web information
  return /\b(weather|forecast|temperature|rain|humidity|aqi|climate today|news|headline|headlines|gold rate|gold price|silver rate|silver price|xau|xag|sovereign|22k|24k|forex|exchange rate|usd to inr|stock price|share price|nifty|sensex|crypto|bitcoin|amazon price|buy online|job openings?|hiring now|vacancy|vacancies|latest|newest|current|recent|trending|this week|this month|2025|2026|who won|match score|cricket score|tnreginet|patta|chitta|ec status|guideline value|dtcp|cmda)\b/i.test(
    text
  );
}

const ollamaShowCache = new Map<string, { supportsThinking: boolean; expiresAt: number }>();

async function checkOllamaSupportsThinking(cleanUrl: string, model: string): Promise<boolean> {
  const key = `${cleanUrl}::${model}`;
  const cached = ollamaShowCache.get(key);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.supportsThinking;
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 2200);
  try {
    const resp = await fetch(`${cleanUrl}/api/show`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model }),
      signal: ctrl.signal,
    });
    if (!resp.ok) {
      ollamaShowCache.set(key, { supportsThinking: false, expiresAt: Date.now() + 60_000 });
      return false;
    }
    const data = (await resp.json()) as {
      capabilities?: unknown[];
      thinking?: unknown;
    };
    const supportsThinking =
      (Array.isArray(data.capabilities) && data.capabilities.includes("thinking")) ||
      Boolean(data.thinking);
    ollamaShowCache.set(key, {
      supportsThinking,
      expiresAt: Date.now() + 10 * 60_000,
    });
    return supportsThinking;
  } catch {
    ollamaShowCache.set(key, { supportsThinking: false, expiresAt: Date.now() + 45_000 });
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function warmOllamaModel(cleanUrl: string, model: string): Promise<void> {
  if (!model || !/^https?:\/\//i.test(cleanUrl)) return;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4500);
  try {
    await fetch(`${cleanUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [],
        stream: false,
        keep_alive: "30m",
      }),
      signal: ctrl.signal,
    });
    void checkOllamaSupportsThinking(cleanUrl, model);
  } catch {
    // Silent no-op when Ollama is not running locally
  } finally {
    clearTimeout(timer);
  }
}

async function warmDefaultOllamaAtStartup(): Promise<void> {
  const defaultUrl = (process.env.OLLAMA_URL || "http://localhost:11434").trim().replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(defaultUrl)) return;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 1800);
  try {
    const tagsRes = await fetch(`${defaultUrl}/api/tags`, { signal: ctrl.signal });
    if (!tagsRes.ok) return;
    const data = (await tagsRes.json()) as { models?: Array<{ name?: string }> };
    const installed = Array.isArray(data.models)
      ? data.models.map((m) => String(m.name || "").trim()).filter(Boolean)
      : [];
    if (installed.length === 0) return;
    const preferredEnv = (process.env.OLLAMA_MODEL || "").trim();
    const isChatModel = (name: string) =>
      !/embed|rerank|bge|nomic|mxbai|moondream|whisper|tts/i.test(name);
    const chatModels = installed.filter(isChatModel);
    const targetModel =
      (preferredEnv && installed.includes(preferredEnv) ? preferredEnv : "") ||
      chatModels.find((m) => /qwen3|llama3|gemma|mistral|phi/i.test(m)) ||
      chatModels[0] ||
      "";
    if (!targetModel) return;
    await warmOllamaModel(defaultUrl, targetModel);
    console.log(`Warmed Ollama model: ${targetModel}`);
  } catch {
    // Ignore when local Ollama is offline
  } finally {
    clearTimeout(timer);
  }
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: "24mb" }));

  // Serve bundled MediaPipe Tasks Vision WASM files locally (no external CDN dependency)
  const mediapipeWasmDir = path.resolve(__dirname, "node_modules/@mediapipe/tasks-vision/wasm");
  if (fs.existsSync(mediapipeWasmDir)) {
    app.use("/mediapipe-wasm", express.static(mediapipeWasmDir));
  }

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({
      ok: true,
      hasKey: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY"
      ),
    });
  });

  function getInstalledPackagesPayload() {
    if (!cachedPackagesPayload) {
      cachedPackagesPayload = buildInstalledPackagesPayload();
    }
    const { dependencies, devDependencies } = cachedPackagesPayload;

    const recentUpdates = [
      {
        name: "Tamil & Local Voice Speech Pack",
        version: "ta-IN + Local SAPI / Edge-TTS",
        feature: "Microsoft Pallavi / Google தமிழ் detection, Tamil number/unit normalization, Auto/Local/Neural engine mode & jarvis_local_bridge.py speech commands",
      },
      {
        name: "@mediapipe/tasks-vision",
        version: dependencies["@mediapipe/tasks-vision"] || "^1.5.0",
        feature: "Live Finger Air Mouse & 21-landmark hand tracking (local WASM + hand_landmarker.task + Windows jarvis_hand_mouse.py)",
      },
      {
        name: "@google/genai",
        version: dependencies["@google/genai"] || "^2.4.0",
        feature: "Fast Flash-Lite priority routing, timeout shield, Indian female voice (Kore) & 5-language AI",
      },
      {
        name: "OpenUltron Security & Offline Utilities",
        version: "built-in",
        feature: "Outbound API-key/token redaction shield, offline code/link scanner & zero-quota unit/TN-land/hash/Base64/JSON tools",
      },
      {
        name: "Ollama & Deep Research Suite",
        version: "built-in",
        feature: "Header Gemini/Ollama switcher, Deep Research + TNREGINET mode, PDF/CSV Document Vault Q&A & jarvis_local_bridge.py",
      },
      {
        name: "lucide-react / react / vite / tailwindcss",
        version: `${dependencies["react"] || "^19.0.1"} / ${dependencies["vite"] || "^8.3.0"}`,
        feature: "React 19 UI, Techno Blue particle console, Camera scanner, Gold/INR & Bookings hub",
      },
    ];

    const depSummary = Object.entries(dependencies)
      .map(([k, v]) => `${k} (${v})`)
      .join(", ");

    return {
      dependencies,
      devDependencies,
      recentUpdates,
      summaryText: `Installed packages: ${depSummary}. Recent updates: ${recentUpdates
        .map((u) => `${u.name} (${u.version})`)
        .join(", ")}.`,
    };
  }

  function selectToolsForTurn(inputText: string, hasToolResultStep: boolean, needsWebSearch: boolean) {
    if (hasToolResultStep) {
      return [];
    }
    const lower = inputText.toLowerCase();
    const pickedNames = new Set<string>();

    const addIf = (pattern: RegExp, names: string[]) => {
      if (pattern.test(lower)) {
        for (const n of names) pickedNames.add(n);
      }
    };

    addIf(/\b(open|go to|navigate|switch to|show me|launch|view|tab|screen|panel|settings)\b/i, [
      "open_view",
    ]);
    addIf(/\b(card|compare|comparison|summary|list|details|info|guide|chart|plan)\b/i, [
      "show_info_card",
    ]);

    addIf(/\b(task|tasks|todo|remind|pending|complete|finish|delete|remove)\b/i, [
      "add_task",
      "complete_task",
      "delete_task",
    ]);
    addIf(/\b(note|notes|memory|remember|save)\b/i, ["save_note"]);
    addIf(/\b(timer|alarm|countdown|minute|minutes|second|seconds|hour|hours)\b/i, ["set_timer"]);
    addIf(/\b(calc|calculate|math|sum|plus|minus|multiply|divide|percent)\b|[0-9]\s*[+\-*/%]\s*[0-9]/i, [
      "calculate",
    ]);
    addIf(/\b(dark|light|theme|mode)\b/i, ["set_theme"]);
    addIf(/\b(call|phone|iphone|dial|ring|briefing)\b/i, ["make_phone_call"]);
    addIf(/\b(mail|email|inbox|gmail)\b/i, ["read_mail"]);
    addIf(/\b(weather|climate|temperature|forecast|rain|humidity|wind)\b/i, ["get_weather"]);
    addIf(/\b(amazon|buy|shirt|shirts|shop|cheap|low[- ]cost|product|order)\b/i, ["search_amazon"]);
    addIf(/\b(job|jobs|hiring|career|apply|vacancy|opening|internship|linkedin|naukri|indeed)\b/i, [
      "search_jobs",
    ]);
    addIf(/\b(health|doctor|pain|fever|cold|posture|diet|nutrition|sleep|exercise|symptom|medical)\b/i, [
      "get_health_tips",
    ]);
    addIf(/\b(tamil\s?nadu|patta|chitta|ec|encumbrance|fmb|tslr|tnreginet|land|deed|legal|dtcp|cmda|guideline|register|registration)\b/i, [
      "study_tn_land",
    ]);
    addIf(/\b(windows|whatsapp|laptop|desktop|vs\s?code|vscode|spotify|notepad|app|automate|automation)\b/i, [
      "plan_windows_action",
    ]);
    addIf(/\b(camera|scan|identify|object|photo|picture|vision)\b/i, ["identify_camera_object"]);
    addIf(/\b(screen|full\s*screen|display|monitor|opened|what(?:'s| is)\s+running|windows|tabs)\b/i, [
      "analyze_full_screen",
    ]);
    addIf(/\b(teach|professor|learn|python|power\s?bi|sql|dax|lesson|quiz|course|study)\b/i, [
      "teach_lesson",
    ]);
    addIf(/\b(package|packages|update your package|install|upgrade|patch)\b/i, ["update_package"]);
    addIf(/\b(cook|cooking|recipe|recipes|ingredient|ingredients|biryani|sambar|dosa|breakfast|lunch|dinner|dish|food)\b/i, [
      "get_cooking_recipe",
    ]);
    addIf(/\b(gold|silver|sovereign|22k|24k|18k|forex|dollar|inr|finance|xau|xag|rate|price)\b/i, [
      "get_gold_price",
    ]);
    addIf(/\b(book|booking|rapido|uber|ola|ride|auto|movie|ticket|bookmyshow|train|bus|irctc|redbus|swiggy|zomato)\b/i, [
      "prepare_booking",
    ]);
    addIf(/\b(video|youtube|summarize video|summary)\b/i, ["summarize_video"]);
    addIf(/\b(news|headline|headlines|breaking|today's news)\b/i, ["get_today_news"]);

    return JARVIS_AGENT_TOOLS.filter((tool) => {
      if (tool.type === "google_search") return needsWebSearch;
      return tool.type === "function" && pickedNames.has(tool.name);
    });
  }

  app.get("/api/jarvis/packages", (_req: Request, res: Response) => {
    res.json(getInstalledPackagesPayload());
  });

  // --- Python FastAPI Desktop Agent bridge (http://127.0.0.1:8765 by default) ---
  const PYTHON_AGENT_URL = (process.env.PYTHON_AGENT_URL || "http://127.0.0.1:8765")
    .trim()
    .replace(/\/+$/, "");

  async function fetchRelevantSqliteMemory(query: string): Promise<{ snippet: string; memoryMs: number; skipped: boolean }> {
    const trimmed = (query || "").trim();
    const isTrivial =
      trimmed.length < 12 ||
      /^(hi|hey|hello|heyy|hai|thanks|thank you|ok|okay|bye|vanakkam|namaste)\b[.!?]*$/i.test(trimmed);
    if (isTrivial || Date.now() < pythonAgentOfflineUntil) {
      return { snippet: "", memoryMs: 0, skipped: true };
    }
    const t0 = Date.now();
    try {
      const url = `${PYTHON_AGENT_URL}/memory/context?q=${encodeURIComponent(trimmed.slice(0, 240))}&limit=4`;
      const resp = await fetch(url, { signal: AbortSignal.timeout(400) });
      if (!resp.ok) return { snippet: "", memoryMs: Date.now() - t0, skipped: false };
      const data = (await resp.json()) as {
        items?: Array<{ role?: string; content?: string }>;
      };
      if (!Array.isArray(data.items) || data.items.length === 0) {
        return { snippet: "", memoryMs: Date.now() - t0, skipped: false };
      }
      const lines = data.items
        .filter((it) => it && typeof it.content === "string" && it.content.trim())
        .slice(0, 4)
        .map((it) => `- [${it.role || "memory"}] ${it.content!.trim().slice(0, 160)}`);
      return {
        snippet: lines.length > 0 ? `Relevant persistent memory:\n${lines.join("\n")}` : "",
        memoryMs: Date.now() - t0,
        skipped: false,
      };
    } catch {
      // Back off for 15s when Python agent is offline so turns pay 0ms overhead
      pythonAgentOfflineUntil = Date.now() + 15_000;
      return { snippet: "", memoryMs: Date.now() - t0, skipped: false };
    }
  }

  function saveTurnToSqliteAsync(
    role: "user" | "assistant",
    content: string,
    provider: string,
    latencyMs?: number
  ): void {
    if (Date.now() < pythonAgentOfflineUntil) return;
    const clean = (content || "").trim();
    if (!clean) return;
    void fetch(`${PYTHON_AGENT_URL}/memory/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        conversation_id: "default",
        role,
        content: clean.slice(0, 2000),
        provider,
        latency_ms: latencyMs ?? null,
      }),
      signal: AbortSignal.timeout(1200),
    }).catch(() => {
      pythonAgentOfflineUntil = Date.now() + 15_000;
    });
  }

  async function proxyToPythonAgent(
    res: Response,
    agentPath: string,
    init?: RequestInit
  ): Promise<void> {
    try {
      const resp = await fetch(`${PYTHON_AGENT_URL}${agentPath}`, {
        ...init,
        signal: AbortSignal.timeout(12_000),
      });
      const text = await resp.text();
      res.status(resp.status);
      res.setHeader("Content-Type", resp.headers.get("content-type") || "application/json");
      res.send(text);
    } catch {
      res.status(503).json({
        online: false,
        error: "Python Desktop Agent is offline. Start it with: .venv\\Scripts\\python -m python_agent.main",
        agentUrl: PYTHON_AGENT_URL,
      });
    }
  }

  app.get("/api/jarvis/agent/health", (_req: Request, res: Response) => {
    void proxyToPythonAgent(res, "/health");
  });
  app.get("/api/jarvis/agent/windows/status", (_req: Request, res: Response) => {
    void proxyToPythonAgent(res, "/windows/status");
  });
  app.get("/api/jarvis/agent/windows/apps", (_req: Request, res: Response) => {
    void proxyToPythonAgent(res, "/windows/apps");
  });
  app.get("/api/jarvis/agent/tools", (_req: Request, res: Response) => {
    void proxyToPythonAgent(res, "/tools");
  });
  app.post("/api/jarvis/agent/tools/execute", (req: Request, res: Response) => {
    void proxyToPythonAgent(res, "/tools/execute", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req.body || {}),
    });
  });
  app.post("/api/jarvis/agent/tools/plan", (req: Request, res: Response) => {
    void proxyToPythonAgent(res, "/tools/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req.body || {}),
    });
  });
  app.get("/api/jarvis/agent/approvals", (req: Request, res: Response) => {
    const qs = typeof req.query.status === "string" ? `?status=${encodeURIComponent(req.query.status)}` : "";
    void proxyToPythonAgent(res, `/approvals${qs}`);
  });
  app.post("/api/jarvis/agent/approvals/:id", (req: Request, res: Response) => {
    void proxyToPythonAgent(res, `/approvals/${encodeURIComponent(String(req.params.id || ""))}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req.body || {}),
    });
  });
  app.get("/api/jarvis/agent/logs", (req: Request, res: Response) => {
    const limit = typeof req.query.limit === "string" ? req.query.limit : "40";
    void proxyToPythonAgent(res, `/logs?limit=${encodeURIComponent(limit)}`);
  });
  app.get("/api/jarvis/agent/integrations/status", (_req: Request, res: Response) => {
    void proxyToPythonAgent(res, "/integrations/status");
  });
  app.get("/api/jarvis/agent/memory/stats", (_req: Request, res: Response) => {
    void proxyToPythonAgent(res, "/memory/stats");
  });
  app.get("/api/jarvis/agent/memory/context", (req: Request, res: Response) => {
    const q = typeof req.query.q === "string" ? req.query.q : "";
    const limit = typeof req.query.limit === "string" ? req.query.limit : "10";
    void proxyToPythonAgent(res, `/memory/context?q=${encodeURIComponent(q)}&limit=${encodeURIComponent(limit)}`);
  });
  app.delete("/api/jarvis/agent/memory/conversations/:id", (req: Request, res: Response) => {
    void proxyToPythonAgent(res, `/memory/conversations/${encodeURIComponent(String(req.params.id || "default"))}`, {
      method: "DELETE",
    });
  });

  // 1. Live camera object recognition
  app.post("/api/jarvis/vision", async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        imageBase64?: string;
        mimeType?: string;
        question?: string;
        language?: string;
      };
      const rawBase64 = typeof body.imageBase64 === "string" ? body.imageBase64.trim() : "";
      if (!rawBase64) {
        res.status(400).json({ error: "Missing camera image data." });
        return;
      }
      const mimeType =
        body.mimeType === "image/png" || body.mimeType === "image/webp"
          ? body.mimeType
          : "image/jpeg";
      const targetLang = LANG_NAMES[body.language || "en"] || "English";
      const cleanBase64 = rawBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, "");
      const ai = getGeminiClient();

      const interaction = await createInteractionWithFallback(ai, {
        model: "gemini-helium",
        input: [
          { type: "image", mime_type: mimeType, data: cleanBase64 },
          {
            type: "text",
            text:
              body.question?.trim() ||
              `Identify the main object in front of the camera and reply in ${targetLang}.`,
          },
        ],
        system_instruction: `You are Jarvis, Sudharsan's warm female voice assistant. Identify objects in front of the camera and return JSON matching the schema. Write summary naturally in ${targetLang} (2-3 spoken sentences).`,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              objectName: { type: "string" },
              category: { type: "string" },
              summary: { type: "string" },
              keyDetails: { type: "array", items: { type: "string" } },
            },
            required: ["objectName", "category", "summary", "keyDetails"],
          },
        },
        generation_config: { thinking_level: "low" },
        store: false,
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || "{}") as {
        objectName?: string;
        category?: string;
        summary?: string;
        keyDetails?: string[];
      };

      res.json({
        objectName: parsed.objectName || "Object detected",
        category: parsed.category || "General",
        summary: parsed.summary || "Could not determine specific details.",
        keyDetails: Array.isArray(parsed.keyDetails) ? parsed.keyDetails.slice(0, 5) : [],
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 1b. Full-screen end-to-end multimodal analyzer (opened apps, browser tabs, running activities, issues & next steps)
  app.post("/api/jarvis/screen-analyze", async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        imageBase64?: string;
        mimeType?: string;
        question?: string;
        language?: string;
        geminiModel?: string;
      };
      const rawBase64 = typeof body.imageBase64 === "string" ? body.imageBase64.trim() : "";
      if (!rawBase64) {
        res.status(400).json({ error: "Missing screen capture image data." });
        return;
      }
      const mimeType =
        body.mimeType === "image/png" || body.mimeType === "image/webp"
          ? body.mimeType
          : "image/jpeg";
      const targetLang = LANG_NAMES[body.language || "en"] || "English";
      const cleanBase64 = rawBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, "");
      const ai = getGeminiClient();

      const preferredModels = buildModelFallbackChain(
        body.geminiModel && body.geminiModel !== "gemini-3.5-flash-lite"
          ? body.geminiModel
          : "gemini-helium"
      );

      const userPrompt = body.question?.trim()
        ? `Analyze this full screen capture end-to-end and answer: ${body.question.trim()}. Reply in ${targetLang}.`
        : `Analyze this entire screen capture end-to-end: identify the active foreground app/site, list every visible opened window, taskbar/dock app, and browser tab, describe all running activities/workflows/builds/media, flag any visible errors or warnings, and suggest practical next steps. Reply in ${targetLang}.`;

      const interaction = await createInteractionWithFallback(
        ai,
        {
          input: [
            { type: "image", mime_type: mimeType, data: cleanBase64 },
            { type: "text", text: userPrompt },
          ],
          system_instruction: `You are Jarvis, Sudharsan's warm female AI desktop & screen-vision companion. Inspect every corner of the shared screen carefully—window title bars, browser tabs, taskbar/dock icons, code/terminals, notifications, and active content. Return strict JSON matching the schema. Write summary naturally in ${targetLang} (2-4 crisp spoken sentences).`,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                activeApp: { type: "string" },
                summary: { type: "string" },
                openedWindowsAndTabs: { type: "array", items: { type: "string" } },
                runningActivities: { type: "array", items: { type: "string" } },
                detectedIssuesOrErrors: { type: "array", items: { type: "string" } },
                actionableNextSteps: { type: "array", items: { type: "string" } },
              },
              required: [
                "activeApp",
                "summary",
                "openedWindowsAndTabs",
                "runningActivities",
                "detectedIssuesOrErrors",
                "actionableNextSteps",
              ],
            },
          },
          generation_config: { thinking_level: "medium" },
          store: false,
        },
        { models: preferredModels, timeoutMs: 32000 }
      );

      const parsed = JSON.parse(interaction.output_text?.trim() || "{}") as {
        activeApp?: string;
        summary?: string;
        openedWindowsAndTabs?: string[];
        runningActivities?: string[];
        detectedIssuesOrErrors?: string[];
        actionableNextSteps?: string[];
      };

      res.json({
        activeApp: parsed.activeApp || "Desktop / Browser",
        summary: parsed.summary || "Analyzed the shared screen.",
        openedWindowsAndTabs: Array.isArray(parsed.openedWindowsAndTabs)
          ? parsed.openedWindowsAndTabs.map(String).slice(0, 15)
          : [],
        runningActivities: Array.isArray(parsed.runningActivities)
          ? parsed.runningActivities.map(String).slice(0, 12)
          : [],
        detectedIssuesOrErrors: Array.isArray(parsed.detectedIssuesOrErrors)
          ? parsed.detectedIssuesOrErrors.map(String).slice(0, 10)
          : [],
        actionableNextSteps: Array.isArray(parsed.actionableNextSteps)
          ? parsed.actionableNextSteps.map(String).slice(0, 8)
          : [],
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 2. Bidirectional 5-language translator (EN, TA, ML, KN, HI)
  app.post("/api/jarvis/translate", async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        text?: string;
        fromLang?: string;
        toLang?: string;
      };
      const text = typeof body.text === "string" ? body.text.trim() : "";
      if (!text) {
        res.status(400).json({ error: "Please enter or speak text to translate." });
        return;
      }
      const fromName = LANG_NAMES[body.fromLang || "en"] || "English";
      const toName = LANG_NAMES[body.toLang || "ta"] || "Tamil (தமிழ்)";
      const ai = getGeminiClient();

      const interaction = await createInteractionWithFallback(ai, {
        model: "gemini-helium",
        input: `Translate from ${fromName} to ${toName}:\n\n${text}`,
        system_instruction:
          "You are a precise, natural translator specializing in English, Tamil, Malayalam, Kannada, and Hindi. Return JSON with translatedText (natural native script) and pronunciation (simple Romanized pronunciation guide for spoken practice).",
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              translatedText: { type: "string" },
              pronunciation: { type: "string" },
            },
            required: ["translatedText"],
          },
        },
        generation_config: { thinking_level: "low" },
        store: false,
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || "{}") as {
        translatedText?: string;
        pronunciation?: string;
      };

      res.json({
        translatedText: parsed.translatedText || "",
        pronunciation: parsed.pronunciation || "",
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 3. Tamil Nadu Land Legal Documentation Study & Brain Ingestion
  app.post("/api/jarvis/study", async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as { topic?: string; language?: string };
      const topic = typeof body.topic === "string" ? body.topic.trim() : "";
      if (!topic) {
        res.status(400).json({ error: "Please enter a Tamil Nadu land legal topic to study." });
        return;
      }
      const targetLang = LANG_NAMES[body.language || "en"] || "English";
      const ai = getGeminiClient();

      const interaction = await createInteractionWithFallback(ai, {
        model: "gemini-helium",
        input: `Research official Tamil Nadu land legal documentation process for: ${topic}. Provide accurate step-by-step guidance referencing TNREGINET, eservices.tn.gov.in, or official Tamil Nadu government rules, plus recommended YouTube search queries. Respond in ${targetLang}.`,
        system_instruction:
          "You are Jarvis's legal documentation researcher for Tamil Nadu real estate and land records. Use Google Search to verify official portals and rules. Return structured JSON matching the schema. Always remind users to consult a qualified Tamil Nadu property advocate for final legal verification.",
        tools: [{ type: "google_search" as const }],
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              topic: { type: "string" },
              summary: { type: "string" },
              steps: { type: "array", items: { type: "string" } },
              documentsRequired: { type: "array", items: { type: "string" } },
              officialPortalUrl: { type: "string" },
              officialPortalLabel: { type: "string" },
              videoQueries: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    title: { type: "string" },
                    query: { type: "string" },
                    reason: { type: "string" },
                  },
                  required: ["title", "query"],
                },
              },
            },
            required: ["topic", "summary", "steps", "documentsRequired"],
          },
        },
        generation_config: { thinking_level: "low" },
        store: false,
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || "{}") as {
        topic?: string;
        summary?: string;
        steps?: string[];
        documentsRequired?: string[];
        officialPortalUrl?: string;
        officialPortalLabel?: string;
        videoQueries?: Array<{ title?: string; query?: string; reason?: string }>;
      };

      const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
      const sources = extractSources(steps);

      const videos = (parsed.videoQueries || []).slice(0, 4).map((v) => {
        const q = String(v.query || v.title || topic).trim();
        return {
          title: String(v.title || q),
          query: q,
          url: `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
          reason: v.reason ? String(v.reason) : undefined,
        };
      });

      res.json({
        topic: parsed.topic || topic,
        summary: parsed.summary || "",
        steps: Array.isArray(parsed.steps) ? parsed.steps : [],
        documentsRequired: Array.isArray(parsed.documentsRequired)
          ? parsed.documentsRequired
          : [],
        officialPortalUrl:
          parsed.officialPortalUrl && /^https?:\/\//i.test(parsed.officialPortalUrl)
            ? parsed.officialPortalUrl
            : "https://tnreginet.gov.in/portal/",
        officialPortalLabel: parsed.officialPortalLabel || "TNREGINET Portal",
        videos,
        sources,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 4. Windows Laptop Multi-Step App Automation Planner & Script Generator
  app.post("/api/jarvis/windows-plan", async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as { command?: string };
      const command = typeof body.command === "string" ? body.command.trim() : "";
      if (!command) {
        res.status(400).json({ error: "Please enter a Windows app command." });
        return;
      }
      const ai = getGeminiClient();

      const interaction = await createInteractionWithFallback(ai, {
        model: "gemini-helium",
        input: `Create a safe step-by-step Windows laptop automation plan and script for: "${command}". Include a direct web/protocol launchUrl if applicable (for WhatsApp messaging use https://web.whatsapp.com/send?text=...; for VS Code use vscode://; for Mail use mailto:; for Windows Settings use ms-settings:).`,
        system_instruction:
          "You are Jarvis's Windows desktop automation engineer. Produce a clear step-by-step workflow and a safe, commented PowerShell or Python (pyautogui/webbrowser) script the user can inspect and run locally on their Windows laptop. Never include destructive file deletion, password stealing, or silent background execution.",
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              appName: { type: "string" },
              goal: { type: "string" },
              steps: { type: "array", items: { type: "string" } },
              launchUrl: { type: "string" },
              launchLabel: { type: "string" },
              scriptLanguage: { type: "string" },
              scriptCode: { type: "string" },
              summary: { type: "string" },
            },
            required: ["appName", "goal", "steps", "scriptLanguage", "scriptCode", "summary"],
          },
        },
        generation_config: { thinking_level: "low" },
        store: false,
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || "{}") as {
        appName?: string;
        goal?: string;
        steps?: string[];
        launchUrl?: string;
        launchLabel?: string;
        scriptLanguage?: string;
        scriptCode?: string;
        summary?: string;
      };

      res.json({
        appName: parsed.appName || "Windows App",
        goal: parsed.goal || command,
        steps: Array.isArray(parsed.steps) ? parsed.steps : [],
        launchUrl: parsed.launchUrl || "",
        launchLabel: parsed.launchLabel || `Launch ${parsed.appName || "app"}`,
        scriptLanguage: parsed.scriptLanguage === "python" ? "python" : "powershell",
        scriptCode: parsed.scriptCode || "",
        summary: parsed.summary || "Windows action plan ready.",
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 5. Line-by-Line Open-Source Code Builder
  app.post("/api/jarvis/code-explain", async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        prompt?: string;
        language?: string;
        explainLang?: string;
      };
      const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
      if (!prompt) {
        res.status(400).json({ error: "Please describe the code you want to build." });
        return;
      }
      const codeLang = body.language || "TypeScript";
      const explainLangName = LANG_NAMES[body.explainLang || "en"] || "English";
      const ai = getGeminiClient();

      const interaction = await createInteractionWithFallback(ai, {
        model: "gemini-helium",
        input: `Build clean, idiomatic ${codeLang} code for: ${prompt}. Reference established open-source libraries or official documentation, and provide a clear line-by-line explanation written in ${explainLangName}.`,
        system_instruction:
          "You are Jarvis, a senior open-source software engineer and patient mentor for Sudharsan. Use Google Search when helpful to reference real official open-source docs or GitHub repos. Return JSON matching the schema with clean code and concise line-by-line explanations.",
        tools: [{ type: "google_search" as const }],
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              title: { type: "string" },
              language: { type: "string" },
              summary: { type: "string" },
              code: { type: "string" },
              lineByLine: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    line: { type: "string" },
                    explanation: { type: "string" },
                  },
                  required: ["line", "explanation"],
                },
              },
            },
            required: ["title", "language", "summary", "code", "lineByLine"],
          },
        },
        generation_config: { thinking_level: "low" },
        store: false,
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || "{}") as {
        title?: string;
        language?: string;
        summary?: string;
        code?: string;
        lineByLine?: Array<{ line?: string; explanation?: string }>;
      };

      const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
      const references = extractSources(steps);

      res.json({
        title: parsed.title || "Code build",
        language: parsed.language || codeLang,
        summary: parsed.summary || "",
        code: parsed.code || "",
        lineByLine: Array.isArray(parsed.lineByLine)
          ? parsed.lineByLine.map((entry) => ({
              line: String(entry.line || ""),
              explanation: String(entry.explanation || ""),
            }))
          : [],
        references,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 6. Close Buddy Generator (Motivation Quotes, Love Stories, Warm Suggestions)
  app.post("/api/jarvis/buddy", async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        mode?: "quote" | "love_story" | "suggestion";
        mood?: string;
        language?: string;
      };
      const mode = body.mode || "quote";
      const mood = typeof body.mood === "string" ? body.mood.trim() : "";
      const targetLang = LANG_NAMES[body.language || "en"] || "English";
      const ai = getGeminiClient();

      const promptByMode: Record<string, string> = {
        quote: `Write one deeply encouraging, original motivational quote and a warm 2-sentence buddy note for Sudharsan${mood ? ` who feels: ${mood}` : ""}. Respond in ${targetLang}.`,
        love_story: `Tell a heartwarming, tasteful, original short love story (around 120-160 words) with a sweet ending and a gentle reflection for Sudharsan${mood ? ` about: ${mood}` : ""}. Respond in ${targetLang}.`,
        suggestion: `As Sudharsan's close, caring best friend, share 3 warm, practical life or mindset suggestions${mood ? ` for: ${mood}` : " to make today joyful and focused"}. Respond in ${targetLang}.`,
      };

      const interaction = await createInteractionWithFallback(ai, {
        model: "gemini-helium",
        input: promptByMode[mode] || promptByMode.quote,
        system_instruction:
          "You are Jarvis, Sudharsan's loyal, caring, upbeat female best friend. Speak warmly, genuinely, and kindly. Return clean JSON matching the schema.",
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              title: { type: "string" },
              content: { type: "string" },
              note: { type: "string" },
            },
            required: ["title", "content"],
          },
        },
        generation_config: { thinking_level: "low" },
        store: false,
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || "{}") as {
        title?: string;
        content?: string;
        note?: string;
      };

      res.json({
        title: parsed.title || "For you, Sudharsan",
        content: parsed.content || "",
        note: parsed.note || "",
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 7. Safe self-code update / custom skill draft generator
  app.post("/api/jarvis/code", async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        request?: string;
        existingSkills?: Array<{ name?: string; triggerPhrase?: string }>;
      };
      const userRequest = typeof body.request === "string" ? body.request.trim() : "";
      if (!userRequest) {
        res.status(400).json({ error: "Please describe the skill or code update you want." });
        return;
      }

      const ai = getGeminiClient();
      const existingList = Array.isArray(body.existingSkills)
        ? body.existingSkills
            .map((s) => `- ${s.name || "Skill"} ("${s.triggerPhrase || ""}")`)
            .join("\n")
        : "";

      const interaction = await createInteractionWithFallback(ai, {
        model: "gemini-helium",
        input: [
          `User request for self-code update / new Jarvis skill:\n${userRequest}`,
          existingList ? `Existing local skills:\n${existingList}` : "",
        ]
          .filter(Boolean)
          .join("\n\n"),
        system_instruction:
          "You are Jarvis's self-update code architect. Propose a safe, reviewable local skill update matching the JSON schema. For actionType, pick 'speak', 'open_url', or 'open_view' (voice, buddy, translator, camera, land, health, jobs, windows, code, contacts, tasks, notes, timers, settings).",
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              name: { type: "string" },
              triggerPhrase: { type: "string" },
              actionType: { type: "string" },
              actionValue: { type: "string" },
              description: { type: "string" },
              codeSnippet: { type: "string" },
              summary: { type: "string" },
            },
            required: ["name", "triggerPhrase", "actionType", "actionValue", "description", "codeSnippet", "summary"],
          },
        },
        generation_config: { thinking_level: "low" },
        store: false,
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || "{}") as {
        name?: string;
        triggerPhrase?: string;
        actionType?: string;
        actionValue?: string;
        description?: string;
        codeSnippet?: string;
        summary?: string;
      };

      const actionType =
        parsed.actionType === "open_url" || parsed.actionType === "open_view"
          ? parsed.actionType
          : "speak";

      res.json({
        name: parsed.name || "Custom Skill",
        triggerPhrase: parsed.triggerPhrase || "",
        actionType,
        actionValue: parsed.actionValue || "",
        description: parsed.description || "",
        codeSnippet: parsed.codeSnippet || "",
        summary: parsed.summary || "Drafted a new skill update for your review.",
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 8. Check local Ollama connection & installed models
  app.post("/api/jarvis/ollama/status", async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as { ollamaUrl?: string; ollamaModel?: string };
      const rawUrl = (body.ollamaUrl || "http://localhost:11434").trim().replace(/\/+$/, "");
      if (!/^https?:\/\//i.test(rawUrl)) {
        res.status(400).json({ error: "Ollama URL must start with http:// or https://." });
        return;
      }
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      try {
        const resp = await fetch(`${rawUrl}/api/tags`, { signal: controller.signal });
        if (!resp.ok) {
          throw new Error(`Ollama returned HTTP ${resp.status}`);
        }
        const data = (await resp.json()) as { models?: Array<{ name?: string }> };
        const models = Array.isArray(data.models)
          ? data.models.map((m) => String(m.name || "")).filter(Boolean)
          : [];
        if (models.length > 0) {
          const target =
            body.ollamaModel && models.includes(body.ollamaModel) ? body.ollamaModel : models[0];
          void warmOllamaModel(rawUrl, target);
        }
        res.json({ ok: true, url: rawUrl, models });
      } finally {
        clearTimeout(timeout);
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.name === "AbortError"
          ? "Timed out connecting to Ollama. Make sure Ollama is running locally and Jarvis is opened from your local VS Code server."
          : "Could not reach Ollama at that URL. When using the cloud preview, run Jarvis locally in VS Code (`npm run dev`) to connect to http://localhost:11434.";
      res.status(503).json({ ok: false, error: msg, models: [] });
    }
  });

  // 9. Professor Learning Mode (Python, Power BI, SQL, or custom topics)
  app.post("/api/jarvis/professor", async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        track?: string;
        topic?: string;
        level?: string;
        language?: string;
        completedTitles?: string[];
      };
      const track = (body.track || "Python").trim();
      const level = (body.level || "Beginner").trim();
      const customTopic = (body.topic || "").trim();
      const targetLang = LANG_NAMES[body.language || "en"] || "English";
      const completedList = Array.isArray(body.completedTitles)
        ? body.completedTitles.slice(0, 12).join(", ")
        : "";
      const ai = getGeminiClient();

      const prompt = customTopic
        ? `Teach Sudharsan a ${level} ${track} lesson specifically on: "${customTopic}". Explain clearly in ${targetLang} with real runnable code/query/DAX example, step-by-step walkthrough, a hands-on practice task, a 4-option multiple choice quiz, and 2 YouTube study search queries.`
        : `Teach Sudharsan the next essential ${level} ${track} lesson (skip already covered topics: ${completedList || "none"}). Explain clearly in ${targetLang} with real runnable code/query/DAX example, step-by-step walkthrough, a hands-on practice task, a 4-option multiple choice quiz, and 2 YouTube study search queries.`;

      const interaction = await createInteractionWithFallback(ai, {
        model: "gemini-helium",
        input: prompt,
        system_instruction:
          "You are Professor Jarvis, a patient, inspiring university professor teaching Sudharsan Python, Power BI, SQL, and software skills. Use practical real-world examples and clear encouraging language. Return clean JSON matching the schema.",
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              title: { type: "string" },
              summary: { type: "string" },
              explanation: { type: "string" },
              codeExample: { type: "string" },
              codeLanguage: { type: "string" },
              steps: { type: "array", items: { type: "string" } },
              practiceTask: { type: "string" },
              quizQuestion: { type: "string" },
              quizOptions: { type: "array", items: { type: "string" } },
              quizAnswerIndex: { type: "number" },
              quizExplanation: { type: "string" },
              videoQueries: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    title: { type: "string" },
                    query: { type: "string" },
                    reason: { type: "string" },
                  },
                  required: ["title", "query"],
                },
              },
            },
            required: ["title", "summary", "explanation", "codeExample", "steps", "practiceTask", "quizQuestion", "quizOptions", "quizAnswerIndex"],
          },
        },
        generation_config: { thinking_level: "low" },
        store: false,
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || "{}") as {
        title?: string;
        summary?: string;
        explanation?: string;
        codeExample?: string;
        codeLanguage?: string;
        steps?: string[];
        practiceTask?: string;
        quizQuestion?: string;
        quizOptions?: string[];
        quizAnswerIndex?: number;
        quizExplanation?: string;
        videoQueries?: Array<{ title?: string; query?: string; reason?: string }>;
      };

      const videos = (parsed.videoQueries || []).slice(0, 3).map((v) => {
        const q = String(v.query || v.title || `${track} tutorial`).trim();
        return {
          title: String(v.title || q),
          query: q,
          url: `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
          reason: v.reason ? String(v.reason) : undefined,
        };
      });

      res.json({
        track,
        level: level === "Intermediate" || level === "Advanced" ? level : "Beginner",
        title: parsed.title || `${track} Lesson`,
        summary: parsed.summary || "",
        explanation: parsed.explanation || "",
        codeExample: parsed.codeExample || "",
        codeLanguage:
          parsed.codeLanguage ||
          (track.toLowerCase().includes("sql")
            ? "sql"
            : track.toLowerCase().includes("power")
            ? "dax"
            : "python"),
        steps: Array.isArray(parsed.steps) ? parsed.steps : [],
        practiceTask: parsed.practiceTask || "",
        quizQuestion: parsed.quizQuestion || "",
        quizOptions: Array.isArray(parsed.quizOptions) ? parsed.quizOptions.slice(0, 4) : [],
        quizAnswerIndex:
          typeof parsed.quizAnswerIndex === "number" ? parsed.quizAnswerIndex : 0,
        quizExplanation: parsed.quizExplanation || "",
        videos,
        sources: [],
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 10. Package / Knowledge Self-Update & VS Code Patch Generator
  app.post("/api/jarvis/package-update", async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as { topic?: string; language?: string };
      const topic = typeof body.topic === "string" ? body.topic.trim() : "";
      if (!topic) {
        res.status(400).json({ error: "Please specify what knowledge or package Jarvis should update." });
        return;
      }
      const targetLang = LANG_NAMES[body.language || "en"] || "English";
      const ai = getGeminiClient();

      const interaction = await createInteractionWithFallback(ai, {
        model: "gemini-helium",
        input: `Sudharsan asked Jarvis to "update your package" to learn and support: "${topic}". Research the latest accurate facts or official open-source package/library via Google Search. Provide: (1) a concise spoken summary in ${targetLang}, (2) a detailed reusable knowledgeNote Jarvis will store in her local brain, (3) a suggested VS Code file path under src/skills/, (4) an optional npm install command if an open-source package applies (empty string otherwise), (5) a clean TypeScript module codePatch Sudharsan can inspect and paste into VS Code, and (6) a short skillName and triggerPhrase.`,
        system_instruction:
          "You are Jarvis's self-update package engineer. Use Google Search to verify official packages and accurate facts. Return clean JSON matching the schema. Never include destructive commands or secrets.",
        tools: [{ type: "google_search" as const }],
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              topic: { type: "string" },
              summary: { type: "string" },
              knowledgeNote: { type: "string" },
              targetFilePath: { type: "string" },
              installCommand: { type: "string" },
              codePatch: { type: "string" },
              skillName: { type: "string" },
              triggerPhrase: { type: "string" },
            },
            required: ["topic", "summary", "knowledgeNote", "targetFilePath", "codePatch", "skillName", "triggerPhrase"],
          },
        },
        generation_config: { thinking_level: "low" },
        store: false,
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || "{}") as {
        topic?: string;
        summary?: string;
        knowledgeNote?: string;
        targetFilePath?: string;
        installCommand?: string;
        codePatch?: string;
        skillName?: string;
        triggerPhrase?: string;
      };
      const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
      res.json({
        topic: parsed.topic || topic,
        summary: parsed.summary || "",
        knowledgeNote: parsed.knowledgeNote || "",
        targetFilePath: parsed.targetFilePath || "src/skills/customSkill.ts",
        installCommand: parsed.installCommand || "",
        codePatch: parsed.codePatch || "",
        skillName: parsed.skillName || topic,
        triggerPhrase: parsed.triggerPhrase || topic.toLowerCase(),
        sources: extractSources(steps),
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 11. Job Auto-Apply Local Cursor/Mouse Script Generator (safe Python pyautogui)
  app.post("/api/jarvis/job-apply-script", async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        role?: string;
        location?: string;
        portalUrl?: string;
        fullName?: string;
        email?: string;
        phone?: string;
        skills?: string;
        resumePath?: string;
      };
      const role = (body.role || "Software Developer").trim();
      const location = (body.location || "Remote").trim();
      const portalUrl =
        body.portalUrl && /^https?:\/\//i.test(body.portalUrl)
          ? body.portalUrl
          : `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(role)}&location=${encodeURIComponent(location)}`;
      const fullName = (body.fullName || "Sudharsan").trim();
      const email = (body.email || "").trim();
      const phone = (body.phone || "").trim();
      const skills = (body.skills || "Python, SQL, Power BI").trim();
      const resumePath = (body.resumePath || "C:\\Users\\Sudharsan\\Documents\\Resume.pdf").trim();

      const script = `# Jarvis Safe Job Auto-Apply Assistant (Python + pyautogui + pyperclip)
# Install requirements once in VS Code terminal:
#   pip install pyautogui pyperclip
# Safety: Move your mouse cursor to the TOP-LEFT corner of your screen to STOP immediately!

import time
import webbrowser
import pyautogui
import pyperclip

pyautogui.FAILSAFE = True
pyautogui.PAUSE = 0.6

PROFILE = {
    "full_name": ${JSON.stringify(fullName)},
    "email": ${JSON.stringify(email)},
    "phone": ${JSON.stringify(phone)},
    "role": ${JSON.stringify(role)},
    "location": ${JSON.stringify(location)},
    "skills": ${JSON.stringify(skills)},
    "resume_path": ${JSON.stringify(resumePath)},
}

PORTAL_URL = ${JSON.stringify(portalUrl)}

def paste_value(label: str, value: str):
    if not value:
        return
    input(f"\\n[Cursor Ready] Click inside the '{label}' field, then press ENTER here to paste...")
    pyperclip.copy(value)
    time.sleep(0.3)
    pyautogui.hotkey("ctrl", "v")
    print(f"Pasted {label}.")

def main():
    print("Opening job portal:", PORTAL_URL)
    webbrowser.open(PORTAL_URL)
    print("\\nSign in to your account and open the job application form.")
    input("Press ENTER when you are ready for Jarvis to assist with cursor typing...")

    paste_value("Full Name", PROFILE["full_name"])
    paste_value("Email", PROFILE["email"])
    paste_value("Phone", PROFILE["phone"])
    paste_value("Skills / Summary", f"Applying for {PROFILE['role']}. Key skills: {PROFILE['skills']}.")

    if PROFILE["resume_path"]:
        pyperclip.copy(PROFILE["resume_path"])
        print(f"\\nResume path copied to clipboard: {PROFILE['resume_path']}")
        print("Click 'Upload Resume' and press Ctrl+V in the file dialog.")

    print("\\nDone! Please review every field carefully before clicking Submit yourself.")

if __name__ == "__main__":
    main()
`;
      res.json({
        filename: `jarvis-apply-${role.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "job"}.py`,
        portalUrl,
        script,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 12. Primary voice agent turn (supports Cloud Gemini OR Local Ollama)
  // Live Gold, Silver & USD/INR API proxy (free no-key endpoints with 60s cache)
  let cachedGold: { data: Record<string, unknown>; expiresAt: number } | null = null;

  app.get("/api/jarvis/finance/live", async (req: Request, res: Response) => {
    try {
      const forceRefresh = req.query.refresh === "1" || req.query.force === "true";
      if (!forceRefresh && cachedGold && Date.now() < cachedGold.expiresAt) {
        res.json({ ...cachedGold.data, cached: true });
        return;
      }

      const [goldRes, silverRes, forexRes] = await Promise.all([
        fetch("https://api.gold-api.com/price/XAU", { signal: AbortSignal.timeout(7000) }),
        fetch("https://api.gold-api.com/price/XAG", { signal: AbortSignal.timeout(7000) }),
        fetch("https://open.er-api.com/v6/latest/USD", { signal: AbortSignal.timeout(7000) }),
      ]);

      if (!goldRes.ok || !forexRes.ok) {
        res.status(502).json({
          error: "Could not fetch live gold or forex data right now. Try again shortly.",
        });
        return;
      }

      const goldData = (await goldRes.json()) as { price?: number; updatedAt?: string };
      const silverData = silverRes.ok
        ? ((await silverRes.json()) as { price?: number })
        : { price: 0 };
      const forexData = (await forexRes.json()) as {
        rates?: { INR?: number };
        time_last_update_utc?: string;
      };

      const xauUsdPerOz = Number(goldData.price || 0);
      const xagUsdPerOz = Number(silverData.price || 0);
      const usdToInr = Number(forexData.rates?.INR || 0);
      if (!xauUsdPerOz || !usdToInr) {
        res.status(502).json({ error: "Upstream live pricing API returned incomplete data." });
        return;
      }

      const GRAMS_PER_TROY_OZ = 31.1035;
      const gold24kPerGramInr = (xauUsdPerOz * usdToInr) / GRAMS_PER_TROY_OZ;
      const gold22kPerGramInr = gold24kPerGramInr * (22 / 24);
      const gold18kPerGramInr = gold24kPerGramInr * (18 / 24);
      const silverPerGramInr = xagUsdPerOz > 0 ? (xagUsdPerOz * usdToInr) / GRAMS_PER_TROY_OZ : 0;

      const payload = {
        xauUsdPerOz: Number(xauUsdPerOz.toFixed(2)),
        xagUsdPerOz: Number(xagUsdPerOz.toFixed(2)),
        usdToInr: Number(usdToInr.toFixed(4)),
        gold24kPerGramInr: Number(gold24kPerGramInr.toFixed(2)),
        gold22kPerGramInr: Number(gold22kPerGramInr.toFixed(2)),
        gold18kPerGramInr: Number(gold18kPerGramInr.toFixed(2)),
        gold24kPer10gInr: Number((gold24kPerGramInr * 10).toFixed(2)),
        gold22kPerSovereign8gInr: Number((gold22kPerGramInr * 8).toFixed(2)),
        silverPerGramInr: Number(silverPerGramInr.toFixed(2)),
        silverPerKgInr: Number((silverPerGramInr * 1000).toFixed(2)),
        goldUpdatedAt: goldData.updatedAt || new Date().toISOString(),
        forexUpdatedAt: forexData.time_last_update_utc || new Date().toISOString(),
        fetchedAt: Date.now(),
        sources: [
          "https://api.gold-api.com/price/XAU",
          "https://api.gold-api.com/price/XAG",
          "https://open.er-api.com/v6/latest/USD",
        ],
        note: "International spot price converted using live USD/INR. Local Indian jeweler retail rates add import duty, 3% GST, and making charges.",
      };

      cachedGold = { data: payload, expiresAt: Date.now() + 60_000 };
      res.json(payload);
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? `Live finance feed unavailable: ${err.message}`
            : "Live finance feed unavailable.",
      });
    }
  });

  // Live Finance & Retail Gold Rate Q&A via Google Search grounding
  app.post("/api/jarvis/finance/brief", async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as { query?: string; language?: string };
      const query = (body.query || "").trim();
      if (!query) {
        res.status(400).json({ error: "Please enter a gold or finance question." });
        return;
      }
      const targetLang = LANG_NAMES[body.language || "en"] || "English";
      const ai = getGeminiClient();

      const interaction = await createInteractionWithFallback(ai, {
        model: "gemini-helium",
        input: `Answer this gold/silver/finance question clearly using up-to-date live search data. Respond in ${targetLang}. Mention key numbers, Chennai/India retail context when relevant, and add a brief 1-line note that this is informational, not personal financial advice.\nQuestion: ${query}`,
        tools: [{ type: "google_search" }],
        generation_config: { thinking_level: "low" },
        store: false,
      });

      const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
      res.json({
        answer: (interaction.output_text || "").trim(),
        sources: extractSources(steps),
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Cooking Intel structured recipe generator
  app.post("/api/jarvis/cooking", async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        query?: string;
        cuisine?: string;
        servings?: string;
        language?: string;
      };
      const query = (body.query || "").trim();
      if (!query) {
        res.status(400).json({ error: "Please enter a dish name or available ingredients." });
        return;
      }
      const cuisine = (body.cuisine || "South Indian / Tamil").trim();
      const servings = (body.servings || "2-3 servings").trim();
      const targetLang = LANG_NAMES[body.language || "en"] || "English";

      const ai = getGeminiClient();
      const interaction = await createInteractionWithFallback(ai, {
        model: "gemini-helium",
        input: `Create a practical, tasty, authentic recipe for: "${query}".
Preferred cuisine/style: ${cuisine}
Servings: ${servings}
Language for title, summary, ingredients, steps, chefTips, and nutritionNote: ${targetLang}.
Keep youtubeQuery in simple English for YouTube search.`,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              title: { type: "string" },
              cuisine: { type: "string" },
              prepTime: { type: "string" },
              cookTime: { type: "string" },
              servings: { type: "string" },
              difficulty: { type: "string" },
              summary: { type: "string" },
              ingredients: { type: "array", items: { type: "string" } },
              steps: { type: "array", items: { type: "string" } },
              chefTips: { type: "array", items: { type: "string" } },
              nutritionNote: { type: "string" },
              youtubeQuery: { type: "string" },
            },
            required: [
              "title",
              "cuisine",
              "prepTime",
              "cookTime",
              "servings",
              "difficulty",
              "summary",
              "ingredients",
              "steps",
              "chefTips",
              "nutritionNote",
              "youtubeQuery",
            ],
          },
        },
        generation_config: { thinking_level: "low" },
        store: false,
      });

      const parsed = JSON.parse((interaction.output_text || "{}").trim()) as Record<string, unknown>;
      const ytQ = String(parsed.youtubeQuery || `${query} recipe`).trim();
      res.json({
        title: String(parsed.title || query),
        cuisine: String(parsed.cuisine || cuisine),
        prepTime: String(parsed.prepTime || "15 min"),
        cookTime: String(parsed.cookTime || "20 min"),
        servings: String(parsed.servings || servings),
        difficulty: String(parsed.difficulty || "Easy"),
        summary: String(parsed.summary || ""),
        ingredients: Array.isArray(parsed.ingredients) ? parsed.ingredients.map(String) : [],
        steps: Array.isArray(parsed.steps) ? parsed.steps.map(String) : [],
        chefTips: Array.isArray(parsed.chefTips) ? parsed.chefTips.map(String) : [],
        nutritionNote: String(parsed.nutritionNote || ""),
        videos: [
          {
            title: `${ytQ} (Tutorial)`,
            query: ytQ,
            url: `https://www.youtube.com/results?search_query=${encodeURIComponent(ytQ)}`,
          },
          {
            title: `${ytQ} Tamil/South Indian style`,
            query: `${ytQ} tamil cooking`,
            url: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${ytQ} tamil cooking`)}`,
          },
        ],
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Multi-language Video Summarizer (uploaded video file OR YouTube/video link)
  app.post("/api/jarvis/video-summarize", async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        videoBase64?: string;
        mimeType?: string;
        fileName?: string;
        videoUrl?: string;
        focusPrompt?: string;
      };

      const videoBase64 = (body.videoBase64 || "").trim();
      const mimeType = (body.mimeType || "video/mp4").trim();
      const videoUrl = (body.videoUrl || "").trim();
      const focusPrompt = (body.focusPrompt || "").trim();

      if (!videoBase64 && !videoUrl) {
        res.status(400).json({
          error: "Please upload a video file or paste a video link (YouTube/web URL).",
        });
        return;
      }

      if (videoUrl && !/^https?:\/\//i.test(videoUrl)) {
        res.status(400).json({ error: "Video URL must start with http:// or https://." });
        return;
      }

      const ai = getGeminiClient();
      const langBlockSchema = {
        type: "object",
        properties: {
          summary: { type: "string" },
          keyTakeaways: { type: "array", items: { type: "string" } },
          timelineHighlights: { type: "array", items: { type: "string" } },
        },
        required: ["summary", "keyTakeaways", "timelineHighlights"],
      };

      const outputSchema = {
        type: "object",
        properties: {
          title: { type: "string" },
          summaries: {
            type: "object",
            properties: {
              en: langBlockSchema,
              ta: langBlockSchema,
              ml: langBlockSchema,
              kn: langBlockSchema,
              hi: langBlockSchema,
            },
            required: ["en", "ta", "ml", "kn", "hi"],
          },
        },
        required: ["title", "summaries"],
      };

      const instructionText = `Carefully understand this video${
        focusPrompt ? ` with special focus on: ${focusPrompt}` : ""
      }. Produce accurate, clear summaries in ALL 5 languages:
- en (English)
- ta (Tamil in native தமிழ் script)
- ml (Malayalam in native മലയാളം script)
- kn (Kannada in native ಕನ್ನಡ script)
- hi (Hindi in native हिन्दी script)
For each language include:
- summary: 2 to 4 crisp, easy-to-speak sentences
- keyTakeaways: 3 to 5 bullet points
- timelineHighlights: 3 to 5 ordered moments/topics covered in the video.
If a shared link cannot be directly streamed, use available page/search context honestly and note clearly in the summary if only metadata/title context was accessible.`;

      let interaction;
      let sources: Array<{ url: string; title?: string }> = [];

      if (videoBase64) {
        const cleanMime = mimeType.startsWith("video/") ? mimeType : "video/mp4";
        interaction = await createInteractionWithFallback(
          ai,
          {
            input: [
              {
                type: "video",
                mime_type: cleanMime,
                data: videoBase64,
              },
              {
                type: "text",
                text: instructionText,
              },
            ],
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema: outputSchema,
            },
            generation_config: { thinking_level: "low" },
            store: false,
          },
          { timeoutMs: 45000 }
        );
      } else {
        // URL path: use google_search + url_context to inspect YouTube/web video info
        const step1 = await createInteractionWithFallback(
          ai,
          {
            input: `Inspect and understand this video URL thoroughly (title, creator, transcript/description/topic/main points): ${videoUrl}\n${
              focusPrompt ? `User focus: ${focusPrompt}` : ""
            }`,
            tools: [{ type: "google_search" }],
            generation_config: { thinking_level: "low" },
            store: false,
          },
          { timeoutMs: 35000 }
        );
        const step1Steps = Array.isArray(step1.steps) ? step1.steps : [];
        sources = extractSources(step1Steps);
        const contextText = (step1.output_text || "").trim();

        interaction = await createInteractionWithFallback(ai, {
          model: "gemini-helium",
          input: `Video URL: ${videoUrl}\nGathered video context:\n${contextText || "(limited context available)"}\n\n${instructionText}`,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: outputSchema,
          },
          generation_config: { thinking_level: "low" },
          store: false,
        });
      }

      const rawText = (interaction.output_text || "{}").trim();
      const parsed = JSON.parse(rawText) as {
        title?: string;
        summaries?: Record<
          string,
          { summary?: string; keyTakeaways?: string[]; timelineHighlights?: string[] }
        >;
      };

      const normalizeBlock = (k: string) => {
        const b = parsed.summaries?.[k];
        return {
          summary: String(b?.summary || ""),
          keyTakeaways: Array.isArray(b?.keyTakeaways) ? b!.keyTakeaways.map(String) : [],
          timelineHighlights: Array.isArray(b?.timelineHighlights)
            ? b!.timelineHighlights.map(String)
            : [],
        };
      };

      res.json({
        title: String(parsed.title || body.fileName || "Video Summary"),
        sourceLabel: videoBase64 ? body.fileName || "Uploaded video" : videoUrl,
        sourceType: videoBase64 ? "upload" : "url",
        sourceUrl: videoUrl || undefined,
        summaries: {
          en: normalizeBlock("en"),
          ta: normalizeBlock("ta"),
          ml: normalizeBlock("ml"),
          kn: normalizeBlock("kn"),
          hi: normalizeBlock("hi"),
        },
        sources,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Deep Research + Exportable Report Generator (ported concept from Ollama_Friday_ai)
  app.post("/api/jarvis/research", async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        query?: string;
        officialTnreginetOnly?: boolean;
        language?: string;
      };
      const query = (body.query || "").trim();
      if (!query) {
        res.status(400).json({ error: "Please enter a research topic or question." });
        return;
      }
      const officialOnly = Boolean(body.officialTnreginetOnly);
      const targetLang = LANG_NAMES[body.language || "en"] || "English";
      const ai = getGeminiClient();

      const searchPrompt = officialOnly
        ? `Research using official Tamil Nadu Registration Department pages (site:tnreginet.gov.in): ${query}. Gather accurate procedures, documents, portals, and limitations. Note clearly that this is general public information, not legal advice, and does not verify title ownership.`
        : `Research thoroughly using up-to-date public web sources: ${query}. Gather concrete facts, comparisons, trends, risks, and cited URLs.`;

      const searchTurn = await createInteractionWithFallback(ai, {
        input: searchPrompt,
        tools: [{ type: "google_search" }],
        generation_config: { thinking_level: "low" },
        store: false,
      });

      const searchSteps = Array.isArray(searchTurn.steps) ? searchTurn.steps : [];
      const collectedSources = extractSources(searchSteps);
      const rawSources = officialOnly
        ? collectedSources.filter((s) => {
            try {
              const host = new URL(s.url).hostname.toLowerCase();
              return host === "tnreginet.gov.in" || host.endsWith(".tnreginet.gov.in");
            } catch {
              return false;
            }
          })
        : collectedSources;
      const finalSources = rawSources.length > 0 ? rawSources : collectedSources;
      const evidenceText = (searchTurn.output_text || "").trim();

      const reportTurn = await createInteractionWithFallback(ai, {
        model: "gemini-helium",
        input: `Using ONLY the gathered research evidence below, write a structured research report in ${targetLang}.
Topic: ${query}
Mode: ${officialOnly ? "Official TNREGINET public information only" : "General web research"}
Evidence:
${evidenceText || "(limited public evidence found)"}
${officialOnly ? "Important: Explicitly note in risks/limitations that this is general information, not legal advice, and no government application was submitted." : ""}`,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              title: { type: "string" },
              executiveSummary: { type: "string" },
              keyFindings: { type: "array", items: { type: "string" } },
              detailedAnalysis: { type: "string" },
              sourceComparison: { type: "string" },
              risks: { type: "array", items: { type: "string" } },
              conclusion: { type: "string" },
            },
            required: [
              "title",
              "executiveSummary",
              "keyFindings",
              "detailedAnalysis",
              "sourceComparison",
              "risks",
              "conclusion",
            ],
          },
        },
        generation_config: { thinking_level: "low" },
        store: false,
      });

      const parsed = JSON.parse((reportTurn.output_text || "{}").trim()) as Record<string, unknown>;
      res.json({
        title: String(parsed.title || query),
        objective: query,
        officialTnreginetOnly: officialOnly,
        executiveSummary: String(parsed.executiveSummary || ""),
        keyFindings: Array.isArray(parsed.keyFindings) ? parsed.keyFindings.map(String) : [],
        detailedAnalysis: String(parsed.detailedAnalysis || ""),
        sourceComparison: String(parsed.sourceComparison || ""),
        risks: Array.isArray(parsed.risks) ? parsed.risks.map(String) : [],
        conclusion: String(parsed.conclusion || ""),
        sources: finalSources,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Document Vault Q&A (PDF native + TXT/CSV/MD text, ported concept from Ollama_Friday_ai)
  app.post("/api/jarvis/document-qa", async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        question?: string;
        fileName?: string;
        mimeType?: string;
        documentBase64?: string;
        documentText?: string;
        language?: string;
      };
      const question = (body.question || "").trim();
      const documentBase64 = (body.documentBase64 || "").trim();
      const documentText = (body.documentText || "").trim();
      const mimeType = (body.mimeType || "application/pdf").trim();
      const fileName = (body.fileName || "Document").trim();
      const targetLang = LANG_NAMES[body.language || "en"] || "English";

      if (!question) {
        res.status(400).json({ error: "Please enter a question about your document." });
        return;
      }
      if (!documentBase64 && !documentText) {
        res.status(400).json({ error: "Please upload a PDF/TXT/CSV/MD file or paste document text." });
        return;
      }

      const ai = getGeminiClient();
      const prompt = `Answer the user's question based strictly on the provided document "${fileName}". Respond in ${targetLang}. If the document does not contain the answer, say so honestly instead of guessing.\nQuestion: ${question}`;

      const inputPayload = documentBase64
        ? [
            {
              type: "document" as const,
              mime_type: mimeType === "application/pdf" ? "application/pdf" : mimeType,
              data: documentBase64,
            },
            { type: "text" as const, text: prompt },
          ]
        : `${prompt}\n\nDocument content:\n${documentText.slice(0, 60000)}`;

      const interaction = await createInteractionWithFallback(ai, {
        model: "gemini-helium",
        input: inputPayload,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              answer: { type: "string" },
              keyPoints: { type: "array", items: { type: "string" } },
              quotes: { type: "array", items: { type: "string" } },
            },
            required: ["answer", "keyPoints", "quotes"],
          },
        },
        generation_config: { thinking_level: "low" },
        store: false,
      });

      const parsed = JSON.parse((interaction.output_text || "{}").trim()) as {
        answer?: string;
        keyPoints?: string[];
        quotes?: string[];
      };
      res.json({
        fileName,
        answer: String(parsed.answer || ""),
        keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints.map(String) : [],
        quotes: Array.isArray(parsed.quotes) ? parsed.quotes.map(String) : [],
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Today's live news headlines via fast RSS + Gemini synthesis (3-minute TTL cache)
  const newsCache = new Map<string, { data: Record<string, unknown>; expiresAt: number }>();

  function decodeXmlEntities(raw: string): string {
    return raw
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
      .replace(/<[^>]+>/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n) || 32))
      .replace(/\s+/g, " ")
      .trim();
  }

  async function fetchLiveRssItems(category: string, customQuery: string) {
    const feedMap: Record<string, Array<{ label: string; url: string }>> = {
      India: [
        { label: "Times of India", url: "https://timesofindia.indiatimes.com/rssfeedstopstories.cms" },
        { label: "BBC India", url: "https://feeds.bbci.co.uk/news/world/asia/india/rss.xml" },
      ],
      "Tamil Nadu": [
        { label: "The Hindu TN", url: "https://www.thehindu.com/news/national/tamil-nadu/feeder/default.rss" },
        { label: "ToI Chennai", url: "https://timesofindia.indiatimes.com/rssfeeds/-2128819658.cms" },
      ],
      "Business & Gold": [
        { label: "Economic Times", url: "https://economictimes.indiatimes.com/rssfeedstopstories.cms" },
        { label: "BBC Business", url: "https://feeds.bbci.co.uk/news/business/rss.xml" },
      ],
      "Tech & AI": [
        { label: "ToI Tech", url: "https://timesofindia.indiatimes.com/rssfeeds/66949542.cms" },
        { label: "BBC Tech", url: "https://feeds.bbci.co.uk/news/technology/rss.xml" },
      ],
      World: [
        { label: "BBC World", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
      ],
      Sports: [
        { label: "BBC Sport", url: "https://feeds.bbci.co.uk/sport/rss.xml" },
        { label: "ToI Sports", url: "https://timesofindia.indiatimes.com/rssfeeds/4719148.cms" },
      ],
      Health: [
        { label: "BBC Health", url: "https://feeds.bbci.co.uk/news/health/rss.xml" },
      ],
    };

    const selected = customQuery
      ? [
          ...(feedMap[category] || []),
          { label: "Times of India", url: "https://timesofindia.indiatimes.com/rssfeedstopstories.cms" },
          { label: "Economic Times", url: "https://economictimes.indiatimes.com/rssfeedstopstories.cms" },
          { label: "BBC World", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
        ]
      : feedMap[category] || feedMap.India;

    const dedupFeeds = selected.filter(
      (f, idx) => selected.findIndex((x) => x.url === f.url) === idx
    );

    const results = await Promise.allSettled(
      dedupFeeds.map(async (f) => {
        const resp = await fetch(f.url, { signal: AbortSignal.timeout(4000) });
        if (!resp.ok) return [];
        const xml = await resp.text();
        const items: Array<{
          title: string;
          summary: string;
          sourceLabel: string;
          sourceUrl?: string;
        }> = [];
        const itemRe = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
        let m: RegExpExecArray | null;
        while ((m = itemRe.exec(xml)) !== null && items.length < 15) {
          const block = m[1];
          const titleM = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(block);
          const descM = /<description[^>]*>([\s\S]*?)<\/description>/i.exec(block);
          const linkM = /<link[^>]*>([\s\S]*?)<\/link>/i.exec(block);
          const title = titleM ? decodeXmlEntities(titleM[1]) : "";
          const summary = descM ? decodeXmlEntities(descM[1]) : "";
          const linkRaw = linkM ? decodeXmlEntities(linkM[1]) : "";
          const sourceUrl = /^https?:\/\//i.test(linkRaw) ? linkRaw : undefined;
          if (title) {
            items.push({ title, summary, sourceLabel: f.label, sourceUrl });
          }
        }
        return items;
      })
    );

    const allItems = results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
    const terms = customQuery
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 2);
    const filtered = terms.length
      ? allItems.filter((it) =>
          terms.some(
            (term) =>
              it.title.toLowerCase().includes(term) ||
              it.summary.toLowerCase().includes(term)
          )
        )
      : allItems;

    return (filtered.length > 0 ? filtered : allItems).slice(0, 8);
  }

  app.post("/api/jarvis/news", async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        category?: string;
        query?: string;
        language?: string;
        forceRefresh?: boolean;
      };
      const category = (body.category || "India").trim();
      const customQuery = (body.query || "").trim();
      const langCode = body.language || "en";
      const targetLang = LANG_NAMES[langCode] || "English";
      const cacheKey = `${category.toLowerCase()}::${customQuery.toLowerCase()}::${langCode}`;

      if (!body.forceRefresh) {
        const cached = newsCache.get(cacheKey);
        if (cached && Date.now() < cached.expiresAt) {
          res.json({ ...cached.data, cached: true });
          return;
        }
      }

      const rssItems = await fetchLiveRssItems(category, customQuery);
      const sources = rssItems
        .filter((it) => Boolean(it.sourceUrl))
        .slice(0, 6)
        .map((it) => ({ url: it.sourceUrl!, title: it.title }));

      let overview = rssItems.length
        ? `Top ${customQuery || category} stories right now: ${rssItems
            .slice(0, 3)
            .map((it) => it.title)
            .join(". ")}.`
        : `No live headlines retrieved right now for ${customQuery || category}.`;
      let headlines = rssItems;

      if (rssItems.length > 0) {
        try {
          const ai = getGeminiClient();
          const digest = rssItems
            .map((it, idx) => `${idx + 1}. [${it.sourceLabel}] ${it.title} — ${it.summary}`)
            .join("\n");
          const jsonTurn = await createInteractionWithFallback(
            ai,
            {
              model: "gemini-3.5-flash-lite",
              input: `Summarize and translate these live ${customQuery || category} headlines into natural ${targetLang}. Keep URLs and source names accurate.\n\n${digest}`,
              response_format: {
                type: "text",
                mime_type: "application/json",
                schema: {
                  type: "object",
                  properties: {
                    overview: { type: "string" },
                    headlines: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          title: { type: "string" },
                          summary: { type: "string" },
                          sourceLabel: { type: "string" },
                        },
                        required: ["title", "summary"],
                      },
                    },
                  },
                  required: ["overview", "headlines"],
                },
              },
              store: false,
            },
            { models: ["gemini-3.5-flash-lite", "gemini-helium"], timeoutMs: 8000 }
          );

          const parsed = JSON.parse((jsonTurn.output_text || "{}").trim()) as {
            overview?: string;
            headlines?: Array<{ title?: string; summary?: string; sourceLabel?: string }>;
          };
          if (parsed.overview) overview = String(parsed.overview);
          if (Array.isArray(parsed.headlines) && parsed.headlines.length > 0) {
            headlines = parsed.headlines.slice(0, 8).map((h, i) => ({
              title: String(h.title || rssItems[i]?.title || ""),
              summary: String(h.summary || rssItems[i]?.summary || ""),
              sourceLabel: String(h.sourceLabel || rssItems[i]?.sourceLabel || "News"),
              sourceUrl: rssItems[i]?.sourceUrl,
            }));
          }
        } catch {
          // Keep direct RSS items if Gemini summarization is unavailable or slow
        }
      }

      const payload = {
        category: customQuery || category,
        overview,
        headlines: headlines.slice(0, 8).map((h) => ({
          title: String(h.title || ""),
          summary: String(h.summary || ""),
          sourceLabel: h.sourceLabel ? String(h.sourceLabel) : undefined,
          sourceUrl:
            h.sourceUrl && /^https?:\/\//i.test(h.sourceUrl) ? String(h.sourceUrl) : undefined,
        })),
        sources,
        fetchedAt: Date.now(),
        cached: false,
      };

      if (newsCache.size >= 24) {
        const firstKey = newsCache.keys().next().value;
        if (firstKey) newsCache.delete(firstKey);
      }
      newsCache.set(cacheKey, { data: payload, expiresAt: Date.now() + 180_000 });
      res.json(payload);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Live weather endpoint via Open-Meteo (5-minute TTL cache)
  const weatherCache = new Map<string, { data: Record<string, unknown>; expiresAt: number }>();

  function describeWmoWeatherCode(code: number): string {
    if (code === 0) return "Clear sky";
    if (code <= 2) return "Partly cloudy";
    if (code === 3) return "Overcast";
    if (code === 45 || code === 48) return "Foggy";
    if (code >= 51 && code <= 57) return "Light drizzle";
    if (code >= 61 && code <= 67) return "Rain";
    if (code >= 71 && code <= 77) return "Snow";
    if (code >= 80 && code <= 82) return "Rain showers";
    if (code >= 95) return "Thunderstorm";
    return "Fair weather";
  }

  app.post("/api/jarvis/weather", async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        location?: string;
        language?: string;
        forceRefresh?: boolean;
      };
      const rawLocation = (body.location || "Chennai").trim();
      const locationQuery = /^(india|local area|here)$/i.test(rawLocation) ? "Chennai" : rawLocation;
      const langCode = body.language || "en";
      const targetLang = LANG_NAMES[langCode] || "English";
      const cacheKey = `${locationQuery.toLowerCase()}::${langCode}`;

      if (!body.forceRefresh) {
        const cached = weatherCache.get(cacheKey);
        if (cached && Date.now() < cached.expiresAt) {
          res.json({ ...cached.data, cached: true });
          return;
        }
      }

      const geoRes = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(locationQuery)}&count=1`,
        { signal: AbortSignal.timeout(4500) }
      );
      if (!geoRes.ok) {
        throw new Error(`Could not look up location '${locationQuery}'.`);
      }
      const geoData = (await geoRes.json()) as {
        results?: Array<{ name?: string; country?: string; latitude?: number; longitude?: number }>;
      };
      const place = geoData.results?.[0];
      if (!place || typeof place.latitude !== "number" || typeof place.longitude !== "number") {
        throw new Error(`Location '${locationQuery}' not found.`);
      }

      const wxRes = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code`,
        { signal: AbortSignal.timeout(4500) }
      );
      if (!wxRes.ok) {
        throw new Error("Live weather service returned an error.");
      }
      const wxData = (await wxRes.json()) as {
        current?: {
          temperature_2m?: number;
          relative_humidity_2m?: number;
          wind_speed_10m?: number;
          weather_code?: number;
        };
      };
      const cur = wxData.current || {};
      const resolvedLocation = place.country ? `${place.name}, ${place.country}` : (place.name || locationQuery);
      const temperature =
        typeof cur.temperature_2m === "number" ? `${Math.round(cur.temperature_2m)}°C` : undefined;
      const condition =
        typeof cur.weather_code === "number" ? describeWmoWeatherCode(cur.weather_code) : "Clear";
      const humidity =
        typeof cur.relative_humidity_2m === "number" ? `${Math.round(cur.relative_humidity_2m)}%` : undefined;
      const wind =
        typeof cur.wind_speed_10m === "number" ? `${Math.round(cur.wind_speed_10m)} km/h` : undefined;

      let summary = `Current weather in ${resolvedLocation}: ${temperature || "N/A"}, ${condition.toLowerCase()}${humidity ? `, humidity ${humidity}` : ""}${wind ? `, wind ${wind}` : ""}.`;
      let localizedCondition = condition;

      if (langCode !== "en") {
        try {
          const ai = getGeminiClient();
          const tr = await createInteractionWithFallback(
            ai,
            {
              model: "gemini-3.5-flash-lite",
              input: `Translate this short weather summary naturally into ${targetLang}:\n${summary}`,
              store: false,
            },
            { models: ["gemini-3.5-flash-lite"], timeoutMs: 4000 }
          );
          if (tr.output_text?.trim()) {
            summary = tr.output_text.trim();
            localizedCondition = condition;
          }
        } catch {
          // Keep clean English summary if translation is unavailable
        }
      }

      const payload = {
        location: resolvedLocation,
        temperature,
        condition: localizedCondition,
        humidity,
        wind,
        summary,
        sources: [{ url: "https://open-meteo.com/", title: "Open-Meteo Live Weather" }],
        fetchedAt: Date.now(),
        cached: false,
      };

      if (weatherCache.size >= 30) {
        const oldestKey = weatherCache.keys().next().value;
        if (oldestKey) weatherCache.delete(oldestKey);
      }
      weatherCache.set(cacheKey, { data: payload, expiresAt: Date.now() + 300_000 });
      res.json(payload);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Downloadable Local Python Companion script combining Ollama_Friday_ai + running windows + local Tamil speech
  app.get("/api/jarvis/local-bridge-script", (_req: Request, res: Response) => {
    const script = `"""Jarvis Local Windows Companion (System Monitor + Running Apps + Audio/Brightness + Offline Tamil Speech + Wake Word)
Adds native desktop abilities browsers cannot run directly:
  1. System Monitor (CPU / RAM / Disk / NVIDIA GPU via psutil)
  2. Running Apps & Open Windows Inspector (for end-to-end PC awareness)
  3. Local Voice Speech Package & Tamil (ta-IN) TTS (offline pyttsx3 SAPI + edge-tts ta-IN-PallaviNeural)
  4. Windows Brightness control (screen_brightness_control)
  5. Windows Master Volume & Mute (pycaw)
  6. Offline "Hey Jarvis" Wake Word (openWakeWord)

Install once in VS Code terminal:
  pip install psutil screen-brightness-control pycaw comtypes openwakeword sounddevice numpy pyttsx3 edge-tts

Run:
  python jarvis_local_bridge.py status
  python jarvis_local_bridge.py apps
  python jarvis_local_bridge.py voices
  python jarvis_local_bridge.py speak "Vanakkam Sudharsan! Tamil voice ready." --lang ta
  python jarvis_local_bridge.py brightness 60
  python jarvis_local_bridge.py volume 40
  python jarvis_local_bridge.py mute
  python jarvis_local_bridge.py wake
"""
import asyncio
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile

def system_status():
    info = {"hostname": socket.gethostname(), "cpu": None, "ram": None, "disk": None, "gpu": None}
    try:
        import psutil
        mem = psutil.virtual_memory()
        disk = psutil.disk_usage(os.path.abspath(os.sep))
        info.update({
            "cpu": f"{psutil.cpu_percent(interval=0.2):.1f}%",
            "ram": f"{mem.percent:.1f}% ({mem.used / 1024**3:.1f}/{mem.total / 1024**3:.1f} GB)",
            "disk": f"{disk.percent:.1f}% ({disk.used / 1024**3:.1f}/{disk.total / 1024**3:.1f} GB)",
        })
    except ImportError:
        info["note"] = "Run: pip install psutil"
    nvidia_smi = shutil.which("nvidia-smi")
    if nvidia_smi:
        try:
            out = subprocess.check_output(
                [nvidia_smi, "--query-gpu=name,memory.used,memory.total,utilization.gpu", "--format=csv,noheader,nounits"],
                text=True,
                timeout=3,
            ).strip()
            info["gpu"] = out
        except Exception:
            pass
    print(json.dumps(info, indent=2))

def list_running_apps():
    apps = []
    if sys.platform == "win32":
        try:
            ps_cmd = "Get-Process | Where-Object {$_.MainWindowTitle -ne ''} | Select-Object ProcessName,MainWindowTitle | ConvertTo-Json"
            out = subprocess.check_output(["powershell", "-NoProfile", "-Command", ps_cmd], text=True, timeout=5)
            parsed = json.loads(out) if out.strip() else []
            if isinstance(parsed, dict):
                parsed = [parsed]
            apps = [{"app": p.get("ProcessName"), "window": p.get("MainWindowTitle")} for p in parsed]
        except Exception:
            pass
    try:
        import psutil
        top_procs = sorted(
            [p.info for p in psutil.process_iter(["name", "memory_percent"])],
            key=lambda x: x.get("memory_percent") or 0,
            reverse=True,
        )[:15]
    except Exception:
        top_procs = []
    print(json.dumps({"openWindows": apps, "topProcesses": top_procs}, indent=2))

def list_local_voices():
    found = []
    try:
        import pyttsx3
        engine = pyttsx3.init()
        for v in engine.getProperty("voices"):
            langs = [str(l) for l in getattr(v, "languages", [])]
            found.append({
                "id": v.id,
                "name": v.name,
                "languages": langs,
                "isTamil": "ta" in (v.name + " " + " ".join(langs)).lower(),
            })
    except ImportError:
        print(json.dumps({"error": "Run: pip install pyttsx3 edge-tts"}))
        return
    print(json.dumps({"localVoices": found, "recommendedTamilVoice": "ta-IN-PallaviNeural (edge-tts) or Microsoft Pallavi (Windows SAPI)"}, indent=2))

def speak_local(text: str, lang: str = "en"):
    if lang.startswith("ta"):
        try:
            import edge_tts
            tmp_mp3 = os.path.join(tempfile.gettempdir(), "jarvis_ta_speech.mp3")
            async def _synth():
                comm = edge_tts.Communicate(text, voice="ta-IN-PallaviNeural")
                await comm.save(tmp_mp3)
            asyncio.run(_synth())
            if sys.platform == "win32":
                os.startfile(tmp_mp3)
            print(f"Spoke Tamil via edge-tts ta-IN-PallaviNeural: {tmp_mp3}")
            return
        except Exception:
            pass
    import pyttsx3
    engine = pyttsx3.init()
    for v in engine.getProperty("voices"):
        name_lower = v.name.lower()
        if lang.startswith("ta") and ("pallavi" in name_lower or "tamil" in name_lower):
            engine.setProperty("voice", v.id)
            break
        if any(f in name_lower for f in ["neerja", "heera", "zira", "pallavi"]):
            engine.setProperty("voice", v.id)
            break
    engine.setProperty("rate", 172)
    engine.say(text)
    engine.runAndWait()
    print("Spoke locally via pyttsx3 offline speech engine.")

def set_brightness(value: int):
    import screen_brightness_control as sbc
    clamped = max(5, min(100, int(value)))
    sbc.set_brightness(clamped)
    print(f"Brightness set to {clamped}%.")

def set_volume(value: int):
    from pycaw.pycaw import AudioUtilities, IAudioEndpointVolume
    from comtypes import CLSCTX_ALL
    clamped = max(0, min(100, int(value)))
    vol = AudioUtilities.GetSpeakers().Activate(IAudioEndpointVolume._iid_, CLSCTX_ALL, None).QueryInterface(IAudioEndpointVolume)
    vol.SetMasterVolumeLevelScalar(clamped / 100.0, None)
    print(f"Volume set to {clamped}%.")

def toggle_mute(mute: bool):
    from pycaw.pycaw import AudioUtilities, IAudioEndpointVolume
    from comtypes import CLSCTX_ALL
    vol = AudioUtilities.GetSpeakers().Activate(IAudioEndpointVolume._iid_, CLSCTX_ALL, None).QueryInterface(IAudioEndpointVolume)
    vol.SetMute(1 if mute else 0, None)
    print("Audio muted." if mute else "Audio unmuted.")

def listen_wake_word():
    import numpy as np
    import sounddevice as sd
    from openwakeword.model import Model
    model = Model(wakeword_models=["hey_jarvis_v0.1"])
    print("Listening offline for 'Hey Jarvis' (Ctrl+C to stop)...")
    with sd.InputStream(samplerate=16000, channels=1, dtype="int16", blocksize=1280) as stream:
        while True:
            chunk, _ = stream.read(1280)
            scores = model.predict(chunk.flatten().astype(np.int16))
            for name, score in scores.items():
                if score > 0.5:
                    print(f"Wake word detected: {name} ({score:.2f})")
                    model.reset()

if __name__ == "__main__":
    cmd = sys.argv[1].lower() if len(sys.argv) > 1 else "status"
    if cmd == "status":
        system_status()
    elif cmd == "apps":
        list_running_apps()
    elif cmd == "voices":
        list_local_voices()
    elif cmd == "speak" and len(sys.argv) > 2:
        lang_flag = "ta" if "--lang" in sys.argv and "ta" in sys.argv else "en"
        phrase = " ".join(a for a in sys.argv[2:] if a not in ("--lang", "ta", "en"))
        speak_local(phrase, lang_flag)
    elif cmd == "brightness" and len(sys.argv) > 2:
        set_brightness(int(sys.argv[2]))
    elif cmd == "volume" and len(sys.argv) > 2:
        set_volume(int(sys.argv[2]))
    elif cmd == "mute":
        toggle_mute(True)
    elif cmd == "unmute":
        toggle_mute(False)
    elif cmd == "wake":
        listen_wake_word()
    else:
        print("Usage: python jarvis_local_bridge.py [status|apps|voices|speak <text> --lang ta|brightness N|volume N|mute|unmute|wake]")
`;
    res.json({
      filename: "jarvis_local_bridge.py",
      installCommand: "pip install psutil screen-brightness-control pycaw comtypes openwakeword sounddevice numpy pyttsx3 edge-tts",
      script,
    });
  });

  // Downloadable Windows Native Precision Hand & Finger Air Mouse (One-Euro stabilized across tabs & whole PC)
  app.get("/api/jarvis/hand-mouse-script", (_req: Request, res: Response) => {
    const script = `"""Jarvis Precision Hand & Finger Air Mouse (One-Euro Stabilized for Whole Computer & Browser Tabs)
Moves your real Windows/Mac/Linux desktop cursor smoothly across ALL apps, monitors, and browser tabs:
  - Point index finger        -> One-Euro stabilized cursor movement (zero jitter, crisp edge reach)
  - Thumb + Index pinch       -> Left click (with pinch-lock stabilization + hold > 0.4s to drag)
  - Thumb + Middle pinch      -> Right click
  - Index + Middle raised     -> Smooth vertical scroll
  - Thumb + Pinky pinch       -> Switch Browser Tab (Ctrl+Tab)
  - Thumb + Ring pinch        -> Switch Desktop Window (Alt+Tab)
  - Press 'Q' in camera window or move mouse to top-left corner -> Stop immediately

Install once in VS Code terminal:
  pip install opencv-python mediapipe pyautogui

Run:
  python jarvis_hand_mouse.py
"""
import math
import time
import cv2
import mediapipe as mp
import pyautogui

pyautogui.FAILSAFE = True
pyautogui.PAUSE = 0

SCREEN_W, SCREEN_H = pyautogui.size()
MARGIN_X = 0.14
MARGIN_Y = 0.13
PINCH_DOWN_RATIO = 0.31
PINCH_UP_RATIO = 0.44
CLICK_COOLDOWN = 0.34
DRAG_HOLD_SEC = 0.42
DEADZONE_PX = 1.6

mp_hands = mp.solutions.hands
mp_draw = mp.solutions.drawing_utils


class OneEuroFilter:
    def __init__(self, min_cutoff=1.1, beta=0.018, d_cutoff=1.0):
        self.min_cutoff = min_cutoff
        self.beta = beta
        self.d_cutoff = d_cutoff
        self.x_prev = None
        self.dx_prev = 0.0
        self.t_prev = None

    def _alpha(self, cutoff, dt):
        tau = 1.0 / (2.0 * math.pi * cutoff)
        return 1.0 / (1.0 + tau / max(dt, 1e-4))

    def filter(self, x, t):
        if self.t_prev is None:
            self.t_prev = t
            self.x_prev = x
            return x
        dt = max(t - self.t_prev, 1e-4)
        self.t_prev = t
        dx = (x - self.x_prev) / dt
        a_d = self._alpha(self.d_cutoff, dt)
        dx_hat = a_d * dx + (1.0 - a_d) * self.dx_prev
        self.dx_prev = dx_hat
        cutoff = self.min_cutoff + self.beta * abs(dx_hat)
        a = self._alpha(cutoff, dt)
        x_hat = a * x + (1.0 - a) * self.x_prev
        self.x_prev = x_hat
        return x_hat


def dist(a, b):
    return math.hypot(a.x - b.x, a.y - b.y)


def main():
    cap = cv2.VideoCapture(0)
    cap.set(cv2.CAP_PROP_FRAME_WIDTH, 960)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 540)
    if not cap.isOpened():
        raise RuntimeError("Could not open webcam (camera index 0).")

    fx = OneEuroFilter(min_cutoff=1.2, beta=0.015)
    fy = OneEuroFilter(min_cutoff=1.2, beta=0.015)
    cur_x, cur_y = SCREEN_W / 2.0, SCREEN_H / 2.0

    left_down = False
    left_down_at = 0.0
    dragging = False
    right_down = False
    tab_down = False
    win_down = False
    last_click = 0.0
    prev_scroll_y = None

    with mp_hands.Hands(
        max_num_hands=1,
        model_complexity=1,
        min_detection_confidence=0.72,
        min_tracking_confidence=0.72,
    ) as hands:
        print("Jarvis Precision Hand Mouse active across all tabs & windows. Press 'q' to quit.")
        while True:
            ok, frame = cap.read()
            if not ok:
                break

            frame = cv2.flip(frame, 1)
            h, w, _ = frame.shape
            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            result = hands.process(rgb)

            cv2.rectangle(
                frame,
                (int(w * MARGIN_X), int(h * MARGIN_Y)),
                (int(w * (1 - MARGIN_X)), int(h * (1 - MARGIN_Y))),
                (56, 189, 248),
                1,
            )

            status = "Show hand inside blue box"
            if result.multi_hand_landmarks:
                lm = result.multi_hand_landmarks[0].landmark
                mp_draw.draw_landmarks(frame, result.multi_hand_landmarks[0], mp_hands.HAND_CONNECTIONS)

                wrist = lm[0]
                mid_mcp = lm[9]
                index_mcp = lm[5]
                pinky_mcp = lm[17]
                palm = max(0.05, (dist(wrist, mid_mcp) + dist(index_mcp, pinky_mcp)) * 0.55)

                thumb = lm[4]
                index_tip = lm[8]
                middle_tip = lm[12]
                ring_tip = lm[16]
                pinky_tip = lm[20]

                # Weighted fingertip + PIP blend reduces landmark jitter while keeping sharp reach
                aim_x = index_tip.x * 0.85 + lm[7].x * 0.15
                aim_y = index_tip.y * 0.85 + lm[7].y * 0.15

                nx = min(1.0, max(0.0, (aim_x - MARGIN_X) / (1.0 - 2 * MARGIN_X)))
                ny = min(1.0, max(0.0, (aim_y - MARGIN_Y) / (1.0 - 2 * MARGIN_Y)))

                now = time.perf_counter()
                filt_x = fx.filter(nx * SCREEN_W, now)
                filt_y = fy.filter(ny * SCREEN_H, now)

                left_ratio = dist(thumb, index_tip) / palm
                right_ratio = dist(thumb, middle_tip) / palm
                ring_ratio = dist(thumb, ring_tip) / palm
                pinky_ratio = dist(thumb, pinky_tip) / palm
                two_finger_gap = dist(index_tip, middle_tip) / palm

                # Freeze cursor micro-drift briefly right as a pinch closes so clicks stay on target
                pinch_approaching = left_ratio < 0.37 and not dragging
                if not pinch_approaching:
                    if math.hypot(filt_x - cur_x, filt_y - cur_y) > DEADZONE_PX:
                        cur_x, cur_y = filt_x, filt_y
                        pyautogui.moveTo(int(cur_x), int(cur_y))

                if left_ratio > PINCH_UP_RATIO and two_finger_gap < 0.33 and index_tip.y < lm[6].y and middle_tip.y < lm[10].y:
                    if prev_scroll_y is not None:
                        dy = prev_scroll_y - index_tip.y
                        if abs(dy) > 0.005:
                            pyautogui.scroll(int(dy * 1100))
                    prev_scroll_y = index_tip.y
                    status = "Two-finger scroll"
                else:
                    prev_scroll_y = None
                    status = "One-Euro cursor active"

                # Left click & pinch-drag
                if left_ratio < PINCH_DOWN_RATIO:
                    if not left_down:
                        left_down = True
                        left_down_at = now
                    elif not dragging and (now - left_down_at) > DRAG_HOLD_SEC:
                        pyautogui.mouseDown(button="left")
                        dragging = True
                    status = "Dragging" if dragging else "Pinch click"
                elif left_ratio > PINCH_UP_RATIO and left_down:
                    if dragging:
                        pyautogui.mouseUp(button="left")
                        dragging = False
                    elif (now - last_click) > CLICK_COOLDOWN:
                        pyautogui.click(button="left")
                        last_click = now
                    left_down = False

                # Right click (thumb + middle)
                if right_ratio < PINCH_DOWN_RATIO:
                    if not right_down and (now - last_click) > CLICK_COOLDOWN:
                        pyautogui.click(button="right")
                        last_click = now
                        status = "Right click"
                    right_down = True
                elif right_ratio > PINCH_UP_RATIO:
                    right_down = False

                # Switch Browser Tab (thumb + pinky pinch -> Ctrl+Tab)
                if pinky_ratio < PINCH_DOWN_RATIO:
                    if not tab_down and (now - last_click) > 0.55:
                        pyautogui.hotkey("ctrl", "tab")
                        last_click = now
                        status = "Next Browser Tab (Ctrl+Tab)"
                    tab_down = True
                elif pinky_ratio > PINCH_UP_RATIO:
                    tab_down = False

                # Switch Window (thumb + ring pinch -> Alt+Tab)
                if ring_ratio < PINCH_DOWN_RATIO:
                    if not win_down and (now - last_click) > 0.65:
                        pyautogui.hotkey("alt", "tab")
                        last_click = now
                        status = "Switch Window (Alt+Tab)"
                    win_down = True
                elif ring_ratio > PINCH_UP_RATIO:
                    win_down = False

            cv2.putText(frame, status, (16, 36), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (56, 189, 248), 2)
            cv2.imshow("Jarvis Precision Hand Mouse (Q to quit)", frame)
            if cv2.waitKey(1) & 0xFF == ord("q"):
                break

    cap.release()
    cv2.destroyAllWindows()


if __name__ == "__main__":
    main()
`;
    res.json({
      filename: "jarvis_hand_mouse.py",
      installCommand: "pip install opencv-python mediapipe pyautogui",
      script,
    });
  });

  // Multilingual natural female TTS fallback/engine (English, Tamil, Malayalam, Kannada, Hindi)
  app.post("/api/jarvis/tts", async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        text?: string;
        lang?: string;
      };
      const rawText = typeof body.text === "string" ? body.text.trim() : "";
      const langKey =
        typeof body.lang === "string" && body.lang in LANG_BCP47 ? body.lang : "en";
      const bcp47 = LANG_BCP47[langKey];

      if (!rawText) {
        res.status(400).json({ error: "Text is required for speech synthesis." });
        return;
      }

      const reqId = makeReqId("tts");
      const ttsStart = Date.now();
      res.setHeader("X-Jarvis-Request-Id", reqId);

      // Limit single synthesis chunk size & normalize whitespace for better cache hits
      const text = rawText.replace(/\s+/g, " ").trim().slice(0, 750);
      const cacheKey = `${langKey}:${text}`;
      const cached = ttsCache.get(cacheKey);
      if (cached) {
        logPerf({ reqId, route: "/api/jarvis/tts", lang: langKey, cacheHit: true, coalesced: false, totalMs: Date.now() - ttsStart, status: 200 });
        res.json({ audioBase64: cached, mimeType: "audio/wav", lang: bcp47, cached: true });
        return;
      }

      // Coalesce simultaneous identical TTS requests so Gemini TTS is only called once
      const existingFlight = ttsInFlight.get(cacheKey);
      if (existingFlight) {
        const audioData = await existingFlight;
        logPerf({ reqId, route: "/api/jarvis/tts", lang: langKey, cacheHit: false, coalesced: true, totalMs: Date.now() - ttsStart, status: 200 });
        res.json({ audioBase64: audioData, mimeType: "audio/wav", lang: bcp47, cached: true, coalesced: true });
        return;
      }

      const audioAi = getAudioGeminiClient();
      const ttsModels = ["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts"] as const;
      const speechStyle =
        langKey === "ta"
          ? "Warm, articulate Tamil young woman speaking natural, sweet, conversational Chennai/Tamil Nadu Tamil (ta-IN) with clear Tamil vowel/consonant pronunciation and gentle pauses"
          : "Warm, youthful Indian girl in her twenties speaking with a gentle, natural Indian cadence, sweet, expressive, feminine, and crystal-clear";

      const synthPromise = (async (): Promise<string> => {
        let interaction: Awaited<ReturnType<typeof audioAi.interactions.create>> | null = null;
        let lastTtsErr: unknown = null;

        for (let i = 0; i < ttsModels.length; i++) {
          try {
            interaction = await withTimeout(
              audioAi.interactions.create({
                model: ttsModels[i],
                input: [
                  {
                    type: "text",
                    text,
                    annotations: [
                      {
                        type: "speech_metadata",
                        style: speechStyle,
                      },
                    ],
                  },
                ],
                response_format: { type: "audio" },
                generation_config: {
                  speech_config: [
                    {
                      language: bcp47,
                      voice: "Kore",
                    },
                  ],
                },
                store: false,
              }),
              i === 0 ? 8500 : 6500,
              "Upstream model timed out."
            );
            lastTtsErr = null;
            break;
          } catch (ttsErr) {
            lastTtsErr = ttsErr;
            if (!isRetryableUpstreamError(ttsErr) || i === ttsModels.length - 1) {
              break;
            }
            await sleepMs(300);
          }
        }

        if (!interaction) {
          throw lastTtsErr || new Error("Speech synthesis failed.");
        }
        const audioData = interaction.output_audio?.data;
        if (!audioData) {
          throw Object.assign(new Error("No audio returned by speech engine."), { status: 502 });
        }
        if (ttsCache.size >= TTS_CACHE_MAX) {
          const oldestKey = ttsCache.keys().next().value;
          if (oldestKey) ttsCache.delete(oldestKey);
        }
        ttsCache.set(cacheKey, audioData);
        return audioData;
      })();

      ttsInFlight.set(cacheKey, synthPromise);
      let audioData: string;
      try {
        audioData = await synthPromise;
      } finally {
        ttsInFlight.delete(cacheKey);
      }

      logPerf({ reqId, route: "/api/jarvis/tts", lang: langKey, cacheHit: false, coalesced: false, totalMs: Date.now() - ttsStart, bytes: audioData.length, status: 200 });
      res.json({
        audioBase64: audioData,
        mimeType: "audio/wav",
        lang: bcp47,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Google Maps Trip Planner (currently disabled)
  app.post("/api/jarvis/trip/plan", (_req: Request, res: Response) => {
    res.status(503).json({
      error: "Google Maps integration is currently disabled.",
    });
  });

  // Multilingual audio transcription fallback for browsers without reliable SpeechRecognition
  app.post("/api/jarvis/transcribe", async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        audioBase64?: string;
        mimeType?: string;
        lang?: string;
      };
      const audioBase64 = typeof body.audioBase64 === "string" ? body.audioBase64.trim() : "";
      const mimeType =
        typeof body.mimeType === "string" && body.mimeType.startsWith("audio/")
          ? body.mimeType.split(";")[0]
          : "audio/webm";
      const langKey =
        typeof body.lang === "string" && body.lang in LANG_NAMES ? body.lang : "en";
      const langName = LANG_NAMES[langKey];

      if (!audioBase64) {
        res.status(400).json({ error: "Audio data is required." });
        return;
      }

      const audioAi = getAudioGeminiClient();
      const transcribeInput = [
        {
          type: "audio" as const,
          data: audioBase64,
          mime_type: mimeType,
        },
        {
          type: "text" as const,
          text: `Transcribe the spoken audio accurately in ${langName} (preserve mixed English words naturally if spoken). Return only the plain transcript with no quotes or commentary.`,
        },
      ];

      let interaction: Awaited<ReturnType<typeof audioAi.interactions.create>> | null = null;
      try {
        interaction = await withTimeout(
          audioAi.interactions.create({
            model: "gemini-3.5-transcribe",
            input: transcribeInput,
            store: false,
          }),
          18000,
          "Upstream model timed out."
        );
      } catch (err) {
        if (!isRetryableUpstreamError(err)) throw err;
        const ai = getGeminiClient();
        interaction = await createInteractionWithFallback(
          ai,
          {
            input: transcribeInput,
            generation_config: { thinking_level: "low" },
            store: false,
          },
          { models: ["gemini-3.5-flash-lite", "gemini-helium"], timeoutMs: 18000 }
        );
      }

      const transcript = (interaction.output_text || "").trim();
      res.json({ transcript, lang: langKey });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/jarvis/turn", async (req: Request, res: Response) => {
    let headersFlushed = false;
    let clientDisconnected = false;
    let activeAttemptAbort: AbortController | null = null;

    const ensureStreamHeaders = () => {
      if (headersFlushed || res.headersSent) return;
      headersFlushed = true;
      res.status(200);
      res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("X-Accel-Buffering", "no");
      res.flushHeaders?.();
    };

    const writeStreamEvent = (payload: Record<string, unknown>) => {
      if (clientDisconnected || res.writableEnded) return;
      ensureStreamHeaders();
      res.write(`${JSON.stringify(payload)}\n`);
    };

    res.on("close", () => {
      if (!res.writableEnded) {
        clientDisconnected = true;
        activeAttemptAbort?.abort();
      }
    });

    try {
      const body = (req.body || {}) as {
        input?: unknown;
        systemInstruction?: string;
        thinkingLevel?: string;
        geminiModel?: string;
        aiProvider?: "gemini" | "ollama";
        ollamaUrl?: string;
        ollamaModel?: string;
        history?: Array<{ role?: string; content?: string }>;
      };
      const {
        input,
        systemInstruction,
        thinkingLevel,
        geminiModel,
        aiProvider,
        ollamaUrl,
        ollamaModel,
        history,
      } = body;

      if (!input || (typeof input !== "string" && !Array.isArray(input))) {
        res.status(400).json({ error: "Request body must include a valid 'input'." });
        return;
      }

      const safeInput = sanitizeInputPayload(input);
      const resolvedThinking = sanitizeThinkingLevel(thinkingLevel);

      const rawInputText =
        typeof safeInput === "string"
          ? safeInput
          : JSON.stringify(safeInput);
      const mentionsPackages = /\b(package|packages|dependency|dependencies|library|libraries|version|updated|update)\b/i.test(
        rawInputText
      );
      const baseSysText =
        typeof systemInstruction === "string" && systemInstruction.trim()
          ? systemInstruction.trim()
          : "You are Jarvis, Sudharsan's warm, loyal, articulate female personal voice AI buddy.";
      const reqId = makeReqId("turn");
      res.setHeader("X-Jarvis-Request-Id", reqId);
      const isToolResultTurn =
        Array.isArray(input) &&
        input.some((item) => (item as { type?: string })?.type === "function_result");
      const memResult = !isToolResultTurn
        ? await fetchRelevantSqliteMemory(rawInputText)
        : { snippet: "", memoryMs: 0, skipped: true };
      const fullSysText = [
        baseSysText,
        mentionsPackages ? getInstalledPackagesPayload().summaryText : "",
        memResult.snippet,
      ]
        .filter(Boolean)
        .join("\n\n");
      const turnWallStart = Date.now();
      let turnFirstTokenMs: number | null = null;
      let turnChunks = 0;

      // Local Ollama path (streams NDJSON, keep_alive "30m", optional think:false in Quick mode, last 8 messages)
      if (aiProvider === "ollama") {
        const cleanUrl = (ollamaUrl || "http://localhost:11434").trim().replace(/\/+$/, "");
        if (!/^https?:\/\//i.test(cleanUrl)) {
          res.status(400).json({ error: "Invalid Ollama URL." });
          return;
        }
        const model = (ollamaModel || "llama3.2").trim();
        let userText = "";
        if (typeof safeInput === "string") {
          userText = safeInput;
        } else if (Array.isArray(safeInput)) {
          const lastUser = [...safeInput].reverse().find(
            (item) => (item as { type?: string })?.type === "user_input"
          ) as { content?: Array<{ text?: string }> } | undefined;
          userText =
            lastUser?.content?.map((c) => c.text || "").join(" ").trim() ||
            JSON.stringify(safeInput);
        }

        const sanitizedHistory: Array<{ role: "user" | "assistant"; content: string }> = Array.isArray(
          history
        )
          ? history
              .filter(
                (m) =>
                  m &&
                  (m.role === "user" || m.role === "assistant") &&
                  typeof m.content === "string" &&
                  m.content.trim().length > 0
              )
              .map((m) => ({
                role: m.role as "user" | "assistant",
                content: redactServerSecrets(m.content!.trim()).slice(0, 600),
              }))
          : [];

        const cleanUserText = redactServerSecrets(userText || "Hello");
        const lastMsg = sanitizedHistory[sanitizedHistory.length - 1];
        const convoTail =
          lastMsg && lastMsg.role === "user" && lastMsg.content === cleanUserText
            ? sanitizedHistory.slice(-6)
            : [...sanitizedHistory.slice(-5), { role: "user" as const, content: cleanUserText }];

        const ollamaAbort = new AbortController();
        activeAttemptAbort = ollamaAbort;
        let timedOut = false;
        const ollamaTimer = setTimeout(() => {
          timedOut = true;
          ollamaAbort.abort();
        }, 20_000);

        try {
          const supportsThinking =
            resolvedThinking !== "high"
              ? await checkOllamaSupportsThinking(cleanUrl, model)
              : false;

          const ollamaBody: Record<string, unknown> = {
            model,
            stream: true,
            keep_alive: "30m",
            options: {
              temperature: resolvedThinking === "low" ? 0.25 : 0.35,
              top_p: 0.9,
              repeat_penalty: 1.08,
              num_predict: resolvedThinking === "low" ? 220 : resolvedThinking === "medium" ? 380 : 640,
            },
            messages: [
              { role: "system", content: fullSysText },
              ...convoTail,
            ],
          };
          if (resolvedThinking !== "high" && supportsThinking) {
            ollamaBody.think = false;
          }

          const ollamaRes = await fetch(`${cleanUrl}/api/chat`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(ollamaBody),
            signal: ollamaAbort.signal,
          });

          if (!ollamaRes.ok) {
            const errText = await ollamaRes.text().catch(() => "");
            res.status(503).json({
              error: `Ollama error (${ollamaRes.status}): ${errText || "Make sure Ollama is running and the model is pulled locally."}`,
            });
            return;
          }

          if (!ollamaRes.body) {
            const ollamaData = (await ollamaRes.json()) as { message?: { content?: string } };
            writeStreamEvent({
              type: "done",
              id: `ollama-${Date.now()}`,
              outputText: ollamaData.message?.content || "Done.",
              steps: [],
              functionCalls: [],
              sources: [],
            });
            res.end();
            return;
          }

          ensureStreamHeaders();
          const reader = ollamaRes.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          let accumulated = "";

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            if (clientDisconnected) break;
            buffer += decoder.decode(value, { stream: true });
            let nlIdx = buffer.indexOf("\n");
            while (nlIdx !== -1) {
              const line = buffer.slice(0, nlIdx).trim();
              buffer = buffer.slice(nlIdx + 1);
              if (line) {
                try {
                  const chunk = JSON.parse(line) as {
                    message?: { content?: string };
                    done?: boolean;
                    error?: string;
                  };
                  if (chunk.error) {
                    throw new Error(chunk.error);
                  }
                  const piece = chunk.message?.content;
                  if (typeof piece === "string" && piece.length > 0) {
                    accumulated += piece;
                    writeStreamEvent({ type: "delta", text: piece });
                  }
                } catch (parseErr) {
                  if (parseErr instanceof Error && !parseErr.message.includes("JSON")) {
                    throw parseErr;
                  }
                }
              }
              nlIdx = buffer.indexOf("\n");
            }
          }

          const rem = buffer.trim();
          if (rem) {
            try {
              const chunk = JSON.parse(rem) as { message?: { content?: string } };
              if (chunk.message?.content) {
                accumulated += chunk.message.content;
                writeStreamEvent({ type: "delta", text: chunk.message.content });
              }
            } catch {
              // Ignore trailing partial line
            }
          }

          if (!clientDisconnected) {
            const finalOllamaText = accumulated.trim() || "Done.";
            saveTurnToSqliteAsync("user", cleanUserText, "ollama");
            saveTurnToSqliteAsync("assistant", finalOllamaText, "ollama", Date.now() - turnWallStart);
            logPerf({
              reqId,
              route: "/api/jarvis/turn",
              provider: "ollama",
              model,
              thinking: resolvedThinking,
              memoryMs: memResult.memoryMs,
              memorySkipped: memResult.skipped,
              totalMs: Date.now() - turnWallStart,
              chars: finalOllamaText.length,
              status: 200,
            });
            writeStreamEvent({
              type: "done",
              id: `ollama-${Date.now()}`,
              outputText: finalOllamaText,
              steps: [],
              functionCalls: [],
              sources: [],
            });
            res.end();
          }
          return;
        } catch (err) {
          if (clientDisconnected) return;
          const message = timedOut
            ? "Ollama took longer than 20 seconds to respond. Please try again or switch to a smaller model."
            : err instanceof Error
            ? err.message
            : "Failed to contact Ollama.";
          if (headersFlushed) {
            writeStreamEvent({ type: "error", error: message });
            res.end();
          } else {
            res.status(timedOut ? 504 : 503).json({ error: message });
          }
          return;
        } finally {
          clearTimeout(ollamaTimer);
          activeAttemptAbort = null;
        }
      }

      // Cloud Gemini path with streaming, Flash-Lite Quick mode, gated web search, and 20s total fallback deadline
      const ai = getGeminiClient();

      const hasToolResultStep =
        Array.isArray(input) &&
        input.some((item) => (item as { type?: string })?.type === "function_result");

      // Unwrap single user_input turn into a direct string for minimal overhead
      let optimizedInput: unknown = safeInput;
      if (
        !hasToolResultStep &&
        Array.isArray(safeInput) &&
        safeInput.length === 1 &&
        (safeInput[0] as { type?: string })?.type === "user_input"
      ) {
        const parts = (safeInput[0] as { content?: Array<{ type?: string; text?: string }> }).content;
        if (Array.isArray(parts) && parts.every((p) => p?.type === "text" && typeof p.text === "string")) {
          optimizedInput = parts.map((p) => p.text).join("\n").trim();
        }
      }

      const inputText = rawInputText.toLowerCase();
      const needsWebSearch = shouldUseWebSearch(rawInputText, hasToolResultStep);
      const activeTools = selectToolsForTurn(inputText, hasToolResultStep, needsWebSearch);
      const sysText = fullSysText;

      const selectedModel = sanitizeGeminiModel(geminiModel);
      const candidateModels: readonly ValidGeminiModel[] =
        resolvedThinking === "low"
          ? ["gemini-3.5-flash-lite", "gemini-helium", "gemini-4-hydrogen"]
          : resolvedThinking === "high" && !hasToolResultStep && selectedModel === "gemini-3.5-flash-lite"
          ? ["gemini-helium", "gemini-3.5-flash-lite", "gemini-4-hydrogen"]
          : buildModelFallbackChain(selectedModel);

      const TOTAL_DEADLINE_MS = 20_000;
      const deadlineAt = Date.now() + TOTAL_DEADLINE_MS;
      let lastErr: unknown = null;
      let completedTurn: {
        id: string | null;
        outputText: string;
        steps: Array<Record<string, unknown>>;
        functionCalls: Array<{ id: string; name: string; arguments: Record<string, unknown> }>;
        sources: Array<{ url: string; title?: string }>;
      } | null = null;

      for (let i = 0; i < candidateModels.length; i++) {
        if (clientDisconnected) return;
        const remainingMs = deadlineAt - Date.now();
        if (remainingMs <= 800) {
          lastErr = new Error("The AI model took longer than 20 seconds across fallback models.");
          break;
        }

        const model = candidateModels[i];
        const isLastAttempt = i === candidateModels.length - 1;
        const timedOutEarlier =
          lastErr instanceof Error && lastErr.message.toLowerCase().includes("timed out");
        const attemptTools =
          isLastAttempt && timedOutEarlier
            ? activeTools.filter((t) => t.type === "function").slice(0, 2)
            : activeTools;

        const attemptAbort = new AbortController();
        activeAttemptAbort = attemptAbort;
        let attemptTimedOut = false;
        // Split budget so primary model doesn't stall the whole turn if fallbacks remain
        const attemptBudgetMs =
          i === 0 && candidateModels.length > 1
            ? Math.min(remainingMs, needsWebSearch ? 10_000 : 7_500)
            : remainingMs;
        const attemptTimer = setTimeout(() => {
          attemptTimedOut = true;
          attemptAbort.abort();
        }, attemptBudgetMs);

        let streamedTextForAttempt = false;

        try {
          const createParams: Record<string, unknown> = {
            model,
            input: optimizedInput,
            system_instruction: sysText,
            stream: true,
            store: false,
          };
          if (attemptTools.length > 0) {
            createParams.tools = attemptTools;
          }
          // Send thinking_level (including "low") on models that support it; omit on flash-lite (defaults to "minimal")
          const supportsThinking = model === "gemini-helium" || model === "gemini-4-hydrogen";
          if (!hasToolResultStep && supportsThinking) {
            createParams.generation_config = { thinking_level: resolvedThinking };
          }

          const stream = await ai.interactions.create(
            createParams as unknown as Parameters<typeof ai.interactions.create>[0] & {
              stream: true;
            },
            {
              timeout_ms: attemptBudgetMs,
              fetch_options: { signal: attemptAbort.signal },
            }
          );

          let interactionId: string | null = null;
          let accumulatedText = "";
          let authoritativeSteps: Array<Record<string, unknown>> | null = null;
          const stepMap = new Map<number, Record<string, unknown>>();
          const rawArgStrings = new Map<number, string>();

          for await (const rawEvent of stream) {
            if (clientDisconnected) {
              attemptAbort.abort();
              return;
            }
            const event = rawEvent as unknown as {
              event_type?: string;
              index?: number;
              step?: Record<string, unknown>;
              delta?: Record<string, unknown>;
              interaction?: {
                id?: string;
                steps?: Array<Record<string, unknown>>;
              };
              error?: { message?: string };
            };

            if (event.event_type === "interaction.created" && event.interaction?.id) {
              interactionId = event.interaction.id;
            } else if (
              event.event_type === "step.start" &&
              typeof event.index === "number" &&
              event.step
            ) {
              const cloned = JSON.parse(JSON.stringify(event.step)) as Record<string, unknown>;
              stepMap.set(event.index, cloned);
              if (cloned.type === "model_output" && Array.isArray(cloned.content)) {
                for (const block of cloned.content as Array<{ type?: string; text?: string }>) {
                  if (block?.type === "text" && typeof block.text === "string" && block.text.length > 0) {
                    accumulatedText += block.text;
                    streamedTextForAttempt = true;
                    writeStreamEvent({ type: "delta", text: block.text });
                  }
                }
              }
            } else if (
              event.event_type === "step.delta" &&
              typeof event.index === "number" &&
              event.delta
            ) {
              const delta = event.delta;
              let step = stepMap.get(event.index);
              if (!step) {
                step = { type: "model_output", content: [] };
                stepMap.set(event.index, step);
              }

              if (delta.type === "text" && typeof delta.text === "string" && delta.text.length > 0) {
                accumulatedText += delta.text;
                streamedTextForAttempt = true;
                if (turnFirstTokenMs === null) turnFirstTokenMs = Date.now() - turnWallStart;
                turnChunks++;
                writeStreamEvent({ type: "delta", text: delta.text });

                if (!Array.isArray(step.content)) step.content = [];
                const contents = step.content as Array<Record<string, unknown>>;
                const lastBlock = contents[contents.length - 1];
                if (lastBlock && lastBlock.type === "text") {
                  lastBlock.text = `${String(lastBlock.text || "")}${delta.text}`;
                } else {
                  contents.push({ type: "text", text: delta.text });
                }
              } else if (
                delta.type === "text_annotation_delta" &&
                Array.isArray(delta.annotations)
              ) {
                if (!Array.isArray(step.content)) step.content = [];
                const contents = step.content as Array<Record<string, unknown>>;
                let lastText = [...contents].reverse().find((b) => b.type === "text");
                if (!lastText) {
                  lastText = { type: "text", text: "", annotations: [] };
                  contents.push(lastText);
                }
                const existingAnns = Array.isArray(lastText.annotations)
                  ? (lastText.annotations as unknown[])
                  : [];
                lastText.annotations = [...existingAnns, ...delta.annotations];
              } else if (
                delta.type === "arguments_delta" &&
                typeof delta.arguments === "string"
              ) {
                const nextRaw = `${rawArgStrings.get(event.index) || ""}${delta.arguments}`;
                rawArgStrings.set(event.index, nextRaw);
                try {
                  const parsedArgs = JSON.parse(nextRaw) as Record<string, unknown>;
                  if (parsedArgs && typeof parsedArgs === "object") {
                    step.arguments = parsedArgs;
                  }
                } catch {
                  // Partial JSON chunks arrive across multiple deltas
                }
              } else if (
                (delta.type === "thought_signature" ||
                  delta.type === "thought_signature_delta") &&
                typeof delta.signature === "string"
              ) {
                step.signature = `${String(step.signature || "")}${delta.signature}`;
              }
            } else if (event.event_type === "step.stop" && typeof event.index === "number") {
              const rawArgs = rawArgStrings.get(event.index);
              const step = stepMap.get(event.index);
              if (rawArgs && step && step.type === "function_call") {
                try {
                  const parsedArgs = JSON.parse(rawArgs) as Record<string, unknown>;
                  if (parsedArgs && typeof parsedArgs === "object") {
                    step.arguments = parsedArgs;
                  }
                } catch {
                  // Keep existing parsed arguments if any
                }
              }
            } else if (event.event_type === "interaction.completed" && event.interaction) {
              if (event.interaction.id) interactionId = event.interaction.id;
              if (Array.isArray(event.interaction.steps) && event.interaction.steps.length > 0) {
                authoritativeSteps = event.interaction.steps;
              }
            } else if (event.event_type === "error") {
              throw new Error(event.error?.message || "Upstream model stream error.");
            }
          }

          const reconstructedSteps = Array.from(stepMap.entries())
            .sort((a, b) => a[0] - b[0])
            .map((entry) => entry[1]);
          const steps = authoritativeSteps || reconstructedSteps;

          const functionCalls: Array<{
            id: string;
            name: string;
            arguments: Record<string, unknown>;
          }> = [];
          for (const step of steps) {
            if (step && step.type === "function_call") {
              const fc = step as {
                id?: string;
                name?: string;
                arguments?: Record<string, unknown>;
              };
              if (fc.id && fc.name) {
                functionCalls.push({
                  id: fc.id,
                  name: fc.name,
                  arguments:
                    fc.arguments && typeof fc.arguments === "object" ? fc.arguments : {},
                });
              }
            }
          }

          // Recover outputText from steps if model returned text only in step blocks
          if (!accumulatedText) {
            accumulatedText = steps
              .filter((s) => s?.type === "model_output" && Array.isArray(s.content))
              .flatMap((s) => (s.content as Array<{ type?: string; text?: string }>) || [])
              .filter((b) => b?.type === "text" && typeof b.text === "string")
              .map((b) => b.text || "")
              .join("");
          }

          completedTurn = {
            id: interactionId,
            outputText: accumulatedText,
            steps,
            functionCalls,
            sources: extractSources(steps),
          };
          lastErr = null;
          break;
        } catch (err) {
          if (clientDisconnected) return;
          lastErr = attemptTimedOut
            ? new Error("Upstream model timed out.")
            : err;

          // If partial text was already streamed to client, do not restart on a second model
          if (streamedTextForAttempt) {
            break;
          }
          if (!isRetryableUpstreamError(lastErr) || isLastAttempt) {
            break;
          }
          const delayMs = isRateLimitError(lastErr) ? 450 + i * 200 : 120;
          if (deadlineAt - Date.now() <= delayMs + 800) {
            break;
          }
          await sleepMs(delayMs);
        } finally {
          clearTimeout(attemptTimer);
          activeAttemptAbort = null;
        }
      }

      if (clientDisconnected) return;

      if (!completedTurn) {
        throw lastErr || new Error("Unable to contact Gemini API within 20 seconds.");
      }

      if (!hasToolResultStep && typeof optimizedInput === "string") {
        saveTurnToSqliteAsync("user", optimizedInput, "gemini");
      }
      if (completedTurn.outputText && completedTurn.functionCalls.length === 0) {
        saveTurnToSqliteAsync("assistant", completedTurn.outputText, "gemini", Date.now() - turnWallStart);
      }
      logPerf({
        reqId,
        route: "/api/jarvis/turn",
        provider: "gemini",
        model: candidateModels[0],
        thinking: resolvedThinking,
        tools: activeTools.length,
        webSearch: needsWebSearch,
        memoryMs: memResult.memoryMs,
        memorySkipped: memResult.skipped,
        ttftMs: turnFirstTokenMs,
        totalMs: Date.now() - turnWallStart,
        chunks: turnChunks,
        toolCalls: completedTurn.functionCalls.length,
        chars: completedTurn.outputText.length,
        status: 200,
      });

      writeStreamEvent({
        type: "done",
        ...completedTurn,
      });
      res.end();
    } catch (err) {
      if (clientDisconnected) return;
      const formatted = formatApiError(err);
      const isTimeoutErr = formatted.status === 504;
      const message = isTimeoutErr
        ? "No reply received within 20 seconds across fallback models. Please try again."
        : formatted.message;
      if (headersFlushed) {
        writeStreamEvent({ type: "error", error: message });
        res.end();
      } else {
        res.status(formatted.status).json({ error: message });
      }
    }
  });

  if (isProduction) {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Jarvis companion server listening on http://localhost:${PORT}`);
    void warmDefaultOllamaAtStartup();
  });
}

createServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
