export type ViewId =
  | "voice"
  | "professor"
  | "research"
  | "news"
  | "cooking"
  | "finance"
  | "bookings"
  | "trip"
  | "video"
  | "buddy"
  | "translator"
  | "camera"
  | "land"
  | "health"
  | "jobs"
  | "windows"
  | "code"
  | "contacts"
  | "tasks"
  | "notes"
  | "timers"
  | "settings";

export type AIProvider = "gemini" | "ollama";
export type ProfessorTrack = "Python" | "Power BI" | "SQL" | "Custom";
export type ProfessorLevel = "Beginner" | "Intermediate" | "Advanced";

export type SupportedLang = "en" | "ta" | "ml" | "kn" | "hi";

export interface LangOption {
  code: SupportedLang;
  label: string;
  nativeLabel: string;
  bcp47: string;
}

export const SUPPORTED_LANGUAGES: LangOption[] = [
  { code: "en", label: "English", nativeLabel: "English", bcp47: "en-IN" },
  { code: "ta", label: "Tamil", nativeLabel: "தமிழ்", bcp47: "ta-IN" },
  { code: "ml", label: "Malayalam", nativeLabel: "മലയാളം", bcp47: "ml-IN" },
  { code: "kn", label: "Kannada", nativeLabel: "ಕನ್ನಡ", bcp47: "kn-IN" },
  { code: "hi", label: "Hindi", nativeLabel: "हिन्दी", bcp47: "hi-IN" },
];

export type Priority = "low" | "medium" | "high";
export type ThinkingLevel = "low" | "medium" | "high";
export type GeminiTextModel = "gemini-3.5-flash-lite" | "gemini-helium" | "gemini-4-hydrogen";
export type ThemeMode = "dark" | "light";
export type VoiceEngineMode = "auto" | "local" | "neural";

export interface TaskItem {
  id: string;
  title: string;
  priority: Priority;
  dueLabel?: string;
  completed: boolean;
  createdAt: number;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  category: string;
  updatedAt: number;
}

export interface ContactItem {
  id: string;
  name: string;
  phone: string;
  relationship?: string;
  createdAt: number;
}

export interface TimerItem {
  id: string;
  label: string;
  durationSec: number;
  remainingSec: number;
  running: boolean;
  endAt: number | null;
  completed: boolean;
  createdAt: number;
}

export interface CustomSkill {
  id: string;
  name: string;
  triggerPhrase: string;
  actionType: "speak" | "open_url" | "open_view";
  actionValue: string;
  codeSnippet: string;
  description: string;
  enabled: boolean;
  version: number;
  updatedAt: number;
}

export type JobStatus = "Saved" | "Applied" | "Interview" | "Offer" | "Rejected";

export interface JobApplication {
  id: string;
  title: string;
  company: string;
  location: string;
  url: string;
  source: string;
  status: JobStatus;
  notes?: string;
  updatedAt: number;
}

export interface WebSource {
  url: string;
  title?: string;
}

export interface YouTubeSuggestion {
  title: string;
  query: string;
  url: string;
  reason?: string;
}

export interface LandKnowledgeEntry {
  id: string;
  topic: string;
  summary: string;
  steps: string[];
  documentsRequired: string[];
  officialPortalUrl: string;
  officialPortalLabel: string;
  videos: YouTubeSuggestion[];
  sources: WebSource[];
  studiedAt: number;
}

export interface WindowsActionPlan {
  appName: string;
  goal: string;
  steps: string[];
  launchUrl?: string;
  launchLabel?: string;
  scriptLanguage: "powershell" | "python";
  scriptCode: string;
  summary: string;
}

export interface TranslationRecord {
  id: string;
  fromLang: SupportedLang;
  toLang: SupportedLang;
  sourceText: string;
  translatedText: string;
  pronunciation?: string;
  createdAt: number;
}

export interface CodeLineExplanation {
  line: string;
  explanation: string;
}

export interface CodeBuildResult {
  title: string;
  language: string;
  summary: string;
  code: string;
  lineByLine: CodeLineExplanation[];
  references: WebSource[];
}

