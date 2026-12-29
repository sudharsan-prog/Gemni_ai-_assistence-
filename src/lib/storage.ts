import type {
  BookingCategory,
  BookingItem,
  BookingLink,
  ContactItem,
  CookingRecipe,
  CustomSkill,
  JarvisPreferences,
  JobApplication,
  JobPortalLink,
  LandKnowledgeEntry,
  NoteItem,
  PackageUpdateResult,
  ProfessorLesson,
  QuickCommand,
  ResearchReport,
  TaskItem,
  TimerItem,
  TranslationRecord,
  VideoSummaryResult,
} from "../types/jarvis";

export const STORAGE_KEYS = {
  tasks: "jarvis_tasks_v1",
  notes: "jarvis_notes_v1",
  contacts: "jarvis_contacts_v1",
  timers: "jarvis_timers_v1",
  skills: "jarvis_custom_skills_v1",
  jobs: "jarvis_job_applications_v1",
  landBrain: "jarvis_tn_land_brain_v1",
  professorLessons: "jarvis_professor_lessons_v1",
  packageBrain: "jarvis_package_brain_v1",
  recipes: "jarvis_recipes_v1",
  bookings: "jarvis_bookings_v1",
  videoSummaries: "jarvis_video_summaries_v1",
  researchReports: "jarvis_research_reports_v1",
  translations: "jarvis_translations_v1",
  favoriteQuotes: "jarvis_fav_quotes_v1",
  preferences: "jarvis_preferences_v3",
  mailDraft: "jarvis_mail_draft_v1",
} as const;

export const INITIAL_CUSTOM_SKILLS: CustomSkill[] = [];
export const INITIAL_JOB_APPLICATIONS: JobApplication[] = [];
export const INITIAL_TRANSLATIONS: TranslationRecord[] = [];
export const INITIAL_CONTACTS: ContactItem[] = [];
export const INITIAL_TASKS: TaskItem[] = [];
export const INITIAL_PACKAGE_UPDATES: PackageUpdateResult[] = [
  {
    id: "builtin-pkg-tamil-local-voice",
    topic: "Tamil Voice Package (ta-IN) & Local Offline Speech Engine",
    summary:
      "Upgraded Tamil (ta-IN) & local device speech packages: Microsoft Pallavi / Google தமிழ் detection, Tamil number/unit speech normalization, Auto / Local Device / Neural Cloud voice engine selector, plus pyttsx3 & edge-tts Tamil support in jarvis_local_bridge.py.",
    knowledgeNote:
      "Added inspectInstalledVoices, normalizeSpeechUnitsForLang, VoiceEngineMode (auto/local/neural), and offline Tamil TTS commands in jarvis_local_bridge.py.",
    targetFilePath: "src/lib/voice.ts",
    installCommand: "pip install pyttsx3 edge-tts",
    codePatch: "// Active in Jarvis: src/lib/voice.ts + SettingsView.tsx + jarvis_local_bridge.py",
    skillName: "Tamil & Local Voice Engine",
    triggerPhrase: "test tamil voice",
    sources: [],
    createdAt: 1735057000000,
  },
  {
    id: "builtin-pkg-mediapipe",
    topic: "@mediapipe/tasks-vision (^1.5.0) — Finger Air Mouse",
    summary:
      "Live 21-landmark webcam hand tracking that moves the Jarvis cursor with your index finger, pinches thumb + index to click options, and scrolls with two fingers — plus downloadable Windows jarvis_hand_mouse.py.",
    knowledgeNote:
      "Installed @mediapipe/tasks-vision with local WASM (/mediapipe-wasm) and hand_landmarker.task model for offline zero-quota finger tracking.",
    targetFilePath: "src/hooks/useAirMouse.ts",
    installCommand: "npm install @mediapipe/tasks-vision",
    codePatch: "// Active in Jarvis: src/hooks/useAirMouse.ts + src/components/AirMouseOverlay.tsx",
    skillName: "Finger Air Mouse",
    triggerPhrase: "finger tracking",
    sources: [],
    createdAt: 1735056000000,
  },
  {
    id: "builtin-pkg-genai-voice",
    topic: "@google/genai (^2.4.0) — Fast Routing & Indian Girl Voice",
    summary:
      "Updated voice engine with Flash-Lite priority routing, timeout shield, and Indian girl neural TTS (Gemini Kore) across English, Tamil, Malayalam, Kannada, and Hindi.",
    knowledgeNote:
      "Configured createInteractionWithFallback and /api/jarvis/turn to prioritize gemini-3.5-flash-lite with 11s-14s model caps and warm female Kore speech.",
    targetFilePath: "server.ts",
    installCommand: "npm install @google/genai",
    codePatch: "// Active in Jarvis: server.ts (/api/jarvis/turn, /api/jarvis/tts)",
    skillName: "Fast Indian Girl Voice",
    triggerPhrase: "speak faster",
    sources: [],
    createdAt: 1735055000000,
  },
  {
    id: "builtin-pkg-openultron",
    topic: "OpenUltron Security Shield & Offline Tools",
    summary:
      "Masks accidental API keys, JWTs, or tokens before cloud AI calls, scans pasted code/links offline, and runs instant zero-quota unit & Tamil Nadu land conversions, SHA-256, Base64, and JSON validation.",
    knowledgeNote:
      "Ported safe offline utilities and outbound secret redaction in src/lib/privacy.ts and src/lib/ultronTools.ts.",
    targetFilePath: "src/lib/ultronTools.ts",
    installCommand: "built-in (zero extra packages)",
    codePatch: "// Active in Jarvis: src/lib/privacy.ts + src/lib/ultronTools.ts",
    skillName: "Offline Security & Converter",
    triggerPhrase: "convert 5 cent to sqft",
    sources: [],
    createdAt: 1735054000000,
  },
  {
    id: "builtin-pkg-ollama-research",
    topic: "Ollama Switcher, Deep Research & Windows Bridge",
    summary:
      "Top header dropdown to switch instantly between Cloud Gemini and Local Ollama (qwen3:8b / llama3.2), plus Deep Research + TNREGINET mode, PDF Document Q&A, and jarvis_local_bridge.py.",
    knowledgeNote:
      "Connected /api/jarvis/ollama/status and header Engine/Model dropdowns for instant switching between Gemini and Ollama.",
    targetFilePath: "src/App.tsx",
    installCommand: "built-in (supports local Ollama at http://localhost:11434)",
    codePatch: "// Active in Jarvis: server.ts (/api/jarvis/ollama/status) + header dropdowns",
    skillName: "Gemini / Ollama Switcher",
    triggerPhrase: "check ollama",
    sources: [],
    createdAt: 1735053000000,
  },
];

