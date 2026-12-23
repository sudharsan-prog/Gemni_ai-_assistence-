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

// Combined real-time Google Search grounding + local/agent function tools
const JARVIS_AGENT_TOOLS = [
  { type: "google_search" as const },
  {
    type: "function" as const,
    name: "identify_camera_object",
    description:
      "Open the live device camera scanner to identify an object in front of the user's camera and speak a summary about it.",
    parameters: {
      type: "object",
      properties: {
        prompt: {
          type: "string",
          description: "Optional specific question about the object in view.",
        },
      },
    },
  },
  {
    type: "function" as const,
    name: "get_health_tips",
    description:
      "Provide doctor-style preventive health tips, a concise spoken summary, when to consult a real physician, and relevant YouTube video recommendations for any health, wellness, symptom, nutrition, fitness, or sleep topic.",
    parameters: {
      type: "object",
      properties: {
        topic: {
          type: "string",
          description: "Health topic, e.g., 'Back pain posture', 'Hydration', 'Better sleep', 'Fever home care'.",
        },
        summary: {
          type: "string",
          description: "Concise 2-3 sentence spoken summary of the key medical wellness guidance.",
        },
        tips: {
          type: "array",
          items: { type: "string" },
          description: "4 to 6 actionable, practical, evidence-informed health tips.",
        },
        whenToSeeDoctor: {
          type: "string",
          description: "Clear guidance on warning signs that mean the user should visit a doctor.",
        },
        videoQueries: {
          type: "array",
          items: {
            type: "object",
            properties: {
              title: { type: "string", description: "Short clear video topic title." },
              query: { type: "string", description: "Exact YouTube search query for trustworthy medical/educational videos." },
              reason: { type: "string", description: "One short sentence describing what the video covers." },
            },
            required: ["title", "query"],
          },
          description: "3 trustworthy YouTube educational video suggestions related to the topic.",
        },
      },
      required: ["topic", "summary", "tips", "videoQueries"],
    },
  },
  {
    type: "function" as const,
    name: "get_weather",
    description:
      "Display a live weather and climate card for a city or the user's current location.",
    parameters: {
      type: "object",
      properties: {
        location: { type: "string", description: "City, region, or country." },
        temperature: { type: "string", description: "Current temperature with unit if found." },
        condition: { type: "string", description: "Current weather condition." },
        humidity: { type: "string", description: "Humidity percentage if available." },
        wind: { type: "string", description: "Wind speed if available." },
        summary: { type: "string", description: "Short spoken summary of today's weather and climate." },
      },
      required: ["location", "summary"],
    },
  },
  {
    type: "function" as const,
    name: "search_amazon",
    description:
      "Generate and open an Amazon low-cost product search card sorted from lowest price to highest.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search keywords, e.g., 'men cotton casual shirts'." },
        maxPrice: { type: "number", description: "Optional max price budget filter." },
        currency: { type: "string", description: "INR or USD." },
        marketplace: { type: "string", description: "'amazon.in' or 'amazon.com'." },
        summary: { type: "string", description: "Brief summary of low-cost options found." },
      },
      required: ["query", "summary"],
    },
  },
  {
    type: "function" as const,
    name: "show_info_card",
    description:
      "Present structured reference information (such as badminton rules or step-by-step guides) on screen.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Short heading." },
        category: { type: "string", description: "Single-word category." },
        highlights: {
          type: "array",
          items: { type: "string" },
          description: "4 to 6 crisp accurate key points.",
        },
      },
      required: ["title", "highlights"],
    },
  },
  {
    type: "function" as const,
    name: "make_phone_call",
    description:
      "Place or prepare a phone call using the user's saved local contacts or a spoken phone number.",
    parameters: {
      type: "object",
      properties: {
        recipient: { type: "string", description: "Name of contact or person to call." },
        phoneNumber: { type: "string", description: "Explicit digits if spoken directly." },
      },
      required: ["recipient"],
    },
  },
  {
    type: "function" as const,
    name: "read_mail",
    description:
      "Read aloud or open the local Mail Reader panel when asked to read emails. Gmail is not connected.",
    parameters: {
      type: "object",
      properties: {
        action: { type: "string", description: "'read_current' or 'open_reader'." },
      },
      required: ["action"],
    },
  },
  {
    type: "function" as const,
    name: "add_task",
    description: "Add a new task to the user's local task list.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Concise task title." },
        priority: { type: "string", description: "low, medium, or high." },
        dueLabel: { type: "string", description: "Optional due hint." },
      },
      required: ["title"],
    },
  },
  {
    type: "function" as const,
    name: "complete_task",
    description: "Mark a local task complete or incomplete.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Task id or title keywords." },
        completed: { type: "boolean", description: "True to mark complete." },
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
        query: { type: "string", description: "Task id or title keywords." },
      },
      required: ["query"],
    },
  },
  {
    type: "function" as const,
    name: "save_note",
    description: "Save a persistent local note or memory entry.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Note title." },
        content: { type: "string", description: "Note content." },
        category: { type: "string", description: "Personal, Work, Ideas, Reference, or Memory." },
      },
      required: ["title", "content"],
    },
  },
  {
    type: "function" as const,
    name: "set_timer",
    description: "Start a live local countdown timer with a chime.",
    parameters: {
      type: "object",
      properties: {
        label: { type: "string", description: "Short timer label." },
        seconds: { type: "number", description: "Duration in seconds (5 to 86400)." },
      },
      required: ["label", "seconds"],
    },
  },
  {
    type: "function" as const,
    name: "calculate",
    description: "Evaluate a math expression accurately locally.",
    parameters: {
      type: "object",
      properties: {
        expression: { type: "string", description: "Arithmetic expression." },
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
        theme: { type: "string", description: "'dark' or 'light'." },
      },
      required: ["theme"],
    },
  },
  {
    type: "function" as const,
    name: "search_jobs",
    description:
      "Search for job openings and open direct apply links across LinkedIn, Indeed, Naukri, and Glassdoor.",
    parameters: {
      type: "object",
      properties: {
        role: { type: "string", description: "Job title or skills, e.g., 'Frontend React Developer'." },
        location: { type: "string", description: "City, country, or 'Remote'." },
        experience: { type: "string", description: "Optional level: 'fresher', 'mid', or 'senior'." },
        summary: { type: "string", description: "Brief spoken summary of matching roles and apply links." },
      },
      required: ["role", "summary"],
    },
  },
  {
    type: "function" as const,
    name: "open_view",
    description:
      "Navigate to a workspace section: voice, camera, health, jobs, code, contacts, tasks, notes, timers, or settings.",
    parameters: {
      type: "object",
      properties: {
        view: {
          type: "string",
          description: "One of: voice, camera, health, jobs, code, contacts, tasks, notes, timers, settings.",
        },
      },
      required: ["view"],
    },
  },
];

