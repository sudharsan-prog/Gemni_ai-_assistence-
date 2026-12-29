import { useState } from "react";
import {
  ExternalLink,
  Newspaper,
  RefreshCw,
  Search,
  Volume2,
} from "lucide-react";
import type { NewsBriefing, SupportedLang } from "../types/jarvis";

interface NewsViewProps {
  language: SupportedLang;
  onSpeakText: (text: string) => void;
}

const CATEGORIES = [
  "India",
  "Tamil Nadu",
  "Business & Gold",
  "Tech & AI",
  "World",
  "Sports",
  "Health",
];

export function NewsView({ language, onSpeakText }: NewsViewProps) {
  const [category, setCategory] = useState("India");
  const [customQuery, setCustomQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [briefing, setBriefing] = useState<NewsBriefing | null>(null);

  const fetchNews = async (
    targetCat?: string,
    overrideQuery?: string,
    forceRefresh = false
  ) => {
    if (loading) return;
    const cat = targetCat ?? category;
    const q = (overrideQuery ?? "").trim();
    if (targetCat) setCategory(targetCat);
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/jarvis/news", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: cat,
          query: q,
          language,
          forceRefresh,
        }),
      });
      const data = (await res.json()) as NewsBriefing & { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not load today's news.");
      setBriefing(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load news.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 md:px-6 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <section className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#061630]/70 backdrop-blur-md p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-300 flex items-center justify-center shrink-0">
                <Newspaper className="w-5 h-5" />
              </div>
              <div>
                <h1 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Today&apos;s News Briefing
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Live headlines for India, Tamil Nadu, Business &amp; Gold, Tech, and World in your chosen language.
                </p>
              </div>
            </div>
            {briefing && (
              <button
                type="button"
                onClick={() =>
                  onSpeakText(
                    `${briefing.category} news update. ${briefing.overview}. Top stories: ${briefing.headlines
                      .slice(0, 4)
                      .map((h) => h.title)
                      .join(". ")}.`
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-200/85 dark:border-sky-400/22 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Read Headlines</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => fetchNews(cat, "", category === cat && !customQuery)}
                disabled={loading}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  category === cat && !customQuery
                    ? "bg-blue-600 text-white border-blue-600"
                    : "border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={customQuery}
              onChange={(e) => setCustomQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && customQuery.trim()) fetchNews(category, customQuery, true);
              }}
              placeholder="Search any topic (e.g., gold rate India today, Chennai metro, ISRO)"
              className="flex-1 px-3.5 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 text-sm text-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={() => fetchNews(category, customQuery, true)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium disabled:opacity-50 shrink-0"
            >
              {loading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Search className="w-4 h-4" />
              )}
              <span>{loading ? "Fetching..." : "Get News"}</span>
            </button>
          </div>

          {error && (
            <div className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 rounded-lg px-3.5 py-2.5">
              {error}
            </div>
          )}
        </section>

        {briefing ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#061630]/70 backdrop-blur-md p-5 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold uppercase text-blue-600 dark:text-blue-400">
                  {briefing.category} · Summary
                </div>
                {briefing.fetchedAt && (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    Last updated:{" "}
                    {new Date(briefing.fetchedAt).toLocaleTimeString([], {
                      hour: "numeric",
                      minute: "2-digit",
                      second: "2-digit",
                    })}
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {briefing.overview}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {briefing.headlines.map((item, idx) => (
                <article
                  key={idx}
                  className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#061630]/70 backdrop-blur-md p-4 space-y-2 flex flex-col justify-between"
                >
                  <div className="space-y-1.5">
                    <h2 className="font-semibold text-sm text-slate-900 dark:text-white leading-snug">
                      {item.title}
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {item.summary}
                    </p>
                  </div>
                  {(item.sourceLabel || item.sourceUrl) && (
                    <div className="pt-2 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between text-xs text-slate-500">
                      <span>{item.sourceLabel || "Source"}</span>
                      {item.sourceUrl && (
                        <a
                          href={item.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          <span>Read</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </div>

            {briefing.sources.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {briefing.sources.slice(0, 6).map((s, i) => (
                  <a
                    key={i}
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/75 dark:bg-[#061630]/70 backdrop-blur-md border border-sky-200/80 dark:border-sky-400/20 text-xs text-slate-600 dark:text-slate-300 hover:text-blue-600"
                  >
                    <span className="truncate max-w-[180px]">{s.title || s.url}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-white/[0.1] p-10 text-center space-y-2">
            <Newspaper className="w-8 h-8 mx-auto text-slate-400" />
            <div className="font-medium text-slate-900 dark:text-white">
              Ready for today&apos;s headlines
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Pick a category above (India, Tamil Nadu, Business &amp; Gold, Tech &amp; AI) to fetch live news.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