export function mergeBuiltInPackageUpdates(saved: PackageUpdateResult[]): PackageUpdateResult[] {
  const existingIds = new Set(saved.map((item) => item.id));
  const missingBuiltIns = INITIAL_PACKAGE_UPDATES.filter((b) => !existingIds.has(b.id));
  return [...saved, ...missingBuiltIns];
}
export const INITIAL_RECIPES: CookingRecipe[] = [];
export const INITIAL_BOOKINGS: BookingItem[] = [];
export const INITIAL_VIDEO_SUMMARIES: VideoSummaryResult[] = [];
export const INITIAL_RESEARCH_REPORTS: ResearchReport[] = [];

export const DEFAULT_PREFERENCES: JarvisPreferences = {
  assistantName: "Jarvis",
  userName: "Sudharsan",
  language: "en",
  greetOnOpen: true,
  customInstructions: "",
  theme: "dark",
  thinkingLevel: "low",
  speakReplies: true,
  handsFree: false,
  wakeMicOff: false,
  voiceURI: "",
  voiceEngine: "auto",
  speechRate: 1.0,
  speechPitch: 1.08,
  defaultMarketplace: "amazon.in",
  iosPhoneNumber: "",
  aiProvider: "gemini",
  geminiModel: "gemini-3.5-flash-lite",
  ollamaUrl: "http://localhost:11434",
  ollamaModel: "llama3.2",
};

