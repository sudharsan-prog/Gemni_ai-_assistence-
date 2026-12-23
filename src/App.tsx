import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Menu, Volume2, VolumeX, X } from "lucide-react";
import { Sidebar } from "./components/Sidebar";
import { TechnoParticleField } from "./components/TechnoParticleField";
import { VoiceConsoleView } from "./components/VoiceConsoleView";
import { ProfessorView } from "./components/ProfessorView";
import { ResearchVaultView } from "./components/ResearchVaultView";
import { NewsView } from "./components/NewsView";
import { CookingView } from "./components/CookingView";
import { FinanceView } from "./components/FinanceView";
import { BookingsView } from "./components/BookingsView";
import { VideoSummaryView } from "./components/VideoSummaryView";
import { BuddyView } from "./components/BuddyView";
import { TranslatorView } from "./components/TranslatorView";
import { LandBrainView } from "./components/LandBrainView";
import { WindowsAppsView } from "./components/WindowsAppsView";
import { CameraView } from "./components/CameraView";
import { HealthView } from "./components/HealthView";
import { JobsView } from "./components/JobsView";
import { CodeStudioView } from "./components/CodeStudioView";
import { ContactsView } from "./components/ContactsView";
import { TasksView } from "./components/TasksView";
import { NotesView } from "./components/NotesView";
import { TimersView } from "./components/TimersView";
import { SettingsView } from "./components/SettingsView";
import { playTimerChime } from "./lib/audio";
import { evaluateExpression } from "./lib/math";
import {
  ABILITIES_OVERVIEW,
  buildAmazonSearchUrl,
  buildBookingLinks,
  buildJobPortalLinks,
  clearAllJarvisStorage,
  createId,
  DEFAULT_PREFERENCES,
  downloadTextFile,
  formatTimeRemaining,
  INITIAL_BOOKINGS,
  INITIAL_CONTACTS,
  INITIAL_CUSTOM_SKILLS,
  INITIAL_JOB_APPLICATIONS,
  INITIAL_LAND_BRAIN,
  INITIAL_NOTES,
  INITIAL_PACKAGE_UPDATES,
  INITIAL_PROFESSOR_LESSONS,
  INITIAL_RECIPES,
  INITIAL_TASKS,
  INITIAL_TRANSLATIONS,
  INITIAL_VIDEO_SUMMARIES,
  INITIAL_RESEARCH_REPORTS,
  loadFromStorage,
  loadTimers,
  sanitizePhoneForTel,
  saveToStorage,
  STORAGE_KEYS,
} from "./lib/storage";
import {
  createVoiceRecognizer,
  isSpeechRecognitionSupported,
  speakText,
  stopSpeaking,
} from "./lib/voice";
import { SUPPORTED_LANGUAGES } from "./types/jarvis";
import type {
  AgentCardPayload,
  BookingCategory,
  BookingItem,
  BookingStatus,
  ContactItem,
  CookingRecipe,
  CustomSkill,
  JarvisPreferences,
  JarvisSnapshot,
  JobApplication,
  JobStatus,
  LandKnowledgeEntry,
  LiveGoldSnapshot,
  LocalEmailDraft,
  NoteItem,
  PackageUpdateResult,
  Priority,
  ProfessorLesson,
  ProfessorLevel,
  SupportedLang,
  TaskItem,
  TimerItem,
  TranslationRecord,
  VideoSummaryResult,
  ResearchReport,
  NewsBriefing,
  ViewId,
  VisionScanResult,
  VoicePhase,
  WebSource,
  YouTubeSuggestion,
} from "./types/jarvis";

interface TurnApiResponse {
  id: string | null;
  outputText: string;
  steps: Array<Record<string, unknown>>;
  functionCalls: Array<{
    id: string;
    name: string;
    arguments: Record<string, unknown>;
  }>;
  sources: WebSource[];
  error?: string;
}

const VALID_VIEWS: ViewId[] = [
  "voice",
  "professor",
  "research",
  "news",
  "cooking",
  "finance",
  "bookings",
  "video",
  "buddy",
  "translator",
  "camera",
  "land",
  "health",
  "jobs",
  "windows",
  "code",
  "contacts",
  "tasks",
  "notes",
  "timers",
  "settings",
];

const VIEW_TITLES: Record<ViewId, string> = {
  voice: "Voice",
  professor: "Professor",
  research: "Research & Docs",
  news: "Today's News",
  cooking: "Cooking Intel",
  finance: "Live Gold & Finance",
  bookings: "Bookings Hub",
  video: "Video Summarizer",
  buddy: "Close Buddy",
  translator: "Translator",
  camera: "Camera Scanner",
  land: "TN Land Brain",
  health: "Health & Videos",
  jobs: "Jobs & Apply",
  windows: "Windows Apps",
  code: "Code Studio",
  contacts: "Contacts & iPhone",
  tasks: "Tasks",
  notes: "Notes & Memory",
  timers: "Timers",
  settings: "Settings",
};

const EMPTY_MAIL_DRAFT: LocalEmailDraft = {
  subject: "",
  sender: "",
  body: "",
};