type TurnRequestBody = {
  input?: unknown;
  systemInstruction?: string;
  thinkingLevel?: string;
};

type VisionRequestBody = {
  imageBase64?: string;
  mimeType?: string;
  question?: string;
};

type ExtractedSource = {
  url: string;
  title?: string;
};

type ExtractedFunctionCall = {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
};

function sanitizeThinkingLevel(level: unknown): "low" | "medium" | "high" {
  if (level === "low" || level === "medium" || level === "high") {
    return level;
  }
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
  app.use(express.json({ limit: "8mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({
      ok: true,
      hasKey: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY"
      ),
    });
  });

  // Multimodal camera object identification endpoint
  app.post("/api/jarvis/vision", async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as VisionRequestBody;
      const rawBase64 = typeof body.imageBase64 === "string" ? body.imageBase64.trim() : "";
      const mimeType =
        body.mimeType === "image/png" || body.mimeType === "image/webp"
          ? body.mimeType
          : "image/jpeg";
      const question =
        typeof body.question === "string" && body.question.trim()
          ? body.question.trim()
          : "Identify the main object or scene in front of the camera and give a clear, helpful spoken summary.";

      if (!rawBase64) {
        res.status(400).json({ error: "Missing camera image data." });
        return;
      }

      // Strip data URL prefix if client sent one
      const cleanBase64 = rawBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, "");
      const ai = getGeminiClient();

      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        input: [
          {
            type: "image",
            mime_type: mimeType,
            data: cleanBase64,
          },
          {
            type: "text",
            text: question,
          },
        ],
        system_instruction:
          "You are Jarvis, a calm female voice assistant identifying objects in front of a camera. Respond strictly matching the JSON schema. Keep summary natural and spoken-friendly (2 to 3 crisp sentences). Describe what the main object is, its likely purpose, and any notable visual details.",
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              objectName: {
                type: "string",
                description: "Short name of the main object identified.",
              },
              category: {
                type: "string",
                description: "Category such as Electronics, Food, Book, Plant, Tool, Furniture, Apparel, or Scene.",
              },
              summary: {
                type: "string",
                description: "Clear 2-3 sentence spoken summary of the object and its use or notable details.",
              },
              keyDetails: {
                type: "array",
                items: { type: "string" },
                description: "3 to 4 brief factual observations (color, condition, material, label text if visible, or practical tip).",
              },
            },
            required: ["objectName", "category", "summary", "keyDetails"],
          },
        },
        generation_config: {
          thinking_level: "low",
        },
        store: false,
      });

      const rawJson = interaction.output_text?.trim() || "{}";
      const parsed = JSON.parse(rawJson) as {
        objectName?: string;
        category?: string;
        summary?: string;
        keyDetails?: string[];
      };

      res.json({
        objectName: parsed.objectName || "Object detected",
        category: parsed.category || "General",
        summary: parsed.summary || "I analyzed the image, but could not determine specific details.",
        keyDetails: Array.isArray(parsed.keyDetails) ? parsed.keyDetails.slice(0, 5) : [],
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Safe self-code update / custom skill draft generator (reviewed & applied locally by user)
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
          "You are Jarvis's self-update code architect. Propose a safe, reviewable local skill update matching the JSON schema. For actionType, pick 'speak' (custom spoken reply), 'open_url' (direct https:// link), or 'open_view' (one of voice, camera, health, jobs, code, contacts, tasks, notes, timers, settings). Include clean TypeScript/JavaScript codeSnippet showing the reusable implementation. Never include malicious code, shell commands, or API keys.",
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              name: { type: "string", description: "Short clear skill name." },
              triggerPhrase: { type: "string", description: "Spoken phrase that activates this skill, e.g., 'morning stretch'." },
              actionType: { type: "string", description: "Must be 'speak', 'open_url', or 'open_view'." },
              actionValue: { type: "string", description: "The spoken text, https:// URL, or target view name." },
              description: { type: "string", description: "One sentence explaining what this update adds." },
              codeSnippet: { type: "string", description: "Clean ready-to-copy TypeScript or JavaScript snippet implementing the feature." },
              summary: { type: "string", description: "Short spoken summary of the drafted self-update." },
            },
            required: ["name", "triggerPhrase", "actionType", "actionValue", "description", "codeSnippet", "summary"],
          },
        },
        generation_config: {
          thinking_level: "low",
        },
        store: false,
      });

      const rawJson = interaction.output_text?.trim() || "{}";
      const parsed = JSON.parse(rawJson) as {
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

  app.post("/api/jarvis/turn", async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as TurnRequestBody;
      const { input, systemInstruction, thinkingLevel } = body;

      if (!input || (typeof input !== "string" && !Array.isArray(input))) {
        res.status(400).json({ error: "Request body must include a valid 'input'." });
        return;
      }

      const ai = getGeminiClient();
      const resolvedThinking = sanitizeThinkingLevel(thinkingLevel);

      const inputText =
        typeof input === "string"
          ? input
          : JSON.stringify(input).toLowerCase();
      const needsWebSearch =
        /\b(weather|climate|temperature|forecast|rain|humidity|amazon|shirt|shirts|price|cost|cheap|low[- ]cost|buy|shop|badminton|rules|health|doctor|symptom|pain|fever|cold|diet|nutrition|sleep|exercise|posture|youtube|video|job|jobs|hiring|career|apply|opening|vacancy|internship|linkedin|naukri|indeed|news|today|latest|current|search)\b/i.test(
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
            : "You are Jarvis, a calm, articulate, female personal voice AI assistant. Answer concisely for speech.",
        tools: activeTools,
        generation_config: {
          thinking_level: resolvedThinking,
        },
        store: false,
      });

      const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
      const functionCalls: ExtractedFunctionCall[] = [];
      const sourcesMap = new Map<string, ExtractedSource>();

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
                fc.arguments && typeof fc.arguments === "object"
                  ? fc.arguments
                  : {},
            });
          }
        } else if (step && step.type === "model_output") {
          const content = (
            step as {
              content?: Array<{
                type?: string;
                annotations?: Array<{ type?: string; url?: string; title?: string }>;
              }>;
            }
          ).content;
          if (Array.isArray(content)) {
            for (const block of content) {
              if (block && block.type === "text" && Array.isArray(block.annotations)) {
                for (const ann of block.annotations) {
                  if (ann.type === "url_citation" && ann.url && !sourcesMap.has(ann.url)) {
                    sourcesMap.set(ann.url, {
                      url: ann.url,
                      title: ann.title,
                    });
                  }
                }
              }
            }
          }
        }
      }

      res.json({
        id: interaction.id ?? null,
        outputText: interaction.output_text ?? "",
        steps,
        functionCalls,
        sources: Array.from(sourcesMap.values()),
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
    console.log(`Jarvis voice agent server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
