export type ViewId =
  | "voice"
  | "camera"
  | "health"
  | "jobs"
  | "code"
  | "contacts"
  | "tasks"
  | "notes"
  | "timers"
  | "settings";

export type Priority = "low" | "medium" | "high";

export type ThinkingLevel = "low" | "medium" | "high";

export type ThemeMode = "dark" | "light";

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

export interface ToolExecutionLog {
  id: string;
  name: string;
  args: Record<string, unknown>;
  result: Record<string, unknown>;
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

export interface VisionScanResult {
  objectName: string;
  category: string;
  summary: string;
  keyDetails: string[];
  imagePreview?: string;
  scannedAt: number;
}

export interface JobPortalLink {
  portal: string;
  url: string;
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
      kind: "call";
      recipient: string;
      phone: string;
      relationship?: string;
      matchedFromContacts: boolean;
      telUrl: string;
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

export interface JarvisPreferences {
  assistantName: string;
  userName: string;
  customInstructions: string;
  theme: ThemeMode;
  thinkingLevel: ThinkingLevel;
  speakReplies: boolean;
  handsFree: boolean;
  voiceURI: string;
  speechRate: number;
  speechPitch: number;
  defaultMarketplace: "amazon.in" | "amazon.com";
}

export interface JarvisSnapshot {
  version: number;
  exportedAt: string;
  tasks: TaskItem[];
  notes: NoteItem[];
  contacts: ContactItem[];
  preferences: JarvisPreferences;
  quickCommands: QuickCommand[];
}

export type VoicePhase = "idle" | "listening" | "thinking" | "speaking";