export interface ProfessorLesson {
  id: string;
  track: string;
  level: ProfessorLevel;
  title: string;
  summary: string;
  explanation: string;
  codeExample: string;
  codeLanguage: string;
  steps: string[];
  practiceTask: string;
  quizQuestion: string;
  quizOptions: string[];
  quizAnswerIndex: number;
  quizExplanation: string;
  videos: YouTubeSuggestion[];
  sources: WebSource[];
  completed: boolean;
  createdAt: number;
}

export interface PackageUpdateResult {
  id: string;
  topic: string;
  summary: string;
  knowledgeNote: string;
  targetFilePath: string;
  installCommand: string;
  codePatch: string;
  skillName: string;
  triggerPhrase: string;
  sources: WebSource[];
  createdAt: number;
}

export interface VisionScanResult {
  objectName: string;
  category: string;
  summary: string;
  keyDetails: string[];
  imagePreview?: string;
  scannedAt: number;
}

export interface ScreenAnalysisResult {
  activeApp: string;
  summary: string;
  openedWindowsAndTabs: string[];
  runningActivities: string[];
  detectedIssuesOrErrors: string[];
  actionableNextSteps: string[];
  imagePreview?: string;
  analyzedAt: number;
}

export interface JobPortalLink {
  portal: string;
  url: string;
}

export interface CookingRecipe {
  id: string;
  title: string;
  cuisine: string;
  prepTime: string;
  cookTime: string;
  servings: string;
  difficulty: string;
  summary: string;
  ingredients: string[];
  steps: string[];
  chefTips: string[];
  nutritionNote: string;
  videos: YouTubeSuggestion[];
  createdAt: number;
}

export interface LiveGoldSnapshot {
  xauUsdPerOz: number;
  xagUsdPerOz: number;
  usdToInr: number;
  gold24kPerGramInr: number;
  gold22kPerGramInr: number;
  gold18kPerGramInr: number;
  gold24kPer10gInr: number;
  gold22kPerSovereign8gInr: number;
  silverPerGramInr: number;
  silverPerKgInr: number;
  goldUpdatedAt: string;
  forexUpdatedAt: string;
  fetchedAt: number;
  sources: string[];
  note: string;
}

export type BookingCategory = "ride" | "movie" | "travel" | "food" | "other";
export type BookingStatus = "Planned" | "Booked" | "Completed" | "Cancelled";

export interface BookingLink {
  label: string;
  url: string;
}

export interface BookingItem {
  id: string;
  category: BookingCategory;
  title: string;
  provider: string;
  fromLocation?: string;
  toLocation?: string;
  dateTimeLabel?: string;
  guestsOrSeats?: string;
  notes?: string;
  status: BookingStatus;
  links: BookingLink[];
  createdAt: number;
}

export interface VideoSummaryTranslation {
  summary: string;
  keyTakeaways: string[];
  timelineHighlights: string[];
}

export interface VideoSummaryResult {
  id: string;
  title: string;
  sourceLabel: string;
  sourceType: "upload" | "url";
  sourceUrl?: string;
  summaries: Record<SupportedLang, VideoSummaryTranslation>;
  sources: WebSource[];
  createdAt: number;
}

export interface ResearchReport {
  id: string;
  title: string;
  objective: string;
  officialTnreginetOnly: boolean;
  executiveSummary: string;
  keyFindings: string[];
  detailedAnalysis: string;
  sourceComparison: string;
  risks: string[];
  conclusion: string;
  sources: WebSource[];
  createdAt: number;
}

export interface NewsHeadline {
  title: string;
  summary: string;
  sourceLabel?: string;
  sourceUrl?: string;
}

export interface NewsBriefing {
  category: string;
  overview: string;
  headlines: NewsHeadline[];
  sources: WebSource[];
  fetchedAt: number;
}

export interface TripPlaceLink {
  title: string;
  url: string;
  reviewSnippets?: string[];
}

export type TripTravelMode = "DRIVING" | "TWO_WHEELER" | "TRANSIT" | "WALKING";

export interface TripPlanResult {
  id: string;
  query: string;
  origin: string;
  destination: string;
  stops: string[];
  travelMode: TripTravelMode;
  days: number;
  itineraryMarkdown: string;
  places: TripPlaceLink[];
  createdAt: number;
}

