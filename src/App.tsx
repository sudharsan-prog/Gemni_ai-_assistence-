import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Menu, Volume2, VolumeX, X } from "lucide-react";
import { Sidebar } from "./components/Sidebar";
import { TechnoParticleField } from "./components/TechnoParticleField";
import { VoiceConsoleView } from "./components/VoiceConsoleView";
import type { CameraTabMode } from "./components/CameraView";
import { AirMouseOverlay } from "./components/AirMouseOverlay";
import { useAirMouse } from "./hooks/useAirMouse";
import { playTimerChime } from "./lib/audio";
import { tryHandleLocalCommand } from "./lib/localCommands";
import { evaluateExpression } from "./lib/math";
import { redactSensitiveText } from "./lib/privacy";
import { tryRunLocalUltronUtility } from "./lib/ultronTools";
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
  mergeBuiltInPackageUpdates,
  sanitizePhoneForTel,
  saveToStorage,
  STORAGE_KEYS,
} from "./lib/storage";
import {
  createAudioFallbackRecorder,
  createStreamingSpeaker,
  createVoiceRecognizer,
  createWakeWordRecognizer,
  isCurrentlySpeaking,
  isLikelySelfEcho,
  isMediaRecorderSupported,
  isSpeechRecognitionSupported,
  isStopListeningCommand,
  probeAutoplayAllowed,
  speakText,
  stopSpeaking,
  unlockVoicePlayback,
} from "./lib/voice";
import type { StreamingSpeakerHandle, VoiceRecognizerHandle } from "./lib/voice";
import { SUPPORTED_LANGUAGES } from "./types/jarvis";