export const INITIAL_PROFESSOR_LESSONS: ProfessorLesson[] = [
  {
    id: "prof-python-basics",
    track: "Python",
    level: "Beginner",
    title: "Variables, Lists & Loops in Python",
    summary:
      "Variables store single values, lists hold ordered collections, and for-loops let you repeat work cleanly over every item in a list.",
    explanation:
      "In Python you do not need to declare variable types—just assign with '='. A list uses square brackets [ ] and keeps items in order. When you write a for-loop, Python visits each item one by one so you can inspect, calculate, or transform data in a few clear lines.",
    codeExample:
      "scores = [78, 85, 92, 68]\ntotal = 0\n\nfor score in scores:\n    total += score\n\naverage = total / len(scores)\nprint(f'Average score: {average:.1f}')",
    codeLanguage: "python",
    steps: [
      "Create a list named scores with four integer values.",
      "Initialize total to 0 before the loop starts.",
      "Use a for-loop to add each score into total one at a time.",
      "Divide total by len(scores) to calculate the average and print it with an f-string.",
    ],
    practiceTask:
      "Modify the list to include your 5 favorite subjects' marks and print both the highest score using max(scores) and the average.",
    quizQuestion: "Which built-in Python function returns the number of items in a list?",
    quizOptions: ["count()", "len()", "size()", "total()"],
    quizAnswerIndex: 1,
    quizExplanation: "len(my_list) returns the exact number of elements in a Python list.",
    videos: [
      {
        title: "Python for Beginners – Full Course",
        query: "python beginners variables lists loops tutorial",
        url: "https://www.youtube.com/results?search_query=python+beginners+variables+lists+loops+tutorial",
        reason: "Visual walkthrough of core Python syntax.",
      },
    ],
    sources: [{ url: "https://docs.python.org/3/tutorial/", title: "Official Python Tutorial" }],
    completed: false,
    createdAt: Date.now() - 86400_000,
  },
  {
    id: "prof-powerbi-dax",
    track: "Power BI",
    level: "Beginner",
    title: "Data Modeling & Essential DAX Measures",
    summary:
      "Clean your raw tables in Power Query, link dimension tables to fact tables in a Star Schema, and create reusable DAX measures instead of extra calculated columns.",
    explanation:
      "Power BI shines when you separate lookup tables (Date, Customer, Product) from transaction tables (Sales). Connect them with one-to-many relationships. Then write lightweight DAX measures like SUM and CALCULATE—they evaluate dynamically based on every slicer and visual filter on your dashboard.",
    codeExample:
      "Total Sales = SUM(Sales[Amount])\n\nChennai Sales =\nCALCULATE(\n    [Total Sales],\n    Customers[City] = \"Chennai\"\n)",
    codeLanguage: "dax",
    steps: [
      "Load Excel/CSV data through Transform Data (Power Query) and fix column data types.",
      "In Model View, drag CustomerID from Customers (1) to Sales (*) to form a clean relationship.",
      "Right-click your Sales table and choose New Measure.",
      "Write Total Sales = SUM(Sales[Amount]), then create a filtered measure using CALCULATE.",
    ],
    practiceTask:
      "Create a new measure called High Value Sales that filters [Total Sales] where Sales[Amount] > 5000, and plot it on a Card visual.",
    quizQuestion: "Which DAX function changes the filter context of a calculation?",
    quizOptions: ["FILTERBY()", "CALCULATE()", "SUMIF()", "LOOKUP()"],
    quizAnswerIndex: 1,
    quizExplanation: "CALCULATE() modifies or adds filters while evaluating an expression in Power BI.",
    videos: [
      {
        title: "Power BI & DAX Basics Explained",
        query: "power bi dax measures calculate tutorial beginners",
        url: "https://www.youtube.com/results?search_query=power+bi+dax+measures+calculate+tutorial+beginners",
        reason: "Step-by-step introduction to Star Schema and DAX.",
      },
    ],
    sources: [{ url: "https://learn.microsoft.com/en-us/dax/", title: "Microsoft DAX Documentation" }],
    completed: false,
    createdAt: Date.now() - 86400_000,
  },
  {
    id: "prof-sql-joins",
    track: "SQL",
    level: "Beginner",
    title: "SELECT, WHERE, GROUP BY & INNER JOIN",
    summary:
      "SQL lets you filter, combine, and summarize database tables using readable English-like statements.",
    explanation:
      "Use SELECT to choose columns, FROM for the main table, INNER JOIN to match related rows across two tables, WHERE to filter rows before grouping, and GROUP BY to compute totals per category or customer.",
    codeExample:
      "SELECT\n    c.name AS customer_name,\n    COUNT(o.order_id) AS total_orders,\n    SUM(o.amount) AS total_spent\nFROM customers c\nINNER JOIN orders o ON c.id = o.customer_id\nWHERE o.status = 'Completed'\nGROUP BY c.name\nORDER BY total_spent DESC;",
    codeLanguage: "sql",
    steps: [
      "Identify the primary table (customers) and related table (orders).",
      "Match rows using the shared key: c.id = o.customer_id.",
      "Filter only 'Completed' orders with WHERE before aggregating.",
      "Group by customer name and sort highest spend first with ORDER BY DESC.",
    ],
    practiceTask:
      "Add a HAVING COUNT(o.order_id) >= 2 clause after GROUP BY so only repeat customers appear in the output.",
    quizQuestion: "Which SQL clause filters aggregated groups created by GROUP BY?",
    quizOptions: ["WHERE", "HAVING", "ORDER BY", "DISTINCT"],
    quizAnswerIndex: 1,
    quizExplanation: "WHERE filters individual rows before grouping; HAVING filters groups after aggregation.",
    videos: [
      {
        title: "SQL Joins & GROUP BY Tutorial",
        query: "sql joins group by having tutorial beginners",
        url: "https://www.youtube.com/results?search_query=sql+joins+group+by+having+tutorial+beginners",
        reason: "Clear visual guide to combining tables and summarizing rows.",
      },
    ],
    sources: [{ url: "https://www.postgresql.org/docs/current/tutorial.html", title: "PostgreSQL Tutorial" }],
    completed: false,
    createdAt: Date.now() - 86400_000,
  },
];