export default function App() {
  const [tasks, setTasks] = useState<TaskItem[]>(() =>
    loadFromStorage<TaskItem[]>(STORAGE_KEYS.tasks, INITIAL_TASKS)
  );
  const [notes, setNotes] = useState<NoteItem[]>(() =>
    loadFromStorage<NoteItem[]>(STORAGE_KEYS.notes, INITIAL_NOTES)
  );
  const [contacts, setContacts] = useState<ContactItem[]>(() =>
    loadFromStorage<ContactItem[]>(STORAGE_KEYS.contacts, INITIAL_CONTACTS)
  );
  const [customSkills, setCustomSkills] = useState<CustomSkill[]>(() =>
    loadFromStorage<CustomSkill[]>(STORAGE_KEYS.skills, INITIAL_CUSTOM_SKILLS)
  );
  const [jobApplications, setJobApplications] = useState<JobApplication[]>(() =>
    loadFromStorage<JobApplication[]>(STORAGE_KEYS.jobs, INITIAL_JOB_APPLICATIONS)
  );
  const [landBrain, setLandBrain] = useState<LandKnowledgeEntry[]>(() => {
    const saved = loadFromStorage<LandKnowledgeEntry[]>(
      STORAGE_KEYS.landBrain,
      INITIAL_LAND_BRAIN
    );
    return Array.isArray(saved) && saved.length > 0 ? saved : INITIAL_LAND_BRAIN;
  });
  const [professorLessons, setProfessorLessons] = useState<ProfessorLesson[]>(() => {
    const saved = loadFromStorage<ProfessorLesson[]>(
      STORAGE_KEYS.professorLessons,
      INITIAL_PROFESSOR_LESSONS
    );
    return Array.isArray(saved) && saved.length > 0 ? saved : INITIAL_PROFESSOR_LESSONS;
  });
  const [packageUpdates, setPackageUpdates] = useState<PackageUpdateResult[]>(() =>
    loadFromStorage<PackageUpdateResult[]>(STORAGE_KEYS.packageBrain, INITIAL_PACKAGE_UPDATES)
  );
  const [recipes, setRecipes] = useState<CookingRecipe[]>(() =>
    loadFromStorage<CookingRecipe[]>(STORAGE_KEYS.recipes, INITIAL_RECIPES)
  );
  const [bookings, setBookings] = useState<BookingItem[]>(() =>
    loadFromStorage<BookingItem[]>(STORAGE_KEYS.bookings, INITIAL_BOOKINGS)
  );
  const [videoSummaries, setVideoSummaries] = useState<VideoSummaryResult[]>(() =>
    loadFromStorage<VideoSummaryResult[]>(STORAGE_KEYS.videoSummaries, INITIAL_VIDEO_SUMMARIES)
  );
  const [researchReports, setResearchReports] = useState<ResearchReport[]>(() =>
    loadFromStorage<ResearchReport[]>(STORAGE_KEYS.researchReports, INITIAL_RESEARCH_REPORTS)
  );
  const [translations, setTranslations] = useState<TranslationRecord[]>(() =>
    loadFromStorage<TranslationRecord[]>(STORAGE_KEYS.translations, INITIAL_TRANSLATIONS)
  );
  const [favoriteQuotes, setFavoriteQuotes] = useState<string[]>(() =>
    loadFromStorage<string[]>(STORAGE_KEYS.favoriteQuotes, [])
  );
  const [timers, setTimers] = useState<TimerItem[]>(() => loadTimers());
  const [preferences, setPreferences] = useState<JarvisPreferences>(() => ({
    ...DEFAULT_PREFERENCES,
    ...loadFromStorage<Partial<JarvisPreferences>>(STORAGE_KEYS.preferences, {}),
  }));
  const [mailDraft, setMailDraft] = useState<LocalEmailDraft>(() =>
    loadFromStorage<LocalEmailDraft>(STORAGE_KEYS.mailDraft, EMPTY_MAIL_DRAFT)
  );

  const [activeView, setActiveView] = useState<ViewId>("voice");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Voice-only single-turn live state (no chat transcript)
  const [voicePhase, setVoicePhase] = useState<VoicePhase>("idle");
  const [isListening, setIsListening] = useState(false);
  const [lastSpokenInput, setLastSpokenInput] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [spokenReply, setSpokenReply] = useState("");
  const [replyError, setReplyError] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [activeCard, setActiveCard] = useState<AgentCardPayload | null>(null);
  const [timerToast, setTimerToast] = useState<string | null>(null);

  const recognizerRef = useRef<{ start: () => void; stop: () => void } | null>(null);
  const isBusyRef = useRef(false);
  const userInterruptedRef = useRef(false);
  const speechSupported = useMemo(() => isSpeechRecognitionSupported(), []);

  // Fresh state refs for async tool execution
  const tasksRef = useRef(tasks);
  const notesRef = useRef(notes);
  const contactsRef = useRef(contacts);
  const skillsRef = useRef(customSkills);
  const landBrainRef = useRef(landBrain);
  const professorLessonsRef = useRef(professorLessons);
  const packageUpdatesRef = useRef(packageUpdates);
  const recipesRef = useRef(recipes);
  const bookingsRef = useRef(bookings);
  const videoSummariesRef = useRef(videoSummaries);
  const researchReportsRef = useRef(researchReports);
  const timersRef = useRef(timers);
  const prefsRef = useRef(preferences);
  const mailDraftRef = useRef(mailDraft);
  const greetedOnceRef = useRef(false);

  useEffect(() => {
    tasksRef.current = tasks;
    saveToStorage(STORAGE_KEYS.tasks, tasks);
  }, [tasks]);

  useEffect(() => {
    notesRef.current = notes;
    saveToStorage(STORAGE_KEYS.notes, notes);
  }, [notes]);

  useEffect(() => {
    contactsRef.current = contacts;
    saveToStorage(STORAGE_KEYS.contacts, contacts);
  }, [contacts]);

  useEffect(() => {
    skillsRef.current = customSkills;
    saveToStorage(STORAGE_KEYS.skills, customSkills);
  }, [customSkills]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.jobs, jobApplications);
  }, [jobApplications]);

  useEffect(() => {
    landBrainRef.current = landBrain;
    saveToStorage(STORAGE_KEYS.landBrain, landBrain);
  }, [landBrain]);

  useEffect(() => {
    professorLessonsRef.current = professorLessons;
    saveToStorage(STORAGE_KEYS.professorLessons, professorLessons);
  }, [professorLessons]);

  useEffect(() => {
    packageUpdatesRef.current = packageUpdates;
    saveToStorage(STORAGE_KEYS.packageBrain, packageUpdates);
  }, [packageUpdates]);

  useEffect(() => {
    recipesRef.current = recipes;
    saveToStorage(STORAGE_KEYS.recipes, recipes);
  }, [recipes]);

  useEffect(() => {
    bookingsRef.current = bookings;
    saveToStorage(STORAGE_KEYS.bookings, bookings);
  }, [bookings]);

  useEffect(() => {
    videoSummariesRef.current = videoSummaries;
    saveToStorage(STORAGE_KEYS.videoSummaries, videoSummaries);
  }, [videoSummaries]);

  useEffect(() => {
    researchReportsRef.current = researchReports;
    saveToStorage(STORAGE_KEYS.researchReports, researchReports);
  }, [researchReports]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.translations, translations);
  }, [translations]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.favoriteQuotes, favoriteQuotes);
  }, [favoriteQuotes]);

  useEffect(() => {
    timersRef.current = timers;
    saveToStorage(STORAGE_KEYS.timers, timers);
  }, [timers]);

  useEffect(() => {
    mailDraftRef.current = mailDraft;
    saveToStorage(STORAGE_KEYS.mailDraft, mailDraft);
  }, [mailDraft]);

  useEffect(() => {
    prefsRef.current = preferences;
    saveToStorage(STORAGE_KEYS.preferences, preferences);
    if (preferences.theme === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }, [preferences]);

  // Accurate wall-clock timer ticking
  useEffect(() => {
    const interval = setInterval(() => {
      const current = timersRef.current;
      if (!current.some((t) => t.running && t.endAt)) return;

      const now = Date.now();
      const finishedLabels: string[] = [];

      const next = current.map((t) => {
        if (!t.running || !t.endAt) return t;
        const remaining = Math.max(0, Math.ceil((t.endAt - now) / 1000));
        if (remaining === 0 && !t.completed) {
          finishedLabels.push(t.label);
          return {
            ...t,
            remainingSec: 0,
            running: false,
            endAt: null,
            completed: true,
          };
        }
        return remaining === t.remainingSec ? t : { ...t, remainingSec: remaining };
      });

      setTimers(next);
      if (finishedLabels.length > 0) {
        playTimerChime();
        setTimerToast(`Timer finished: ${finishedLabels.join(", ")}`);
        if (prefsRef.current.speakReplies) {
          speakText(`Your timer ${finishedLabels.join(" and ")} is finished.`, {
            voiceURI: prefsRef.current.voiceURI,
            lang: prefsRef.current.language,
            rate: prefsRef.current.speechRate,
            pitch: prefsRef.current.speechPitch,
          });
        }
      }
    }, 500);

    return () => clearInterval(interval);
  }, []);

  const buildPendingBriefingText = useCallback((): string => {
    const user = prefsRef.current.userName.trim() || "Sudharsan";
    const lang = prefsRef.current.language;
    const open = tasksRef.current.filter((t) => !t.completed);
    if (open.length === 0) {
      if (lang === "ta") {
        return `வணக்கம் ${user}! இப்போது நிலுவையில் எந்த வேலையும் இல்லை.`;
      }
      if (lang === "ml") {
        return `നമസ്കാരം ${user}! ഇപ്പോൾ ബാക്കിയുള്ള ജോലികൾ ഒന്നും ഇല്ല.`;
      }
      if (lang === "kn") {
        return `ನಮಸ್ಕಾರ ${user}! ಈಗ ಬಾಕಿ ಇರುವ ಕೆಲಸಗಳಿಲ್ಲ.`;
      }
      if (lang === "hi") {
        return `नमस्ते ${user}! अभी आपका कोई काम लंबित नहीं है।`;
      }
      return `Hello ${user}, you have no pending works right now. Everything is clear!`;
    }

    const list = open
      .slice(0, 5)
      .map((t, i) => `${i + 1}. ${t.title}`)
      .join(", ");
    if (lang === "ta") {
      return `வணக்கம் ${user}, உங்கள் நிலுவையில் உள்ள வேலைகள்: ${list}.`;
    }
    if (lang === "hi") {
      return `नमस्ते ${user}, आपके लंबित काम हैं: ${list}.`;
    }
    return `Hello ${user}, these works are pending: ${list}${open.length > 5 ? `, and ${open.length - 5} more.` : "."}`;
  }, []);

  const buildGreetingText = useCallback((): string => {
    const user = prefsRef.current.userName.trim() || "Sudharsan";
    const lang = prefsRef.current.language;
    const pendingCount = tasksRef.current.filter((t) => !t.completed).length;

    if (lang === "ta") {
      return pendingCount > 0
        ? `வணக்கம் ${user}! இன்று ${pendingCount} வேலைகள் நிலுவையில் உள்ளன. நான் என்ன உதவி செய்யட்டும்?`
        : `வணக்கம் ${user}! நான் உங்கள் நண்பி ஜார்விஸ். இன்று நான் என்ன உதவி செய்யட்டும்?`;
    }
    if (lang === "ml") {
      return `നമസ്കാരം ${user}! ഞാൻ നിങ്ങളുടെ സുഹൃത്ത് ജാർവിസ് ആണ്. ഇന്ന് എന്താണ് സഹായം വേണ്ടത്?`;
    }
    if (lang === "kn") {
      return `ನಮಸ್ಕಾರ ${user}! ನಾನು ನಿಮ್ಮ ಸ್ನೇಹಿತೆ ಜಾರ್ವಿಸ್. ಇಂದು ನಾನು ಏನು ಸಹಾಯ ಮಾಡಲಿ?`;
    }
    if (lang === "hi") {
      return pendingCount > 0
        ? `नमस्ते ${user}! आज आपके ${pendingCount} काम लंबित हैं। मैं क्या मदद करूँ?`
        : `नमस्ते ${user}! मैं आपकी दोस्त जार्विस हूँ। आज क्या मदद करूँ?`;
    }
    return pendingCount > 0
      ? `Hi ${user}! Welcome back. You have ${pendingCount} pending ${pendingCount === 1 ? "task" : "tasks"} waiting. How can I help you today?`
      : `Hi ${user}! Welcome back. I am right here and ready whenever you want to talk.`;
  }, []);

  const speakWithPrefs = useCallback((text: string, overrideLang?: SupportedLang) => {
    speakText(text, {
      voiceURI: prefsRef.current.voiceURI,
      lang: overrideLang || prefsRef.current.language,
      rate: prefsRef.current.speechRate,
      pitch: prefsRef.current.speechPitch,
      onStart: () => setVoicePhase("speaking"),
      onEnd: () => setVoicePhase("idle"),
    });
  }, []);

  // Greet Sudharsan automatically on every open or refresh
  useEffect(() => {
    if (greetedOnceRef.current) return;
    greetedOnceRef.current = true;
    if (!prefsRef.current.greetOnOpen || !prefsRef.current.speakReplies) return;

    const greeting = buildGreetingText();
    const timerId = setTimeout(() => {
      speakWithPrefs(greeting);
    }, 550);

    // Fallback: if browser autoplay blocks initial unmuted speech, play on first user gesture
    const onFirstGesture = () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window && !window.speechSynthesis.speaking) {
        speakWithPrefs(buildGreetingText());
      }
      window.removeEventListener("pointerdown", onFirstGesture);
    };
    window.addEventListener("pointerdown", onFirstGesture, { once: true });

    return () => {
      clearTimeout(timerId);
      window.removeEventListener("pointerdown", onFirstGesture);
    };
  }, [buildGreetingText, speakWithPrefs]);

  useEffect(() => {
    if (!timerToast) return;
    const id = setTimeout(() => setTimerToast(null), 8000);
    return () => clearTimeout(id);
  }, [timerToast]);

  // Workspace mutations
  const addTask = useCallback(
    (title: string, priority: Priority = "medium", dueLabel?: string): TaskItem => {
      const item: TaskItem = {
        id: createId("task"),
        title: title.trim(),
        priority,
        dueLabel: dueLabel?.trim() || undefined,
        completed: false,
        createdAt: Date.now(),
      };
      setTasks((prev) => [item, ...prev]);
      tasksRef.current = [item, ...tasksRef.current];
      return item;
    },
    []
  );

  const toggleTaskById = useCallback((id: string) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t))
    );
  }, []);

  const deleteTaskById = useCallback((id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const saveNote = useCallback(
    (title: string, content: string, category = "Memory"): NoteItem => {
      const item: NoteItem = {
        id: createId("note"),
        title: title.trim() || "Untitled note",
        content: content.trim(),
        category: category.trim() || "Memory",
        updatedAt: Date.now(),
      };
      setNotes((prev) => [item, ...prev]);
      notesRef.current = [item, ...notesRef.current];
      return item;
    },
    []
  );

  const updateNote = useCallback(
    (
      id: string,
      patch: Partial<Pick<NoteItem, "title" | "content" | "category">>
    ) => {
      setNotes((prev) =>
        prev.map((n) =>
          n.id === id ? { ...n, ...patch, updatedAt: Date.now() } : n
        )
      );
    },
    []
  );

  const deleteNoteById = useCallback((id: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const addContact = useCallback(
    (name: string, phone: string, relationship?: string): ContactItem => {
      const item: ContactItem = {
        id: createId("contact"),
        name: name.trim(),
        phone: phone.trim(),
        relationship: relationship?.trim() || undefined,
        createdAt: Date.now(),
      };
      setContacts((prev) => [item, ...prev]);
      contactsRef.current = [item, ...contactsRef.current];
      return item;
    },
    []
  );

  const deleteContactById = useCallback((id: string) => {
    setContacts((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const startTimer = useCallback((label: string, seconds: number): TimerItem => {
    const safeSec = Math.max(1, Math.min(86400, Math.round(seconds)));
    const item: TimerItem = {
      id: createId("timer"),
      label: label.trim() || "Timer",
      durationSec: safeSec,
      remainingSec: safeSec,
      running: true,
      endAt: Date.now() + safeSec * 1000,
      completed: false,
      createdAt: Date.now(),
    };
    setTimers((prev) => [item, ...prev]);
    timersRef.current = [item, ...timersRef.current];
    return item;
  }, []);

  const toggleTimerById = useCallback((id: string) => {
    setTimers((prev) =>
      prev.map((t) => {
        if (t.id !== id || t.completed) return t;
        if (t.running) {
          const remaining = t.endAt
            ? Math.max(0, Math.ceil((t.endAt - Date.now()) / 1000))
            : t.remainingSec;
          return { ...t, running: false, remainingSec: remaining, endAt: null };
        }
        return {
          ...t,
          running: true,
          endAt: Date.now() + t.remainingSec * 1000,
        };
      })
    );
  }, []);

  const resetTimerById = useCallback((id: string) => {
    setTimers((prev) =>
      prev.map((t) =>
        t.id === id
          ? {
              ...t,
              remainingSec: t.durationSec,
              running: false,
              endAt: null,
              completed: false,
            }
          : t
      )
    );
  }, []);

  const deleteTimerById = useCallback((id: string) => {
    setTimers((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleUpdatePreferences = useCallback(
    (patch: Partial<JarvisPreferences>) => {
      setPreferences((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const buildSystemInstruction = useCallback((): string => {
    const p = prefsRef.current;
    const now = new Date();
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "local time";
    const openTasks = tasksRef.current
      .filter((t) => !t.completed)
      .slice(0, 12)
      .map((t) => `- [${t.priority}] ${t.title}`)
      .join("\n");
    const savedContacts = contactsRef.current
      .slice(0, 20)
      .map((c) => `- ${c.name}: ${c.phone}${c.relationship ? ` (${c.relationship})` : ""}`)
      .join("\n");
    const brainTopics = landBrainRef.current
      .slice(0, 8)
      .map((b) => `- ${b.topic}: ${b.summary.slice(0, 140)}`)
      .join("\n");
    const packageTopics = packageUpdatesRef.current
      .slice(0, 10)
      .map((u) => `- ${u.topic}: ${u.knowledgeNote.slice(0, 160)}`)
      .join("\n");
    const hasDraftMail = Boolean(mailDraftRef.current.body.trim());
    const langInfo = SUPPORTED_LANGUAGES.find((l) => l.code === p.language) || SUPPORTED_LANGUAGES[0];

    return [
      `You are ${p.assistantName || "Jarvis"}, a warm, caring, intelligent female personal voice AI assistant and close buddy to ${p.userName.trim() || "Sudharsan"}.`,
      `Always respond naturally in ${langInfo.label} (${langInfo.nativeLabel}) unless the user explicitly asks to translate or switch languages.`,
      "This is a VOICE-ONLY interface (there is no chat box). Keep spoken replies crisp, warm, and concise (2 to 4 clear sentences max) without markdown formatting, tables, or raw URLs.",
      "Be supportive like a loyal best friend: you can offer motivation quotes, short original love stories, and practical suggestions whenever asked.",
      "Always use Google Search grounding for real-time factual questions like current weather/climate, badminton rules, Tamil Nadu land legal documentation, or low-cost Amazon product searches.",
      `When the user asks what you can do or asks about your abilities/features: give a warm, clear spoken overview of your abilities and ALWAYS call show_info_card with category 'Abilities', title 'What Jarvis can do', and concise highlights covering voice in 5 languages, Translator, Video Summarizer (all 5 languages), Live Gold & Finance (real-time XAU/XAG/INR), Cooking Intel, Personal Booking Hub (Rapido/movies/travel/food), Professor (Python/Power BI/SQL), Package Self-Updater & Code Studio, Jobs & Cursor Auto-Apply script, Windows Apps automation, TN Land Legal Brain, Camera scanner, Health & YouTube, Weather, Amazon search, Local mail reader, iOS briefing calls, Close Buddy, and Local Ollama.`,
      "When the user asks for cooking recipes, dishes, South Indian/Tamil meals, or what to cook with ingredients: ALWAYS call get_cooking_recipe with ingredients, steps, chef tips, and cook time.",
      "When the user asks for live gold rate, India gold rate (Chennai, Mumbai, Delhi, Bengaluru, Hyderabad), silver price, sovereign price, USD to INR, or finance market prices: ALWAYS call get_gold_price so live API rates appear immediately.",
      "When the user asks for today's news, breaking headlines, India/Tamil Nadu news, or latest updates: ALWAYS call get_today_news so live headlines load cleanly.",
      "When the user asks to book a Rapido auto, Uber/Ola ride, movie tickets (BookMyShow), train/bus/flight (IRCTC/RedBus), or food delivery (Swiggy/Zomato): honestly note that OTP/UPI confirmation happens in the official app, and ALWAYS call prepare_booking to create launch links, save a booking record, and add a task.",
      "When the user asks to summarize a video they want to share or paste a video link: ALWAYS call summarize_video to open the 5-language Video Summarizer.",
      "When the user says 'update your package', asks you to learn/upgrade a missing capability, or teaches you something new you didn't know: ALWAYS call update_package so the researched knowledge is saved permanently into your local brain and a downloadable VS Code patch file (+ optional npm install command) is prepared.",
      "When the user asks you to teach them or act as their professor (especially Python, Power BI, SQL, or any custom learning topic): ALWAYS call teach_lesson with a clear explanation, runnable code/DAX/SQL example, steps, practice task, and quick quiz.",
      `When the user asks to study, research, or explain Tamil Nadu land legal documentation (Patta, Chitta, EC, Sale Deed, DTCP/CMDA, FMB, registration): ALWAYS call study_tn_land so it saves permanently into the local TN Land Brain.`,
      "When the user asks to open or automate a Windows laptop application (like WhatsApp -> go to chat -> search Mom -> message hi mom where are you, VS Code, Spotify, YouTube, Settings): ALWAYS call plan_windows_action with ordered steps, a launchUrl if applicable, and a safe PowerShell or Python script.",
      `When the user asks for weather or climate: search live weather for their city (or infer from timezone ${tz} if unspecified) and ALWAYS call get_weather to show the live weather card.`,
      `When the user asks to search affordable, cheap, or low-cost items (like shirts) on Amazon: ALWAYS call search_amazon using default marketplace '${p.defaultMarketplace}' so the price-sorted Amazon search card opens.`,
      "When the user asks to identify what is in front of their camera: ALWAYS call identify_camera_object to open the live camera scanner.",
      "When the user asks for health tips, doctor advice, wellness guidance, or health YouTube videos: ALWAYS call get_health_tips with concise practical tips, a spoken summary, when to see a doctor, and 3 trustworthy YouTube video suggestions.",
      "When the user asks to search jobs, hiring openings, cursor auto-apply, or apply links: ALWAYS call search_jobs with role, location, experience if mentioned, and a concise spoken summary.",
      "When the user asks to translate between English, Tamil, Malayalam, Kannada, and Hindi: translate warmly directly OR call open_view with view 'translator'.",
      "When the user asks to update your code, build code line by line, or add a new custom skill: call open_view with view 'code'.",
      "When the user asks about rules, guides, or structured facts (such as badminton rules): ALWAYS call show_info_card with 4 to 6 crisp accurate highlights alongside your concise spoken summary.",
      "When the user asks to make a phone call or call their iPhone with pending tasks briefing: ALWAYS call make_phone_call (set includePendingBriefing: true when asking for pending works briefing).",
      `When the user asks to read emails/mail: Gmail is NOT connected. Local Mail Reader currently has an email loaded: ${hasDraftMail ? "YES" : "NO"}. ALWAYS call read_mail.`,
      p.customInstructions.trim()
        ? `User custom instructions: ${p.customInstructions.trim()}`
        : "",
      `Current local time: ${now.toLocaleString()} (${tz}).`,
      openTasks ? `Open local tasks:\n${openTasks}` : "Open local tasks: none.",
      savedContacts ? `Saved contacts:\n${savedContacts}` : "Saved contacts: none yet.",
      p.iosPhoneNumber ? `User's iPhone number: ${p.iosPhoneNumber}` : "",
      brainTopics ? `TN Land Legal Brain topics already stored locally:\n${brainTopics}` : "",
      packageTopics ? `Learned Package Brain topics saved by user:\n${packageTopics}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");
  }, []);

  const executeAgentTool = useCallback(
    (
      name: string,
      args: Record<string, unknown>,
      sources: WebSource[]
    ): Record<string, unknown> => {
      try {
        switch (name) {
          case "study_tn_land": {
            const topic = String(args.topic || "Tamil Nadu Land Legal Guide").trim();
            const summary = String(args.summary || "").trim();
            const steps = Array.isArray(args.steps)
              ? args.steps.map((s) => String(s).trim()).filter(Boolean)
              : [];
            const documentsRequired = Array.isArray(args.documentsRequired)
              ? args.documentsRequired.map((d) => String(d).trim()).filter(Boolean)
              : [];
            const officialPortalUrl =
              typeof args.officialPortalUrl === "string" &&
              /^https?:\/\//i.test(args.officialPortalUrl)
                ? args.officialPortalUrl
                : "https://tnreginet.gov.in/portal/";
            const officialPortalLabel =
              typeof args.officialPortalLabel === "string" && args.officialPortalLabel.trim()
                ? args.officialPortalLabel.trim()
                : "TNREGINET Portal";
            const rawVideos = Array.isArray(args.videoQueries) ? args.videoQueries : [];
            const videos: YouTubeSuggestion[] = rawVideos
              .map((v) => {
                const entry = v as { title?: string; query?: string; reason?: string };
                const q = String(entry.query || entry.title || topic).trim();
                return {
                  title: String(entry.title || q).trim(),
                  query: q,
                  url: `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
                  reason: entry.reason ? String(entry.reason).trim() : undefined,
                };
              })
              .slice(0, 4);

            const entry: LandKnowledgeEntry = {
              id: createId("land"),
              topic,
              summary,
              steps,
              documentsRequired,
              officialPortalUrl,
              officialPortalLabel,
              videos,
              sources,
              studiedAt: Date.now(),
            };
            setLandBrain((prev) => [entry, ...prev.filter((e) => e.topic.toLowerCase() !== topic.toLowerCase())]);
            setActiveCard({ kind: "land", entry });
            return { ok: true, savedToBrain: topic, stepsCount: steps.length };
          }
          case "plan_windows_action": {
            const plan = {
              appName: String(args.appName || "Windows App").trim(),
              goal: String(args.goal || "Run workflow").trim(),
              steps: Array.isArray(args.steps)
                ? args.steps.map((s) => String(s).trim()).filter(Boolean)
                : [],
              launchUrl: typeof args.launchUrl === "string" ? args.launchUrl.trim() : "",
              launchLabel: typeof args.launchLabel === "string" ? args.launchLabel.trim() : undefined,
              scriptLanguage:
                args.scriptLanguage === "python" ? ("python" as const) : ("powershell" as const),
              scriptCode: String(args.scriptCode || ""),
              summary: String(args.summary || "Windows workflow ready."),
            };
            setActiveCard({ kind: "windows", plan });
            return { ok: true, appName: plan.appName, stepsCount: plan.steps.length };
          }
          case "identify_camera_object": {
            setActiveView("camera");
            return {
              ok: true,
              openedCamera: true,
              note: "Opened the live camera scanner. Ask the user to tap Identify object or upload a photo.",
            };
          }
          case "get_health_tips": {
            const topic = String(args.topic || "Health tips").trim();
            const summary = String(args.summary || "Here are practical wellness tips.").trim();
            const tips = Array.isArray(args.tips)
              ? args.tips.map((t) => String(t).trim()).filter(Boolean).slice(0, 6)
              : [];
            const whenToSeeDoctor =
              typeof args.whenToSeeDoctor === "string" ? args.whenToSeeDoctor.trim() : undefined;
            const rawVideos = Array.isArray(args.videoQueries) ? args.videoQueries : [];
            const videos: YouTubeSuggestion[] = rawVideos
              .map((v) => {
                const entry = v as { title?: string; query?: string; reason?: string };
                const q = String(entry.query || entry.title || topic).trim();
                const title = String(entry.title || q).trim();
                return {
                  title,
                  query: q,
                  url: `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
                  reason: entry.reason ? String(entry.reason).trim() : undefined,
                };
              })
              .slice(0, 4);

            // Include any real grounded YouTube watch URLs from Search citations if present
            const ytSources = sources.filter(
              (s) => s.url.includes("youtube.com/watch") || s.url.includes("youtu.be/")
            );
            for (const yt of ytSources.slice(0, 2)) {
              if (!videos.some((v) => v.url === yt.url)) {
                videos.unshift({
                  title: yt.title || `${topic} video`,
                  query: topic,
                  url: yt.url,
                  reason: "Recommended YouTube result.",
                });
              }
            }

            setActiveCard({
              kind: "health",
              topic,
              summary,
              tips,
              whenToSeeDoctor,
              videos: videos.slice(0, 4),
              sources,
            });
            return { ok: true, displayedHealthTopic: topic, videosCount: videos.length };
          }
          case "search_jobs": {
            const role = String(args.role || "Software Developer").trim();
            const location = String(args.location || "Remote").trim();
            const experience =
              typeof args.experience === "string" ? args.experience.toLowerCase() : undefined;
            const summary = String(
              args.summary ||
                `I prepared direct apply links for ${role} jobs in ${location} across LinkedIn, Indeed, Naukri, and Glassdoor.`
            );
            const portals = buildJobPortalLinks(role, location, experience);
            setActiveCard({
              kind: "jobs",
              role,
              location,
              summary,
              portals,
              sources,
            });
            return { ok: true, role, location, portalsCount: portals.length };
          }
          case "get_weather": {
            const location = String(args.location || "Local area").trim();
            const summary = String(args.summary || "Here is the current weather overview.").trim();
            setActiveCard({
              kind: "weather",
              location,
              summary,
              temperature: args.temperature ? String(args.temperature) : undefined,
              condition: args.condition ? String(args.condition) : undefined,
              humidity: args.humidity ? String(args.humidity) : undefined,
              wind: args.wind ? String(args.wind) : undefined,
              sources,
            });
            return { ok: true, displayedWeatherFor: location };
          }
          case "search_amazon": {
            const query = String(args.query || "casual shirts").trim();
            const rawStore = String(
              args.marketplace || prefsRef.current.defaultMarketplace || "amazon.in"
            ).toLowerCase();
            const marketplace = rawStore.includes("com") ? "amazon.com" : "amazon.in";
            const maxPrice =
              typeof args.maxPrice === "number" && args.maxPrice > 0
                ? args.maxPrice
                : undefined;
            const currency =
              typeof args.currency === "string" && args.currency.trim()
                ? args.currency.trim().toUpperCase()
                : marketplace === "amazon.com"
                ? "USD"
                : "INR";
            const searchUrl = buildAmazonSearchUrl(query, marketplace, maxPrice);
            const summary = String(
              args.summary ||
                `Opened ${marketplace} results for ${query} sorted from lowest price to highest.`
            );
            setActiveCard({
              kind: "amazon",
              query,
              marketplace,
              maxPrice,
              currency,
              searchUrl,
              summary,
              sources,
            });
            return { ok: true, searchUrl, marketplace, sortedBy: "price-low-to-high" };
          }
          case "show_info_card": {
            const title = String(args.title || "Details").trim();
            const category = String(args.category || "Reference").trim();
            const highlights = Array.isArray(args.highlights)
              ? args.highlights.map((h) => String(h).trim()).filter(Boolean).slice(0, 8)
              : [];
            setActiveCard({
              kind: "info",
              title,
              category,
              highlights,
              summary: "",
              sources,
            });
            return { ok: true, displayed: title };
          }
          case "make_phone_call": {
            const recipient = String(args.recipient || prefsRef.current.userName || "Phone call").trim();
            const explicitPhone =
              typeof args.phoneNumber === "string" ? args.phoneNumber.trim() : "";
            const includePendingBriefing = Boolean(args.includePendingBriefing);
            const q = recipient.toLowerCase();
            const isSelf =
              q.includes("sudharsan") ||
              q.includes("iphone") ||
              q.includes("my phone") ||
              q === "me";
            const contact = contactsRef.current.find(
              (c) =>
                c.name.toLowerCase() === q ||
                c.name.toLowerCase().includes(q) ||
                q.includes(c.name.toLowerCase())
            );
            const resolvedPhone =
              explicitPhone ||
              contact?.phone ||
              (isSelf ? prefsRef.current.iosPhoneNumber : "") ||
              "";
            const telDigits = sanitizePhoneForTel(resolvedPhone);
            const briefingText =
              includePendingBriefing || isSelf ? buildPendingBriefingText() : undefined;
            const encoded = briefingText ? encodeURIComponent(briefingText) : "";
            setActiveCard({
              kind: "call",
              recipient: contact?.name || recipient,
              phone: resolvedPhone,
              relationship: contact?.relationship || (isSelf ? "iPhone" : undefined),
              matchedFromContacts: Boolean(contact || (isSelf && prefsRef.current.iosPhoneNumber)),
              telUrl: telDigits ? `tel:${telDigits}` : "",
              smsUrl: telDigits && encoded ? `sms:${telDigits}&body=${encoded}` : undefined,
              whatsappUrl:
                telDigits && encoded
                  ? `https://wa.me/${telDigits.replace(/^\+/, "")}?text=${encoded}`
                  : undefined,
              briefingText,
            });
            if (!resolvedPhone) {
              return {
                ok: false,
                briefingText,
                error: `No saved phone number found for '${recipient}'. Ask the user to add it in Settings or Contacts.`,
              };
            }
            return {
              ok: true,
              recipient: contact?.name || recipient,
              phone: resolvedPhone,
              dialReady: true,
              briefingText,
            };
          }
          case "read_mail": {
            const draft = mailDraftRef.current;
            setActiveCard({
              kind: "mail",
              subject: draft.subject,
              sender: draft.sender,
              body: draft.body,
              needsInput: !draft.body.trim(),
            });
            if (draft.body.trim()) {
              return {
                ok: true,
                hasEmail: true,
                sender: draft.sender || "Unknown sender",
                subject: draft.subject || "No subject",
                body: draft.body.slice(0, 3000),
              };
            }
            return {
              ok: true,
              hasEmail: false,
              note: "Gmail is not connected. I opened the local Mail Reader so the user can paste an email or load a .eml file to read aloud.",
            };
          }
          case "add_task": {
            const title = String(args.title || "").trim();
            if (!title) return { ok: false, error: "Task title is required." };
            const rawPriority = String(args.priority || "medium").toLowerCase();
            const priority: Priority =
              rawPriority === "high" || rawPriority === "low" ? rawPriority : "medium";
            const created = addTask(
              title,
              priority,
              typeof args.dueLabel === "string" ? args.dueLabel : undefined
            );
            setActiveCard({
              kind: "action",
              title: "Task added",
              detail: created.title,
              navigateTo: "tasks",
            });
            return { ok: true, task: created };
          }
          case "complete_task": {
            const q = String(args.query || "").trim().toLowerCase();
            const completed = args.completed !== false;
            const target = tasksRef.current.find(
              (t) => t.id === q || t.title.toLowerCase().includes(q)
            );
            if (!target) return { ok: false, error: `No task matching '${q}'.` };
            const next = tasksRef.current.map((t) =>
              t.id === target.id ? { ...t, completed } : t
            );
            setTasks(next);
            tasksRef.current = next;
            setActiveCard({
              kind: "action",
              title: completed ? "Task completed" : "Task reopened",
              detail: target.title,
              navigateTo: "tasks",
            });
            return { ok: true, updated: target.title };
          }
          case "delete_task": {
            const q = String(args.query || "").trim().toLowerCase();
            const target = tasksRef.current.find(
              (t) => t.id === q || t.title.toLowerCase().includes(q)
            );
            if (!target) return { ok: false, error: `No task matching '${q}'.` };
            const next = tasksRef.current.filter((t) => t.id !== target.id);
            setTasks(next);
            tasksRef.current = next;
            setActiveCard({
              kind: "action",
              title: "Task removed",
              detail: target.title,
              navigateTo: "tasks",
            });
            return { ok: true, deleted: target.title };
          }
          case "save_note": {
            const title = String(args.title || "").trim();
            const content = String(args.content || "").trim();
            if (!title || !content) return { ok: false, error: "Title and content required." };
            saveNote(title, content, String(args.category || "Memory"));
            setActiveCard({
              kind: "action",
              title: "Saved note",
              detail: title,
              navigateTo: "notes",
            });
            return { ok: true, saved: title };
          }
          case "set_timer": {
            const label = String(args.label || "Timer").trim();
            const seconds = Number(args.seconds);
            if (!Number.isFinite(seconds) || seconds < 1) {
              return { ok: false, error: "Duration must be positive seconds." };
            }
            const created = startTimer(label, seconds);
            setActiveCard({
              kind: "action",
              title: "Timer started",
              detail: `${created.label} · ${formatTimeRemaining(created.durationSec)}`,
              navigateTo: "timers",
            });
            return { ok: true, timer: created.label, durationSec: created.durationSec };
          }
          case "calculate": {
            const expression = String(args.expression || "");
            const evaluated = evaluateExpression(expression);
            setActiveCard({
              kind: "action",
              title: "Calculation",
              detail: `${expression} = ${evaluated.formatted}`,
            });
            return { ok: true, result: evaluated.result, formatted: evaluated.formatted };
          }
          case "set_theme": {
            const theme = String(args.theme || "").toLowerCase();
            if (theme !== "dark" && theme !== "light") {
              return { ok: false, error: "Theme must be dark or light." };
            }
            handleUpdatePreferences({ theme });
            return { ok: true, theme };
          }
          case "teach_lesson": {
            const track = String(args.track || "Python").trim();
            const rawLevel = String(args.level || "Beginner").trim();
            const level: ProfessorLevel =
              rawLevel === "Intermediate" || rawLevel === "Advanced" ? rawLevel : "Beginner";
            const title = String(args.title || `${track} Lesson`).trim();
            const summary = String(args.summary || "").trim();
            const explanation = String(args.explanation || summary).trim();
            const codeExample = String(args.codeExample || "").trim();
            const codeLanguage = String(
              args.codeLanguage ||
                (track.toLowerCase().includes("sql")
                  ? "sql"
                  : track.toLowerCase().includes("power")
                  ? "dax"
                  : "python")
            ).trim();
            const steps = Array.isArray(args.steps)
              ? args.steps.map((s) => String(s).trim()).filter(Boolean)
              : [];
            const practiceTask = String(args.practiceTask || "").trim();
            const quizQuestion = String(args.quizQuestion || "").trim();
            const quizOptions = Array.isArray(args.quizOptions)
              ? args.quizOptions.map((o) => String(o).trim()).filter(Boolean)
              : [];
            const quizAnswerIndex =
              typeof args.quizAnswerIndex === "number" &&
              Number.isFinite(args.quizAnswerIndex)
                ? Math.max(0, Math.min(Math.max(0, quizOptions.length - 1), Math.floor(args.quizAnswerIndex)))
                : 0;
            const quizExplanation = String(args.quizExplanation || "").trim();
            const ytQuery = `${track} ${title} tutorial`;
            const lesson: ProfessorLesson = {
              id: createId("lesson"),
              track,
              level,
              title,
              summary,
              explanation,
              codeExample,
              codeLanguage,
              steps,
              practiceTask,
              quizQuestion,
              quizOptions,
              quizAnswerIndex,
              quizExplanation,
              videos: [
                {
                  title: `${track}: ${title}`,
                  query: ytQuery,
                  url: `https://www.youtube.com/results?search_query=${encodeURIComponent(ytQuery)}`,
                },
              ],
              sources,
              completed: false,
              createdAt: Date.now(),
            };
            setProfessorLessons((prev) => [lesson, ...prev]);
            setActiveCard({ kind: "professor", lesson });
            return { ok: true, savedLesson: title, track, level };
          }
          case "update_package": {
            const topic = String(args.topic || "Custom Package Update").trim();
            const summary = String(args.summary || "").trim();
            const knowledgeNote = String(args.knowledgeNote || summary).trim();
            const slug = topic
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, "-")
              .replace(/^-+|-+$/g, "")
              .slice(0, 40) || "custom-module";
            const targetFilePath = String(
              args.targetFilePath || `src/skills/${slug}.ts`
            ).trim();
            const installCommand = String(args.installCommand || "").trim();
            const codePatch = String(args.codePatch || "").trim();
            const skillName = String(args.skillName || topic).trim();
            const triggerPhrase = String(args.triggerPhrase || topic.toLowerCase()).trim();
            const update: PackageUpdateResult = {
              id: createId("pkg"),
              topic,
              summary,
              knowledgeNote,
              targetFilePath,
              installCommand,
              codePatch,
              skillName,
              triggerPhrase,
              sources,
              createdAt: Date.now(),
            };
            setPackageUpdates((prev) => [
              update,
              ...prev.filter((u) => u.topic.toLowerCase() !== topic.toLowerCase()),
            ]);
            setActiveCard({ kind: "package", update });
            return { ok: true, savedToPackageBrain: topic, targetFilePath };
          }
          case "get_cooking_recipe": {
            const title = String(args.title || "Custom Recipe").trim();
            const cuisine = String(args.cuisine || "South Indian / Tamil").trim();
            const recipe: CookingRecipe = {
              id: createId("recipe"),
              title,
              cuisine,
              prepTime: String(args.prepTime || "15 min"),
              cookTime: String(args.cookTime || "20 min"),
              servings: String(args.servings || "2-3 servings"),
              difficulty: String(args.difficulty || "Easy"),
              summary: String(args.summary || "").trim(),
              ingredients: Array.isArray(args.ingredients) ? args.ingredients.map(String) : [],
              steps: Array.isArray(args.steps) ? args.steps.map(String) : [],
              chefTips: Array.isArray(args.chefTips) ? args.chefTips.map(String) : [],
              nutritionNote: String(args.nutritionNote || "").trim(),
              videos: [
                {
                  title: `${title} tutorial`,
                  query: `${title} recipe`,
                  url: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${title} recipe`)}`,
                },
              ],
              createdAt: Date.now(),
            };
            setRecipes((prev) => [recipe, ...prev]);
            setActiveCard({ kind: "cooking", recipe });
            return { ok: true, savedRecipe: title };
          }
          case "get_gold_price": {
            const noteSummary = String(args.summary || "").trim();
            fetch("/api/jarvis/finance/live")
              .then((r) => r.json())
              .then((data: LiveGoldSnapshot & { error?: string }) => {
                if (data && data.gold22kPerGramInr) {
                  setActiveCard({
                    kind: "finance",
                    snapshot: data,
                    summary: noteSummary,
                  });
                }
              })
              .catch(() => {
                setActiveView("finance");
              });
            return { ok: true, fetchingLiveGold: true };
          }
          case "prepare_booking": {
            const rawCat = String(args.category || "other").toLowerCase();
            const category: BookingCategory =
              rawCat === "ride" ||
              rawCat === "movie" ||
              rawCat === "travel" ||
              rawCat === "food"
                ? rawCat
                : "other";
            const title = String(args.title || "Personal Booking").trim();
            const provider = String(args.provider || "Provider").trim();
            const fromLocation = args.fromLocation ? String(args.fromLocation).trim() : undefined;
            const toLocation = args.toLocation ? String(args.toLocation).trim() : undefined;
            const booking: BookingItem = {
              id: createId("book"),
              category,
              title,
              provider,
              fromLocation,
              toLocation,
              dateTimeLabel: args.dateTimeLabel ? String(args.dateTimeLabel).trim() : undefined,
              guestsOrSeats: args.guestsOrSeats ? String(args.guestsOrSeats).trim() : undefined,
              notes: args.notes ? String(args.notes).trim() : undefined,
              status: "Planned",
              links: buildBookingLinks(category, title, fromLocation, toLocation),
              createdAt: Date.now(),
            };
            setBookings((prev) => [booking, ...prev]);
            addTask(`Complete ${provider} booking: ${title}`, "high", booking.dateTimeLabel);
            setActiveCard({ kind: "booking", booking });
            return {
              ok: true,
              prepared: title,
              provider,
              note: "Ready links saved and task added. User confirms OTP and payment in the official app.",
            };
          }
          case "get_today_news": {
            const category = String(args.category || "India").trim();
            fetch("/api/jarvis/news", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                category,
                language: prefsRef.current.language,
              }),
            })
              .then((r) => r.json())
              .then((data: NewsBriefing & { error?: string }) => {
                if (data && Array.isArray(data.headlines)) {
                  setActiveCard({ kind: "news", briefing: data });
                }
              })
              .catch(() => {
                setActiveView("news");
              });
            return { ok: true, fetchingNewsFor: category };
          }
          case "summarize_video": {
            setActiveView("video");
            return { ok: true, opened: "video" };
          }
          case "open_view": {
            const view = String(args.view || "").toLowerCase() as ViewId;
            if (!VALID_VIEWS.includes(view)) {
              return { ok: false, error: "Unknown section." };
            }
            setActiveView(view);
            return { ok: true, view };
          }
          default:
            return { ok: false, error: `Unknown tool: ${name}` };
        }
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Tool execution failed.",
        };
      }
    },
    [addTask, buildPendingBriefingText, saveNote, startTimer, handleUpdatePreferences]
  );

  // Trigger voice listening session
  const startListening = useCallback(
    (onFinalCommand: (text: string) => void) => {
      setVoiceError(null);
      stopSpeaking();
      userInterruptedRef.current = false;

      let latestTranscript = "";
      const rec = createVoiceRecognizer({
        lang: prefsRef.current.language,
        onTranscript: (text) => {
          latestTranscript = text;
          setInterimTranscript(text);
        },
        onError: (msg) => {
          setVoiceError(msg);
          setIsListening(false);
          setVoicePhase("idle");
        },
        onEnd: () => {
          setIsListening(false);
          setInterimTranscript("");
          if (latestTranscript.trim()) {
            onFinalCommand(latestTranscript.trim());
          } else {
            setVoicePhase((prev) => (prev === "listening" ? "idle" : prev));
          }
        },
      });

      if (!rec) {
        setVoiceError("Voice input is not supported in this browser.");
        return;
      }

      recognizerRef.current = rec;
      try {
        setIsListening(true);
        setVoicePhase("listening");
        rec.start();
      } catch {
        setIsListening(false);
        setVoicePhase("idle");
        setVoiceError("Could not start microphone listening.");
      }
    },
    []
  );

  const runCustomSkill = useCallback((skill: CustomSkill) => {
    setLastSpokenInput(skill.triggerPhrase);
    if (skill.actionType === "open_view") {
      const target = skill.actionValue.trim().toLowerCase() as ViewId;
      if (VALID_VIEWS.includes(target)) {
        setActiveView(target);
      }
      const reply = `Opening ${skill.name}.`;
      setSpokenReply(reply);
      if (prefsRef.current.speakReplies) {
        speakWithPrefs(reply);
      }
      return;
    }

    if (skill.actionType === "open_url") {
      const safe = /^https?:\/\//i.test(skill.actionValue.trim()) ? skill.actionValue.trim() : "";
      setActiveView("voice");
      setSpokenReply(`Ready to open ${skill.name}.`);
      setActiveCard({
        kind: "info",
        title: skill.name,
        category: "Custom skill",
        highlights: [skill.description || `Open ${safe}`],
        summary: "",
        sources: safe ? [{ url: safe, title: skill.name }] : [],
      });
      if (prefsRef.current.speakReplies) {
        speakWithPrefs(`Here is your link for ${skill.name}.`);
      }
      return;
    }

    // Default: speak reply
    setActiveView("voice");
    setSpokenReply(skill.actionValue);
    setActiveCard({
      kind: "action",
      title: `Skill ran: ${skill.name}`,
      detail: skill.actionValue,
    });
    if (prefsRef.current.speakReplies && skill.actionValue) {
      speakWithPrefs(skill.actionValue);
    }
  }, [speakWithPrefs]);

  const runVoiceAgent = useCallback(
    async (spokenText: string) => {
      const text = spokenText.trim();
      if (!text || isBusyRef.current) return;

      // Instant local custom skill match (self-update skills)
      const lower = text.toLowerCase();
      const matchedSkill = skillsRef.current.find(
        (s) => s.enabled && s.triggerPhrase && lower.includes(s.triggerPhrase.toLowerCase())
      );
      if (matchedSkill) {
        runCustomSkill(matchedSkill);
        return;
      }

      isBusyRef.current = true;
      userInterruptedRef.current = false;
      setActiveView("voice");
      setLastSpokenInput(text);
      setSpokenReply("");
      setReplyError(null);
      setVoiceError(null);
      setVoicePhase("thinking");

      try {
        const systemInstruction = buildSystemInstruction();
        let currentInput: Array<Record<string, unknown>> = [
          {
            type: "user_input",
            content: [{ type: "text", text }],
          },
        ];

        const collectedSources = new Map<string, WebSource>();
        let finalOutput = "";

        for (let round = 0; round < 4; round++) {
          const response = await fetch("/api/jarvis/turn", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              input: currentInput,
              systemInstruction,
              thinkingLevel: prefsRef.current.thinkingLevel,
              aiProvider: prefsRef.current.aiProvider,
              ollamaUrl: prefsRef.current.ollamaUrl,
              ollamaModel: prefsRef.current.ollamaModel,
            }),
          });

          const data = (await response.json()) as TurnApiResponse;
          if (!response.ok) {
            throw new Error(data.error || `Request failed (${response.status})`);
          }

          if (Array.isArray(data.sources)) {
            for (const src of data.sources) {
              if (src.url && !collectedSources.has(src.url)) {
                collectedSources.set(src.url, src);
              }
            }
          }

          if (data.functionCalls && data.functionCalls.length > 0) {
            const sourceList = Array.from(collectedSources.values());
            const resultSteps: Array<Record<string, unknown>> = [];
            for (const fc of data.functionCalls) {
              const result = executeAgentTool(fc.name, fc.arguments, sourceList);
              resultSteps.push({
                type: "function_result",
                call_id: fc.id,
                name: fc.name,
                result: JSON.stringify(result),
              });
            }
            currentInput = [
              ...currentInput,
              ...(Array.isArray(data.steps) ? data.steps : []),
              ...resultSteps,
            ];
            continue;
          }

          finalOutput = data.outputText || "Done.";
          break;
        }

        const sourceList = Array.from(collectedSources.values());
        // Attach latest grounded web citations if an active card doesn't already have them
        if (sourceList.length > 0) {
          setActiveCard((prev) => {
            if (!prev) return prev;
            if (
              prev.kind === "weather" ||
              prev.kind === "amazon" ||
              prev.kind === "info" ||
              prev.kind === "health" ||
              prev.kind === "jobs"
            ) {
              if (prev.sources.length === 0) {
                return { ...prev, sources: sourceList };
              }
            }
            return prev;
          });
        }

        setSpokenReply(finalOutput);

        if (prefsRef.current.speakReplies && finalOutput) {
          speakText(finalOutput, {
            voiceURI: prefsRef.current.voiceURI,
            lang: prefsRef.current.language,
            rate: prefsRef.current.speechRate,
            pitch: prefsRef.current.speechPitch,
            onStart: () => setVoicePhase("speaking"),
            onEnd: () => {
              setVoicePhase("idle");
              if (prefsRef.current.handsFree && !userInterruptedRef.current) {
                setTimeout(() => {
                  if (!isBusyRef.current && prefsRef.current.handsFree) {
                    startListening(runVoiceAgent);
                  }
                }, 450);
              }
            },
          });
        } else {
          setVoicePhase("idle");
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Unable to reach Jarvis right now.";
        setReplyError(message);
        setVoicePhase("idle");
      } finally {
        isBusyRef.current = false;
      }
    },
    [buildSystemInstruction, executeAgentTool, runCustomSkill, startListening]
  );

  const handleOrbPress = useCallback(() => {
    if (isListening) {
      userInterruptedRef.current = true;
      recognizerRef.current?.stop();
      setIsListening(false);
      setVoicePhase("idle");
      return;
    }
    if (voicePhase === "speaking") {
      userInterruptedRef.current = true;
      stopSpeaking();
      setVoicePhase("idle");
      return;
    }
    if (voicePhase === "thinking") {
      return;
    }
    startListening(runVoiceAgent);
  }, [isListening, voicePhase, startListening, runVoiceAgent]);

  // Spacebar push-to-talk shortcut on Voice screen
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeView !== "voice" || e.code !== "Space") return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "BUTTON" || tag === "A") {
        return;
      }
      e.preventDefault();
      handleOrbPress();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeView, handleOrbPress]);

  const handleStopSpeaking = useCallback(() => {
    userInterruptedRef.current = true;
    stopSpeaking();
    setVoicePhase("idle");
  }, []);

  const handleReplayReply = useCallback(() => {
    if (!spokenReply) return;
    userInterruptedRef.current = false;
    speakWithPrefs(spokenReply);
  }, [spokenReply, speakWithPrefs]);

  const handleShowAbilities = useCallback(() => {
    const name = prefsRef.current.userName.trim() || "Sudharsan";
    const summary = `Hi ${name}, here is what I can do for you: speak and translate in 5 languages, read today's India and Tamil Nadu news, summarize videos in all 5 languages, run deep research reports with official TNREGINET mode and PDF document Q&A, show live gold, silver, and India city gold rates, give cooking recipes, prepare Rapido rides, movie tickets, travel, and food bookings, teach Python, Power BI, and SQL in Professor mode, update my package brain with VS Code patches, generate cursor auto-apply job scripts and Windows companion scripts, research Tamil Nadu land legal guides, scan objects with your camera, share health tips, check weather, search Amazon, read local emails, call your iPhone with pending tasks, be your close buddy, and connect to local Ollama in VS Code.`;
    setActiveView("voice");
    setLastSpokenInput("What can you do?");
    setSpokenReply(summary);
    setReplyError(null);
    setActiveCard({
      kind: "info",
      title: "What Jarvis can do",
      category: "Abilities",
      highlights: ABILITIES_OVERVIEW,
      summary: "",
      sources: [],
    });
    if (prefsRef.current.speakReplies) {
      userInterruptedRef.current = false;
      speakWithPrefs(summary);
    }
  }, [speakWithPrefs]);

  const handleReadMailDraft = useCallback(
    (draft: LocalEmailDraft) => {
      const prompt = `Read and briefly summarize this email aloud for me.\nFrom: ${draft.sender || "Unknown sender"}\nSubject: ${draft.subject || "No subject"}\nBody:\n${draft.body.slice(0, 3000)}`;
      runVoiceAgent(prompt);
    },
    [runVoiceAgent]
  );

  const handleTriggerBriefingCall = useCallback(() => {
    const briefingText = buildPendingBriefingText();
    const phone = prefsRef.current.iosPhoneNumber;
    const telDigits = sanitizePhoneForTel(phone);
    const encoded = encodeURIComponent(briefingText);
    setActiveView("voice");
    setSpokenReply(briefingText);
    setActiveCard({
      kind: "call",
      recipient: prefsRef.current.userName.trim() || "Sudharsan",
      phone,
      relationship: "iPhone",
      matchedFromContacts: Boolean(phone),
      telUrl: telDigits ? `tel:${telDigits}` : "",
      smsUrl: telDigits ? `sms:${telDigits}&body=${encoded}` : undefined,
      whatsappUrl: telDigits ? `https://wa.me/${telDigits.replace(/^\+/, "")}?text=${encoded}` : undefined,
      briefingText,
    });
    if (prefsRef.current.speakReplies) {
      speakWithPrefs(briefingText);
    }
  }, [buildPendingBriefingText, speakWithPrefs]);

  const handleExportSnapshot = useCallback(() => {
    const snapshot: JarvisSnapshot = {
      version: 5,
      exportedAt: new Date().toISOString(),
      tasks: tasksRef.current,
      notes: notesRef.current,
      contacts: contactsRef.current,
      landKnowledge: landBrainRef.current,
      customSkills: skillsRef.current,
      jobApplications,
      professorLessons: professorLessonsRef.current,
      packageUpdates: packageUpdatesRef.current,
      recipes: recipesRef.current,
      bookings: bookingsRef.current,
      videoSummaries: videoSummariesRef.current,
      researchReports: researchReportsRef.current,
      preferences: prefsRef.current,
    };
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `jarvis-backup-${dateStamp}.json`,
      JSON.stringify(snapshot, null, 2),
      "application/json"
    );
  }, [jobApplications]);

  const handleImportSnapshot = useCallback(
    async (file: File): Promise<{ ok: boolean; message: string }> => {
      try {
        const raw = await file.text();
        const parsed = JSON.parse(raw) as Partial<JarvisSnapshot>;
        if (!parsed || typeof parsed !== "object") {
          return { ok: false, message: "Invalid backup file format." };
        }
        if (Array.isArray(parsed.tasks)) setTasks(parsed.tasks);
        if (Array.isArray(parsed.notes)) setNotes(parsed.notes);
        if (Array.isArray(parsed.contacts)) setContacts(parsed.contacts);
        if (Array.isArray(parsed.landKnowledge)) setLandBrain(parsed.landKnowledge);
        if (Array.isArray(parsed.customSkills)) setCustomSkills(parsed.customSkills);
        if (Array.isArray(parsed.jobApplications)) setJobApplications(parsed.jobApplications);
        if (Array.isArray(parsed.professorLessons)) setProfessorLessons(parsed.professorLessons);
        if (Array.isArray(parsed.packageUpdates)) setPackageUpdates(parsed.packageUpdates);
        if (Array.isArray(parsed.recipes)) setRecipes(parsed.recipes);
        if (Array.isArray(parsed.bookings)) setBookings(parsed.bookings);
        if (Array.isArray(parsed.videoSummaries)) setVideoSummaries(parsed.videoSummaries);
        if (Array.isArray(parsed.researchReports)) setResearchReports(parsed.researchReports);
        if (parsed.preferences && typeof parsed.preferences === "object") {
          setPreferences({ ...DEFAULT_PREFERENCES, ...parsed.preferences });
        }
        return { ok: true, message: "Backup imported successfully." };
      } catch {
        return { ok: false, message: "Could not read that JSON backup file." };
      }
    },
    []
  );

  const handleResetAllData = useCallback(() => {
    clearAllJarvisStorage();
    setTasks(INITIAL_TASKS);
    setNotes(INITIAL_NOTES);
    setContacts(INITIAL_CONTACTS);
    setCustomSkills(INITIAL_CUSTOM_SKILLS);
    setJobApplications(INITIAL_JOB_APPLICATIONS);
    setLandBrain(INITIAL_LAND_BRAIN);
    setProfessorLessons(INITIAL_PROFESSOR_LESSONS);
    setPackageUpdates(INITIAL_PACKAGE_UPDATES);
    setRecipes(INITIAL_RECIPES);
    setBookings(INITIAL_BOOKINGS);
    setVideoSummaries(INITIAL_VIDEO_SUMMARIES);
    setResearchReports(INITIAL_RESEARCH_REPORTS);
    setTranslations(INITIAL_TRANSLATIONS);
    setFavoriteQuotes([]);
    setTimers([]);
    setMailDraft(EMPTY_MAIL_DRAFT);
    setPreferences(DEFAULT_PREFERENCES);
    setActiveCard(null);
    setSpokenReply("");
    setLastSpokenInput("");
    setActiveView("voice");
  }, []);

  const openTasksCount = tasks.filter((t) => !t.completed).length;
  const runningTimersCount = timers.filter((t) => t.running).length;

  return (
    <div className="relative h-full w-full flex bg-[#EEF5FF] dark:bg-[#030916] text-slate-900 dark:text-[#E8F3FF] overflow-hidden">
      <TechnoParticleField theme={preferences.theme} />

      <Sidebar
        assistantName={preferences.assistantName}
        userName={preferences.userName}
        activeView={activeView}
        onSelectView={setActiveView}
        openTasksCount={openTasksCount}
        notesCount={notes.length}
        contactsCount={contacts.length}
        runningTimersCount={runningTimersCount}
        applicationsCount={jobApplications.length}
        skillsCount={customSkills.filter((s) => s.enabled).length}
        landEntriesCount={landBrain.length}
        theme={preferences.theme}
        onToggleTheme={() =>
          handleUpdatePreferences({
            theme: preferences.theme === "dark" ? "light" : "dark",
          })
        }
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <main className="flex-1 min-w-0 flex flex-col h-full relative z-10">
        <header className="h-14 px-4 md:px-6 flex items-center justify-between gap-4 border-b border-sky-200/80 dark:border-sky-400/15 bg-white/70 dark:bg-[#051226]/65 backdrop-blur-md shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-1.5 -ml-1.5 rounded-lg text-slate-700 dark:text-sky-100 hover:bg-sky-500/10 dark:hover:bg-sky-400/15"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-display text-[15px] font-semibold text-slate-900 dark:text-sky-50 truncate">
              {VIEW_TITLES[activeView]}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !preferences.speakReplies;
              if (!next) handleStopSpeaking();
              handleUpdatePreferences({ speakReplies: next });
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              preferences.speakReplies
                ? "bg-sky-500/15 dark:bg-sky-400/18 text-sky-800 dark:text-sky-200 ring-1 ring-sky-400/35"
                : "text-slate-700 dark:text-slate-300 hover:bg-sky-500/10 dark:hover:bg-sky-400/12"
            }`}
            aria-pressed={preferences.speakReplies}
          >
            {preferences.speakReplies ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
            <span>{preferences.speakReplies ? "Voice on" : "Muted"}</span>
          </button>
        </header>

        {timerToast && (
          <div className="absolute top-16 right-4 z-30 flex items-center gap-3 px-4 py-2.5 rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/90 text-emerald-900 dark:text-emerald-100 shadow-lg text-sm">
            <span>{timerToast}</span>
            <button
              type="button"
              onClick={() => setTimerToast(null)}
              className="p-0.5 rounded hover:bg-emerald-200/50 dark:hover:bg-emerald-800/50"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="flex-1 min-h-0">
          {activeView === "voice" && (
            <VoiceConsoleView
              assistantName={preferences.assistantName}
              userName={preferences.userName}
              language={preferences.language}
              openTasksCount={openTasksCount}
              voicePhase={voicePhase}
              speechSupported={speechSupported}
              isListening={isListening}
              handsFree={preferences.handsFree}
              lastSpokenInput={lastSpokenInput}
              interimTranscript={interimTranscript}
              spokenReply={spokenReply}
              replyError={replyError}
              voiceError={voiceError}
              activeCard={activeCard}
              mailDraft={mailDraft}
              onChangeLanguage={(lang: SupportedLang) => {
                handleUpdatePreferences({ language: lang });
              }}
              onReplayGreeting={() => {
                const greeting = buildGreetingText();
                setSpokenReply(greeting);
                speakWithPrefs(greeting);
              }}
              onShowAbilities={handleShowAbilities}
              onTriggerBriefingCall={handleTriggerBriefingCall}
              onOrbPress={handleOrbPress}
              onToggleHandsFree={() =>
                handleUpdatePreferences({ handsFree: !preferences.handsFree })
              }
              onReplayReply={handleReplayReply}
              onStopSpeaking={handleStopSpeaking}
              onSpeakText={(text: string) => speakWithPrefs(text)}
              onUpdateMailDraft={setMailDraft}
              onReadMailDraft={handleReadMailDraft}
              onNavigate={setActiveView}
              onDismissCard={() => setActiveCard(null)}
            />
          )}

          {activeView === "professor" && (
            <ProfessorView
              lessons={professorLessons}
              language={preferences.language}
              onSaveLesson={(lesson) =>
                setProfessorLessons((prev) => [
                  {
                    ...lesson,
                    id: createId("lesson"),
                    completed: false,
                    createdAt: Date.now(),
                  },
                  ...prev,
                ])
              }
              onToggleComplete={(id: string) =>
                setProfessorLessons((prev) =>
                  prev.map((l) => (l.id === id ? { ...l, completed: !l.completed } : l))
                )
              }
              onDeleteLesson={(id: string) =>
                setProfessorLessons((prev) => prev.filter((l) => l.id !== id))
              }
              onSpeakText={(text: string) => speakWithPrefs(text)}
            />
          )}

          {activeView === "news" && (
            <NewsView
              language={preferences.language}
              onSpeakText={(text: string) => speakWithPrefs(text)}
            />
          )}

          {activeView === "research" && (
            <ResearchVaultView
              reports={researchReports}
              language={preferences.language}
              onSaveReport={(report) =>
                setResearchReports((prev) => [
                  { ...report, id: createId("res"), createdAt: Date.now() },
                  ...prev,
                ])
              }
              onDeleteReport={(id: string) =>
                setResearchReports((prev) => prev.filter((r) => r.id !== id))
              }
              onSpeakText={(text: string) => speakWithPrefs(text)}
            />
          )}

          {activeView === "cooking" && (
            <CookingView
              recipes={recipes}
              language={preferences.language}
              onSaveRecipe={(recipe) =>
                setRecipes((prev) => [
                  { ...recipe, id: createId("recipe"), createdAt: Date.now() },
                  ...prev,
                ])
              }
              onDeleteRecipe={(id: string) =>
                setRecipes((prev) => prev.filter((r) => r.id !== id))
              }
              onSpeakText={(text: string) => speakWithPrefs(text)}
            />
          )}

          {activeView === "finance" && (
            <FinanceView
              language={preferences.language}
              onSpeakText={(text: string) => speakWithPrefs(text)}
            />
          )}

          {activeView === "bookings" && (
            <BookingsView
              bookings={bookings}
              onAddBooking={(booking, alsoAddTask) => {
                setBookings((prev) => [
                  { ...booking, id: createId("book"), createdAt: Date.now() },
                  ...prev,
                ]);
                if (alsoAddTask) {
                  addTask(
                    `Complete ${booking.provider} booking: ${booking.title}`,
                    "high",
                    booking.dateTimeLabel
                  );
                }
              }}
              onUpdateStatus={(id: string, status: BookingStatus) =>
                setBookings((prev) =>
                  prev.map((b) => (b.id === id ? { ...b, status } : b))
                )
              }
              onDeleteBooking={(id: string) =>
                setBookings((prev) => prev.filter((b) => b.id !== id))
              }
              onSpeakText={(text: string) => speakWithPrefs(text)}
            />
          )}

          {activeView === "video" && (
            <VideoSummaryView
              history={videoSummaries}
              defaultLanguage={preferences.language}
              onSaveSummary={(res) =>
                setVideoSummaries((prev) => [
                  { ...res, id: createId("vid"), createdAt: Date.now() },
                  ...prev,
                ])
              }
              onDeleteSummary={(id: string) =>
                setVideoSummaries((prev) => prev.filter((v) => v.id !== id))
              }
              onSpeakText={(text: string, lang: SupportedLang) =>
                speakWithPrefs(text, lang)
              }
            />
          )}

          {activeView === "buddy" && (
            <BuddyView
              userName={preferences.userName}
              language={preferences.language}
              favoriteQuotes={favoriteQuotes}
              onSaveFavoriteQuote={(q) => setFavoriteQuotes((prev) => [q, ...prev])}
              onDeleteFavoriteQuote={(idx) =>
                setFavoriteQuotes((prev) => prev.filter((_, i) => i !== idx))
              }
              onSpeakText={(text: string) => speakWithPrefs(text)}
            />
          )}

          {activeView === "translator" && (
            <TranslatorView
              history={translations}
              onSaveTranslation={(record) =>
                setTranslations((prev) => [
                  { ...record, id: createId("tr"), createdAt: Date.now() },
                  ...prev.slice(0, 29),
                ])
              }
              onDeleteTranslation={(id) =>
                setTranslations((prev) => prev.filter((item) => item.id !== id))
              }
              onSpeakText={(text: string, lang: SupportedLang) =>
                speakWithPrefs(text, lang)
              }
            />
          )}

          {activeView === "land" && (
            <LandBrainView
              entries={landBrain}
              language={preferences.language}
              onSaveEntry={(entry) =>
                setLandBrain((prev) => [
                  { ...entry, id: createId("land"), studiedAt: Date.now() },
                  ...prev.filter((e) => e.topic.toLowerCase() !== entry.topic.toLowerCase()),
                ])
              }
              onDeleteEntry={(id) =>
                setLandBrain((prev) => prev.filter((e) => e.id !== id))
              }
              onSpeakText={(text: string) => speakWithPrefs(text)}
              onAskVoiceAbout={(prompt: string) => runVoiceAgent(prompt)}
            />
          )}

          {activeView === "windows" && (
            <WindowsAppsView
              onSpeakSummary={(text: string) => speakWithPrefs(text)}
            />
          )}

          {activeView === "camera" && (
            <CameraView
              language={preferences.language}
              onSpeakSummary={(text: string) => {
                if (!prefsRef.current.speakReplies) return;
                speakWithPrefs(text);
              }}
              onScanComplete={(result: VisionScanResult) => {
                setActiveCard({ kind: "vision", result });
                setSpokenReply(result.summary);
                setLastSpokenInput(`Identify camera object`);
              }}
            />
          )}

          {activeView === "health" && (
            <HealthView
              onSpeakSummary={(text: string) => speakWithPrefs(text)}
              onAskHealthTopic={(prompt: string) => runVoiceAgent(prompt)}
            />
          )}

          {activeView === "jobs" && (
            <JobsView
              applications={jobApplications}
              onAddApplication={(entry) => {
                setJobApplications((prev) => [
                  { ...entry, id: createId("job"), updatedAt: Date.now() },
                  ...prev,
                ]);
              }}
              onUpdateStatus={(id: string, status: JobStatus) => {
                setJobApplications((prev) =>
                  prev.map((j) =>
                    j.id === id ? { ...j, status, updatedAt: Date.now() } : j
                  )
                );
              }}
              onDeleteApplication={(id: string) => {
                setJobApplications((prev) => prev.filter((j) => j.id !== id));
              }}
              onAskVoiceSearch={(prompt: string) => runVoiceAgent(prompt)}
            />
          )}

          {activeView === "code" && (
            <CodeStudioView
              skills={customSkills}
              packageUpdates={packageUpdates}
              language={preferences.language}
              onApplySkill={(draft) => {
                const existing = customSkills.find(
                  (s) => s.triggerPhrase.toLowerCase() === draft.triggerPhrase.toLowerCase()
                );
                if (existing) {
                  setCustomSkills((prev) =>
                    prev.map((s) =>
                      s.id === existing.id
                        ? {
                            ...s,
                            ...draft,
                            enabled: true,
                            version: s.version + 1,
                            updatedAt: Date.now(),
                          }
                        : s
                    )
                  );
                } else {
                  setCustomSkills((prev) => [
                    {
                      ...draft,
                      id: createId("skill"),
                      enabled: true,
                      version: 1,
                      updatedAt: Date.now(),
                    },
                    ...prev,
                  ]);
                }
              }}
              onToggleSkill={(id: string) => {
                setCustomSkills((prev) =>
                  prev.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s))
                );
              }}
              onDeleteSkill={(id: string) => {
                setCustomSkills((prev) => prev.filter((s) => s.id !== id));
              }}
              onTestSkill={runCustomSkill}
              onSavePackageUpdate={(update) =>
                setPackageUpdates((prev) => [
                  { ...update, id: createId("pkg"), createdAt: Date.now() },
                  ...prev.filter((u) => u.topic.toLowerCase() !== update.topic.toLowerCase()),
                ])
              }
              onDeletePackageUpdate={(id: string) =>
                setPackageUpdates((prev) => prev.filter((u) => u.id !== id))
              }
              onSpeakSummary={(text: string) => speakWithPrefs(text)}
            />
          )}

          {activeView === "contacts" && (
            <ContactsView
              contacts={contacts}
              userName={preferences.userName}
              iosPhoneNumber={preferences.iosPhoneNumber}
              pendingBriefingText={buildPendingBriefingText()}
              onAddContact={addContact}
              onDeleteContact={deleteContactById}
              onSpeakBriefing={(text: string) => speakWithPrefs(text)}
              onUpdateIosPhone={(phone: string) =>
                handleUpdatePreferences({ iosPhoneNumber: phone })
              }
            />
          )}

          {activeView === "tasks" && (
            <TasksView
              tasks={tasks}
              onAddTask={addTask}
              onToggleTask={toggleTaskById}
              onDeleteTask={deleteTaskById}
              onAskJarvisPrioritize={() =>
                runVoiceAgent(
                  "Look at my open local tasks and tell me the best top 3 order to finish them today."
                )
              }
            />
          )}

          {activeView === "notes" && (
            <NotesView
              notes={notes}
              onCreateNote={() => saveNote("", "", "Memory")}
              onUpdateNote={updateNote}
              onDeleteNote={deleteNoteById}
            />
          )}

          {activeView === "timers" && (
            <TimersView
              timers={timers}
              onStartTimer={startTimer}
              onToggleTimer={toggleTimerById}
              onResetTimer={resetTimerById}
              onDeleteTimer={deleteTimerById}
            />
          )}

          {activeView === "settings" && (
            <SettingsView
              preferences={preferences}
              onUpdatePreferences={handleUpdatePreferences}
              onExportSnapshot={handleExportSnapshot}
              onImportSnapshot={handleImportSnapshot}
              onResetAllData={handleResetAllData}
            />
          )}
        </div>
      </main>
    </div>
  );
}
