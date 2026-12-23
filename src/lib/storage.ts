import type {
  ContactItem,
  CustomSkill,
  JarvisPreferences,
  JobApplication,
  JobPortalLink,
  NoteItem,
  QuickCommand,
  TaskItem,
  TimerItem,
} from "../types/jarvis";

export const STORAGE_KEYS = {
  tasks: "jarvis_tasks_v1",
  notes: "jarvis_notes_v1",
  contacts: "jarvis_contacts_v1",
  timers: "jarvis_timers_v1",
  skills: "jarvis_custom_skills_v1",
  jobs: "jarvis_job_applications_v1",
  preferences: "jarvis_preferences_v2",
  quickCommands: "jarvis_quick_commands_v2",
  mailDraft: "jarvis_mail_draft_v1",
} as const;

export const INITIAL_CUSTOM_SKILLS: CustomSkill[] = [];
export const INITIAL_JOB_APPLICATIONS: JobApplication[] = [];

export const DEFAULT_PREFERENCES: JarvisPreferences = {
  assistantName: "Jarvis",
  userName: "",
  customInstructions: "",
  theme: "dark",
  thinkingLevel: "low",
  speakReplies: true,
  handsFree: false,
  voiceURI: "",
  speechRate: 1.0,
  speechPitch: 1.05,
  defaultMarketplace: "amazon.in",
};

export const DEFAULT_QUICK_COMMANDS: QuickCommand[] = [
  {
    id: "qc-camera",
    label: "Scan camera object",
    spoken: "Identify the object in front of my camera.",
  },
  {
    id: "qc-health",
    label: "Doctor health tips",
    spoken: "Give me doctor health tips for daily posture and back pain with related YouTube videos and a summary.",
  },
  {
    id: "qc-badminton",
    label: "Badminton rules",
    spoken: "What are the official rules in badminton?",
  },
  {
    id: "qc-weather",
    label: "Weather & climate",
    spoken: "What is the current weather and climate today?",
  },
  {
    id: "qc-amazon",
    label: "Low-cost Amazon shirts",
    spoken: "Search for low-cost casual shirts on Amazon sorted from lowest price.",
  },
  {
    id: "qc-mail",
    label: "Read mail",
    spoken: "Read my email.",
  },
  {
    id: "qc-jobs",
    label: "Job search & apply",
    spoken: "Search for software developer jobs in Remote and open apply links.",
  },
  {
    id: "qc-call",
    label: "Make a phone call",
    spoken: "I want to make a phone call. Open my contacts or ask who to call.",
  },
  {
    id: "qc-code",
    label: "Self-update skill",
    spoken: "Open Code Studio so I can add a new custom skill.",
  },
];

export const INITIAL_TASKS: TaskItem[] = [];

export const INITIAL_NOTES: NoteItem[] = [
  {
    id: "note-welcome-1",
    title: "Local voice memory",
    content:
      "Tasks, notes, contacts, and timers stay stored locally in this browser. Ask Jarvis by voice to remember details anytime.",
    category: "Memory",
    updatedAt: Date.now() - 3600_000,
  },
];

export const INITIAL_CONTACTS: ContactItem[] = [];

export function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

export function saveToStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function loadTimers(): TimerItem[] {
  const saved = loadFromStorage<TimerItem[]>(STORAGE_KEYS.timers, []);
  const now = Date.now();
  return saved.map((timer) => {
    if (timer.running && timer.endAt) {
      const remaining = Math.max(0, Math.ceil((timer.endAt - now) / 1000));
      return {
        ...timer,
        remainingSec: remaining,
        running: remaining > 0,
        completed: remaining === 0,
      };
    }
    return timer;
  });
}

export function clearAllJarvisStorage(): void {
  Object.values(STORAGE_KEYS).forEach((key) => {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore storage errors
    }
  });
}

export function formatTimeRemaining(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  const pad = (n: number) => n.toString().padStart(2, "0");
  if (hrs > 0) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function parseDurationToSeconds(raw: string): number | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;

  const unitRegex =
    /(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours|m|min|mins|minute|minutes|s|sec|secs|second|seconds)/g;
  let total = 0;
  let matched = false;
  let match: RegExpExecArray | null;
  while ((match = unitRegex.exec(trimmed)) !== null) {
    matched = true;
    const value = Number(match[1]);
    const unit = match[2];
    if (unit.startsWith("h")) total += value * 3600;
    else if (unit.startsWith("m")) total += value * 60;
    else total += value;
  }

  if (matched && total > 0) {
    return Math.min(86400, Math.max(1, Math.round(total)));
  }

  if (/^\d{1,2}:\d{2}$/.test(trimmed)) {
    const [m, s] = trimmed.split(":").map(Number);
    const sec = m * 60 + s;
    return sec > 0 ? Math.min(86400, sec) : null;
  }

  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const mins = Number(trimmed);
    return mins > 0 ? Math.min(86400, Math.round(mins * 60)) : null;
  }

  return null;
}

export function buildAmazonSearchUrl(
  query: string,
  marketplace: string,
  maxPrice?: number
): string {
  const domain = marketplace === "amazon.com" ? "www.amazon.com" : "www.amazon.in";
  const params = new URLSearchParams({
    k: query.trim() || "shirts",
    s: "price-asc-rank",
  });
  if (maxPrice && Number.isFinite(maxPrice) && maxPrice > 0) {
    // Amazon rh price parameter uses minor currency units (paise/cents)
    params.set("rh", `p_36:-${Math.round(maxPrice * 100)}`);
  }
  return `https://${domain}/s?${params.toString()}`;
}

export function buildJobPortalLinks(
  role: string,
  location: string,
  experience?: string
): JobPortalLink[] {
  const cleanRole = role.trim() || "software developer";
  const cleanLoc = location.trim();
  const expTerm =
    experience === "fresher"
      ? " fresher entry level"
      : experience === "senior"
      ? " senior"
      : "";
  const fullRole = `${cleanRole}${expTerm}`.trim();

  const linkedinParams = new URLSearchParams({ keywords: fullRole });
  if (cleanLoc) linkedinParams.set("location", cleanLoc);

  const indeedParams = new URLSearchParams({ q: fullRole });
  if (cleanLoc) indeedParams.set("l", cleanLoc);

  const slug = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  const naukriUrl = cleanLoc
    ? `https://www.naukri.com/${slug(fullRole)}-jobs-in-${slug(cleanLoc)}`
    : `https://www.naukri.com/${slug(fullRole)}-jobs`;

  const glassdoorParams = new URLSearchParams({
    sc: "keyword",
    keyword: fullRole,
  });
  if (cleanLoc) glassdoorParams.set("locKeyword", cleanLoc);

  return [
    {
      portal: "LinkedIn",
      url: `https://www.linkedin.com/jobs/search/?${linkedinParams.toString()}`,
    },
    {
      portal: "Indeed",
      url: `https://in.indeed.com/jobs?${indeedParams.toString()}`,
    },
    {
      portal: "Naukri",
      url: naukriUrl,
    },
    {
      portal: "Glassdoor",
      url: `https://www.glassdoor.co.in/Job/jobs.htm?${glassdoorParams.toString()}`,
    },
  ];
}

export function sanitizePhoneForTel(raw: string): string {
  return raw.replace(/[^+\d]/g, "");
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