export const ABILITIES_OVERVIEW: string[] = [
  "Voice-first companion with upgraded Tamil (ta-IN) voice pack, Local Device offline speech engine & Cloud Neural Indian female voice across English, Tamil, Malayalam, Kannada, and Hindi",
  "Two-way Translator across all 5 languages (speak & listen both ways)",
  "Video Summarizer: upload a clip or paste a link to get summaries & takeaways in all 5 languages",
  "Deep Research & Document Vault: structured downloadable MD/TXT reports (with TNREGINET official mode) and PDF/TXT/CSV document Q&A",
  "Today's News Briefing: live India, Tamil Nadu, World, Tech & AI, Business/Gold, and Sports headlines read aloud in your language",
  "Live Gold & Finance Intel: real-time XAU/XAG spot prices & USD/INR conversion, India city retail gold rates (Chennai, Mumbai, Delhi, Bengaluru, Hyderabad), 22K/24K/Sovereign calculator & free API guide",
  "Cooking Intel: step-by-step South Indian, Tamil, healthy, or pantry-ingredient recipes with chef tips & YouTube videos",
  "Personal Booking Hub: prepares Rapido/Uber/Ola rides, BookMyShow movies, RedBus/IRCTC travel & Swiggy/Zomato orders with ready links and task tracking",
  "Professor Mode teaching Python, Power BI, SQL, or any topic with code examples, exercises & quizzes",
  "Self-Update Package & Code Studio: learns new topics into local brain, creates downloadable VS Code patches & explains open-source code line by line",
  "Jobs Search & Cursor Auto-Apply Script helper (generates safe local Python mouse/keyboard script + tracks applications)",
  "Windows Apps launchers & Local Python Companion (openWakeWord 'Hey Jarvis', local pyttsx3/edge-tts Tamil speech, CPU/RAM/GPU monitor, Windows brightness/volume scripts)",
  "Tamil Nadu Land Legal Brain (Patta, Chitta, EC, Sale Deed, DTCP/CMDA with online research & YouTube guides)",
  "Camera object scanner + Full-Screen End-to-End Vision Analyzer (sees your entire screen, open apps, tabs & running tasks) + Precision Finger Air Mouse (One-Euro stabilized across tabs & Windows jarvis_hand_mouse.py)",
  "Doctor health tips with YouTube videos, Live weather, Low-cost Amazon search, Local mail reader & iOS briefing calls",
  "Close Buddy mode for motivation quotes, short love stories & caring suggestions",
  "OpenUltron Security Shield: masks accidental API keys/tokens before AI calls + scans pasted code & links offline",
  "Zero-Quota Offline Utilities (OpenUltron tools): instant unit & TN land (cent/ground/acre/sqft) converter, SHA-256, Base64, JSON validator & word count",
  "Top-bar AI Engine & Model Switcher: switch instantly between Gemini (3.5-flash-lite / helium / 4-hydrogen) and Local Ollama models right from the top header",
];

