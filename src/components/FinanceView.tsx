import { useCallback, useEffect, useState } from "react";
import {
  Calculator,
  Coins,
  ExternalLink,
  RefreshCw,
  Search,
  Volume2,
} from "lucide-react";
import { FREE_FINANCE_APIS } from "../lib/storage";
import type { LiveGoldSnapshot, SupportedLang, WebSource } from "../types/jarvis";

interface FinanceViewProps {
  language: SupportedLang;
  onSpeakText: (text: string) => void;
}

function formatInr(n: number): string {
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function FinanceView({ language, onSpeakText }: FinanceViewProps) {
  const [snapshot, setSnapshot] = useState<LiveGoldSnapshot | null>(null);
  const [loadingLive, setLoadingLive] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);

  // Jewelry cost calculator state
  const [grams, setGrams] = useState("8");
  const [karat, setKarat] = useState<"22" | "24" | "18">("22");
  const [makingPct, setMakingPct] = useState("12");
  const [gstPct, setGstPct] = useState("3");

  // Live Google Search finance Q&A
  const [query, setQuery] = useState("");
  const [briefLoading, setBriefLoading] = useState(false);
  const [briefAnswer, setBriefAnswer] = useState("");
  const [briefSources, setBriefSources] = useState<WebSource[]>([]);
  const [briefError, setBriefError] = useState<string | null>(null);

  const fetchLivePrices = useCallback(async (forceRefresh = false) => {
    setLoadingLive(true);
    setLiveError(null);
    try {
      const url = forceRefresh
        ? "/api/jarvis/finance/live?refresh=1"
        : "/api/jarvis/finance/live";
      const res = await fetch(url);
      const data = (await res.json()) as LiveGoldSnapshot & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Failed to load live gold rates.");
      }
      setSnapshot(data);
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : "Could not load live rates.");
    } finally {
      setLoadingLive(false);
    }
  }, []);

  useEffect(() => {
    fetchLivePrices(false);
  }, [fetchLivePrices]);

  const askFinanceBrief = async (customQuery?: string) => {
    const q = (customQuery ?? query).trim();
    if (!q || briefLoading) return;
    setBriefLoading(true);
    setBriefError(null);
    try {
      const res = await fetch("/api/jarvis/finance/brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q, language }),
      });
      const data = (await res.json()) as {
        answer?: string;
        sources?: WebSource[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Could not fetch finance brief.");
      }
      setBriefAnswer(data.answer || "");
      setBriefSources(Array.isArray(data.sources) ? data.sources : []);
    } catch (err) {
      setBriefError(err instanceof Error ? err.message : "Finance search failed.");
    } finally {
      setBriefLoading(false);
    }
  };

  const weightNum = Math.max(0, Number(grams) || 0);
  const makingNum = Math.max(0, Number(makingPct) || 0);
  const gstNum = Math.max(0, Number(gstPct) || 0);
  const unitPrice = snapshot
    ? karat === "24"
      ? snapshot.gold24kPerGramInr
      : karat === "18"
      ? snapshot.gold18kPerGramInr
      : snapshot.gold22kPerGramInr
    : 0;
  const baseGoldValue = weightNum * unitPrice;
  const makingValue = baseGoldValue * (makingNum / 100);
  const gstValue = (baseGoldValue + makingValue) * (gstNum / 100);
  const totalEstimatedInr = baseGoldValue + makingValue + gstValue;

  return (
    <div className="h-full overflow-y-auto px-4 md:px-6 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Live Spot Prices Header */}
        <section className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#061630]/70 backdrop-blur-md p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                <Coins className="w-5 h-5" />
              </div>
              <div>
                <h1 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Live Gold & Finance Intel
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Real-time XAU/XAG spot prices converted with live USD/INR (free no-key APIs).
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {snapshot && (
                <button
                  type="button"
                  onClick={() =>
                    onSpeakText(
                      `Live spot gold rate right now is ${formatInr(snapshot.gold22kPerGramInr)} per gram for 22 karat, ${formatInr(snapshot.gold22kPerSovereign8gInr)} per sovereign of 8 grams, and ${formatInr(snapshot.gold24kPerGramInr)} per gram for 24 karat. US dollar is ${snapshot.usdToInr.toFixed(2)} rupees.`
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-200/85 dark:border-sky-400/22 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Read Live Rate</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => fetchLivePrices(true)}
                disabled={loadingLive}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingLive ? "animate-spin" : ""}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {liveError && (
            <div className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 rounded-lg px-3.5 py-2.5">
              {liveError}
            </div>
          )}

          {snapshot ? (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 p-3.5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">22K Gold / 1g</div>
                  <div className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-white mt-1">
                    {formatInr(snapshot.gold22kPerGramInr)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    8g (1 Sovereign): {formatInr(snapshot.gold22kPerSovereign8gInr)}
                  </div>
                </div>
                <div className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 p-3.5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">24K Gold / 1g</div>
                  <div className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-white mt-1">
                    {formatInr(snapshot.gold24kPerGramInr)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    10g: {formatInr(snapshot.gold24kPer10gInr)}
                  </div>
                </div>
                <div className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 p-3.5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Silver / 1g</div>
                  <div className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-white mt-1">
                    {formatInr(snapshot.silverPerGramInr)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    1kg: {formatInr(snapshot.silverPerKgInr)}
                  </div>
                </div>
                <div className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 p-3.5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">XAU Spot / USD-INR</div>
                  <div className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-white mt-1">
                    ${snapshot.xauUsdPerOz.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    $1 = ₹{snapshot.usdToInr.toFixed(2)}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <p>{snapshot.note}</p>
                {snapshot.fetchedAt && (
                  <span className="tabular-nums shrink-0">
                    Last updated:{" "}
                    {new Date(snapshot.fetchedAt).toLocaleTimeString([], {
                      hour: "numeric",
                      minute: "2-digit",
                      second: "2-digit",
                    })}
                  </span>
                )}
              </div>
            </>
          ) : (
            <div className="text-sm text-slate-500 dark:text-slate-400 py-4">
              {loadingLive ? "Loading live spot rates..." : "Click Refresh to load live gold rates."}
            </div>
          )}
        </section>

        {/* Calculator + Live Retail Q&A */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Jewelry Cost Calculator */}
          <section className="lg:col-span-5 rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#061630]/70 backdrop-blur-md p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <Calculator className="w-4 h-4 text-blue-500" />
              <span>Gold Jewelry Cost Estimator</span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs text-slate-500">Weight (grams)</span>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={grams}
                  onChange={(e) => setGrams(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 text-sm font-mono tabular-nums text-slate-900 dark:text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-slate-500">Purity</span>
                <select
                  value={karat}
                  onChange={(e) => setKarat(e.target.value as "22" | "24" | "18")}
                  className="w-full px-3 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 text-sm text-slate-900 dark:text-white"
                >
                  <option value="22">22K (Jewelry)</option>
                  <option value="24">24K (Coins / Bars)</option>
                  <option value="18">18K</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-slate-500">Making Charge (%)</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={makingPct}
                  onChange={(e) => setMakingPct(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 text-sm font-mono tabular-nums text-slate-900 dark:text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-slate-500">GST (%)</span>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={gstPct}
                  onChange={(e) => setGstPct(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 text-sm font-mono tabular-nums text-slate-900 dark:text-white"
                />
              </label>
            </div>

            <div className="rounded-lg bg-[#F0F7FF]/80 dark:bg-[#041026]/78 border border-sky-200/70 dark:border-sky-400/14 p-3.5 space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Gold value ({weightNum}g × {karat}K)</span>
                <span className="font-mono tabular-nums">{formatInr(baseGoldValue)}</span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Making charge ({makingNum}%)</span>
                <span className="font-mono tabular-nums">{formatInr(makingValue)}</span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>GST ({gstNum}%)</span>
                <span className="font-mono tabular-nums">{formatInr(gstValue)}</span>
              </div>
              <div className="flex justify-between font-semibold text-slate-900 dark:text-white pt-1.5 border-t border-sky-200/80 dark:border-sky-400/20">
                <span>Estimated Total</span>
                <span className="font-mono tabular-nums">{formatInr(totalEstimatedInr)}</span>
              </div>
            </div>
          </section>

          {/* Live Market & Chennai Retail Gold Rate Search */}
          <section className="lg:col-span-7 rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#061630]/70 backdrop-blur-md p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <Search className="w-4 h-4 text-blue-500" />
              <span>Retail Gold Rate & Finance Brief</span>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") askFinanceBrief();
                }}
                placeholder="e.g., Today's 22K Chennai gold rate or Nifty/Sensex news"
                className="flex-1 px-3.5 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="button"
                onClick={() => askFinanceBrief()}
                disabled={briefLoading || !query.trim()}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium disabled:opacity-50 shrink-0"
              >
                {briefLoading ? "Searching..." : "Check"}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                { label: "Chennai Gold Rate", q: "Today's 22K and 24K retail gold rate per gram and 8g sovereign in Chennai, Tamil Nadu, India" },
                { label: "Mumbai Gold Rate", q: "Today's 22K and 24K retail gold rate per gram and 10g in Mumbai, India" },
                { label: "Delhi Gold Rate", q: "Today's 22K and 24K retail gold rate per gram and 10g in Delhi, India" },
                { label: "Bengaluru Gold Rate", q: "Today's 22K and 24K retail gold rate per gram and 8g in Bengaluru, India" },
                { label: "Hyderabad Gold Rate", q: "Today's 22K and 24K retail gold rate per gram and 10g in Hyderabad, India" },
                { label: "Gold ETF vs Physical", q: "Gold ETF vs Physical Gold in India" },
              ].map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => askFinanceBrief(s.q)}
                  className="text-xs px-2.5 py-1.5 rounded-lg border border-sky-200/80 dark:border-sky-400/20 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                >
                  {s.label}
                </button>
              ))}
            </div>

            {briefError && (
              <div className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 rounded-lg px-3.5 py-2">
                {briefError}
              </div>
            )}

            {briefAnswer && (
              <div className="rounded-lg bg-[#F0F7FF]/80 dark:bg-[#041026]/78 border border-sky-200/70 dark:border-sky-400/14 p-4 space-y-3">
                <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line">
                  {briefAnswer}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSpeakText(briefAnswer)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    <Volume2 className="w-3.5 h-3.5" /> Read aloud
                  </button>
                  <div className="flex flex-wrap gap-2">
                    {briefSources.slice(0, 3).map((src, i) => (
                      <a
                        key={i}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
                      >
                        <span>{src.title || "Source"}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Live & Free Finance APIs Reference */}
        <section className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#061630]/70 backdrop-blur-md p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Live Gold & Finance APIs You Can Use
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {FREE_FINANCE_APIS.map((api) => (
              <div
                key={api.name}
                className="rounded-lg border border-sky-200/70 dark:border-sky-400/14 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 p-3.5 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-sm text-slate-900 dark:text-white">
                      {api.name}
                    </span>
                    <span
                      className={`text-[11px] font-medium ${
                        api.status === "Live in Jarvis"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {api.status}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">{api.coverage}</div>
                  <div className="text-[11px] font-mono text-slate-500 truncate">{api.endpoint}</div>
                  <div className="text-[11px] text-slate-500">{api.keyRequired}</div>
                </div>
                <a
                  href={api.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-1.5 text-slate-400 hover:text-blue-500 shrink-0"
                  aria-label={`Open ${api.name}`}
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