export type AgentCardPayload =
  | {
      kind: "amazon";
      query: string;
      marketplace: string;
      maxPrice?: number;
      currency?: string;
      searchUrl: string;
      summary: string;
      sources: WebSource[];
    }
  | {
      kind: "weather";
      location: string;
      summary: string;
      temperature?: string;
      condition?: string;
      humidity?: string;
      wind?: string;
      fetchedAt?: number;
      sources: WebSource[];
    }
  | {
      kind: "health";
      topic: string;
      summary: string;
      tips: string[];
      whenToSeeDoctor?: string;
      videos: YouTubeSuggestion[];
      sources: WebSource[];
    }
  | {
      kind: "land";
      entry: LandKnowledgeEntry;
    }
  | {
      kind: "windows";
      plan: WindowsActionPlan;
    }
  | {
      kind: "professor";
      lesson: ProfessorLesson;
    }
    | {
      kind: "package";
      update: PackageUpdateResult;
    }
  | {
      kind: "cooking";
      recipe: CookingRecipe;
    }
  | {
      kind: "finance";
      snapshot: LiveGoldSnapshot;
      summary: string;
    }
  | {
      kind: "booking";
      booking: BookingItem;
    }
  | {
      kind: "trip";
      plan: TripPlanResult;
    }
  | {
      kind: "video";
      result: VideoSummaryResult;
    }
  | {
      kind: "news";
      briefing: NewsBriefing;
    }
  | {
      kind: "jobs";
      role: string;
      location: string;
      summary: string;
      portals: JobPortalLink[];
      sources: WebSource[];
    }
  | {
      kind: "vision";
      result: VisionScanResult;
    }
  | {
      kind: "screen";
      result: ScreenAnalysisResult;
    }
  | {
      kind: "call";
      recipient: string;
      phone: string;
      relationship?: string;
      matchedFromContacts: boolean;
      telUrl: string;
      smsUrl?: string;
      whatsappUrl?: string;
      briefingText?: string;
    }
  | {
      kind: "mail";
      subject: string;
      sender: string;
      body: string;
      needsInput?: boolean;
    }
  | {
      kind: "info";
      title: string;
      category: string;
      highlights: string[];
      summary: string;
      sources: WebSource[];
    }
  | {
      kind: "action";
      title: string;
      detail: string;
      navigateTo?: ViewId;
    };

export interface LocalEmailDraft {
  subject: string;
  sender: string;
  body: string;
}

export interface QuickCommand {
  id: string;
  label: string;
  spoken: string;
}

export type MicStatus =
  | "standby"
  | "listening"
  | "thinking"
  | "speaking"
  | "off"
  | "blocked"
  | "unsupported";

export interface JarvisPreferences {
  assistantName: string;
  userName: string;
  language: SupportedLang;
  greetOnOpen: boolean;
  customInstructions: string;
  theme: ThemeMode;
  thinkingLevel: ThinkingLevel;
  speakReplies: boolean;
  handsFree: boolean;
  wakeMicOff: boolean;
  voiceURI: string;
  voiceEngine: VoiceEngineMode;
  speechRate: number;
  speechPitch: number;
  defaultMarketplace: "amazon.in" | "amazon.com";
  iosPhoneNumber: string;
  aiProvider: AIProvider;
  geminiModel: GeminiTextModel;
  ollamaUrl: string;
  ollamaModel: string;
}

export interface JarvisSnapshot {
  version: number;
  exportedAt: string;
  tasks: TaskItem[];
  notes: NoteItem[];
  contacts: ContactItem[];
  landKnowledge: LandKnowledgeEntry[];
  customSkills: CustomSkill[];
  jobApplications: JobApplication[];
  professorLessons?: ProfessorLesson[];
  packageUpdates?: PackageUpdateResult[];
  recipes?: CookingRecipe[];
  bookings?: BookingItem[];
  videoSummaries?: VideoSummaryResult[];
  researchReports?: ResearchReport[];
  preferences: JarvisPreferences;
}

export type VoicePhase = "idle" | "listening" | "thinking" | "speaking";