export const DEFAULT_QUICK_COMMANDS: QuickCommand[] = [
  {
    id: "qc-land",
    label: "TN land legal guide",
    spoken: "Study and explain the Tamil Nadu legal documentation process for land registration, Patta, Chitta, and EC.",
  },
  {
    id: "qc-windows",
    label: "Open WhatsApp & message Mom",
    spoken: "Open WhatsApp on my Windows laptop, go to chat, search Mom, and message her hi mom where are you.",
  },
  {
    id: "qc-ios-call",
    label: "Briefing call",
    spoken: "Call Sudharsan on my iPhone and read out all pending works.",
  },
  {
    id: "qc-health",
    label: "Doctor health tips",
    spoken: "Give me doctor health tips for daily posture and back pain with related YouTube videos and a summary.",
  },
  {
    id: "qc-camera",
    label: "Scan camera object",
    spoken: "Identify the object in front of my camera.",
  },
  {
    id: "qc-jobs",
    label: "Job search & apply",
    spoken: "Search for software developer jobs in Chennai and open apply links.",
  },
  {
    id: "qc-buddy",
    label: "Motivate me",
    spoken: "Be my close buddy and give me an inspiring motivational quote and one uplifting suggestion for my day.",
  },
];

export const INITIAL_NOTES: NoteItem[] = [
  {
    id: "note-welcome-1",
    title: "Local voice memory",
    content:
      "Tasks, notes, contacts, TN Land Legal Brain entries, custom skills, and translations stay stored locally in this browser for Sudharsan.",
    category: "Memory",
    updatedAt: Date.now() - 3600_000,
  },
];

