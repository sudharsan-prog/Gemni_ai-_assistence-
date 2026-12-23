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
            if (ann.type === "url_citation" && ann.url && !map.has(ann.url)) {
              map.set(ann.url, { url: ann.url, title: ann.title });
            }
          }
        }
      }
    }
  }
  return Array.from(map.values());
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
        "Rate limit or quota reached for your current API key. Try again shortly or check Settings > Secrets.",
    };
  }

  return {
    status: statusCode >= 400 && statusCode < 600 ? statusCode : 500,
    message: rawMessage,
  };
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: "24mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({
      ok: true,
      hasKey: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY"
      ),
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

      const interaction = await ai.interactions.create({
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

      const interaction = await ai.interactions.create({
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

      const interaction = await ai.interactions.create({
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

      const interaction = await ai.interactions.create({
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

      const interaction = await ai.interactions.create({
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

      const interaction = await ai.interactions.create({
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

      const interaction = await ai.interactions.create({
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
      const body = (req.body || {}) as { ollamaUrl?: string };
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

      const interaction = await ai.interactions.create({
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

      const interaction = await ai.interactions.create({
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

  app.get("/api/jarvis/finance/live", async (_req: Request, res: Response) => {
    try {
      if (cachedGold && Date.now() < cachedGold.expiresAt) {
        res.json(cachedGold.data);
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

      const interaction = await ai.interactions.create({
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
      const interaction = await ai.interactions.create({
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
        interaction = await ai.interactions.create({
          model: "gemini-helium",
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
        });
      } else {
        // URL path: use google_search + url_context to inspect YouTube/web video info
        const step1 = await ai.interactions.create({
          model: "gemini-helium",
          input: `Inspect and understand this video URL thoroughly (title, creator, transcript/description/topic/main points): ${videoUrl}\n${
            focusPrompt ? `User focus: ${focusPrompt}` : ""
          }`,
          tools: [{ type: "google_search" }],
          generation_config: { thinking_level: "low" },
          store: false,
        });
        const step1Steps = Array.isArray(step1.steps) ? step1.steps : [];
        sources = extractSources(step1Steps);
        const contextText = (step1.output_text || "").trim();

        interaction = await ai.interactions.create({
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

      const searchTurn = await ai.interactions.create({
        model: "gemini-helium",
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

      const reportTurn = await ai.interactions.create({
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

      const interaction = await ai.interactions.create({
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

  // Today's live news headlines via Google Search grounding
  app.post("/api/jarvis/news", async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        category?: string;
        query?: string;
        language?: string;
      };
      const category = (body.category || "India").trim();
      const customQuery = (body.query || "").trim();
      const targetLang = LANG_NAMES[body.language || "en"] || "English";
      const ai = getGeminiClient();

      const topic = customQuery
        ? `latest today's news about: ${customQuery}`
        : `top breaking news headlines today for ${category}${category === "Tamil Nadu" || category === "India" || category === "Business & Gold" ? " (including gold rate/market news when relevant)" : ""}`;

      const searchTurn = await ai.interactions.create({
        model: "gemini-helium",
        input: `Search live for ${topic}. Collect today's most important factual stories with sources and URLs.`,
        tools: [{ type: "google_search" }],
        generation_config: { thinking_level: "low" },
        store: false,
      });

      const steps = Array.isArray(searchTurn.steps) ? searchTurn.steps : [];
      const sources = extractSources(steps);
      const evidence = (searchTurn.output_text || "").trim();

      const jsonTurn = await ai.interactions.create({
        model: "gemini-helium",
        input: `Using ONLY the live news context below, return today's news briefing in ${targetLang}.
Category: ${customQuery || category}
Evidence:
${evidence || "(limited live news context found)"}`,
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
                    sourceUrl: { type: "string" },
                  },
                  required: ["title", "summary"],
                },
              },
            },
            required: ["overview", "headlines"],
          },
        },
        generation_config: { thinking_level: "low" },
        store: false,
      });

      const parsed = JSON.parse((jsonTurn.output_text || "{}").trim()) as {
        overview?: string;
        headlines?: Array<{
          title?: string;
          summary?: string;
          sourceLabel?: string;
          sourceUrl?: string;
        }>;
      };

      res.json({
        category: customQuery || category,
        overview: String(parsed.overview || ""),
        headlines: Array.isArray(parsed.headlines)
          ? parsed.headlines.slice(0, 8).map((h) => ({
              title: String(h.title || ""),
              summary: String(h.summary || ""),
              sourceLabel: h.sourceLabel ? String(h.sourceLabel) : undefined,
              sourceUrl:
                h.sourceUrl && /^https?:\/\//i.test(h.sourceUrl)
                  ? String(h.sourceUrl)
                  : undefined,
            }))
          : [],
        sources,
        fetchedAt: Date.now(),
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Downloadable Local Python Companion script combining Ollama_Friday_ai desktop features
  app.get("/api/jarvis/local-bridge-script", (_req: Request, res: Response) => {
    const script = `"""Jarvis Local Windows Companion (from Ollama_Friday_ai features)
Adds native desktop abilities browsers cannot run directly:
  1. System Monitor (CPU / RAM / Disk / NVIDIA GPU via psutil)
  2. Windows Brightness control (screen_brightness_control)
  3. Windows Master Volume & Mute (pycaw)
  4. Offline "Hey Jarvis" Wake Word (openWakeWord)

Install once in VS Code terminal:
  pip install psutil screen-brightness-control pycaw comtypes openwakeword sounddevice numpy

Run:
  python jarvis_local_bridge.py status
  python jarvis_local_bridge.py brightness 60
  python jarvis_local_bridge.py volume 40
  python jarvis_local_bridge.py mute
  python jarvis_local_bridge.py wake
"""
import json
import os
import shutil
import socket
import subprocess
import sys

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
        print("Usage: python jarvis_local_bridge.py [status|brightness N|volume N|mute|unmute|wake]")
`;
    res.json({
      filename: "jarvis_local_bridge.py",
      installCommand: "pip install psutil screen-brightness-control pycaw comtypes openwakeword sounddevice numpy",
      script,
    });
  });

  app.post("/api/jarvis/turn", async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        input?: unknown;
        systemInstruction?: string;
        thinkingLevel?: string;
        aiProvider?: "gemini" | "ollama";
        ollamaUrl?: string;
        ollamaModel?: string;
      };
      const { input, systemInstruction, thinkingLevel, aiProvider, ollamaUrl, ollamaModel } = body;

      if (!input || (typeof input !== "string" && !Array.isArray(input))) {
        res.status(400).json({ error: "Request body must include a valid 'input'." });
        return;
      }

      // Local Ollama path (works when running Jarvis locally on laptop / VS Code)
      if (aiProvider === "ollama") {
        const cleanUrl = (ollamaUrl || "http://localhost:11434").trim().replace(/\/+$/, "");
        if (!/^https?:\/\//i.test(cleanUrl)) {
          res.status(400).json({ error: "Invalid Ollama URL." });
          return;
        }
        const model = (ollamaModel || "llama3.2").trim();
        let userText = "";
        if (typeof input === "string") {
          userText = input;
        } else if (Array.isArray(input)) {
          const lastUser = [...input].reverse().find((item) => (item as { type?: string })?.type === "user_input") as
            | { content?: Array<{ text?: string }> }
            | undefined;
          userText = lastUser?.content?.map((c) => c.text || "").join(" ").trim() || JSON.stringify(input);
        }

        const ollamaRes = await fetch(`${cleanUrl}/api/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model,
            stream: false,
            messages: [
              {
                role: "system",
                content:
                  typeof systemInstruction === "string" && systemInstruction.trim()
                    ? systemInstruction.trim()
                    : "You are Jarvis, Sudharsan's warm female voice buddy.",
              },
              { role: "user", content: userText },
            ],
          }),
        });

        if (!ollamaRes.ok) {
          const errText = await ollamaRes.text().catch(() => "");
          res.status(503).json({
            error: `Ollama error (${ollamaRes.status}): ${errText || "Make sure Ollama is running and the model is pulled locally."}`,
          });
          return;
        }

        const ollamaData = (await ollamaRes.json()) as { message?: { content?: string } };
        res.json({
          id: `ollama-${Date.now()}`,
          outputText: ollamaData.message?.content || "Done.",
          steps: [],
          functionCalls: [],
          sources: [],
        });
        return;
      }

      const ai = getGeminiClient();
      const resolvedThinking = sanitizeThinkingLevel(thinkingLevel);

      const inputText =
        typeof input === "string"
          ? input
          : JSON.stringify(input).toLowerCase();
      const needsWebSearch =
        /\b(weather|climate|temperature|forecast|rain|humidity|amazon|shirt|shirts|price|cost|cheap|low[- ]cost|buy|shop|badminton|rules|health|doctor|symptom|pain|fever|cold|diet|nutrition|sleep|exercise|posture|youtube|video|summarize|summary|job|jobs|hiring|career|apply|opening|vacancy|internship|linkedin|naukri|indeed|tamil\s?nadu|patta|chitta|ec|encumbrance|fmb|tslr|tnreginet|land|deed|legal|dtcp|cmda|guideline|news|today|latest|current|search|update\s+your\s+package|package|gold|silver|finance|rate|market|nifty|sensex|dollar|inr|cooking|recipe|cook|rapido|auto|uber|ola|movie|ticket|bookmyshow|book|booking|train|bus|irctc|redbus|swiggy|zomato)\b/i.test(
          inputText
        );

      const activeTools = needsWebSearch
        ? JARVIS_AGENT_TOOLS
        : JARVIS_AGENT_TOOLS.filter((tool) => tool.type !== "google_search");

      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        input: input as Parameters<typeof ai.interactions.create>[0]["input"],
        system_instruction:
          typeof systemInstruction === "string" && systemInstruction.trim()
            ? systemInstruction.trim()
            : "You are Jarvis, Sudharsan's warm, loyal, articulate female personal voice AI buddy.",
        tools: activeTools,
        generation_config: { thinking_level: resolvedThinking },
        store: false,
      });

      const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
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

      res.json({
        id: interaction.id ?? null,
        outputText: interaction.output_text ?? "",
        steps,
        functionCalls,
        sources: extractSources(steps),
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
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
  });
}

createServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
