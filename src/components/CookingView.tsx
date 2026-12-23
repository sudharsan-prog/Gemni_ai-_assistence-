import { useState } from "react";
import {
  ChefHat,
  Clock,
  ExternalLink,
  Flame,
  PlaySquare,
  Sparkles,
  Trash2,
  Users,
  Volume2,
} from "lucide-react";
import type { CookingRecipe, SupportedLang } from "../types/jarvis";

interface CookingViewProps {
  recipes: CookingRecipe[];
  language: SupportedLang;
  onSaveRecipe: (recipe: Omit<CookingRecipe, "id" | "createdAt">) => void;
  onDeleteRecipe: (id: string) => void;
  onSpeakText: (text: string) => void;
}

const CUISINES = [
  "South Indian / Tamil",
  "North Indian",
  "Healthy / High-Protein",
  "Quick 15-Min Meal",
  "Street Food / Snacks",
];

const QUICK_IDEAS = [
  "Tamil Nadu Chettinad Chicken Curry",
  "Crispy Masala Dosa & Coconut Chutney",
  "Quick Vegetable Lemon Rice",
  "Healthy Ragi Dosa with Tomato Chutney",
  "Egg Fried Rice using leftover rice",
];

export function CookingView({
  recipes,
  language,
  onSaveRecipe,
  onDeleteRecipe,
  onSpeakText,
}: CookingViewProps) {
  const [query, setQuery] = useState("");
  const [cuisine, setCuisine] = useState(CUISINES[0]);
  const [servings, setServings] = useState("2-3 servings");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(recipes[0]?.id ?? null);

  const activeRecipe =
    recipes.find((r) => r.id === selectedId) ?? recipes[0] ?? null;

  const generateRecipe = async (promptText?: string) => {
    const clean = (promptText ?? query).trim();
    if (!clean || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/jarvis/cooking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: clean,
          cuisine,
          servings,
          language,
        }),
      });
      const data = (await res.json()) as Partial<CookingRecipe> & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Could not generate recipe.");
      }
      onSaveRecipe({
        title: data.title || clean,
        cuisine: data.cuisine || cuisine,
        prepTime: data.prepTime || "15 min",
        cookTime: data.cookTime || "20 min",
        servings: data.servings || servings,
        difficulty: data.difficulty || "Easy",
        summary: data.summary || "",
        ingredients: Array.isArray(data.ingredients) ? data.ingredients : [],
        steps: Array.isArray(data.steps) ? data.steps : [],
        chefTips: Array.isArray(data.chefTips) ? data.chefTips : [],
        nutritionNote: data.nutritionNote || "",
        videos: Array.isArray(data.videos) ? data.videos : [],
      });
      setQuery("");
      setSelectedId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to prepare recipe.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 md:px-6 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header & Search */}
        <section className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#061630]/70 backdrop-blur-md p-5 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                <ChefHat className="w-5 h-5" />
              </div>
              <div>
                <h1 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Cooking Intel
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Ask for any dish or list the ingredients in your kitchen for step-by-step recipes and videos.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") generateRecipe();
              }}
              placeholder="e.g., Kara Kozhambu or 'I have egg, onion, tomato, rice'"
              className="md:col-span-6 px-3.5 py-2.5 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <select
              value={cuisine}
              onChange={(e) => setCuisine(e.target.value)}
              className="md:col-span-3 px-3 py-2.5 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {CUISINES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={servings}
              onChange={(e) => setServings(e.target.value)}
              placeholder="Servings"
              className="md:col-span-3 px-3 py-2.5 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {QUICK_IDEAS.map((idea) => (
                <button
                  key={idea}
                  type="button"
                  onClick={() => generateRecipe(idea)}
                  disabled={loading}
                  className="text-xs px-2.5 py-1.5 rounded-lg border border-sky-200/80 dark:border-sky-400/20 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors disabled:opacity-50"
                >
                  {idea}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => generateRecipe()}
              disabled={loading || !query.trim()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors disabled:opacity-50 shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              <span>{loading ? "Cooking up..." : "Get Recipe"}</span>
            </button>
          </div>

          {error && (
            <div className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 rounded-lg px-3.5 py-2.5">
              {error}
            </div>
          )}
        </section>

        {/* Active Recipe + History */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
              Saved Recipes ({recipes.length})
            </div>
            {recipes.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-white/[0.1] p-5 text-sm text-slate-500 dark:text-slate-400">
                No recipes saved yet. Ask Jarvis for a dish or type your available ingredients above.
              </div>
            ) : (
              recipes.map((r) => {
                const isSelected = activeRecipe?.id === r.id;
                return (
                  <div
                    key={r.id}
                    className={`rounded-xl border p-3.5 transition-colors cursor-pointer ${
                      isSelected
                        ? "border-blue-500/50 bg-blue-50/60 dark:bg-blue-500/10"
                        : "border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#061630]/70 backdrop-blur-md hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                    }`}
                    onClick={() => setSelectedId(r.id)}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-medium text-sm text-slate-900 dark:text-white truncate">
                          {r.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {r.cuisine} · {r.cookTime}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteRecipe(r.id);
                        }}
                        className="p-1 text-slate-400 hover:text-red-500 rounded"
                        aria-label={`Delete ${r.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="lg:col-span-8">
            {activeRecipe ? (
              <article className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#061630]/70 backdrop-blur-md p-5 md:p-6 space-y-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-xs font-medium text-amber-600 dark:text-amber-400">
                      {activeRecipe.cuisine}
                    </div>
                    <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white mt-0.5">
                      {activeRecipe.title}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5">
                      {activeRecipe.summary}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onSpeakText(
                        `${activeRecipe.title}. ${activeRecipe.summary}. You need ${activeRecipe.ingredients.slice(0, 6).join(", ")}.`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-200/85 dark:border-sky-400/22 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] shrink-0"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Listen</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                  <div className="rounded-lg bg-[#F0F7FF]/80 dark:bg-[#041026]/78 border border-sky-200/70 dark:border-sky-400/14 p-3">
                    <div className="flex items-center gap-1.5 text-xs text-slate-500">
                      <Clock className="w-3.5 h-3.5" /> Prep
                    </div>
                    <div className="font-medium text-slate-900 dark:text-white mt-0.5">
                      {activeRecipe.prepTime}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#F0F7FF]/80 dark:bg-[#041026]/78 border border-sky-200/70 dark:border-sky-400/14 p-3">
                    <div className="flex items-center gap-1.5 text-xs text-slate-500">
                      <Flame className="w-3.5 h-3.5" /> Cook
                    </div>
                    <div className="font-medium text-slate-900 dark:text-white mt-0.5">
                      {activeRecipe.cookTime}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#F0F7FF]/80 dark:bg-[#041026]/78 border border-sky-200/70 dark:border-sky-400/14 p-3">
                    <div className="flex items-center gap-1.5 text-xs text-slate-500">
                      <Users className="w-3.5 h-3.5" /> Servings
                    </div>
                    <div className="font-medium text-slate-900 dark:text-white mt-0.5">
                      {activeRecipe.servings}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#F0F7FF]/80 dark:bg-[#041026]/78 border border-sky-200/70 dark:border-sky-400/14 p-3">
                    <div className="text-xs text-slate-500">Difficulty</div>
                    <div className="font-medium text-slate-900 dark:text-white mt-0.5">
                      {activeRecipe.difficulty}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                  <div className="md:col-span-5 space-y-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Ingredients
                    </h3>
                    <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                      {activeRecipe.ingredients.map((ing, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="text-amber-500 mt-1">•</span>
                          <span>{ing}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="md:col-span-7 space-y-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Steps
                    </h3>
                    <ol className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                      {activeRecipe.steps.map((st, i) => (
                        <li key={i} className="flex items-start gap-2.5">
                          <span className="w-5 h-5 rounded-md bg-slate-100 dark:bg-white/[0.08] text-xs font-mono tabular-nums flex items-center justify-center shrink-0 mt-0.5">
                            {i + 1}
                          </span>
                          <span>{st}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>

                {(activeRecipe.chefTips.length > 0 || activeRecipe.nutritionNote) && (
                  <div className="rounded-lg bg-[#F0F7FF]/80 dark:bg-[#041026]/78 border border-sky-200/70 dark:border-sky-400/14 p-4 space-y-2">
                    {activeRecipe.chefTips.length > 0 && (
                      <div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-white mb-1">
                          Chef Tips
                        </div>
                        <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                          {activeRecipe.chefTips.map((tip, i) => (
                            <li key={i}>• {tip}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {activeRecipe.nutritionNote && (
                      <div className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                        <strong>Nutrition:</strong> {activeRecipe.nutritionNote}
                      </div>
                    )}
                  </div>
                )}

                {activeRecipe.videos.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <PlaySquare className="w-3.5 h-3.5 text-red-500" /> YouTube Tutorials
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {activeRecipe.videos.map((v, i) => (
                        <a
                          key={i}
                          href={v.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-200/80 dark:border-sky-400/20 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                        >
                          <span>{v.title}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            ) : (
              <div className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#061630]/70 backdrop-blur-md p-10 text-center space-y-2">
                <ChefHat className="w-8 h-8 mx-auto text-slate-400" />
                <div className="font-medium text-slate-900 dark:text-white">
                  What would you like to cook today?
                </div>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Pick a quick Tamil/South Indian idea above or tell Jarvis what ingredients you have.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