// Starter Tamil Nadu land legal documentation entries stored locally in Jarvis's Brain
export const INITIAL_LAND_BRAIN: LandKnowledgeEntry[] = [
  {
    id: "tn-patta-chitta",
    topic: "Patta, Chitta & A-Register Verification (Tamil Nadu)",
    summary:
      "Patta proves legal land ownership in the Tamil Nadu revenue records, while Chitta classifies land as wetland (Nanjai) or dryland (Punjai) with area details. Always verify both match the seller's Sale Deed and Survey Number before buying or registering.",
    steps: [
      "Visit the official TN e-Services portal (eservices.tn.gov.in) and select View Patta & FMB / Chitta.",
      "Choose District, Taluk, Village, and enter either the Patta Number or Survey/Sub-division Number.",
      "Verify the owner's full name, exact land extent (Hectare/Are/Sq.ft), and land classification (Nanjai or Punjai).",
      "Check the A-Register extract to confirm the property is not classified as government poramboke or restricted land.",
      "Download the digitally signed Patta copy and cross-check it with the FMB sketch boundaries.",
    ],
    documentsRequired: [
      "Survey Number & Sub-division Number",
      "Previous Sale Deed / Parent Document",
      "Village & Taluk details",
      "Buyer's Aadhaar & PAN (for name transfer / Patta mutation)",
    ],
    officialPortalUrl: "https://eservices.tn.gov.in/eservicesnew/index.html",
    officialPortalLabel: "TN Land e-Services Portal",
    videos: [
      {
        title: "How to check Patta Chitta online in Tamil Nadu",
        query: "tamil nadu patta chitta online check guide",
        url: "https://www.youtube.com/results?search_query=tamil+nadu+patta+chitta+online+check+guide",
        reason: "Step-by-step walkthrough of eservices.tn.gov.in.",
      },
      {
        title: "How to read FMB sketch and A-Register",
        query: "how to check FMB sketch A register tamil nadu",
        url: "https://www.youtube.com/results?search_query=how+to+check+FMB+sketch+A+register+tamil+nadu",
        reason: "Boundary verification and land classification explained.",
      },
    ],
    sources: [
      {
        url: "https://eservices.tn.gov.in/eservicesnew/index.html",
        title: "TN Revenue Department e-Services",
      },
    ],
    studiedAt: Date.now() - 86400_000,
  },
  {
    id: "tn-ec-tnreginet",
    topic: "Encumbrance Certificate (EC) & Guideline Value (TNREGINET)",
    summary:
      "The Encumbrance Certificate (EC) lists every registered sale, mortgage, lease, or settlement transaction on a property over a chosen period. Checking at least 30 years of EC on TNREGINET confirms the land has clear title and no hidden loans or disputes.",
    steps: [
      "Open tnreginet.gov.in and navigate to E-Services > Encumbrance Certificate > View EC.",
      "Select Zone, District, Sub-Registrar Office (SRO), Village, and Survey/Sub-division Number.",
      "Set the search period for at least the past 30 years up to today's date.",
      "Review every listed document number, executant, and claimant to ensure an unbroken chain of ownership.",
      "Check the official Guideline Value on TNREGINET to estimate Stamp Duty (7%) and Registration Fee (4%) accurately.",
    ],
    documentsRequired: [
      "Sub-Registrar Office (SRO) name",
      "Survey Number, Sub-division & Plot/Door Number",
      "Boundary details (North, South, East, West)",
      "Period of verification (30+ years recommended)",
    ],
    officialPortalUrl: "https://tnreginet.gov.in/portal/",
    officialPortalLabel: "TNREGINET Official Portal",
    videos: [
      {
        title: "How to download EC online in Tamil Nadu (TNREGINET)",
        query: "how to check download EC online tamil nadu tnreginet",
        url: "https://www.youtube.com/results?search_query=how+to+check+download+EC+online+tamil+nadu+tnreginet",
        reason: "Official process to view and download Encumbrance Certificate.",
      },
      {
        title: "Stamp duty & registration charges calculation TN",
        query: "tamil nadu land registration stamp duty calculation",
        url: "https://www.youtube.com/results?search_query=tamil+nadu+land+registration+stamp+duty+calculation",
        reason: "Breakdown of guideline value, stamp duty, and SRO fees.",
      },
    ],
    sources: [
      {
        url: "https://tnreginet.gov.in/portal/",
        title: "TNREGINET Registration Department",
      },
    ],
    studiedAt: Date.now() - 86400_000,
  },
  {
    id: "tn-sale-deed-checklist",
    topic: "Land Purchase Legal Checklist & Sale Deed Registration",
    summary:
      "Before registering land in Tamil Nadu, have an independent property lawyer verify parent documents, DTCP or CMDA layout approval, tax receipts, and legal heir records if inherited. Once clear, book an SRO token on TNREGINET and apply for Patta transfer immediately after registration.",
    steps: [
      "Verify Parent Documents (Title Deeds) tracing ownership continuously for at least 30 years.",
      "Confirm layout approval from DTCP or CMDA (and RERA registration for eligible projects).",
      "Inspect the physical site boundaries against the FMB sketch and approved layout plan.",
      "Collect updated property tax, water/EB receipts, and Legal Heir / Death Certificates if inherited.",
      "Draft the Sale Deed, pay Stamp Duty & Registration Fee online, and register at the SRO with two witnesses.",
      "Immediately submit the online Patta Name Transfer (Sub-division/Full transfer) application after receiving the registered deed.",
    ],
    documentsRequired: [
      "Original Sale Deed & 30-year Parent Deeds",
      "Latest Encumbrance Certificate (EC) & Patta/Chitta",
      "DTCP / CMDA Approval Order & Approved Layout",
      "FMB Sketch & Property Tax Receipts",
      "Buyer, Seller & Two Witnesses Aadhaar + PAN",
    ],
    officialPortalUrl: "https://www.tn.gov.in/department/26",
    officialPortalLabel: "TN Registration & Stamps Info",
    videos: [
      {
        title: "Complete document checklist before buying land in TN",
        query: "documents to check before buying land tamil nadu lawyer",
        url: "https://www.youtube.com/results?search_query=documents+to+check+before+buying+land+tamil+nadu+lawyer",
        reason: "Legal verification checklist from Tamil Nadu property experts.",
      },
      {
        title: "DTCP vs CMDA approval explained",
        query: "DTCP CMDA plot approval check online tamil nadu",
        url: "https://www.youtube.com/results?search_query=DTCP+CMDA+plot+approval+check+online+tamil+nadu",
        reason: "How to confirm a layout is legally approved.",
      },
    ],
    sources: [
      {
        url: "https://tnreginet.gov.in/portal/",
        title: "TNREGINET Portal",
      },
    ],
    studiedAt: Date.now() - 86400_000,
  },
];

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

