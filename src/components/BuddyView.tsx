import { useState } from "react";
import {
  Bookmark,
  Heart,
  Lightbulb,
  Quote,
  Sparkles,
  Trash2,
  Volume2,
} from "lucide-react";
import type { SupportedLang } from "../types/jarvis";

type BuddyMode = "quote" | "love_story" | "suggestion";

interface BuddyResponse {
  title: string;
  content: string;
  note?: string;
}

interface BuddyViewProps {
  userName: string;
  language: SupportedLang;
  favoriteQuotes: string[];
  onSaveFavoriteQuote: (quote: string) => void;
  onDeleteFavoriteQuote: (index: number) => void;
  onSpeakText: (text: string) => void;
}

const STARTER_CONTENT: Record<BuddyMode, BuddyResponse[]> = {
  quote: [
    {
      title: "Keep going, Sudharsan",
      content:
        "Every small honest effort you make today quietly builds the life you will smile about tomorrow.",
      note: "I am right here cheering for you. Take a deep breath and win one step at a time.",
    },
    {
      title: "Strength in quiet days",
      content:
        "You do not need to see the whole staircase. Just take today's step with courage and a steady heart.",
      note: "Even on slow mornings, showing up counts more than perfection.",
    },
  ],
  love_story: [
    {
      title: "Filter coffee at Platform 4",
      content:
        "During an unexpected Chennai evening drizzle, Karthik offered his spare umbrella to Meera while waiting for the suburban train. Neither spoke much at first—only trading smiles over two steaming paper cups of filter coffee. Every Friday after that, they waited at the exact same pillar even on dry evenings. Months later, when Karthik finally confessed he actually took the bus home on Fridays just to see her, Meera laughed and admitted she had been getting off two stops early for the very same reason.",
      note: "Real warmth often begins in the smallest ordinary moments.",
    },
  ],
  suggestion: [
    {
      title: "Three gentle resets for your day",
      content:
        "1. Drink a full glass of water and step away from the screen for five quiet minutes.\n2. Pick just one pending task that will make you feel proudest when done.\n3. Call or message one person who always makes you smile—even just a quick hello.",
      note: "Balance matters just as much as ambition, buddy.",
    },
  ],
};

export function BuddyView({
  userName,
  language,
  favoriteQuotes,
  onSaveFavoriteQuote,
  onDeleteFavoriteQuote,
  onSpeakText,
}: BuddyViewProps) {
  const [mode, setMode] = useState<BuddyMode>("quote");
  const [mood, setMood] = useState("");
  const [card, setCard] = useState<BuddyResponse>(STARTER_CONTENT.quote[0]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleModeChange = (next: BuddyMode) => {
    setMode(next);
    setError(null);
    setCard(STARTER_CONTENT[next][0]);
  };

  const handleGenerate = async () => {
    if (isLoading) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/jarvis/buddy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          mood: mood.trim(),
          language,
        }),
      });
      const data = (await res.json()) as BuddyResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      setCard({
        title: data.title || `For you, ${userName || "buddy"}`,
        content: data.content || "",
        note: data.note || "",
      });
      if (data.content) {
        onSpeakText(`${data.title || ""}. ${data.content}`);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not fetch a fresh buddy note right now."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const tabs: Array<{ id: BuddyMode; label: string; icon: typeof Quote }> = [
    { id: "quote", label: "Motivation quotes", icon: Quote },
    { id: "love_story", label: "Love stories", icon: Heart },
    { id: "suggestion", label: "Suggestions", icon: Lightbulb },
  ];

  const isSaved = card.content && favoriteQuotes.includes(card.content);

  return (
    <div className="h-full overflow-y-auto px-4 md:px-8 py-6">
      <div className="max-w-4xl mx-auto space-y-6 pb-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Close Buddy Mode
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            More than an assistant, {userName || "Sudharsan"} — here for motivation quotes, short love stories, and caring everyday suggestions.
          </p>
        </div>

        {/* Mode tabs */}
        <div className="inline-flex flex-wrap p-1 rounded-xl bg-slate-100 dark:bg-white/[0.06] gap-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleModeChange(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? "bg-white dark:bg-[#0D2B54]/85 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Prompt / mood bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleGenerate();
          }}
          className="flex flex-col sm:flex-row gap-2.5 p-3 rounded-2xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md"
        >
          <input
            type="text"
            value={mood}
            onChange={(e) => setMood(e.target.value)}
            placeholder={
              mode === "quote"
                ? "How are you feeling today? (e.g. tired, focused, hopeful)..."
                : mode === "love_story"
                ? "Optional theme (e.g. rainy train, childhood friends, music)..."
                : "What should we think through together today?"
            }
            className="flex-1 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-sky-200/80 dark:border-sky-400/20 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            disabled={isLoading}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            <span>
              {isLoading
                ? "Writing..."
                : mode === "quote"
                ? "Fresh quote"
                : mode === "love_story"
                ? "Tell a story"
                : "Give suggestions"}
            </span>
          </button>
        </form>

        {error && (
          <div className="rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-800 dark:text-red-200">
            {error}
          </div>
        )}

        {/* Featured buddy card */}
        <section className="rounded-2xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-6 sm:p-8 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              {card.title}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onSpeakText(`${card.title}. ${card.content}`)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Listen</span>
              </button>
              <button
                type="button"
                onClick={() => !isSaved && card.content && onSaveFavoriteQuote(card.content)}
                disabled={Boolean(isSaved)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] disabled:opacity-50 transition-colors"
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>{isSaved ? "Saved" : "Save"}</span>
              </button>
            </div>
          </div>

          <p className="text-[16px] leading-[1.75] text-slate-800 dark:text-slate-100 whitespace-pre-line">
            {card.content}
          </p>

          {card.note && (
            <p className="pt-3 border-t border-sky-200/70 dark:border-sky-400/14 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {card.note}
            </p>
          )}
        </section>

        {/* Saved favorites */}
        {favoriteQuotes.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Saved favorites
            </h2>
            <div className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md divide-y divide-slate-200/80 dark:divide-white/[0.06]">
              {favoriteQuotes.map((item, idx) => (
                <div
                  key={`${idx}-${item.slice(0, 20)}`}
                  className="px-4 py-3.5 flex items-start justify-between gap-4"
                >
                  <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-line">
                    {item}
                  </p>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSpeakText(item)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                      aria-label="Listen to saved note"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteFavoriteQuote(idx)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                      aria-label="Remove saved note"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
