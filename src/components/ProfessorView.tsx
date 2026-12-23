import { useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  Circle,
  Copy,
  ExternalLink,
  GraduationCap,
  PlaySquare,
  Sparkles,
  Trash2,
  Volume2,
} from "lucide-react";
import type {
  ProfessorLevel,
  ProfessorLesson,
  SupportedLang,
} from "../types/jarvis";

interface ProfessorViewProps {
  lessons: ProfessorLesson[];
  language: SupportedLang;
  onSaveLesson: (lesson: Omit<ProfessorLesson, "id" | "completed" | "createdAt">) => void;
  onToggleComplete: (id: string) => void;
  onDeleteLesson: (id: string) => void;
  onSpeakText: (text: string) => void;
}

const TRACKS = ["Python", "Power BI", "SQL", "Custom"] as const;
const LEVELS: ProfessorLevel[] = ["Beginner", "Intermediate", "Advanced"];

const SUGGESTIONS_BY_TRACK: Record<string, string[]> = {
  Python: [
    "Functions, parameters & return values",
    "Dictionaries & JSON handling",
    "Pandas DataFrames for Excel analysis",
    "File reading, writing & error handling",
  ],
  "Power BI": [
    "Power Query data cleaning steps",
    "Star Schema & Table Relationships",
    "DAX Time Intelligence (YTD, MTD, YoY)",
    "Building an interactive executive dashboard",
  ],
  SQL: [
    "LEFT JOIN vs INNER JOIN explained",
    "Window Functions (ROW_NUMBER, RANK)",
    "CTEs (WITH clause) & Subqueries",
    "Indexing & Query performance basics",
  ],
  Custom: [
    "Statistics for data analytics",
    "Excel Pivot Tables & XLOOKUP",
    "Git & GitHub workflow in VS Code",
  ],
};