const ProfessorView = lazy(() =>
  import("./components/ProfessorView").then((m) => ({ default: m.ProfessorView }))
);
const ResearchVaultView = lazy(() =>
  import("./components/ResearchVaultView").then((m) => ({ default: m.ResearchVaultView }))
);
const NewsView = lazy(() =>
  import("./components/NewsView").then((m) => ({ default: m.NewsView }))
);
const CookingView = lazy(() =>
  import("./components/CookingView").then((m) => ({ default: m.CookingView }))
);
const FinanceView = lazy(() =>
  import("./components/FinanceView").then((m) => ({ default: m.FinanceView }))
);
const BookingsView = lazy(() =>
  import("./components/BookingsView").then((m) => ({ default: m.BookingsView }))
);
const VideoSummaryView = lazy(() =>
  import("./components/VideoSummaryView").then((m) => ({ default: m.VideoSummaryView }))
);
const BuddyView = lazy(() =>
  import("./components/BuddyView").then((m) => ({ default: m.BuddyView }))
);
const TranslatorView = lazy(() =>
  import("./components/TranslatorView").then((m) => ({ default: m.TranslatorView }))
);
const LandBrainView = lazy(() =>
  import("./components/LandBrainView").then((m) => ({ default: m.LandBrainView }))
);
const WindowsAppsView = lazy(() =>
  import("./components/WindowsAppsView").then((m) => ({ default: m.WindowsAppsView }))
);
const CameraView = lazy(() =>
  import("./components/CameraView").then((m) => ({ default: m.CameraView }))
);
const HealthView = lazy(() =>
  import("./components/HealthView").then((m) => ({ default: m.HealthView }))
);
const JobsView = lazy(() =>
  import("./components/JobsView").then((m) => ({ default: m.JobsView }))
);
const CodeStudioView = lazy(() =>
  import("./components/CodeStudioView").then((m) => ({ default: m.CodeStudioView }))
);
const ContactsView = lazy(() =>
  import("./components/ContactsView").then((m) => ({ default: m.ContactsView }))
);
const TasksView = lazy(() =>
  import("./components/TasksView").then((m) => ({ default: m.TasksView }))
);
const NotesView = lazy(() =>
  import("./components/NotesView").then((m) => ({ default: m.NotesView }))
);
const TimersView = lazy(() =>
  import("./components/TimersView").then((m) => ({ default: m.TimersView }))
);
const SettingsView = lazy(() =>
  import("./components/SettingsView").then((m) => ({ default: m.SettingsView }))
);
import type {
  AgentCardPayload,
  AIProvider,
  BookingCategory,
  BookingItem,
  BookingStatus,
  ContactItem,
  CookingRecipe,
  CustomSkill,
  GeminiTextModel,
  JarvisPreferences,
  JarvisSnapshot,
  JobApplication,
  JobStatus,
  LandKnowledgeEntry,
  LiveGoldSnapshot,
  LocalEmailDraft,
  MicStatus,
  NoteItem,
  PackageUpdateResult,
  Priority,
  ProfessorLesson,
  ProfessorLevel,
  ScreenAnalysisResult,
  SupportedLang,
  TaskItem,
  ThinkingLevel,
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
  trip: "Trip & Maps (Disabled)",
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
    mergeBuiltInPackageUpdates(
      loadFromStorage<PackageUpdateResult[]>(STORAGE_KEYS.packageBrain, INITIAL_PACKAGE_UPDATES)
    )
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
  const [preferences, setPreferences] = useState<JarvisPreferences>(() => {
    const raw = loadFromStorage<Partial<JarvisPreferences>>(STORAGE_KEYS.preferences, {});
    const aiProvider: AIProvider = raw.aiProvider === "ollama" ? "ollama" : "gemini";
    const geminiModel: GeminiTextModel =
      raw.geminiModel === "gemini-helium" || raw.geminiModel === "gemini-4-hydrogen"
        ? raw.geminiModel
        : "gemini-3.5-flash-lite";
    return {
      ...DEFAULT_PREFERENCES,
      ...raw,
      aiProvider,
      geminiModel,
    };
  });
  const [mailDraft, setMailDraft] = useState<LocalEmailDraft>(() =>
    loadFromStorage<LocalEmailDraft>(STORAGE_KEYS.mailDraft, EMPTY_MAIL_DRAFT)
  );

  const [activeView, setActiveView] = useState<ViewId>("voice");
  const [cameraMode, setCameraMode] = useState<CameraTabMode>("scanner");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const airMouse = useAirMouse();

  // Voice-only single-turn live state (no chat transcript)
  const [voicePhase, setVoicePhase] = useState<VoicePhase>("idle");
  const [isListening, setIsListening] = useState(false);
  const [wakeBlockedReason, setWakeBlockedReason] = useState<"mic" | "autoplay" | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const [micMode, setMicMode] = useState<"auto" | "hd">("auto");
  const [lastSpokenInput, setLastSpokenInput] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [spokenReply, setSpokenReply] = useState("");
  const [replyTiming, setReplyTiming] = useState<{ firstWordMs: number; totalMs?: number } | null>(null);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [activeCard, setActiveCard] = useState<AgentCardPayload | null>(null);
  const [timerToast, setTimerToast] = useState<string | null>(null);

  const recognizerRef = useRef<VoiceRecognizerHandle | null>(null);
  const wakeRecognizerRef = useRef<VoiceRecognizerHandle | null>(null);
  const wakeRestartTimerRef = useRef<number | null>(null);
  const wakeRestartAttemptRef = useRef(0);
  const wakeBlockedRef = useRef<"mic" | "autoplay" | null>(null);
  const turnAbortRef = useRef<AbortController | null>(null);
  const activeSpeakerRef = useRef<StreamingSpeakerHandle | null>(null);
  const conversationHistoryRef = useRef<Array<{ role: "user" | "assistant"; content: string }>>([]);
  const isBusyRef = useRef(false);
  const isListeningRef = useRef(false);
  const isJarvisSpeakingRef = useRef(false);
  const echoSuppressUntilRef = useRef(0);
  const recentSpokenTextsRef = useRef<string[]>([]);
  const userInterruptedRef = useRef(false);
  const greetingStatusRef = useRef<"pending" | "played" | "cancelled">("pending");
  const activeViewRef = useRef<ViewId>("voice");
  const micModeRef = useRef<"auto" | "hd">("auto");
  const startListeningRef = useRef<(onFinal: (text: string) => void) => void>(() => {});
  const runVoiceAgentRef = useRef<(spokenText: string) => Promise<void>>(async () => {});
  const wakeRecognitionSupported = useMemo(() => isSpeechRecognitionSupported(), []);
  const speechSupported = useMemo(
    () => wakeRecognitionSupported || isMediaRecorderSupported(),
    [wakeRecognitionSupported]
  );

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

  const [installedPackages, setInstalledPackages] = useState<{
    dependencies: Record<string, string>;
    devDependencies: Record<string, string>;
    recentUpdates: Array<{ name: string; version: string; feature: string }>;
    summaryText: string;
  }>({
    dependencies: {},
    devDependencies: {},
    recentUpdates: [],
    summaryText: "",
  });
  const installedPackagesRef = useRef(installedPackages);
  const [ollamaModels, setOllamaModels] = useState<string[]>([
    "qwen3:8b",
    "llama3.2",
    "mistral",
    "gemma3",
  ]);
  const [ollamaReachable, setOllamaReachable] = useState<boolean | null>(null);

  useEffect(() => {
    installedPackagesRef.current = installedPackages;
  }, [installedPackages]);

  const packagesFetchedRef = useRef(false);
  useEffect(() => {
    if (packagesFetchedRef.current) return;
    packagesFetchedRef.current = true;
    fetch("/api/jarvis/packages")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data === "object" && data.dependencies) {
          setInstalledPackages({
            dependencies: data.dependencies || {},
            devDependencies: data.devDependencies || {},
            recentUpdates: Array.isArray(data.recentUpdates) ? data.recentUpdates : [],
            summaryText: typeof data.summaryText === "string" ? data.summaryText : "",
          });
        }
      })
      .catch(() => {
        // Ignore transient fetch errors
      });
  }, []);

  useEffect(() => {
    if (preferences.aiProvider !== "ollama") {
      setOllamaReachable(null);
      return;
    }
    fetch("/api/jarvis/ollama/status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ollamaUrl: preferences.ollamaUrl,
        ollamaModel: prefsRef.current.ollamaModel,
      }),
    })
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (ok && d?.ok) {
          setOllamaReachable(true);
          const found = Array.isArray(d.models) ? d.models.filter(Boolean) : [];
          if (found.length > 0) {
            setOllamaModels((prev) => Array.from(new Set([...found, ...prev])));
            if (!found.includes(prefsRef.current.ollamaModel)) {
              setPreferences((prev) => ({ ...prev, ollamaModel: found[0] }));
            }
          }
        } else {
          setOllamaReachable(false);
        }
      })
      .catch(() => setOllamaReachable(false));
  }, [preferences.aiProvider, preferences.ollamaUrl]);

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
            engine: prefsRef.current.voiceEngine || "auto",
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

  useEffect(() => {
    activeViewRef.current = activeView;
  }, [activeView]);

  useEffect(() => {
    isListeningRef.current = isListening;
  }, [isListening]);

  useEffect(() => {
    micModeRef.current = micMode;
  }, [micMode]);

  useEffect(() => {
    wakeBlockedRef.current = wakeBlockedReason;
  }, [wakeBlockedReason]);

  const handleUpdatePreferences = useCallback(
    (patch: Partial<JarvisPreferences>) => {
      setPreferences((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const recordSpokenPhrase = useCallback((phrase: string) => {
    const clean = phrase.trim();
    if (!clean) return;
    recentSpokenTextsRef.current = [clean, ...recentSpokenTextsRef.current].slice(0, 4);
  }, []);

  const stopWakeRecognizer = useCallback(() => {
    if (wakeRestartTimerRef.current !== null) {
      window.clearTimeout(wakeRestartTimerRef.current);
      wakeRestartTimerRef.current = null;
    }
    if (wakeRecognizerRef.current) {
      const rec = wakeRecognizerRef.current;
      wakeRecognizerRef.current = null;
      rec.abort();
    }
  }, []);

  const handleTurnOffWakeMic = useCallback(
    (silentUpdate = true) => {
      stopWakeRecognizer();
      userInterruptedRef.current = true;
      turnAbortRef.current?.abort();
      turnAbortRef.current = null;
      activeSpeakerRef.current?.cancel();
      activeSpeakerRef.current = null;
      recognizerRef.current?.abort();
      recognizerRef.current = null;
      stopSpeaking();
      isBusyRef.current = false;
      isListeningRef.current = false;
      isJarvisSpeakingRef.current = false;
      setIsListening(false);
      setAudioLevel(0);
      setInterimTranscript("");
      setVoicePhase("idle");
      wakeBlockedRef.current = null;
      setWakeBlockedReason(null);
      handleUpdatePreferences({ wakeMicOff: true, handsFree: false });
      if (silentUpdate) {
        setLastSpokenInput("Stop listening");
        setSpokenReply("Microphone turned off and saved. Click Mic: Off whenever you want me to listen again.");
      }
    },
    [handleUpdatePreferences, stopWakeRecognizer]
  );

  const scheduleWakeResume = useCallback(
    (delayMs = 350) => {
      if (!wakeRecognitionSupported) return;
      if (prefsRef.current.wakeMicOff || wakeBlockedRef.current !== null) return;
      if (wakeRestartTimerRef.current !== null) {
        window.clearTimeout(wakeRestartTimerRef.current);
      }
      wakeRestartTimerRef.current = window.setTimeout(() => {
        wakeRestartTimerRef.current = null;
        if (
          !wakeRecognitionSupported ||
          prefsRef.current.wakeMicOff ||
          wakeBlockedRef.current !== null ||
          wakeRecognizerRef.current ||
          isListeningRef.current ||
          isBusyRef.current ||
          isJarvisSpeakingRef.current ||
          isCurrentlySpeaking()
        ) {
          return;
        }

        const rec = createWakeWordRecognizer({
          lang: prefsRef.current.language,
          assistantName: prefsRef.current.assistantName,
          shouldIgnoreTranscript: (transcript) =>
            isJarvisSpeakingRef.current ||
            isCurrentlySpeaking() ||
            Date.now() < echoSuppressUntilRef.current ||
            isBusyRef.current ||
            isListeningRef.current ||
            isLikelySelfEcho(transcript, recentSpokenTextsRef.current),
          onStopCommand: () => {
            handleTurnOffWakeMic(true);
          },
          onWake: (kind, query) => {
            wakeRestartAttemptRef.current = 0;
            wakeRecognizerRef.current = null;

            if (kind === "wake_with_query" && query.trim()) {
              if (isStopListeningCommand(query)) {
                handleTurnOffWakeMic(true);
                return;
              }
              setActiveView("voice");
              void runVoiceAgentRef.current(query);
              return;
            }

            // "Hey Jarvis" alone -> mute mic, say "Yes, Sudharsan", then take the question
            const userLabel = prefsRef.current.userName.trim() || "Sudharsan";
            const ackText = `Yes, ${userLabel}`;
            setActiveView("voice");
            setLastSpokenInput("Hey Jarvis");
            setReplyError(null);
            setVoiceError(null);
            setSpokenReply(ackText);
            userInterruptedRef.current = false;

            const openQuestionMic = () => {
              if (
                userInterruptedRef.current ||
                prefsRef.current.wakeMicOff ||
                wakeBlockedRef.current !== null
              ) {
                return;
              }
              window.setTimeout(() => {
                if (
                  !userInterruptedRef.current &&
                  !prefsRef.current.wakeMicOff &&
                  !isBusyRef.current &&
                  !isListeningRef.current
                ) {
                  startListeningRef.current(runVoiceAgentRef.current);
                }
              }, 200);
            };

            if (!prefsRef.current.speakReplies) {
              openQuestionMic();
              return;
            }

            isJarvisSpeakingRef.current = true;
            recordSpokenPhrase(ackText);
            setVoicePhase("speaking");
            speakText(ackText, {
              voiceURI: prefsRef.current.voiceURI,
              lang: prefsRef.current.language,
              engine: prefsRef.current.voiceEngine || "auto",
              rate: prefsRef.current.speechRate,
              pitch: prefsRef.current.speechPitch,
              onStart: () => {
                isJarvisSpeakingRef.current = true;
                setVoicePhase("speaking");
              },
              onAutoplayBlocked: () => {
                isJarvisSpeakingRef.current = false;
                wakeBlockedRef.current = "autoplay";
                setWakeBlockedReason("autoplay");
                stopWakeRecognizer();
                setVoicePhase("idle");
              },
              onEnd: () => {
                isJarvisSpeakingRef.current = false;
                echoSuppressUntilRef.current = Date.now() + 350;
                setVoicePhase("idle");
                openQuestionMic();
              },
            });
          },
          onBlocked: () => {
            wakeRecognizerRef.current = null;
            wakeBlockedRef.current = "mic";
            setWakeBlockedReason("mic");
          },
          onEnd: (reason) => {
            if (wakeRecognizerRef.current === rec) {
              wakeRecognizerRef.current = null;
            }
            if (
              (reason === "ended" || reason === "error") &&
              !prefsRef.current.wakeMicOff &&
              wakeBlockedRef.current === null &&
              !isListeningRef.current &&
              !isBusyRef.current &&
              !isJarvisSpeakingRef.current
            ) {
              wakeRestartAttemptRef.current = Math.min(4, wakeRestartAttemptRef.current + 1);
              const nextDelay = Math.min(1800, 220 * wakeRestartAttemptRef.current);
              scheduleWakeResume(nextDelay);
            }
          },
        });

        if (!rec) return;
        wakeRecognizerRef.current = rec;
        try {
          rec.start();
          wakeRestartAttemptRef.current = 0;
        } catch {
          wakeRecognizerRef.current = null;
          wakeBlockedRef.current = "mic";
          setWakeBlockedReason("mic");
        }
      }, delayMs);
    },
    [handleTurnOffWakeMic, recordSpokenPhrase, stopWakeRecognizer, wakeRecognitionSupported]
  );

  const beginSpeakingGuard = useCallback(
    (spokenText?: string) => {
      isJarvisSpeakingRef.current = true;
      stopWakeRecognizer();
      if (spokenText) {
        recordSpokenPhrase(spokenText);
      }
    },
    [recordSpokenPhrase, stopWakeRecognizer]
  );

  const endSpeakingGuard = useCallback(() => {
    isJarvisSpeakingRef.current = false;
    echoSuppressUntilRef.current = Date.now() + 650;
    setVoicePhase("idle");
    scheduleWakeResume(650);
  }, [scheduleWakeResume]);

  // Cleanup any active microphone/audio/fetch when unmounting
  useEffect(() => {
    return () => {
      stopWakeRecognizer();
      recognizerRef.current?.abort();
      turnAbortRef.current?.abort();
      activeSpeakerRef.current?.cancel();
      activeSpeakerRef.current = null;
      stopSpeaking();
    };
  }, [stopWakeRecognizer]);

  const speakWithPrefs = useCallback(
    (text: string, overrideLang?: SupportedLang) => {
      greetingStatusRef.current = "cancelled";
      unlockVoicePlayback();
      beginSpeakingGuard(text);
      speakText(text, {
        voiceURI: prefsRef.current.voiceURI,
        lang: overrideLang || prefsRef.current.language,
        engine: prefsRef.current.voiceEngine || "auto",
        rate: prefsRef.current.speechRate,
        pitch: prefsRef.current.speechPitch,
        onStart: () => {
          isJarvisSpeakingRef.current = true;
          setVoicePhase("speaking");
        },
        onAutoplayBlocked: () => {
          isJarvisSpeakingRef.current = false;
          wakeBlockedRef.current = "autoplay";
          setWakeBlockedReason("autoplay");
          stopWakeRecognizer();
          setVoicePhase("idle");
        },
        onEnd: () => {
          endSpeakingGuard();
        },
      });
    },
    [beginSpeakingGuard, endSpeakingGuard, stopWakeRecognizer]
  );

  // Boot always-on Wake Standby automatically (unless remembered mic off, unsupported, or blocked)
  useEffect(() => {
    let cancelled = false;

    const boot = async () => {
      if (!wakeRecognitionSupported) {
        // Browser lacks Web Speech recognition; show Tap-to-speak and optionally play greeting
        if (!greetedOnceRef.current) {
          greetedOnceRef.current = true;
          if (prefsRef.current.greetOnOpen && prefsRef.current.speakReplies) {
            const autoplayOk = await probeAutoplayAllowed();
            if (!cancelled && autoplayOk && greetingStatusRef.current === "pending") {
              greetingStatusRef.current = "played";
              beginSpeakingGuard(buildGreetingText());
              speakText(buildGreetingText(), {
                voiceURI: prefsRef.current.voiceURI,
                lang: prefsRef.current.language,
                engine: prefsRef.current.voiceEngine || "auto",
                rate: prefsRef.current.speechRate,
                pitch: prefsRef.current.speechPitch,
                onStart: () => setVoicePhase("speaking"),
                onEnd: () => endSpeakingGuard(),
              });
            }
          }
        }
        return;
      }

      if (prefsRef.current.wakeMicOff) {
        stopWakeRecognizer();
        return;
      }

      if (prefsRef.current.speakReplies) {
        const autoplayOk = await probeAutoplayAllowed();
        if (cancelled) return;

        if (!autoplayOk) {
          wakeBlockedRef.current = "autoplay";
          setWakeBlockedReason("autoplay");
          return;
        }
      }

      if (typeof navigator !== "undefined" && navigator.permissions?.query) {
        try {
          const perm = await navigator.permissions.query({
            name: "microphone" as PermissionName,
          });
          if (cancelled) return;
          if (perm.state === "denied") {
            wakeBlockedRef.current = "mic";
            setWakeBlockedReason("mic");
            return;
          }
        } catch {
          // Permissions API optional across browsers
        }
      }

      if (!greetedOnceRef.current) {
        greetedOnceRef.current = true;
        if (
          prefsRef.current.greetOnOpen &&
          prefsRef.current.speakReplies &&
          greetingStatusRef.current === "pending"
        ) {
          const greeting = buildGreetingText();
          greetingStatusRef.current = "played";
          beginSpeakingGuard(greeting);
          speakText(greeting, {
            voiceURI: prefsRef.current.voiceURI,
            lang: prefsRef.current.language,
            engine: prefsRef.current.voiceEngine || "auto",
            rate: prefsRef.current.speechRate,
            pitch: prefsRef.current.speechPitch,
            onStart: () => {
              isJarvisSpeakingRef.current = true;
              setVoicePhase("speaking");
            },
            onAutoplayBlocked: () => {
              isJarvisSpeakingRef.current = false;
              wakeBlockedRef.current = "autoplay";
              setWakeBlockedReason("autoplay");
              stopWakeRecognizer();
              setVoicePhase("idle");
            },
            onEnd: () => {
              endSpeakingGuard();
            },
          });
          return;
        }
      }

      scheduleWakeResume(200);
    };

    void boot();
    return () => {
      cancelled = true;
    };
  }, [
    beginSpeakingGuard,
    buildGreetingText,
    endSpeakingGuard,
    scheduleWakeResume,
    stopWakeRecognizer,
    wakeRecognitionSupported,
  ]);

  // Re-arm wake standby smoothly whenever language, assistant name, or wakeMicOff changes
  useEffect(() => {
    if (!wakeRecognitionSupported) return;
    if (preferences.wakeMicOff) {
      stopWakeRecognizer();
      return;
    }
    if (wakeBlockedRef.current !== null) return;
    if (isListeningRef.current || isBusyRef.current || isJarvisSpeakingRef.current) return;
    stopWakeRecognizer();
    scheduleWakeResume(220);
  }, [
    preferences.language,
    preferences.assistantName,
    preferences.wakeMicOff,
    scheduleWakeResume,
    stopWakeRecognizer,
    wakeRecognitionSupported,
  ]);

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

  const buildSystemInstruction = useCallback((): string => {
    const p = prefsRef.current;
    const now = new Date();
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "local time";
    const openTasks = tasksRef.current
      .filter((t) => !t.completed)
      .slice(0, 8)
      .map((t) => `- [${t.priority}] ${t.title}`)
      .join("\n");
    const savedContacts = contactsRef.current
      .slice(0, 12)
      .map((c) => `- ${c.name}: ${c.phone}`)
      .join("\n");
    const packageTopics = packageUpdatesRef.current
      .slice(0, 5)
      .map((u) => `- ${u.topic}`)
      .join("\n");
    const hasDraftMail = Boolean(mailDraftRef.current.body.trim());
    const langInfo = SUPPORTED_LANGUAGES.find((l) => l.code === p.language) || SUPPORTED_LANGUAGES[0];

    return [
      `You are ${p.assistantName || "Jarvis"}, a warm, caring female personal voice AI assistant and close buddy to ${p.userName.trim() || "Sudharsan"}.`,
      `CRITICAL LANGUAGE RULE: ALWAYS respond strictly in ${langInfo.label} (${langInfo.nativeLabel}) script — even when the user speaks Tanglish/Manglish/Kanglish/Hinglish or mixes English words. Never switch to Malayalam, Kannada, Hindi, or another script unless explicitly asked to translate.`,
      "ACCURACY RULE: Be direct and truthful. If you are unsure of a live fact or local system state, say so briefly instead of guessing.",
      "VOICE-ONLY interface: keep replies crisp and conversational (1 to 3 clear sentences) with no markdown tables or raw URLs.",
      `Use the appropriate tool whenever an action or card helps (weather -> get_weather, gold/silver -> get_gold_price, news -> get_today_news, recipes -> get_cooking_recipe, Amazon -> search_amazon using '${p.defaultMarketplace}', jobs -> search_jobs, TN land legal -> study_tn_land, health -> get_health_tips, bookings -> prepare_booking, teaching -> teach_lesson, Windows script -> plan_windows_action, tasks/notes/timers/calc/theme/call/mail/camera/video/package/info_card).`,
      `Local email draft loaded: ${hasDraftMail ? "YES" : "NO"}.`,
      p.customInstructions.trim()
        ? `User instructions: ${p.customInstructions.trim()}`
        : "",
      `Time: ${now.toLocaleString()} (${tz}).`,
      openTasks ? `Open tasks:\n${openTasks}` : "",
      savedContacts ? `Contacts:\n${savedContacts}` : "",
      p.iosPhoneNumber ? `iPhone: ${p.iosPhoneNumber}` : "",
      packageTopics ? `Package updates:\n${packageTopics}` : "",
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
            setCameraMode("scanner");
            setActiveView("camera");
            return {
              ok: true,
              openedCamera: true,
              note: "Opened the live camera scanner. Ask the user to tap Identify object or upload a photo.",
            };
          }
          case "analyze_full_screen": {
            setCameraMode("screen");
            setActiveView("camera");
            return {
              ok: true,
              openedScreenVision: true,
              note: "Opened Full Screen Vision Analyzer. Ask the user to tap Share Full Screen or press Ctrl+V to paste a screenshot.",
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
              fetchedAt: Date.now(),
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

  // Trigger voice listening session (Web Speech continuous + manual/failed-speech HD Audio fallback)
  const startListening = useCallback(
    (onFinalCommand: (text: string) => void) => {
      greetingStatusRef.current = "cancelled";
      stopWakeRecognizer();
      setVoiceError(null);
      setReplyError(null);
      setAudioLevel(0);
      setInterimTranscript("");
      isJarvisSpeakingRef.current = false;
      stopSpeaking();
      recognizerRef.current?.abort();
      recognizerRef.current = null;
      userInterruptedRef.current = false;

      const lang = prefsRef.current.language;
      let submitted = false;

      const submitOnce = (raw: string) => {
        const clean = raw.trim();
        if (!clean || submitted) return;
        submitted = true;
        if (isStopListeningCommand(clean)) {
          handleTurnOffWakeMic(true);
          return;
        }
        onFinalCommand(clean);
      };

      const startAudioFallback = () => {
        const fallback = createAudioFallbackRecorder({
          lang,
          onStatus: (msg) => setInterimTranscript(msg),
          onAudioLevel: (lvl) => setAudioLevel(lvl),
          onTranscript: (text) => {
            setInterimTranscript(text);
            submitOnce(text);
          },
          onError: (msg) => {
            setVoiceError(msg);
          },
          onEnd: () => {
            recognizerRef.current = null;
            isListeningRef.current = false;
            setIsListening(false);
            setAudioLevel(0);
            setInterimTranscript("");
            setVoicePhase((prev) => (prev === "listening" ? "idle" : prev));
            if (!submitted && !userInterruptedRef.current) {
              scheduleWakeResume(450);
            }
          },
        });
        if (!fallback) {
          isListeningRef.current = false;
          setIsListening(false);
          setAudioLevel(0);
          setVoicePhase("idle");
          setVoiceError("Voice input is not supported in this browser. Try Chrome or Edge.");
          return;
        }
        recognizerRef.current = fallback;
        isListeningRef.current = true;
        setVoiceError(null);
        setInterimTranscript("Listening... speak now (auto-stops when done)");
        setIsListening(true);
        setVoicePhase("listening");
        fallback.start();
      };

      // If user explicitly chose HD Audio mode, or SpeechRecognition isn't present, use direct mic + Gemini
      if (micModeRef.current === "hd" || !isSpeechRecognitionSupported()) {
        startAudioFallback();
        return;
      }

      let latestTranscript = "";
      let shouldFallback = false;
      const startedAt = Date.now();

      const rec = createVoiceRecognizer({
        lang,
        silenceMs: 1700,
        onTranscript: (text) => {
          latestTranscript = text;
          setInterimTranscript(text);
        },
        onError: (msg, code) => {
          if (
            (code === "language-not-supported" ||
              code === "network" ||
              code === "audio-capture") &&
            isMediaRecorderSupported()
          ) {
            shouldFallback = true;
            return;
          }
          if (code === "not-allowed" || code === "service-not-allowed") {
            isListeningRef.current = false;
            setIsListening(false);
            setVoicePhase("idle");
            wakeBlockedRef.current = "mic";
            setWakeBlockedReason("mic");
            return;
          }
          if (code === "no-speech") {
            return;
          }
          setVoiceError(msg);
        },
        onEnd: (finalCaptured) => {
          recognizerRef.current = null;
          const elapsed = Date.now() - startedAt;
          const finalText = (finalCaptured || latestTranscript).trim();
          const hasText = Boolean(finalText);

          // Switch to HD fallback only when SpeechRecognition explicitly failed or exited abnormally fast
          if (
            !hasText &&
            !userInterruptedRef.current &&
            isMediaRecorderSupported() &&
            (shouldFallback || elapsed < 1100)
          ) {
            shouldFallback = false;
            startAudioFallback();
            return;
          }

          isListeningRef.current = false;
          setIsListening(false);
          setAudioLevel(0);
          setInterimTranscript("");
          if (finalText && !userInterruptedRef.current) {
            submitOnce(finalText);
          } else {
            setVoicePhase((prev) => (prev === "listening" ? "idle" : prev));
            if (!userInterruptedRef.current) {
              scheduleWakeResume(450);
            }
          }
        },
      });

      if (!rec) {
        startAudioFallback();
        return;
      }

      recognizerRef.current = rec;
      try {
        isListeningRef.current = true;
        setIsListening(true);
        setVoicePhase("listening");
        // Small 110ms yield after stopSpeaking() avoids Windows/Bluetooth audio focus lock
        setTimeout(() => {
          if (recognizerRef.current === rec && !userInterruptedRef.current) {
            try {
              rec.start();
            } catch {
              recognizerRef.current = null;
              startAudioFallback();
            }
          }
        }, 110);
      } catch {
        recognizerRef.current = null;
        startAudioFallback();
      }
    },
    [handleTurnOffWakeMic, scheduleWakeResume, stopWakeRecognizer]
  );

  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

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
      } else {
        setVoicePhase("idle");
        scheduleWakeResume(450);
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
      } else {
        setVoicePhase("idle");
        scheduleWakeResume(450);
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
    } else {
      setVoicePhase("idle");
      scheduleWakeResume(450);
    }
  }, [scheduleWakeResume, speakWithPrefs]);

  const summarizeToolForVoice = useCallback(
    (name: string, args: Record<string, unknown>, result: Record<string, unknown>): string => {
      if (typeof args.summary === "string" && args.summary.trim()) {
        return args.summary.trim();
      }
      if (result.ok === false && typeof result.error === "string") {
        return result.error;
      }
      switch (name) {
        case "show_info_card": {
          const title = String(args.title || "Details").trim();
          const highlights = Array.isArray(args.highlights)
            ? args.highlights.map((h) => String(h).trim()).filter(Boolean).slice(0, 3)
            : [];
          return highlights.length > 0
            ? `Here is ${title}: ${highlights.join(". ")}.`
            : `Displayed ${title} on your screen.`;
        }
        case "add_task":
          return `Added task: ${String(args.title || "new task").trim()}.`;
        case "complete_task":
          return `Updated task: ${String(result.updated || args.query || "task").trim()}.`;
        case "delete_task":
          return `Removed task: ${String(result.deleted || args.query || "task").trim()}.`;
        case "save_note":
          return `Saved note: ${String(args.title || "your note").trim()}.`;
        case "set_timer":
          return `Timer started for ${String(args.label || "your reminder").trim()}.`;
        case "calculate":
          return `The result is ${String(result.formatted ?? result.result ?? "ready")}.`;
        case "set_theme":
          return `Switched to ${String(args.theme || "dark")} mode.`;
        case "make_phone_call":
          return typeof result.briefingText === "string" && result.briefingText.trim()
            ? result.briefingText.trim()
            : `Call card ready for ${String(result.recipient || args.recipient || "your contact")}.`;
        case "get_gold_price":
          return "Showing live gold, silver, and India city rates now.";
        case "get_today_news":
          return `Fetching today's ${String(args.category || "India")} news headlines.`;
        case "prepare_booking":
          return `Prepared your ${String(args.provider || "")} ${String(args.title || "booking")} card.`;
        case "open_view":
          return `Opened ${String(args.view || "that section")}.`;
        case "identify_camera_object":
          return "Opened the live camera scanner. Tap Identify object or upload a photo.";
        case "analyze_full_screen":
          return "Opened Full Screen Vision Analyzer. Share your screen or paste a screenshot so I can inspect everything open and running.";
        case "summarize_video":
          return "Opened the video summarizer for you.";
        default:
          return "Done.";
      }
    },
    []
  );

  const runVoiceAgent = useCallback(
    async (spokenText: string) => {
      const text = spokenText.trim();
      if (!text || isBusyRef.current) return;

      if (isStopListeningCommand(text)) {
        handleTurnOffWakeMic(true);
        return;
      }

      const turnStartMs = performance.now();
      const recordInstantTiming = () => {
        const elapsed = Math.max(1, Math.round(performance.now() - turnStartMs));
        setReplyTiming({ firstWordMs: elapsed, totalMs: elapsed });
      };

      const speakOrResumeWake = (phrase: string) => {
        if (prefsRef.current.speakReplies && phrase.trim()) {
          speakWithPrefs(phrase);
        } else {
          setVoicePhase("idle");
          if (!userInterruptedRef.current) {
            scheduleWakeResume(450);
          }
        }
      };

      activeSpeakerRef.current?.cancel();
      activeSpeakerRef.current = null;
      unlockVoicePlayback();
      const lower = text.toLowerCase();

      // Instant local greeting fast-path (0ms response, zero quota cost)
      const normalizedGreeting = lower.replace(/[^\p{L}\p{M}\p{N}\s]/gu, "").trim();
      const isSimpleGreeting =
        /^(hi|hey|hello|heyy|hai|hii|hey hi|hi jarvis|hey jarvis|hello jarvis|hey hi jarvis|hi buddy|good morning|good afternoon|good evening|vanakkam|வணக்கம்|namaste|नमस्ते|namaskaram|നമസ്കാരം|namaskara|ನಮಸ್ಕಾರ)(\s+(jarvis|friday|buddy))?$/i.test(
          normalizedGreeting
        );
      if (isSimpleGreeting) {
        const reply = buildGreetingText();
        setActiveView("voice");
        setLastSpokenInput(text);
        setReplyError(null);
        setVoiceError(null);
        setSpokenReply(reply);
        recordInstantTiming();
        speakOrResumeWake(reply);
        return;
      }

      // Instant local abilities fast-path (prevents slow Round 2 stalls & speaks immediately)
      const asksAbilities =
        /\b(what can you do|what you can do|abilities|your skills|features|help me with|what.*able to do|ask you can able to do|task.*can you|can you do)\b/i.test(
          lower
        ) && !/\b(add|create|delete|remove|complete|finish|calculate|weather|gold|silver|news|recipe|book|rapido|amazon|call)\b/i.test(lower);
      if (asksAbilities) {
        const name = prefsRef.current.userName.trim() || "Sudharsan";
        const abilitiesSpeech = `Hi ${name}, I can talk and translate in 5 languages with upgraded Tamil and local offline speech packs, read today's news, summarize videos, check live gold and silver rates, suggest cooking recipes, prepare Rapido or travel bookings, teach Python, Power BI, and SQL, guide Tamil Nadu land records, scan with your camera or full screen, and track your tasks.`;
        const alsoAsksTasks = /\b(pending|my tasks?|tasks?)\b/i.test(lower);
        const fullReply = alsoAsksTasks
          ? `${abilitiesSpeech} ${buildPendingBriefingText()}`
          : abilitiesSpeech;
        setActiveView("voice");
        setLastSpokenInput(text);
        setReplyError(null);
        setVoiceError(null);
        setSpokenReply(fullReply);
        recordInstantTiming();
        setActiveCard({
          kind: "info",
          title: "What Jarvis can do",
          category: "Abilities",
          highlights: ABILITIES_OVERVIEW,
          summary: "",
          sources: [],
        });
        userInterruptedRef.current = false;
        speakOrResumeWake(fullReply);
        return;
      }

      // Instant local pending tasks fast-path (0ms response, zero quota cost)
      if (/^(what are (my )?)?(pending|open) (tasks?|works?)$/i.test(normalizedGreeting) || /\b(pending tasks?|pending works?)\b/i.test(lower)) {
        const reply = buildPendingBriefingText();
        setActiveView("voice");
        setLastSpokenInput(text);
        setReplyError(null);
        setVoiceError(null);
        setSpokenReply(reply);
        recordInstantTiming();
        speakOrResumeWake(reply);
        return;
      }

      // Instant local time/date fast-path
      if (/^(what('s| is) the )?(time|current time|date|today'?s date)(\s+now)?$/i.test(normalizedGreeting)) {
        const now = new Date();
        const reply = `It is ${now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} on ${now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}.`;
        setActiveView("voice");
        setLastSpokenInput(text);
        setReplyError(null);
        setVoiceError(null);
        setSpokenReply(reply);
        recordInstantTiming();
        speakOrResumeWake(reply);
        return;
      }

      // Instant local theme toggle (zero API quota)
      const themeMatch = normalizedGreeting.match(/^(?:switch to |turn on |set )?(dark|light)(?: mode| theme)?$/i);
      if (themeMatch) {
        const nextTheme = themeMatch[1].toLowerCase() === "light" ? "light" : "dark";
        handleUpdatePreferences({ theme: nextTheme });
        const reply = `Switched to ${nextTheme} mode.`;
        setLastSpokenInput(text);
        setReplyError(null);
        setVoiceError(null);
        setSpokenReply(reply);
        recordInstantTiming();
        speakOrResumeWake(reply);
        return;
      }

      // Instant local add-task shortcut (zero API quota)
      const addTaskMatch = text.match(/^(?:add(?: a)? task(?: to)?|remind me to)\s+(.+)$/i);
      if (addTaskMatch && addTaskMatch[1].trim().length >= 2) {
        const title = addTaskMatch[1].trim();
        const created = addTask(title, "medium");
        const reply = `Added task: ${created.title}.`;
        setActiveView("voice");
        setLastSpokenInput(text);
        setReplyError(null);
        setVoiceError(null);
        setSpokenReply(reply);
        recordInstantTiming();
        setActiveCard({
          kind: "action",
          title: "Task added",
          detail: created.title,
          navigateTo: "tasks",
        });
        speakOrResumeWake(reply);
        return;
      }

      // Instant local commands: timers, math, unit conversions, and unambiguous task operations
      const localCmd = tryHandleLocalCommand(text, {
        tasks: tasksRef.current,
        timers: timersRef.current,
        addTask,
        toggleTaskById,
        deleteTaskById,
        startTimer,
        toggleTimerById,
        deleteTimerById,
      });
      if (localCmd) {
        if (localCmd.navigateTo) {
          setActiveView(localCmd.navigateTo);
        } else {
          setActiveView("voice");
        }
        setLastSpokenInput(text);
        setReplyError(null);
        setVoiceError(null);
        setSpokenReply(localCmd.reply);
        recordInstantTiming();
        if (localCmd.card) {
          setActiveCard(localCmd.card);
        }
        speakOrResumeWake(localCmd.reply);
        return;
      }

      // Instant local navigation shortcut (zero API quota)
      const navMatch = normalizedGreeting.match(
        /^(?:open|go to|show)\s+(?:my\s+)?(voice|professor|research|news|cooking|finance|gold|bookings?|video|buddy|translator|land|windows|camera|screen|airmouse|air mouse|health|jobs|code|contacts|tasks?|notes?|timers?|settings)(?:\s+(?:page|tab|view|screen))?$/i
      );
      if (navMatch) {
        const rawTarget = navMatch[1].toLowerCase();
        if (rawTarget === "screen") {
          setCameraMode("screen");
          setActiveView("camera");
          const reply = "Opened Full Screen Vision Analyzer.";
          setLastSpokenInput(text);
          setReplyError(null);
          setVoiceError(null);
          setSpokenReply(reply);
          recordInstantTiming();
          speakOrResumeWake(reply);
          return;
        }
        if (rawTarget === "airmouse" || rawTarget === "air mouse") {
          setCameraMode("airmouse");
          setActiveView("camera");
          const reply = "Opened Finger Air Mouse.";
          setLastSpokenInput(text);
          setReplyError(null);
          setVoiceError(null);
          setSpokenReply(reply);
          recordInstantTiming();
          speakOrResumeWake(reply);
          return;
        }
        const mapView: Record<string, ViewId> = {
          gold: "finance",
          booking: "bookings",
          bookings: "bookings",
          task: "tasks",
          tasks: "tasks",
          note: "notes",
          notes: "notes",
          timer: "timers",
          timers: "timers",
        };
        const target = (mapView[rawTarget] || rawTarget) as ViewId;
        if (VALID_VIEWS.includes(target)) {
          const reply = `Opening ${VIEW_TITLES[target]}.`;
          setActiveView(target);
          setLastSpokenInput(text);
          setReplyError(null);
          setVoiceError(null);
          setSpokenReply(reply);
          recordInstantTiming();
          speakOrResumeWake(reply);
          return;
        }
      }

      // Instant Full Screen Vision Analyzer shortcut (zero API quota)
      if (
        /\b(?:analy[sz]e|see|check|inspect|watch|look at|what(?:'s| is)\s+(?:open|opened|running)|what\s+(?:am i|i am|have i)\s+open(?:ed)?)\b.*\b(?:screen|full\s*screen|display|monitor|windows|tabs|computer)\b/i.test(
          lower
        )
      ) {
        setCameraMode("screen");
        setActiveView("camera");
        const reply =
          "Opened Full Screen Vision Analyzer. Click Share Full Screen or paste a screenshot with Ctrl+V so I can see every opened app, tab, and running task.";
        setLastSpokenInput(text);
        setReplyError(null);
        setVoiceError(null);
        setSpokenReply(reply);
        recordInstantTiming();
        speakOrResumeWake(reply);
        return;
      }

      // Cached Weather fast-path (5-minute server cache + Last updated timestamp)
      const weatherMatch = text
        .trim()
        .match(
          /^(?:what(?:'s| is) (?:the )?)?(?:current |today(?:'s)? )?weather(?:\s+(?:in|at|for)\s+(.+?))?(?:\s+(?:today|right now|now))?[?.!]*$/i
        );
      if (weatherMatch) {
        turnAbortRef.current?.abort();
        const weatherAbort = new AbortController();
        turnAbortRef.current = weatherAbort;
        isBusyRef.current = true;
        userInterruptedRef.current = false;
        setActiveView("voice");
        setLastSpokenInput(text);
        setReplyError(null);
        setVoiceError(null);
        setSpokenReply("");
        setReplyTiming(null);
        setVoicePhase("thinking");
        let wasAborted = false;
        try {
          const locationQuery = (weatherMatch[1] || "India").trim();
          const wRes = await fetch("/api/jarvis/weather", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: weatherAbort.signal,
            body: JSON.stringify({
              location: locationQuery,
              language: prefsRef.current.language,
            }),
          });
          const wData = (await wRes.json()) as {
            location?: string;
            temperature?: string;
            condition?: string;
            humidity?: string;
            wind?: string;
            summary?: string;
            sources?: WebSource[];
            fetchedAt?: number;
          };
          if (wRes.ok && wData.summary) {
            const reply = wData.summary;
            setSpokenReply(reply);
            recordInstantTiming();
            setActiveCard({
              kind: "weather",
              location: wData.location || locationQuery,
              temperature: wData.temperature,
              condition: wData.condition,
              humidity: wData.humidity,
              wind: wData.wind,
              summary: reply,
              sources: Array.isArray(wData.sources) ? wData.sources : [],
              fetchedAt: wData.fetchedAt || Date.now(),
            });
            speakOrResumeWake(reply);
            return;
          }
        } catch (err) {
          if (err instanceof Error && err.name === "AbortError") {
            wasAborted = true;
            setVoicePhase("idle");
          }
        } finally {
          if (turnAbortRef.current === weatherAbort) turnAbortRef.current = null;
          isBusyRef.current = false;
          if (!wasAborted) {
            setVoicePhase((prev) => (prev === "thinking" ? "idle" : prev));
          }
        }
        if (wasAborted) return;
      }

      // Instant live gold/silver rate shortcut via cached free market proxy (zero Gemini quota)
      if (/^(?:what(?:'s| is) (?:the )?)?(?:today(?:'s)? )?(?:live )?(?:gold|silver)(?: and silver)? (?:price|rate)(?: today)?$/i.test(normalizedGreeting)) {
        turnAbortRef.current?.abort();
        const goldAbort = new AbortController();
        turnAbortRef.current = goldAbort;
        isBusyRef.current = true;
        userInterruptedRef.current = false;
        setActiveView("voice");
        setLastSpokenInput(text);
        setReplyError(null);
        setVoiceError(null);
        setSpokenReply("");
        setReplyTiming(null);
        setVoicePhase("thinking");
        let wasAborted = false;
        try {
          const liveRes = await fetch("/api/jarvis/finance/live", {
            signal: goldAbort.signal,
          });
          const liveData = (await liveRes.json()) as LiveGoldSnapshot & { error?: string };
          if (liveRes.ok && liveData.gold22kPerGramInr) {
            const reply = `Live international gold spot converted to rupees is about ₹${Math.round(liveData.gold22kPerGramInr).toLocaleString("en-IN")} per gram for 22K and ₹${Math.round(liveData.gold24kPerGramInr).toLocaleString("en-IN")} per gram for 24K.`;
            setSpokenReply(reply);
            recordInstantTiming();
            setActiveCard({
              kind: "finance",
              snapshot: liveData,
              summary: reply,
            });
            speakOrResumeWake(reply);
            return;
          }
        } catch (err) {
          if (err instanceof Error && err.name === "AbortError") {
            wasAborted = true;
            setVoicePhase("idle");
          }
        } finally {
          if (turnAbortRef.current === goldAbort) turnAbortRef.current = null;
          isBusyRef.current = false;
          if (!wasAborted) {
            setVoicePhase((prev) => (prev === "thinking" ? "idle" : prev));
          }
        }
        if (wasAborted) return;
      }

      // Instant local custom skill match (self-update skills)
      const matchedSkill = skillsRef.current.find(
        (s) => s.enabled && s.triggerPhrase && lower.includes(s.triggerPhrase.toLowerCase())
      );
      if (matchedSkill) {
        runCustomSkill(matchedSkill);
        recordInstantTiming();
        return;
      }

      // Instant local Finger Tracking / Air Mouse fast-path (0ms, zero Gemini quota)
      if (
        /\b(finger\s*(?:track|tracking|mouse|movement|movements|control)|hand\s*(?:track|tracking|mouse|control)|air\s*mouse|gesture\s*(?:mouse|control)|track\s+my\s+finger|move\s+(?:the\s+)?mouse)\b/i.test(
          lower
        )
      ) {
        const wantsStop = /\b(stop|turn off|disable|close)\b/i.test(lower);
        setLastSpokenInput(text);
        setReplyError(null);
        setVoiceError(null);
        if (wantsStop) {
          airMouse.stop();
          const reply = "Stopped Finger Air Mouse.";
          setSpokenReply(reply);
          recordInstantTiming();
          speakOrResumeWake(reply);
        } else {
          setCameraMode("airmouse");
          setActiveView("camera");
          void airMouse.start();
          const reply =
            "Opened Finger Air Mouse! Point your index finger at the webcam to move the cursor and pinch your thumb and index finger to select options.";
          setSpokenReply(reply);
          recordInstantTiming();
          speakOrResumeWake(reply);
        }
        return;
      }

      // Instant local Package Updates & Installed Packages query fast-path (0ms, zero API quota)
      const isAddPackageCommand = /^(?:please\s+)?(?:update|upgrade|install|add)\s+(?:your\s+)?package\s+(?:to|with|for)\b/i.test(lower);
      const asksPackageUpdates =
        !isAddPackageCommand &&
        (/\b(what|which|list|show|tell|check|about|say)\b.*\b(packages?|package updates?|updating packages?|updated packages?|packages?\s+updated|dependencies|libraries)\b/i.test(lower) ||
          /\b(updating packages?|updated packages?|packages?\s+updated|installed packages?|package updates?|what(?:'s| is| was| did you| have you) updated)\b/i.test(lower));
      if (asksPackageUpdates) {
        let pkgInfo = installedPackagesRef.current;
        if (!Object.keys(pkgInfo.dependencies).length) {
          try {
            const pkgRes = await fetch("/api/jarvis/packages");
            if (pkgRes.ok) {
              const fresh = await pkgRes.json();
              if (fresh && fresh.dependencies) {
                pkgInfo = fresh;
                setInstalledPackages(fresh);
              }
            }
          } catch {
            // Use local fallback list
          }
        }
        const depsList = Object.entries(pkgInfo.dependencies || {}).map(
          ([k, v]) => `${k} (${v})`
        );
        const updateHighlights = packageUpdatesRef.current
          .slice(0, 8)
          .map((u) => `${u.topic}: ${u.summary}`);
        const highlights = [
          ...(depsList.length > 0 ? [`Installed packages: ${depsList.join(", ")}`] : []),
          ...updateHighlights,
        ];
        const namesCount = depsList.length || 10;
        const reply = `I have ${namesCount} runtime packages active, including @mediapipe/tasks-vision for live Finger Air Mouse, @google/genai, React 19, Vite, and Express. My latest updates include the Tamil ta-IN voice pack, Local Device offline speech engine, and Windows jarvis_local_bridge speech commands.`;
        setActiveView("voice");
        setLastSpokenInput(text);
        setReplyError(null);
        setVoiceError(null);
        setSpokenReply(reply);
        recordInstantTiming();
        setActiveCard({
          kind: "info",
          title: "Jarvis Packages & Recent Updates",
          category: "Package Brain",
          highlights:
            highlights.length > 0
              ? highlights
              : [
                  "Installed packages: @mediapipe/tasks-vision, @google/genai, lucide-react, react, react-dom, express, vite, dotenv",
                  "Finger Air Mouse: 21-landmark webcam finger tracking & Windows jarvis_hand_mouse.py",
                  "Fast Voice Routing & Indian Girl Neural Voice (Gemini Kore)",
                  "Top-bar Gemini & Ollama engine/model switcher",
                ],
          summary: reply,
          sources: [],
        });
        speakOrResumeWake(reply);
        return;
      }

      // Instant local OpenUltron-inspired utilities (unit/land converter, SHA-256, Base64, JSON, word count, safety scan — 0 API quota)
      const ultronResult = await tryRunLocalUltronUtility(text);
      if (ultronResult) {
        setActiveView("voice");
        setLastSpokenInput(text);
        setReplyError(null);
        setVoiceError(null);
        setSpokenReply(ultronResult.spokenSummary);
        recordInstantTiming();
        setActiveCard({
          kind: "info",
          title: ultronResult.title,
          category: ultronResult.category,
          highlights: ultronResult.highlights,
          summary: ultronResult.spokenSummary,
          sources: [],
        });
        speakOrResumeWake(ultronResult.spokenSummary);
        return;
      }

      // Outbound Secret Redaction Shield (masks accidental API keys/tokens/cards before cloud AI calls)
      const privacyCheck = redactSensitiveText(text);
      const outboundText = privacyCheck.sanitized;

      turnAbortRef.current?.abort();
      const abortCtrl = new AbortController();
      turnAbortRef.current = abortCtrl;

      isBusyRef.current = true;
      userInterruptedRef.current = false;
      stopWakeRecognizer();
      setActiveView("voice");
      setLastSpokenInput(outboundText);
      setSpokenReply("");
      setReplyTiming(null);
      setReplyError(null);
      setVoiceError(null);
      setVoicePhase("thinking");

      let speakerHandle: StreamingSpeakerHandle | null = null;
      const cancelTurnSpeaker = () => {
        speakerHandle?.cancel();
        speakerHandle = null;
        if (activeSpeakerRef.current) {
          activeSpeakerRef.current.cancel();
          activeSpeakerRef.current = null;
        }
        isJarvisSpeakingRef.current = false;
      };

      const ensureStreamingSpeaker = (): StreamingSpeakerHandle | null => {
        if (!prefsRef.current.speakReplies || userInterruptedRef.current) return null;
        if (speakerHandle) return speakerHandle;
        beginSpeakingGuard();
        const speaker = createStreamingSpeaker({
          voiceURI: prefsRef.current.voiceURI,
          lang: prefsRef.current.language,
          engine: prefsRef.current.voiceEngine || "auto",
          rate: prefsRef.current.speechRate,
          pitch: prefsRef.current.speechPitch,
          onStart: () => {
            isJarvisSpeakingRef.current = true;
            setVoicePhase("speaking");
          },
          onAutoplayBlocked: () => {
            isJarvisSpeakingRef.current = false;
            wakeBlockedRef.current = "autoplay";
            setWakeBlockedReason("autoplay");
            stopWakeRecognizer();
            setVoicePhase("idle");
          },
          onEnd: () => {
            if (activeSpeakerRef.current === speaker) {
              activeSpeakerRef.current = null;
            }
            speakerHandle = null;
            endSpeakingGuard();
          },
        });
        speakerHandle = speaker;
        activeSpeakerRef.current = speaker;
        return speaker;
      };

      try {
        const systemInstruction = buildSystemInstruction();
        const historyPayload = [
          ...conversationHistoryRef.current
            .slice(-5)
            .map((m) => ({ role: m.role, content: m.content.slice(0, 500) })),
          { role: "user" as const, content: outboundText },
        ];
        let currentInput: Array<Record<string, unknown>> = [
          {
            type: "user_input",
            content: [{ type: "text", text: outboundText }],
          },
        ];

        const collectedSources = new Map<string, WebSource>();
        const toolSpokenFallbacks: string[] = [];
        let finalOutput = "";
        let firstWordMs: number | null = null;

        for (let round = 0; round < 4; round++) {
          const roundCtrl = new AbortController();
          let roundTimedOut = false;
          const onOuterAbort = () => roundCtrl.abort();
          abortCtrl.signal.addEventListener("abort", onOuterAbort, { once: true });
          // Server caps each turn across fallback models to 20s; client caps cleanly at 21.5s
          const roundTimeoutMs = 21500;
          const timeoutId = window.setTimeout(() => {
            roundTimedOut = true;
            roundCtrl.abort();
          }, roundTimeoutMs);

          let response: Response;
          let data: TurnApiResponse;
          try {
            response = await fetch("/api/jarvis/turn", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              signal: roundCtrl.signal,
              body: JSON.stringify({
                input: currentInput,
                history: round === 0 ? historyPayload : undefined,
                systemInstruction,
                geminiModel: prefsRef.current.geminiModel,
                thinkingLevel: prefsRef.current.thinkingLevel,
                aiProvider: prefsRef.current.aiProvider,
                ollamaUrl: prefsRef.current.ollamaUrl,
                ollamaModel: prefsRef.current.ollamaModel,
              }),
            });

            const contentType = response.headers.get("content-type") || "";
            if (contentType.includes("application/x-ndjson") && response.body) {
              const reader = response.body.getReader();
              const decoder = new TextDecoder();
              let ndjsonBuffer = "";
              let roundText = "";
              let donePayload: TurnApiResponse | null = null;
              let streamErr: string | null = null;
              let rafFlushId: number | null = null;

              const flushStreamReply = () => {
                if (rafFlushId !== null) {
                  window.cancelAnimationFrame(rafFlushId);
                  rafFlushId = null;
                }
                setSpokenReply(roundText);
                if (firstWordMs !== null) {
                  setReplyTiming({ firstWordMs });
                }
              };

              const handleLine = (line: string) => {
                const trimmed = line.trim();
                if (!trimmed) return;
                try {
                  const evt = JSON.parse(trimmed) as Record<string, unknown>;
                  if (evt.type === "delta" && typeof evt.text === "string" && evt.text) {
                    roundText += evt.text;
                    const isFirst = firstWordMs === null && Boolean(roundText.trim());
                    if (isFirst) {
                      firstWordMs = Math.max(1, Math.round(performance.now() - turnStartMs));
                      flushStreamReply();
                    } else if (rafFlushId === null) {
                      rafFlushId = window.requestAnimationFrame(flushStreamReply);
                    }
                    const spk = ensureStreamingSpeaker();
                    spk?.pushDelta(evt.text);
                  } else if (evt.type === "error") {
                    streamErr =
                      typeof evt.error === "string" && evt.error.trim()
                        ? evt.error.trim()
                        : "Unable to get a response.";
                  } else if (evt.type === "done") {
                    donePayload = {
                      id: typeof evt.id === "string" ? evt.id : null,
                      outputText: typeof evt.outputText === "string" ? evt.outputText : roundText,
                      steps: Array.isArray(evt.steps) ? (evt.steps as Array<Record<string, unknown>>) : [],
                      functionCalls: Array.isArray(evt.functionCalls)
                        ? (evt.functionCalls as TurnApiResponse["functionCalls"])
                        : [],
                      sources: Array.isArray(evt.sources) ? (evt.sources as WebSource[]) : [],
                    };
                  }
                } catch {
                  // Ignore malformed stream frame
                }
              };

              while (true) {
                const { done, value } = await reader.read();
                if (value) {
                  ndjsonBuffer += decoder.decode(value, { stream: true });
                  const lines = ndjsonBuffer.split("\n");
                  ndjsonBuffer = lines.pop() ?? "";
                  for (const ln of lines) {
                    handleLine(ln);
                  }
                }
                if (done) break;
              }
              ndjsonBuffer += decoder.decode();
              if (ndjsonBuffer.trim()) {
                handleLine(ndjsonBuffer);
              }
              flushStreamReply();

              if (streamErr) {
                cancelTurnSpeaker();
                throw new Error(streamErr);
              }

              data = donePayload || {
                id: null,
                outputText: roundText,
                steps: [],
                functionCalls: [],
                sources: [],
              };
            } else {
              data = (await response.json()) as TurnApiResponse;
            }
          } catch (roundErr) {
            window.clearTimeout(timeoutId);
            abortCtrl.signal.removeEventListener("abort", onOuterAbort);
            if (abortCtrl.signal.aborted) {
              throw roundErr;
            }
            cancelTurnSpeaker();
            if (toolSpokenFallbacks.length > 0) {
              finalOutput = toolSpokenFallbacks.join(" ");
              break;
            }
            if (roundTimedOut) {
              throw new Error("Jarvis did not respond within 20 seconds. Please try again.");
            }
            throw roundErr;
          }

          window.clearTimeout(timeoutId);
          abortCtrl.signal.removeEventListener("abort", onOuterAbort);

          if (!response.ok) {
            cancelTurnSpeaker();
            if (toolSpokenFallbacks.length > 0) {
              finalOutput = toolSpokenFallbacks.join(" ");
              break;
            }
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
            // Cancel any partial pre-tool utterance so final response speaks cleanly
            cancelTurnSpeaker();
            const sourceList = Array.from(collectedSources.values());
            const resultSteps: Array<Record<string, unknown>> = [];
            for (const fc of data.functionCalls) {
              const result = executeAgentTool(fc.name, fc.arguments, sourceList);
              toolSpokenFallbacks.push(summarizeToolForVoice(fc.name, fc.arguments, result));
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

          finalOutput = (data.outputText || "").trim() || toolSpokenFallbacks.join(" ") || "Done.";
          break;
        }

        if (!finalOutput && toolSpokenFallbacks.length > 0) {
          finalOutput = toolSpokenFallbacks.join(" ");
        }

        const totalMs = Math.max(1, Math.round(performance.now() - turnStartMs));
        setReplyTiming({
          firstWordMs: firstWordMs ?? totalMs,
          totalMs,
        });

        conversationHistoryRef.current = [
          ...conversationHistoryRef.current,
          { role: "user" as const, content: outboundText },
          { role: "assistant" as const, content: finalOutput },
        ].slice(-8);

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

        if (prefsRef.current.speakReplies && finalOutput && !userInterruptedRef.current) {
          recordSpokenPhrase(finalOutput);
          if (speakerHandle) {
            speakerHandle.finish();
          } else {
            beginSpeakingGuard(finalOutput);
            speakText(finalOutput, {
              voiceURI: prefsRef.current.voiceURI,
              lang: prefsRef.current.language,
              engine: prefsRef.current.voiceEngine || "auto",
              rate: prefsRef.current.speechRate,
              pitch: prefsRef.current.speechPitch,
              onStart: () => {
                isJarvisSpeakingRef.current = true;
                setVoicePhase("speaking");
              },
              onAutoplayBlocked: () => {
                isJarvisSpeakingRef.current = false;
                wakeBlockedRef.current = "autoplay";
                setWakeBlockedReason("autoplay");
                stopWakeRecognizer();
                setVoicePhase("idle");
              },
              onEnd: () => {
                endSpeakingGuard();
              },
            });
          }
        } else {
          cancelTurnSpeaker();
          setVoicePhase("idle");
          if (!userInterruptedRef.current) {
            scheduleWakeResume(450);
          }
        }
      } catch (err) {
        cancelTurnSpeaker();
        if (err instanceof Error && err.name === "AbortError") {
          setVoicePhase("idle");
        } else {
          const message =
            err instanceof Error ? err.message : "Unable to reach Jarvis right now.";
          setReplyError(message);
          setVoicePhase("idle");
        }
        if (!userInterruptedRef.current) {
          scheduleWakeResume(500);
        }
      } finally {
        if (turnAbortRef.current === abortCtrl) turnAbortRef.current = null;
        isBusyRef.current = false;
      }
    },
    [
      addTask,
      airMouse,
      beginSpeakingGuard,
      buildGreetingText,
      buildPendingBriefingText,
      buildSystemInstruction,
      deleteTaskById,
      deleteTimerById,
      endSpeakingGuard,
      executeAgentTool,
      handleTurnOffWakeMic,
      handleUpdatePreferences,
      recordSpokenPhrase,
      runCustomSkill,
      scheduleWakeResume,
      speakWithPrefs,
      startListening,
      startTimer,
      stopWakeRecognizer,
      summarizeToolForVoice,
      toggleTaskById,
      toggleTimerById,
    ]
  );

  useEffect(() => {
    runVoiceAgentRef.current = runVoiceAgent;
  }, [runVoiceAgent]);

  const handleStartJarvis = useCallback(() => {
    unlockVoicePlayback();
    wakeBlockedRef.current = null;
    setWakeBlockedReason(null);
    userInterruptedRef.current = false;
    handleUpdatePreferences({ wakeMicOff: false, handsFree: true });
    if (
      prefsRef.current.greetOnOpen &&
      prefsRef.current.speakReplies &&
      greetingStatusRef.current === "pending"
    ) {
      const greeting = buildGreetingText();
      greetingStatusRef.current = "played";
      speakWithPrefs(greeting);
      return;
    }
    scheduleWakeResume(120);
  }, [buildGreetingText, handleUpdatePreferences, scheduleWakeResume, speakWithPrefs]);

  const handleOrbPress = useCallback(() => {
    greetingStatusRef.current = "cancelled";
    unlockVoicePlayback();
    if (wakeBlockedRef.current !== null) {
      handleStartJarvis();
      return;
    }
    if (isListening) {
      // Stop gracefully so any captured speech/audio submits right away
      recognizerRef.current?.stop();
      return;
    }
    if (voicePhase === "thinking") {
      // Cancel pending request & partial speech so orb is never stuck
      userInterruptedRef.current = true;
      turnAbortRef.current?.abort();
      turnAbortRef.current = null;
      activeSpeakerRef.current?.cancel();
      activeSpeakerRef.current = null;
      isJarvisSpeakingRef.current = false;
      stopSpeaking();
      isBusyRef.current = false;
      setVoicePhase("idle");
      scheduleWakeResume(500);
      return;
    }
    if (voicePhase === "speaking") {
      // Interrupt speaking AND immediately start listening when tapping the center Speak orb
      activeSpeakerRef.current?.cancel();
      activeSpeakerRef.current = null;
      isJarvisSpeakingRef.current = false;
      stopSpeaking();
      setVoicePhase("idle");
      startListening(runVoiceAgent);
      return;
    }
    startListening(runVoiceAgent);
  }, [handleStartJarvis, isListening, voicePhase, scheduleWakeResume, startListening, runVoiceAgent]);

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
    turnAbortRef.current?.abort();
    turnAbortRef.current = null;
    isBusyRef.current = false;
    activeSpeakerRef.current?.cancel();
    activeSpeakerRef.current = null;
    isJarvisSpeakingRef.current = false;
    echoSuppressUntilRef.current = Date.now() + 650;
    stopSpeaking();
    setVoicePhase("idle");
    scheduleWakeResume(650);
  }, [scheduleWakeResume]);

  const handleReplayReply = useCallback(() => {
    if (!spokenReply) return;
    unlockVoicePlayback();
    userInterruptedRef.current = false;
    speakWithPrefs(spokenReply);
  }, [spokenReply, speakWithPrefs]);

  const handleShowAbilities = useCallback(() => {
    unlockVoicePlayback();
    const name = prefsRef.current.userName.trim() || "Sudharsan";
    const summary = `Hi ${name}, here is what I can do for you: speak and translate in 5 languages, read today's India and Tamil Nadu news, summarize videos in all 5 languages, run deep research reports with official TNREGINET mode and PDF document Q&A, show live gold, silver, and India city gold rates, give cooking recipes, prepare Rapido rides, movie tickets, travel, and food bookings, teach Python, Power BI, and SQL in Professor mode, update my package brain with VS Code patches, protect accidental secrets and scan pasted code or links offline, run zero-quota unit and Tamil Nadu land area conversions, generate cursor auto-apply job scripts and Windows companion scripts, research Tamil Nadu land legal guides, scan objects with your camera, share health tips, check weather, search Amazon, read local emails, call your iPhone with pending tasks, be your close buddy, and connect to local Ollama in VS Code.`;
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
      unlockVoicePlayback();
      const prompt = `Read and briefly summarize this email aloud for me.\nFrom: ${draft.sender || "Unknown sender"}\nSubject: ${draft.subject || "No subject"}\nBody:\n${draft.body.slice(0, 3000)}`;
      runVoiceAgent(prompt);
    },
    [runVoiceAgent]
  );

  const handleTriggerBriefingCall = useCallback(() => {
    unlockVoicePlayback();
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
        <header className="min-h-14 px-3 md:px-6 py-1.5 flex items-center justify-between gap-2 sm:gap-4 border-b border-sky-200/80 dark:border-sky-400/15 bg-white/70 dark:bg-[#051226]/65 backdrop-blur-md shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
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

          <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
            {/* Top Option 1: AI Engine Dropdown (Gemini / Ollama) */}
            <select
              aria-label="AI Engine"
              value={preferences.aiProvider === "ollama" ? "ollama" : "gemini"}
              onChange={(e) => {
                const next = e.target.value === "ollama" ? "ollama" : ("gemini" as AIProvider);
                handleUpdatePreferences({ aiProvider: next });
              }}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/30 bg-white/90 dark:bg-[#071936]/95 text-slate-800 dark:text-sky-100 focus:outline-none focus:ring-2 focus:ring-sky-500 cursor-pointer shrink-0"
            >
              <option value="gemini" className="bg-white dark:bg-[#071936] text-slate-900 dark:text-sky-100">
                Gemini (Cloud)
              </option>
              <option value="ollama" className="bg-white dark:bg-[#071936] text-slate-900 dark:text-sky-100">
                Ollama (Local)
              </option>
            </select>

            {/* Top Option 2: Active Model Dropdown + Reasoning Depth */}
            {preferences.aiProvider !== "ollama" ? (
              <>
                <select
                  aria-label="Gemini Model"
                  value={preferences.geminiModel || "gemini-3.5-flash-lite"}
                  onChange={(e) =>
                    handleUpdatePreferences({
                      geminiModel: e.target.value as GeminiTextModel,
                    })
                  }
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/30 bg-white/90 dark:bg-[#071936]/95 text-slate-800 dark:text-sky-100 focus:outline-none focus:ring-2 focus:ring-sky-500 cursor-pointer shrink-0"
                >
                  <option
                    value="gemini-3.5-flash-lite"
                    className="bg-white dark:bg-[#071936] text-slate-900 dark:text-sky-100"
                  >
                    3.5 Flash-Lite
                  </option>
                  <option
                    value="gemini-helium"
                    className="bg-white dark:bg-[#071936] text-slate-900 dark:text-sky-100"
                  >
                    Gemini Helium
                  </option>
                  <option
                    value="gemini-4-hydrogen"
                    className="bg-white dark:bg-[#071936] text-slate-900 dark:text-sky-100"
                  >
                    4 Hydrogen
                  </option>
                </select>

                <select
                  aria-label="Gemini Reasoning Depth"
                  value={preferences.thinkingLevel}
                  onChange={(e) =>
                    handleUpdatePreferences({ thinkingLevel: e.target.value as ThinkingLevel })
                  }
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/30 bg-white/90 dark:bg-[#071936]/95 text-slate-800 dark:text-sky-100 focus:outline-none focus:ring-2 focus:ring-sky-500 cursor-pointer shrink-0"
                >
                  <option value="low" className="bg-white dark:bg-[#071936] text-slate-900 dark:text-sky-100">
                    Quick
                  </option>
                  <option value="medium" className="bg-white dark:bg-[#071936] text-slate-900 dark:text-sky-100">
                    Balanced
                  </option>
                  <option value="high" className="bg-white dark:bg-[#071936] text-slate-900 dark:text-sky-100">
                    Deep
                  </option>
                </select>
              </>
            ) : (
              <select
                aria-label="Ollama Model"
                value={preferences.ollamaModel}
                onChange={(e) => handleUpdatePreferences({ ollamaModel: e.target.value })}
                title={
                  ollamaReachable === false
                    ? "Local Ollama not detected at localhost:11434 (run Jarvis locally in VS Code to connect)"
                    : "Select local Ollama model"
                }
                className="px-2.5 py-1.5 rounded-lg text-xs font-mono font-medium border border-sky-200/85 dark:border-sky-400/30 bg-white/90 dark:bg-[#071936]/95 text-slate-800 dark:text-sky-100 focus:outline-none focus:ring-2 focus:ring-sky-500 cursor-pointer max-w-[160px] shrink-0"
              >
                {Array.from(new Set([preferences.ollamaModel, ...ollamaModels].filter(Boolean))).map(
                  (modelName) => (
                    <option
                      key={modelName}
                      value={modelName}
                      className="bg-white dark:bg-[#071936] text-slate-900 dark:text-sky-100"
                    >
                      {modelName}
                    </option>
                  )
                )}
              </select>
            )}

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
              <span className="hidden sm:inline">{preferences.speakReplies ? "Voice on" : "Muted"}</span>
            </button>
          </div>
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
              micStatus={
                (!wakeRecognitionSupported
                  ? "unsupported"
                  : preferences.wakeMicOff
                  ? "off"
                  : wakeBlockedReason !== null
                  ? "blocked"
                  : voicePhase === "speaking"
                  ? "speaking"
                  : voicePhase === "thinking"
                  ? "thinking"
                  : isListening
                  ? "listening"
                  : "standby") satisfies MicStatus
              }
              wakeBlockedReason={wakeBlockedReason}
              speechSupported={speechSupported}
              wakeSupported={wakeRecognitionSupported}
              isListening={isListening}
              audioLevel={audioLevel}
              micMode={micMode}
              handsFree={!preferences.wakeMicOff}
              airMouseActive={airMouse.state.active}
              lastSpokenInput={lastSpokenInput}
              interimTranscript={interimTranscript}
              spokenReply={spokenReply}
              replyTiming={replyTiming}
              replyError={replyError}
              voiceError={voiceError}
              activeCard={activeCard}
              mailDraft={mailDraft}
              onChangeLanguage={(lang: SupportedLang) => {
                greetingStatusRef.current = "cancelled";
                stopWakeRecognizer();
                stopSpeaking();
                recognizerRef.current?.abort();
                isListeningRef.current = false;
                isJarvisSpeakingRef.current = false;
                setIsListening(false);
                setAudioLevel(0);
                setVoicePhase("idle");
                handleUpdatePreferences({ language: lang });
              }}
              onToggleMicMode={() =>
                setMicMode((m) => (m === "auto" ? "hd" : "auto"))
              }
              onToggleAirMouse={() => {
                if (airMouse.state.active) {
                  airMouse.stop();
                } else {
                  setCameraMode("airmouse");
                  setActiveView("camera");
                  void airMouse.start();
                }
              }}
              onReplayGreeting={() => {
                unlockVoicePlayback();
                const greeting = buildGreetingText();
                setSpokenReply(greeting);
                speakWithPrefs(greeting);
              }}
              onShowAbilities={handleShowAbilities}
              onTriggerBriefingCall={handleTriggerBriefingCall}
              onOrbPress={handleOrbPress}
              onStartJarvis={handleStartJarvis}
              onRunTextCommand={runVoiceAgent}
              onToggleHandsFree={() => {
                if (preferences.wakeMicOff) {
                  unlockVoicePlayback();
                  wakeBlockedRef.current = null;
                  setWakeBlockedReason(null);
                  handleUpdatePreferences({ wakeMicOff: false, handsFree: true });
                  scheduleWakeResume(120);
                } else {
                  handleTurnOffWakeMic(true);
                }
              }}
              onReplayReply={handleReplayReply}
              onStopSpeaking={handleStopSpeaking}
              onSpeakText={(text: string) => speakWithPrefs(text)}
              onUpdateMailDraft={setMailDraft}
              onReadMailDraft={handleReadMailDraft}
              onNavigate={setActiveView}
              onDismissCard={() => setActiveCard(null)}
            />
          )}

          {activeView !== "voice" && (
            <Suspense
              fallback={
                <div className="h-full flex items-center justify-center text-sm text-slate-500 dark:text-sky-200/70">
                  Loading...
                </div>
              }
            >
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
              geminiModel={preferences.geminiModel}
              mode={cameraMode}
              onChangeMode={setCameraMode}
              airMouse={airMouse}
              onNavigate={setActiveView}
              onSpeakSummary={(text: string) => {
                if (!prefsRef.current.speakReplies) return;
                speakWithPrefs(text);
              }}
              onScanComplete={(result: VisionScanResult) => {
                setActiveCard({ kind: "vision", result });
                setSpokenReply(result.summary);
                setLastSpokenInput("Identify camera object");
              }}
              onScreenAnalysisComplete={(result: ScreenAnalysisResult) => {
                setActiveCard({ kind: "screen", result });
                setSpokenReply(result.summary);
                setLastSpokenInput("Analyze full screen");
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
              installedPackages={installedPackages}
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
            </Suspense>
          )}
        </div>
      </main>

      <AirMouseOverlay
        state={airMouse.state}
        showMiniPip={!(activeView === "camera" && cameraMode === "airmouse")}
        activeView={activeView}
        onNavigate={setActiveView}
        onOpenScreenVision={() => {
          setCameraMode("screen");
          setActiveView("camera");
        }}
        attachPipCanvas={airMouse.attachPipCanvas}
        onStop={airMouse.stop}
      />
    </div>
  );
}