export interface FinanceApiInfo {
  name: string;
  endpoint: string;
  coverage: string;
  keyRequired: string;
  status: string;
  url: string;
}

export const FREE_FINANCE_APIS: FinanceApiInfo[] = [
  {
    name: "Gold-API (Spot XAU / XAG)",
    endpoint: "https://api.gold-api.com/price/XAU",
    coverage: "Live international gold & silver spot prices in USD/oz",
    keyRequired: "No API key required (active now)",
    status: "Live in Jarvis",
    url: "https://gold-api.com/",
  },
  {
    name: "ExchangeRate-API (Open USD/INR)",
    endpoint: "https://open.er-api.com/v6/latest/USD",
    coverage: "Daily/live USD to INR and global forex rates",
    keyRequired: "No API key required (active now)",
    status: "Live in Jarvis",
    url: "https://www.exchangerate-api.com/",
  },
  {
    name: "GoldAPI.io",
    endpoint: "https://www.goldapi.io/api/XAU/INR",
    coverage: "Direct XAU/INR with 24K/22K/18K gram breakdown",
    keyRequired: "Free key (limited monthly requests)",
    status: "Optional upgrade",
    url: "https://www.goldapi.io/",
  },
  {
    name: "Alpha Vantage",
    endpoint: "https://www.alphavantage.co/query",
    coverage: "Stocks, ETFs, forex, crypto, commodities & technicals",
    keyRequired: "Free key",
    status: "Optional upgrade",
    url: "https://www.alphavantage.co/",
  },
  {
    name: "Twelve Data / Finnhub",
    endpoint: "https://finnhub.io/api/v1/quote",
    coverage: "Global equity quotes, market news & earnings calendar",
    keyRequired: "Free key",
    status: "Optional upgrade",
    url: "https://finnhub.io/",
  },
];

export function buildBookingLinks(
  category: BookingCategory,
  title: string,
  fromLocation?: string,
  toLocation?: string
): BookingLink[] {
  const from = (fromLocation || "").trim();
  const to = (toLocation || "").trim();
  const q = encodeURIComponent(title.trim() || `${from} ${to}`.trim());
  const routeMapsUrl =
    from || to
      ? `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(from)}&destination=${encodeURIComponent(to)}`
      : "https://www.google.com/maps";

  if (category === "ride") {
    return [
      { label: "Rapido", url: "https://www.rapido.bike/" },
      { label: "Uber", url: "https://m.uber.com/looking" },
      { label: "Ola Cabs", url: "https://book.olacabs.com/" },
      { label: "Google Maps Route", url: routeMapsUrl },
    ];
  }
  if (category === "movie") {
    return [
      { label: "BookMyShow", url: `https://in.bookmyshow.com/explore/movies` },
      { label: "District (Zomato)", url: "https://www.district.in/movies/" },
      { label: "Search Showtimes", url: `https://www.google.com/search?q=${q}+showtimes+tickets` },
    ];
  }
  if (category === "travel") {
    return [
      { label: "IRCTC Rail", url: "https://www.irctc.co.in/nget/train-search" },
      { label: "RedBus", url: "https://www.redbus.in/" },
      { label: "MakeMyTrip", url: "https://www.makemytrip.com/" },
      { label: "Google Maps Route", url: routeMapsUrl },
    ];
  }
  if (category === "food") {
    return [
      { label: "Swiggy", url: `https://www.swiggy.com/search?query=${q}` },
      { label: "Zomato", url: `https://www.zomato.com/search?q=${q}` },
    ];
  }
  return [
    { label: "Search Booking", url: `https://www.google.com/search?q=${q}+booking` },
    { label: "Google Maps", url: routeMapsUrl },
  ];
}