export function ProfessorView({
  lessons,
  language,
  onSaveLesson,
  onToggleComplete,
  onDeleteLesson,
  onSpeakText,
}: ProfessorViewProps) {
  const [track, setTrack] = useState<string>("Python");
  const [customTrack, setCustomTrack] = useState("");
  const [level, setLevel] = useState<ProfessorLevel>("Beginner");
  const [topicInput, setTopicInput] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(lessons[0]?.id || null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [selectedQuizOption, setSelectedQuizOption] = useState<number | null>(null);

  const trackLessons = useMemo(() => {
    const active = track === "Custom" && customTrack.trim() ? customTrack.trim() : track;
    if (track === "Custom" && !customTrack.trim()) return lessons;
    const matched = lessons.filter((l) => l.track.toLowerCase() === active.toLowerCase());
    return matched.length > 0 ? matched : lessons;
  }, [lessons, track, customTrack]);

  const activeLesson =
    lessons.find((l) => l.id === selectedId) || trackLessons[0] || lessons[0] || null;

  const progressStats = useMemo(() => {
    const counts: Record<string, { total: number; done: number }> = {
      Python: { total: 0, done: 0 },
      "Power BI": { total: 0, done: 0 },
      SQL: { total: 0, done: 0 },
    };
    for (const l of lessons) {
      const key =
        l.track.toLowerCase() === "python"
          ? "Python"
          : l.track.toLowerCase().includes("power")
          ? "Power BI"
          : l.track.toLowerCase() === "sql"
          ? "SQL"
          : null;
      if (key) {
        counts[key].total += 1;
        if (l.completed) counts[key].done += 1;
      }
    }
    return counts;
  }, [lessons]);

  const generateLesson = async (specificTopic?: string) => {
    if (isLoading) return;
    const effectiveTrack =
      track === "Custom" ? customTrack.trim() || "General Tech" : track;
    const completedTitles = lessons
      .filter((l) => l.track.toLowerCase() === effectiveTrack.toLowerCase())
      .map((l) => l.title);

    setIsLoading(true);
    setError(null);
    setSelectedQuizOption(null);
    try {
      const res = await fetch("/api/jarvis/professor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          track: effectiveTrack,
          topic: (specificTopic ?? topicInput).trim(),
          level,
          language,
          completedTitles,
        }),
      });
      const data = (await res.json()) as Partial<ProfessorLesson> & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Could not generate lesson (${res.status})`);
      }
      onSaveLesson({
        track: data.track || effectiveTrack,
        level: data.level || level,
        title: data.title || `${effectiveTrack} Lesson`,
        summary: data.summary || "",
        explanation: data.explanation || "",
        codeExample: data.codeExample || "",
        codeLanguage: data.codeLanguage || "python",
        steps: Array.isArray(data.steps) ? data.steps : [],
        practiceTask: data.practiceTask || "",
        quizQuestion: data.quizQuestion || "",
        quizOptions: Array.isArray(data.quizOptions) ? data.quizOptions : [],
        quizAnswerIndex:
          typeof data.quizAnswerIndex === "number" ? data.quizAnswerIndex : 0,
        quizExplanation: data.quizExplanation || "",
        videos: Array.isArray(data.videos) ? data.videos : [],
        sources: Array.isArray(data.sources) ? data.sources : [],
      });
      setTopicInput("");
      if (data.summary) {
        onSpeakText(`${data.title || "New lesson"}. ${data.summary}`);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load your next lesson right now."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1500);
    } catch {
      // Ignore clipboard failures
    }
  };

  const quickTopics = SUGGESTIONS_BY_TRACK[track] || SUGGESTIONS_BY_TRACK.Custom;

  return (
    <div className="h-full overflow-y-auto px-4 md:px-8 py-6">
      <div className="max-w-5xl mx-auto space-y-6 pb-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Professor Mode
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Learn Python, Power BI, SQL, or any topic step by step with spoken explanations, runnable examples, practice tasks, and quick quizzes.
          </p>
        </div>

        {/* Track progress cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(["Python", "Power BI", "SQL"] as const).map((t) => {
            const stat = progressStats[t];
            const active = track === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setTrack(t)}
                className={`text-left p-4 rounded-xl border transition-colors ${
                  active
                    ? "border-blue-500/50 bg-blue-50/40 dark:bg-blue-500/10"
                    : "border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md hover:border-slate-300 dark:hover:border-white/[0.2]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    {t}
                  </span>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {stat.done}/{stat.total} done
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  {t === "Python"
                    ? "Scripting, Pandas & automation"
                    : t === "Power BI"
                    ? "Power Query, Data Models & DAX"
                    : "Queries, Joins & Window Functions"}
                </p>
              </button>
            );
          })}
        </div>

        {/* Lesson generator bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void generateLesson();
          }}
          className="rounded-2xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center gap-2">
            {TRACKS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTrack(t)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  track === t
                    ? "bg-slate-900 dark:bg-blue-600 text-white"
                    : "border border-sky-200/85 dark:border-sky-400/22 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
                }`}
              >
                {t}
              </button>
            ))}

            <select
              value={level}
              onChange={(e) => setLevel(e.target.value as ProfessorLevel)}
              aria-label="Lesson difficulty"
              className="ml-auto px-3 py-1.5 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-slate-50 dark:bg-white/[0.04] text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
            >
              {LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>

          {track === "Custom" && (
            <input
              type="text"
              value={customTrack}
              onChange={(e) => setCustomTrack(e.target.value)}
              placeholder="Custom subject (e.g. Excel, Machine Learning, JavaScript, Communication)..."
              className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-sky-200/80 dark:border-sky-400/20 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
            />
          )}

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={topicInput}
              onChange={(e) => setTopicInput(e.target.value)}
              placeholder={`Optional specific topic in ${track === "Custom" ? customTrack || "your subject" : track} (leave blank for next lesson)...`}
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-sky-200/80 dark:border-sky-400/20 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
            />
            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              <span>{isLoading ? "Preparing lesson..." : "Teach me lesson"}</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {quickTopics.map((qt) => (
              <button
                key={qt}
                type="button"
                disabled={isLoading}
                onClick={() => void generateLesson(qt)}
                className="px-2.5 py-1 rounded-md text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-white/[0.05] hover:bg-slate-200/80 dark:hover:bg-white/[0.1] transition-colors disabled:opacity-40"
              >
                {qt}
              </button>
            ))}
          </div>
        </form>

        {error && (
          <div className="rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-800 dark:text-red-200">
            {error}
          </div>
        )}

        {/* Lesson list + detail view */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-4 rounded-2xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md divide-y divide-slate-200/80 dark:divide-white/[0.06] overflow-hidden">
            {lessons.map((l) => {
              const selected = activeLesson?.id === l.id;
              return (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(l.id);
                    setSelectedQuizOption(null);
                  }}
                  className={`w-full text-left px-4 py-3.5 flex items-start gap-2.5 transition-colors ${
                    selected
                      ? "bg-slate-100 dark:bg-white/[0.08]"
                      : "hover:bg-slate-50 dark:hover:bg-white/[0.04]"
                  }`}
                >
                  {l.completed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  ) : (
                    <Circle className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                      {l.track} · {l.level}
                    </div>
                    <div className="text-sm font-medium text-slate-900 dark:text-white leading-snug mt-0.5">
                      {l.title}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-8">
            {activeLesson ? (
              <article className="rounded-2xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
                      {activeLesson.track} · {activeLesson.level}
                    </div>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                      {activeLesson.title}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onSpeakText(
                          `${activeLesson.title}. ${activeLesson.summary} ${activeLesson.explanation}`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Listen</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleComplete(activeLesson.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        activeLesson.completed
                          ? "border-emerald-500/50 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{activeLesson.completed ? "Completed" : "Mark done"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteLesson(activeLesson.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                      aria-label={`Delete ${activeLesson.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                  {activeLesson.explanation}
                </p>

                {activeLesson.codeExample && (
                  <div className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 overflow-hidden">
                    <div className="flex items-center justify-between px-3 py-1.5 border-b border-sky-200/80 dark:border-sky-400/20 text-xs font-mono text-slate-500 dark:text-slate-400">
                      <span>{activeLesson.codeLanguage}</span>
                      <button
                        type="button"
                        onClick={() => handleCopyCode(activeLesson.codeExample)}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                      >
                        {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedCode ? "Copied" : "Copy"}</span>
                      </button>
                    </div>
                    <pre className="p-3.5 overflow-x-auto text-xs font-mono leading-relaxed text-slate-800 dark:text-slate-200">
                      <code>{activeLesson.codeExample}</code>
                    </pre>
                  </div>
                )}

                {activeLesson.steps.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Walkthrough
                    </h3>
                    <ol className="space-y-1.5 list-decimal pl-5 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                      {activeLesson.steps.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ol>
                  </div>
                )}

                {activeLesson.practiceTask && (
                  <div className="rounded-xl border border-blue-500/25 bg-blue-50/50 dark:bg-blue-500/10 p-4 space-y-1">
                    <div className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                      Practice exercise
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                      {activeLesson.practiceTask}
                    </p>
                  </div>
                )}

                {activeLesson.quizQuestion && activeLesson.quizOptions.length > 0 && (
                  <div className="space-y-2.5 pt-2 border-t border-sky-200/70 dark:border-sky-400/14">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Quick check quiz
                    </div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white">
                      {activeLesson.quizQuestion}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {activeLesson.quizOptions.map((opt, idx) => {
                        const isPicked = selectedQuizOption === idx;
                        const isCorrect = idx === activeLesson.quizAnswerIndex;
                        let style =
                          "border-sky-200/85 dark:border-sky-400/22 bg-slate-50 dark:bg-white/[0.03] text-slate-800 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/[0.2]";
                        if (selectedQuizOption !== null) {
                          if (isCorrect) {
                            style =
                              "border-emerald-500 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-200";
                          } else if (isPicked) {
                            style =
                              "border-red-500 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200";
                          }
                        }
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setSelectedQuizOption(idx)}
                            className={`text-left px-3.5 py-2.5 rounded-lg border text-xs font-medium transition-colors ${style}`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {selectedQuizOption !== null && activeLesson.quizExplanation && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {selectedQuizOption === activeLesson.quizAnswerIndex
                          ? "Correct! "
                          : "Good try — "}
                        {activeLesson.quizExplanation}
                      </p>
                    )}
                  </div>
                )}

                {activeLesson.videos.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-sky-200/70 dark:border-sky-400/14">
                    {activeLesson.videos.map((v, i) => (
                      <a
                        key={`${v.url}-${i}`}
                        href={v.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-sky-200/80 dark:border-sky-400/20 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/[0.2]"
                      >
                        <PlaySquare className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                        <span>{v.title}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ))}
                  </div>
                )}
              </article>
            ) : (
              <div className="rounded-2xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-12 text-center space-y-2">
                <GraduationCap className="w-7 h-7 text-slate-400 mx-auto" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  Pick Python, Power BI, or SQL above to start learning
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
