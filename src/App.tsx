import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Menu, Volume2, VolumeX, X } from "lucide-react";
import { Sidebar } from "./components/Sidebar";
import { VoiceConsoleView } from "./components/VoiceConsoleView";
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
  buildAmazonSearchUrl,
  buildJobPortalLinks,
  clearAllJarvisStorage,
  createId,
  DEFAULT_PREFERENCES,
  DEFAULT_QUICK_COMMANDS,
  downloadTextFile,
  formatTimeRemaining,
  INITIAL_CONTACTS,
  INITIAL_CUSTOM_SKILLS,
  INITIAL_JOB_APPLICATIONS,
  INITIAL_NOTES,
  INITIAL_TASKS,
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
import type {
  AgentCardPayload,
  ContactItem,
  CustomSkill,
  JarvisPreferences,
  JarvisSnapshot,
  JobApplication,
  JobStatus,
  LocalEmailDraft,
  NoteItem,
  Priority,
  TaskItem,
  TimerItem,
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

const VIEW_TITLES: Record<ViewId, string> = {
  voice: "Voice",
  camera: "Camera Scanner",
  health: "Health & Videos",
  jobs: "Jobs & Apply",
  code: "Code Studio",
  contacts: "Contacts",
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
  const timersRef = useRef(timers);
  const prefsRef = useRef(preferences);
  const mailDraftRef = useRef(mailDraft);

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
            rate: prefsRef.current.speechRate,
            pitch: prefsRef.current.speechPitch,
          });
        }
      }
    }, 500);

    return () => clearInterval(interval);
  }, []);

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
    const hasDraftMail = Boolean(mailDraftRef.current.body.trim());

    return [
      `You are ${p.assistantName || "Jarvis"}, a warm, poised, intelligent female personal voice AI assistant.`,
      p.userName.trim() ? `Address the user as ${p.userName.trim()} naturally.` : "",
      "This is a VOICE-ONLY interface (there is no chat box). Keep spoken replies crisp, natural, and concise (2 to 4 clear sentences max) without markdown formatting, tables, or raw URLs.",
      "Always use Google Search grounding for real-time factual questions like current weather/climate, badminton rules, or low-cost Amazon product searches.",
      `When the user asks for weather or climate: search live weather for their city (or infer from timezone ${tz} if unspecified) and ALWAYS call get_weather to show the live weather card.`,
      `When the user asks to search affordable, cheap, or low-cost items (like shirts) on Amazon: ALWAYS call search_amazon using default marketplace '${p.defaultMarketplace}' so the price-sorted Amazon search card opens.`,
      "When the user asks to identify what is in front of their camera: ALWAYS call identify_camera_object to open the live camera scanner.",
      "When the user asks for health tips, doctor advice, wellness guidance, or health YouTube videos: ALWAYS call get_health_tips with concise practical tips, a spoken summary, when to see a doctor, and 3 trustworthy YouTube video suggestions.",
      "When the user asks to search jobs, hiring openings, or apply links: ALWAYS call search_jobs with role, location, experience if mentioned, and a concise spoken summary.",
      "When the user asks to update your code or add a new custom skill: call open_view with view 'code'.",
      "When the user asks about rules, guides, or structured facts (such as badminton rules): ALWAYS call show_info_card with 4 to 6 crisp accurate highlights alongside your concise spoken summary.",
      "When the user asks to make a phone call: ALWAYS call make_phone_call with the contact name or spoken digits so the real phone dialer card appears.",
      `When the user asks to read emails/mail: Gmail is NOT connected. Local Mail Reader currently has an email loaded: ${hasDraftMail ? "YES" : "NO"}. ALWAYS call read_mail.`,
      p.customInstructions.trim()
        ? `User custom instructions: ${p.customInstructions.trim()}`
        : "",
      `Current local time: ${now.toLocaleString()} (${tz}).`,
      openTasks ? `Open local tasks:\n${openTasks}` : "Open local tasks: none.",
      savedContacts ? `Saved contacts:\n${savedContacts}` : "Saved contacts: none yet.",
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
            const recipient = String(args.recipient || "Phone call").trim();
            const explicitPhone =
              typeof args.phoneNumber === "string" ? args.phoneNumber.trim() : "";
            const q = recipient.toLowerCase();
            const contact = contactsRef.current.find(
              (c) =>
                c.name.toLowerCase() === q ||
                c.name.toLowerCase().includes(q) ||
                q.includes(c.name.toLowerCase())
            );
            const resolvedPhone = explicitPhone || contact?.phone || "";
            const telDigits = sanitizePhoneForTel(resolvedPhone);
            setActiveCard({
              kind: "call",
              recipient: contact?.name || recipient,
              phone: resolvedPhone,
              relationship: contact?.relationship,
              matchedFromContacts: Boolean(contact),
              telUrl: telDigits ? `tel:${telDigits}` : "",
            });
            if (!resolvedPhone) {
              return {
                ok: false,
                error: `No saved phone number found for '${recipient}'. Ask the user to add it in Contacts or say the digits.`,
              };
            }
            return {
              ok: true,
              recipient: contact?.name || recipient,
              phone: resolvedPhone,
              dialReady: true,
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
          case "open_view": {
            const view = String(args.view || "").toLowerCase() as ViewId;
            if (!["voice", "camera", "health", "jobs", "code", "contacts", "tasks", "notes", "timers", "settings"].includes(view)) {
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
    [addTask, saveNote, startTimer, handleUpdatePreferences]
  );

  // Trigger voice listening session
  const startListening = useCallback(
    (onFinalCommand: (text: string) => void) => {
      setVoiceError(null);
      stopSpeaking();
      userInterruptedRef.current = false;

      let latestTranscript = "";
      const rec = createVoiceRecognizer({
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
      if (["voice", "camera", "health", "jobs", "code", "contacts", "tasks", "notes", "timers", "settings"].includes(target)) {
        setActiveView(target);
      }
      const reply = `Opening ${skill.name}.`;
      setSpokenReply(reply);
      if (prefsRef.current.speakReplies) {
        speakText(reply, {
          voiceURI: prefsRef.current.voiceURI,
          rate: prefsRef.current.speechRate,
          pitch: prefsRef.current.speechPitch,
          onStart: () => setVoicePhase("speaking"),
          onEnd: () => setVoicePhase("idle"),
        });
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
        speakText(`Here is your link for ${skill.name}.`, {
          voiceURI: prefsRef.current.voiceURI,
          rate: prefsRef.current.speechRate,
          pitch: prefsRef.current.speechPitch,
          onStart: () => setVoicePhase("speaking"),
          onEnd: () => setVoicePhase("idle"),
        });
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
      speakText(skill.actionValue, {
        voiceURI: prefsRef.current.voiceURI,
        rate: prefsRef.current.speechRate,
        pitch: prefsRef.current.speechPitch,
        onStart: () => setVoicePhase("speaking"),
        onEnd: () => setVoicePhase("idle"),
      });
    }
  }, []);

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
    [buildSystemInstruction, executeAgentTool, startListening]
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
    speakText(spokenReply, {
      voiceURI: prefsRef.current.voiceURI,
      rate: prefsRef.current.speechRate,
      pitch: prefsRef.current.speechPitch,
      onStart: () => setVoicePhase("speaking"),
      onEnd: () => setVoicePhase("idle"),
    });
  }, [spokenReply]);

  const handleReadMailDraft = useCallback(
    (draft: LocalEmailDraft) => {
      const prompt = `Read and briefly summarize this email aloud for me.\nFrom: ${draft.sender || "Unknown sender"}\nSubject: ${draft.subject || "No subject"}\nBody:\n${draft.body.slice(0, 3000)}`;
      runVoiceAgent(prompt);
    },
    [runVoiceAgent]
  );

  const handleExportSnapshot = useCallback(() => {
    const snapshot: JarvisSnapshot = {
      version: 2,
      exportedAt: new Date().toISOString(),
      tasks: tasksRef.current,
      notes: notesRef.current,
      contacts: contactsRef.current,
      preferences: prefsRef.current,
      quickCommands: DEFAULT_QUICK_COMMANDS,
    };
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `jarvis-voice-backup-${dateStamp}.json`,
      JSON.stringify(snapshot, null, 2),
      "application/json"
    );
  }, []);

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
    <div className="h-full w-full flex bg-[#F6F7F9] dark:bg-[#0B0D11] text-slate-900 dark:text-[#E7E9EE] overflow-hidden">
      <Sidebar
        assistantName={preferences.assistantName}
        activeView={activeView}
        onSelectView={setActiveView}
        openTasksCount={openTasksCount}
        notesCount={notes.length}
        contactsCount={contacts.length}
        runningTimersCount={runningTimersCount}
        applicationsCount={jobApplications.length}
        skillsCount={customSkills.filter((s) => s.enabled).length}
        theme={preferences.theme}
        onToggleTheme={() =>
          handleUpdatePreferences({
            theme: preferences.theme === "dark" ? "light" : "dark",
          })
        }
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <main className="flex-1 min-w-0 flex flex-col h-full relative">
        <header className="h-14 px-4 md:px-6 flex items-center justify-between gap-4 border-b border-slate-200 dark:border-white/[0.07] bg-[#F6F7F9]/90 dark:bg-[#0B0D11]/90 backdrop-blur-sm shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-1.5 -ml-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-white/[0.08]"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-display text-[15px] font-semibold text-slate-900 dark:text-white truncate">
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
                ? "bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300"
                : "text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-white/[0.06]"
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
              quickCommands={DEFAULT_QUICK_COMMANDS}
              onOrbPress={handleOrbPress}
              onToggleHandsFree={() =>
                handleUpdatePreferences({ handsFree: !preferences.handsFree })
              }
              onRunCommand={runVoiceAgent}
              onReplayReply={handleReplayReply}
              onStopSpeaking={handleStopSpeaking}
              onSpeakText={(text: string) =>
                speakText(text, {
                  voiceURI: prefsRef.current.voiceURI,
                  rate: prefsRef.current.speechRate,
                  pitch: prefsRef.current.speechPitch,
                  onStart: () => setVoicePhase("speaking"),
                  onEnd: () => setVoicePhase("idle"),
                })
              }
              onUpdateMailDraft={setMailDraft}
              onReadMailDraft={handleReadMailDraft}
              onNavigate={setActiveView}
              onDismissCard={() => setActiveCard(null)}
            />
          )}

          {activeView === "camera" && (
            <CameraView
              onSpeakSummary={(text: string) => {
                if (!prefsRef.current.speakReplies) return;
                speakText(text, {
                  voiceURI: prefsRef.current.voiceURI,
                  rate: prefsRef.current.speechRate,
                  pitch: prefsRef.current.speechPitch,
                  onStart: () => setVoicePhase("speaking"),
                  onEnd: () => setVoicePhase("idle"),
                });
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
              onSpeakSummary={(text: string) =>
                speakText(text, {
                  voiceURI: prefsRef.current.voiceURI,
                  rate: prefsRef.current.speechRate,
                  pitch: prefsRef.current.speechPitch,
                  onStart: () => setVoicePhase("speaking"),
                  onEnd: () => setVoicePhase("idle"),
                })
              }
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
              onSpeakSummary={(text: string) =>
                speakText(text, {
                  voiceURI: prefsRef.current.voiceURI,
                  rate: prefsRef.current.speechRate,
                  pitch: prefsRef.current.speechPitch,
                  onStart: () => setVoicePhase("speaking"),
                  onEnd: () => setVoicePhase("idle"),
                })
              }
            />
          )}

          {activeView === "contacts" && (
            <ContactsView
              contacts={contacts}
              onAddContact={addContact}
              onDeleteContact={deleteContactById}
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
