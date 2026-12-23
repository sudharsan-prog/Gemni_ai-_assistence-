import { useMemo, useState } from "react";
import {
  BookOpen,
  ExternalLink,
  MessageCircle,
  PlaySquare,
  Search,
  Sparkles,
  Trash2,
  Volume2,
} from "lucide-react";
import type { LandKnowledgeEntry, SupportedLang } from "../types/jarvis";

interface LandBrainViewProps {
  entries: LandKnowledgeEntry[];
  language: SupportedLang;
  onSaveEntry: (entry: Omit<LandKnowledgeEntry, "id" | "studiedAt">) => void;
  onDeleteEntry: (id: string) => void;
  onSpeakText: (text: string) => void;
  onAskVoiceAbout: (prompt: string) => void;
}

const SUGGESTED_TOPICS = [
  "Patta name transfer after buying land in Tamil Nadu",
  "DTCP vs CMDA layout approval verification process",
  "How to check FMB sketch and survey number mismatch",
  "Legal heir & ancestral land registration process in TN",
  "Gift settlement deed registration & stamp duty in TN",
];

export function LandBrainView({
  entries,
  language,
  onSaveEntry,
  onDeleteEntry,
  onSpeakText,
  onAskVoiceAbout,
}: LandBrainViewProps) {
  const [topicInput, setTopicInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(
    entries[0]?.id || null
  );
  const [isStudying, setIsStudying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (item) =>
        item.topic.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.steps.some((s) => s.toLowerCase().includes(q)) ||
        item.documentsRequired.some((d) => d.toLowerCase().includes(q))
    );
  }, [entries, searchQuery]);

  const activeEntry =
    filtered.find((e) => e.id === selectedId) || filtered[0] || null;

  const handleStudy = async (topicToStudy: string) => {
    const cleaned = topicToStudy.trim();
    if (!cleaned || isStudying) return;

    setIsStudying(true);
    setError(null);
    try {
      const res = await fetch("/api/jarvis/study", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: cleaned,
          language,
        }),
      });
      const data = (await res.json()) as Partial<LandKnowledgeEntry> & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || `Study request failed (${res.status})`);
      }
      onSaveEntry({
        topic: data.topic || cleaned,
        summary: data.summary || "",
        steps: Array.isArray(data.steps) ? data.steps : [],
        documentsRequired: Array.isArray(data.documentsRequired)
          ? data.documentsRequired
          : [],
        officialPortalUrl:
          data.officialPortalUrl || "https://tnreginet.gov.in/portal/",
        officialPortalLabel: data.officialPortalLabel || "TNREGINET Portal",
        videos: Array.isArray(data.videos) ? data.videos : [],
        sources: Array.isArray(data.sources) ? data.sources : [],
      });
      setTopicInput("");
      if (data.summary) {
        onSpeakText(`${data.topic || cleaned}. ${data.summary}`);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not research that Tamil Nadu land topic right now."
      );
    } finally {
      setIsStudying(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 md:px-8 py-6">
      <div className="max-w-5xl mx-auto space-y-6 pb-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Tamil Nadu Land Legal Brain
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Research official TN land rules online and YouTube walkthroughs, store them permanently in local memory, and listen whenever you need an explanation.
          </p>
        </div>

        {/* Study new topic online */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleStudy(topicInput);
          }}
          className="rounded-2xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-4 space-y-3"
        >
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={topicInput}
              onChange={(e) => setTopicInput(e.target.value)}
              placeholder="Ask Jarvis to study a TN land topic (e.g. Patta transfer, Encumbrance Certificate, DTCP approval)..."
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-sky-200/80 dark:border-sky-400/20 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
            />
            <button
              type="submit"
              disabled={!topicInput.trim() || isStudying}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              <span>{isStudying ? "Studying online..." : "Study & store"}</span>
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED_TOPICS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => void handleStudy(t)}
                disabled={isStudying}
                className="px-2.5 py-1 rounded-md text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-white/[0.05] hover:bg-slate-200/80 dark:hover:bg-white/[0.1] transition-colors disabled:opacity-40"
              >
                {t}
              </button>
            ))}
          </div>
        </form>

        {error && (
          <div className="rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-800 dark:text-red-200">
            {error}
          </div>
        )}

        {/* Two-column Brain browser */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Stored knowledge list */}
          <div className="lg:col-span-4 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search stored brain..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="rounded-2xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md divide-y divide-slate-200/80 dark:divide-white/[0.06] overflow-hidden">
              {filtered.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  No matching entries in your TN Land Brain yet.
                </div>
              ) : (
                filtered.map((item) => {
                  const selected = activeEntry?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className={`w-full text-left px-4 py-3.5 transition-colors ${
                        selected
                          ? "bg-slate-100 dark:bg-white/[0.08]"
                          : "hover:bg-slate-50 dark:hover:bg-white/[0.04]"
                      }`}
                    >
                      <div className="text-sm font-medium text-slate-900 dark:text-white leading-snug">
                        {item.topic}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                        {item.summary}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Detail reader */}
          <div className="lg:col-span-8">
            {activeEntry ? (
              <article className="rounded-2xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Stored in local brain · {activeEntry.steps.length} steps
                    </div>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                      {activeEntry.topic}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onSpeakText(
                          `${activeEntry.topic}. ${activeEntry.summary} Step 1: ${activeEntry.steps[0] || ""}`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Listen</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onAskVoiceAbout(
                          `Explain this Tamil Nadu land legal topic simply for Sudharsan: ${activeEntry.topic}`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Ask voice</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(activeEntry.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                      aria-label={`Remove ${activeEntry.topic}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                  {activeEntry.summary}
                </p>

                {activeEntry.steps.length > 0 && (
                  <div className="space-y-2.5 pt-2 border-t border-sky-200/70 dark:border-sky-400/14">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Step-by-step process
                    </h3>
                    <ol className="space-y-2 list-decimal pl-5 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                      {activeEntry.steps.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                  </div>
                )}

                {activeEntry.documentsRequired.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-sky-200/70 dark:border-sky-400/14">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Required documents
                    </h3>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 list-disc pl-5 text-xs text-slate-600 dark:text-slate-300">
                      {activeEntry.documentsRequired.map((doc, i) => (
                        <li key={i}>{doc}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-sky-200/70 dark:border-sky-400/14">
                  <a
                    href={activeEntry.officialPortalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>{activeEntry.officialPortalLabel}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                {activeEntry.videos.length > 0 && (
                  <div className="space-y-2.5 pt-2 border-t border-sky-200/70 dark:border-sky-400/14">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      <PlaySquare className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                      <span>YouTube study guides</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {activeEntry.videos.map((v, i) => (
                        <a
                          key={`${v.url}-${i}`}
                          href={v.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-3 rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-slate-50/70 dark:bg-white/[0.02] hover:border-slate-300 dark:hover:border-white/[0.2] transition-colors space-y-1"
                        >
                          <div className="text-xs font-medium text-slate-900 dark:text-white">
                            {v.title}
                          </div>
                          {v.reason && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                              {v.reason}
                            </p>
                          )}
                          <div className="inline-flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400">
                            <span>Watch on YouTube</span>
                            <ExternalLink className="w-3 h-3" />
                          </div>
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {activeEntry.sources.length > 0 && (
                  <div className="pt-2 border-t border-sky-200/70 dark:border-sky-400/14 flex flex-wrap gap-x-4 gap-y-1.5">
                    {activeEntry.sources.slice(0, 5).map((src, i) => (
                      <a
                        key={`${src.url}-${i}`}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 hover:underline max-w-[260px] truncate"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span className="truncate">
                          {src.title || src.url.replace(/^https?:\/\//, "")}
                        </span>
                      </a>
                    ))}
                  </div>
                )}

                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Informational summary only. Always verify title deeds and final registration steps with a licensed Tamil Nadu property advocate.
                </p>
              </article>
            ) : (
              <div className="rounded-2xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-12 text-center space-y-2">
                <BookOpen className="w-7 h-7 text-slate-400 mx-auto" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  Select a guide or study a new topic above
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
