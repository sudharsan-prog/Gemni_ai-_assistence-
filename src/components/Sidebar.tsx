import { memo, useEffect, useState } from "react";
import {
  BookOpen,
  Briefcase,
  Camera,
  CheckSquare,
  ChefHat,
  Code2,
  Coins,
  FileSearch,
  FileText,
  Film,
  GraduationCap,
  Heart,
  HeartPulse,
  Languages,
  Mic,
  Monitor,
  Moon,
  Newspaper,
  Phone,
  Settings,
  Sun,
  Ticket,
  Timer,
  X,
} from "lucide-react";
import type { ThemeMode, ViewId } from "../types/jarvis";

interface SidebarProps {
  assistantName: string;
  userName: string;
  activeView: ViewId;
  onSelectView: (view: ViewId) => void;
  openTasksCount: number;
  notesCount: number;
  contactsCount: number;
  runningTimersCount: number;
  applicationsCount: number;
  skillsCount: number;
  landEntriesCount: number;
  theme: ThemeMode;
  onToggleTheme: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavGroup {
  label: string;
  items: Array<{
    id: ViewId;
    label: string;
    icon: typeof Mic;
    count?: number;
  }>;
}

export const Sidebar = memo(function Sidebar({
  assistantName,
  userName,
  activeView,
  onSelectView,
  openTasksCount,
  notesCount,
  contactsCount,
  runningTimersCount,
  applicationsCount,
  skillsCount,
  landEntriesCount,
  theme,
  onToggleTheme,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  );

  useEffect(() => {
    const id = setInterval(() => {
      setClockText(
        new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      );
    }, 15000);
    return () => clearInterval(id);
  }, []);

  const navGroups: NavGroup[] = [
    {
      label: "Companion",
      items: [
        { id: "voice", label: "Voice", icon: Mic },
        { id: "buddy", label: "Buddy", icon: Heart },
        { id: "translator", label: "Translator", icon: Languages },
      ],
    },
    {
      label: "Intelligence",
      items: [
        { id: "professor", label: "Professor", icon: GraduationCap },
        { id: "research", label: "Research & Docs", icon: FileSearch },
        { id: "news", label: "Today's News", icon: Newspaper },
        { id: "cooking", label: "Cooking", icon: ChefHat },
        { id: "finance", label: "Gold & Finance", icon: Coins },
        { id: "video", label: "Video Summary", icon: Film },
        { id: "bookings", label: "Bookings", icon: Ticket },
        { id: "camera", label: "Camera", icon: Camera },
        { id: "land", label: "TN Land Brain", icon: BookOpen, count: landEntriesCount },
        { id: "health", label: "Health", icon: HeartPulse },
        { id: "jobs", label: "Jobs", icon: Briefcase, count: applicationsCount },
      ],
    },
    {
      label: "Workspace",
      items: [
        { id: "windows", label: "Windows Apps", icon: Monitor },
        { id: "code", label: "Code Studio", icon: Code2, count: skillsCount },
        { id: "contacts", label: "Contacts", icon: Phone, count: contactsCount },
        { id: "tasks", label: "Tasks", icon: CheckSquare, count: openTasksCount },
        { id: "notes", label: "Notes", icon: FileText, count: notesCount },
        { id: "timers", label: "Timers", icon: Timer, count: runningTimersCount },
        { id: "settings", label: "Settings", icon: Settings },
      ],
    },
  ];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white/74 dark:bg-[#051226]/72 backdrop-blur-md border-r border-sky-200/80 dark:border-sky-400/15">
      {/* Brand header */}
      <div className="flex items-center justify-between h-14 px-5 shrink-0 border-b border-sky-200/70 dark:border-sky-400/12">
        <button
          type="button"
          onClick={() => {
            onSelectView("voice");
            onCloseMobile();
          }}
          className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded min-w-0"
        >
          <div className="font-display text-[17px] font-semibold tracking-tight text-slate-900 dark:text-sky-50 leading-tight truncate">
            {assistantName || "Jarvis"}
          </div>
          <div className="text-[11px] text-sky-700/80 dark:text-sky-300/75 truncate">
            For {userName.trim() || "Sudharsan"}
          </div>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="md:hidden p-1.5 rounded-md text-slate-600 dark:text-sky-200 hover:text-slate-900 dark:hover:text-white hover:bg-sky-100/70 dark:hover:bg-sky-400/10"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Grouped navigation */}
      <nav className="flex-1 px-3 py-3 space-y-4 overflow-y-auto" aria-label="Workspace sections">
        {navGroups.map((group) => (
          <div key={group.label} className="space-y-0.5">
            <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-sky-700/65 dark:text-sky-300/55">
              {group.label}
            </div>
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectView(item.id);
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? "bg-sky-500/14 dark:bg-sky-400/18 text-sky-900 dark:text-sky-100 ring-1 ring-sky-400/35 dark:ring-sky-400/30"
                      : "text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-sky-500/8 dark:hover:bg-sky-400/10"
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? "text-sky-600 dark:text-sky-300" : ""}`} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {typeof item.count === "number" && item.count > 0 && (
                    <span className="text-[11px] font-mono tabular-nums text-sky-700/80 dark:text-sky-300/80">
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Footer: theme toggle & local clock */}
      <div className="px-4 py-3 border-t border-sky-200/70 dark:border-sky-400/12 flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={onToggleTheme}
          className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-sky-100 hover:text-slate-950 dark:hover:text-white hover:bg-sky-500/10 dark:hover:bg-sky-400/12 transition-colors whitespace-nowrap shrink-0"
          aria-label="Toggle color theme"
        >
          {theme === "dark" ? (
            <>
              <Sun className="w-3.5 h-3.5 text-sky-300" />
              <span>Light</span>
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5 text-sky-700" />
              <span>Dark</span>
            </>
          )}
        </button>
        <span className="text-xs font-mono tabular-nums text-sky-700/80 dark:text-sky-300/80">
          {clockText}
        </span>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden md:block w-[236px] shrink-0 h-full relative z-20">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-[264px] max-w-[85vw] h-full shadow-xl z-10">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
