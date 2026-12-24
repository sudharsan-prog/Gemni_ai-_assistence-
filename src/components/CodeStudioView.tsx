import { useState } from "react";
import {
  BookOpen,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Package,
  Play,
  Plus,
  ShieldCheck,
  Trash2,
  Volume2,
} from "lucide-react";
import { redactSensitiveText, scanSnippetForSafety } from "../lib/privacy";
import { downloadTextFile } from "../lib/storage";
import { tryRunLocalUltronUtility } from "../lib/ultronTools";
import type {
  CodeBuildResult,
  CustomSkill,
  PackageUpdateResult,
  SupportedLang,
} from "../types/jarvis";

interface DraftSkill {
  name: string;
  triggerPhrase: string;
  actionType: "speak" | "open_url" | "open_view";
  actionValue: string;
  description: string;
  codeSnippet: string;
  summary: string;
}

interface CodeStudioViewProps {
  skills: CustomSkill[];
  packageUpdates: PackageUpdateResult[];
  installedPackages?: {
    dependencies: Record<string, string>;
    devDependencies: Record<string, string>;
  };
  language: SupportedLang;
  onApplySkill: (skill: Omit<CustomSkill, "id" | "version" | "updatedAt" | "enabled">) => void;
  onToggleSkill: (id: string) => void;
  onDeleteSkill: (id: string) => void;
  onTestSkill: (skill: CustomSkill) => void;
  onSavePackageUpdate: (update: Omit<PackageUpdateResult, "id" | "createdAt">) => void;
  onDeletePackageUpdate: (id: string) => void;
  onSpeakSummary: (text: string) => void;
}

const CODE_LANGUAGES = ["TypeScript", "JavaScript", "Python", "React (TSX)", "PowerShell", "SQL", "HTML/CSS"];

export function CodeStudioView({
  skills,
  packageUpdates,
  installedPackages,
  language,
  onApplySkill,
  onToggleSkill,
  onDeleteSkill,
  onTestSkill,
  onSavePackageUpdate,
  onDeletePackageUpdate,
  onSpeakSummary,
}: CodeStudioViewProps) {
  const [activeTab, setActiveTab] = useState<"builder" | "package" | "skills" | "safety">("builder");

  // Package / Knowledge self-update state
  const [pkgTopic, setPkgTopic] = useState("");
  const [isUpdatingPkg, setIsUpdatingPkg] = useState(false);
  const [pkgError, setPkgError] = useState<string | null>(null);
  const [latestPkg, setLatestPkg] = useState<PackageUpdateResult | null>(
    packageUpdates[0] || null
  );

  // Line-by-line Open-Source Code Builder state
  const [buildPrompt, setBuildPrompt] = useState("");
  const [codeLang, setCodeLang] = useState("TypeScript");
  const [isBuilding, setIsBuilding] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [buildResult, setBuildResult] = useState<CodeBuildResult | null>(null);
  const [copiedBuilt, setCopiedBuilt] = useState(false);

  // Self-Update Custom Skills state
  const [prompt, setPrompt] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<DraftSkill | null>(null);
  const [copiedDraft, setCopiedDraft] = useState(false);

  // Offline Safety Scanner & OpenUltron Zero-Quota Utilities state
  const [scanInput, setScanInput] = useState("");
  const [scanReport, setScanReport] = useState<ReturnType<typeof scanSnippetForSafety> | null>(null);
  const [redactedOutput, setRedactedOutput] = useState<string | null>(null);
  const [copiedSafeText, setCopiedSafeText] = useState(false);
  const [utilityInput, setUtilityInput] = useState("convert 5 cent to sqft");
  const [utilityOutput, setUtilityOutput] = useState<{ title: string; spokenSummary: string; highlights: string[] } | null>(null);

  const handleBuildCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = buildPrompt.trim();
    if (!cleaned || isBuilding) return;

    setIsBuilding(true);
    setBuildError(null);
    try {
      const res = await fetch("/api/jarvis/code-explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: cleaned,
          language: codeLang,
          explainLang: language,
        }),
      });
      const data = (await res.json()) as CodeBuildResult & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      setBuildResult(data);
      if (data.summary) onSpeakSummary(data.summary);
    } catch (err) {
      setBuildError(
        err instanceof Error ? err.message : "Could not build code explanation."
      );
    } finally {
      setIsBuilding(false);
    }
  };

  const handleGenerateSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = prompt.trim();
    if (!cleaned || isGenerating) return;

    setIsGenerating(true);
    setError(null);
    try {
      const res = await fetch("/api/jarvis/code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          request: cleaned,
          existingSkills: skills.map((s) => ({
            name: s.name,
            triggerPhrase: s.triggerPhrase,
          })),
        }),
      });
      const data = (await res.json()) as DraftSkill & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      setDraft(data);
      onSpeakSummary(data.summary);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not generate code update."
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const copyText = async (text: string, which: "built" | "draft") => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === "built") {
        setCopiedBuilt(true);
        setTimeout(() => setCopiedBuilt(false), 1600);
      } else {
        setCopiedDraft(true);
        setTimeout(() => setCopiedDraft(false), 1600);
      }
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleApproveDraft = () => {
    if (!draft) return;
    onApplySkill({
      name: draft.name,
      triggerPhrase: draft.triggerPhrase.toLowerCase().trim(),
      actionType: draft.actionType,
      actionValue: draft.actionValue,
      description: draft.description,
      codeSnippet: draft.codeSnippet,
    });
    setDraft(null);
    setPrompt("");
  };

  const handlePackageUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pkgTopic.trim();
    if (!cleaned || isUpdatingPkg) return;
    setIsUpdatingPkg(true);
    setPkgError(null);
    try {
      const res = await fetch("/api/jarvis/package-update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: cleaned, language }),
      });
      const data = (await res.json()) as Partial<PackageUpdateResult> & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Package update failed (${res.status})`);
      }
      const next: PackageUpdateResult = {
        id: `pkg-${Date.now()}`,
        topic: data.topic || cleaned,
        summary: data.summary || "",
        knowledgeNote: data.knowledgeNote || "",
        targetFilePath: data.targetFilePath || "src/skills/customSkill.ts",
        installCommand: data.installCommand || "",
        codePatch: data.codePatch || "",
        skillName: data.skillName || cleaned,
        triggerPhrase: data.triggerPhrase || cleaned.toLowerCase(),
        sources: Array.isArray(data.sources) ? data.sources : [],
        createdAt: Date.now(),
      };
      setLatestPkg(next);
      onSavePackageUpdate({
        topic: next.topic,
        summary: next.summary,
        knowledgeNote: next.knowledgeNote,
        targetFilePath: next.targetFilePath,
        installCommand: next.installCommand,
        codePatch: next.codePatch,
        skillName: next.skillName,
        triggerPhrase: next.triggerPhrase,
        sources: next.sources,
      });
      setPkgTopic("");
      if (next.summary) onSpeakSummary(next.summary);
    } catch (err) {
      setPkgError(err instanceof Error ? err.message : "Could not update package right now.");
    } finally {
      setIsUpdatingPkg(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 md:px-8 py-6">
      <div className="max-w-5xl mx-auto space-y-6 pb-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Code Studio
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Build code with open-source references explained line by line, or draft safe voice skill updates for Jarvis.
          </p>
        </div>

        {/* Mode switch */}
        <div className="inline-flex flex-wrap p-1 rounded-xl bg-slate-100 dark:bg-white/[0.06] gap-1">
          <button
            type="button"
            onClick={() => setActiveTab("builder")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === "builder"
                ? "bg-white dark:bg-[#0D2B54]/85 text-slate-900 dark:text-white shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Line-by-Line Builder</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("package")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === "package"
                ? "bg-white dark:bg-[#0D2B54]/85 text-slate-900 dark:text-white shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>Update Package ({packageUpdates.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("skills")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === "skills"
                ? "bg-white dark:bg-[#0D2B54]/85 text-slate-900 dark:text-white shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Self-Update Skills ({skills.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("safety")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === "safety"
                ? "bg-white dark:bg-[#0D2B54]/85 text-slate-900 dark:text-white shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Safety &amp; Offline Tools</span>
          </button>
        </div>

        {/* TAB: Update Your Package & VS Code Patch Generator */}
        {activeTab === "package" && (
          <div className="space-y-5">
            <form
              onSubmit={handlePackageUpdate}
              className="rounded-2xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-4 space-y-3"
            >
              <textarea
                value={pkgTopic}
                onChange={(e) => setPkgTopic(e.target.value)}
                rows={2}
                placeholder="Tell Jarvis what new topic, rule, or npm package to learn (e.g. 'Learn Pandas Excel automation' or 'Add zod form validation package')..."
                className="w-full resize-none bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-sky-200/70 dark:border-sky-400/14">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Saves knowledge immediately to Jarvis&rsquo;s brain and generates a downloadable VS Code patch file.
                </span>
                <button
                  type="submit"
                  disabled={!pkgTopic.trim() || isUpdatingPkg}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                >
                  <Package className="w-4 h-4" />
                  <span>{isUpdatingPkg ? "Updating package..." : "Update package"}</span>
                </button>
              </div>
            </form>

            {pkgError && (
              <div className="rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-800 dark:text-red-200">
                {pkgError}
              </div>
            )}

            {latestPkg && (
              <section className="rounded-2xl border border-emerald-500/35 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      Saved to brain · Target file: {latestPkg.targetFilePath}
                    </div>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                      {latestPkg.topic}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        latestPkg.targetFilePath.split("/").pop() || "patch.ts",
                        latestPkg.codePatch,
                        "text/typescript;charset=utf-8"
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download patch for VS Code</span>
                  </button>
                </div>

                <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  {latestPkg.knowledgeNote || latestPkg.summary}
                </p>

                {latestPkg.installCommand && (
                  <div className="rounded-lg bg-slate-100 dark:bg-white/[0.05] px-3 py-2 font-mono text-xs text-slate-800 dark:text-slate-200">
                    VS Code Terminal: {latestPkg.installCommand}
                  </div>
                )}

                {latestPkg.codePatch && (
                  <pre className="p-3.5 rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 overflow-x-auto text-xs font-mono leading-relaxed text-slate-800 dark:text-slate-200">
                    <code>{latestPkg.codePatch}</code>
                  </pre>
                )}
              </section>
            )}

            {packageUpdates.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Learned package updates
                </h2>
                <div className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md divide-y divide-slate-200/80 dark:divide-white/[0.06]">
                  {packageUpdates.map((pkg) => (
                    <div key={pkg.id} className="px-4 py-3 flex items-start justify-between gap-4">
                      <button
                        type="button"
                        onClick={() => setLatestPkg(pkg)}
                        className="text-left min-w-0"
                      >
                        <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                          {pkg.topic}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {pkg.targetFilePath} · {pkg.summary}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePackageUpdate(pkg.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                        aria-label={`Remove ${pkg.topic}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
            {installedPackages && Object.keys(installedPackages.dependencies).length > 0 && (
              <section className="space-y-2.5">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Installed runtime packages (package.json)
                </h2>
                <div className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {Object.entries(installedPackages.dependencies).map(([pkgName, pkgVersion]) => (
                    <div
                      key={pkgName}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-sky-200/70 dark:border-sky-400/15 bg-slate-50/70 dark:bg-white/[0.03]"
                    >
                      <span className="font-mono text-xs text-slate-800 dark:text-sky-100 truncate">
                        {pkgName}
                      </span>
                      <span className="font-mono text-[11px] text-sky-600 dark:text-sky-400 shrink-0">
                        {pkgVersion}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {/* TAB 1: Open-Source Line-by-Line Code Builder */}
        {activeTab === "builder" && (
          <div className="space-y-5">
            <form
              onSubmit={handleBuildCode}
              className="rounded-2xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-4 space-y-3"
            >
              <textarea
                value={buildPrompt}
                onChange={(e) => setBuildPrompt(e.target.value)}
                rows={2}
                placeholder="Describe what you want to build (e.g. REST API with Express & Zod validation, or Python script to read CSV and plot totals)..."
                className="w-full resize-none bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-sky-200/70 dark:border-sky-400/14">
                <select
                  value={codeLang}
                  onChange={(e) => setCodeLang(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-slate-50 dark:bg-white/[0.04] text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                  aria-label="Programming language"
                >
                  {CODE_LANGUAGES.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={!buildPrompt.trim() || isBuilding}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                >
                  <Code2 className="w-4 h-4" />
                  <span>{isBuilding ? "Building code..." : "Build & explain line by line"}</span>
                </button>
              </div>
            </form>

            {buildError && (
              <div className="rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-800 dark:text-red-200">
                {buildError}
              </div>
            )}

            {buildResult && (
              <section className="rounded-2xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
                      {buildResult.language} · Open-source grounded walkthrough
                    </div>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                      {buildResult.title}
                    </h2>
                    {buildResult.summary && (
                      <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                        {buildResult.summary}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSpeakSummary(buildResult.summary)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Listen</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => copyText(buildResult.code, "built")}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
                    >
                      {copiedBuilt ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedBuilt ? "Copied" : "Copy code"}</span>
                    </button>
                  </div>
                </div>

                {/* Full copyable code */}
                {buildResult.code && (
                  <div className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 overflow-hidden">
                    <div className="px-3 py-1.5 border-b border-sky-200/80 dark:border-sky-400/20 text-xs font-mono text-slate-500 dark:text-slate-400">
                      {buildResult.language}
                    </div>
                    <pre className="p-3.5 overflow-x-auto text-xs font-mono leading-relaxed text-slate-800 dark:text-slate-200">
                      <code>{buildResult.code}</code>
                    </pre>
                  </div>
                )}

                {/* Line-by-line explanation table */}
                {buildResult.lineByLine.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Line-by-line explanation
                    </h3>
                    <div className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 divide-y divide-slate-200/80 dark:divide-white/[0.06] overflow-hidden">
                      {buildResult.lineByLine.map((entry, idx) => (
                        <div
                          key={idx}
                          className="grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-4 px-4 py-3 text-xs"
                        >
                          <div className="md:col-span-5 flex items-start gap-2.5 min-w-0">
                            <span className="font-mono tabular-nums text-slate-400 select-none shrink-0">
                              {String(idx + 1).padStart(2, "0")}
                            </span>
                            <code className="font-mono text-slate-900 dark:text-slate-100 break-all">
                              {entry.line}
                            </code>
                          </div>
                          <div className="md:col-span-7 text-slate-600 dark:text-slate-300 leading-relaxed">
                            {entry.explanation}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Open-source references */}
                {buildResult.references.length > 0 && (
                  <div className="pt-3 border-t border-sky-200/70 dark:border-sky-400/14 space-y-2">
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Open-source docs &amp; references
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-2">
                      {buildResult.references.slice(0, 6).map((ref, idx) => (
                        <a
                          key={`${ref.url}-${idx}`}
                          href={ref.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 hover:underline max-w-[280px] truncate"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span className="truncate">
                            {ref.title || ref.url.replace(/^https?:\/\//, "")}
                          </span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}
          </div>
        )}

        {/* TAB 2: Safe Self-Update Custom Skills */}
        {activeTab === "skills" && (
          <div className="space-y-5">
            <form
              onSubmit={handleGenerateSkill}
              className="rounded-2xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-4 space-y-3"
            >
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={2}
                placeholder="Example: When I say 'study break', remind me to drink water, stand up, and stretch my shoulders for 3 minutes..."
                className="w-full resize-none bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-sky-200/70 dark:border-sky-400/14">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  All updates require your explicit approval before activation.
                </span>
                <button
                  type="submit"
                  disabled={!prompt.trim() || isGenerating}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                >
                  <Code2 className="w-4 h-4" />
                  <span>{isGenerating ? "Drafting update..." : "Draft self-update"}</span>
                </button>
              </div>
            </form>

            {error && (
              <div className="rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-800 dark:text-red-200">
                {error}
              </div>
            )}

            {draft && (
              <section className="rounded-2xl border border-blue-500/40 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
                      Pending review · Self-update draft
                    </div>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                      {draft.name}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                      {draft.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSpeakSummary(draft.summary)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Speak</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-sky-200/70 dark:border-sky-400/14">
                    <div className="text-slate-500 dark:text-slate-400">Voice trigger</div>
                    <div className="font-mono font-medium text-slate-900 dark:text-white mt-1">
                      &ldquo;{draft.triggerPhrase}&rdquo;
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-sky-200/70 dark:border-sky-400/14">
                    <div className="text-slate-500 dark:text-slate-400">Action type</div>
                    <div className="font-mono font-medium text-slate-900 dark:text-white mt-1">
                      {draft.actionType}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-sky-200/70 dark:border-sky-400/14">
                    <div className="text-slate-500 dark:text-slate-400">Output / target</div>
                    <div className="text-slate-900 dark:text-white mt-1 truncate" title={draft.actionValue}>
                      {draft.actionValue}
                    </div>
                  </div>
                </div>

                {draft.codeSnippet && (
                  <div className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 overflow-hidden">
                    <div className="flex items-center justify-between px-3 py-1.5 border-b border-sky-200/80 dark:border-sky-400/20 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono">skill.ts</span>
                      <button
                        type="button"
                        onClick={() => copyText(draft.codeSnippet, "draft")}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                      >
                        {copiedDraft ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedDraft ? "Copied" : "Copy"}</span>
                      </button>
                    </div>
                    <pre className="p-3 overflow-x-auto text-xs font-mono leading-relaxed text-slate-800 dark:text-slate-200">
                      <code>{draft.codeSnippet}</code>
                    </pre>
                  </div>
                )}

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleApproveDraft}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-emerald-600 text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Approve &amp; apply to Jarvis</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraft(null)}
                    className="px-4 py-2 rounded-lg text-sm font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    Discard
                  </button>
                </div>
              </section>
            )}

            <section className="space-y-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Installed custom skills
              </h2>

              <div className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md divide-y divide-slate-200/80 dark:divide-white/[0.06]">
                {skills.length === 0 ? (
                  <div className="px-6 py-12 text-center space-y-1.5">
                    <Code2 className="w-6 h-6 text-slate-400 mx-auto" />
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                      No custom skills installed yet
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Draft a new voice skill above and approve it to expand what Jarvis can run locally.
                    </p>
                  </div>
                ) : (
                  skills.map((skill) => (
                    <div key={skill.id} className="px-4 py-4 space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 dark:text-white">
                            {skill.name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Say &ldquo;<span className="font-mono">{skill.triggerPhrase}</span>&rdquo; · {skill.actionType} · v{skill.version}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => onTestSkill(skill)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
                          >
                            <Play className="w-3 h-3" />
                            <span>Run</span>
                          </button>

                          <button
                            type="button"
                            role="switch"
                            aria-checked={skill.enabled}
                            onClick={() => onToggleSkill(skill.id)}
                            className={`relative w-10 h-5 rounded-full transition-colors shrink-0 ${
                              skill.enabled
                                ? "bg-blue-600"
                                : "bg-slate-300 dark:bg-white/[0.15]"
                            }`}
                          >
                            <span
                              className={`block w-3.5 h-3.5 rounded-full bg-white shadow transition-transform ${
                                skill.enabled ? "translate-x-5.5" : "translate-x-1"
                              }`}
                            />
                          </button>

                          <button
                            type="button"
                            onClick={() => onDeleteSkill(skill.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                            aria-label={`Remove ${skill.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      {skill.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {skill.description}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        )}

        {/* TAB 4: OpenUltron-Inspired Safety Scanner & Zero-Quota Offline Tools */}
        {activeTab === "safety" && (
          <div className="space-y-6">
            <section className="rounded-2xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-5 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Offline Code, Script &amp; Link Safety Scanner
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  Paste any GitHub snippet, PowerShell/Python command, `.env` draft, or link to scan 100% locally before running or sharing. Automatically detects accidental API keys, risky shell pipes, and unsafe URLs with zero AI quota.
                </p>
              </div>
              <textarea
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                rows={5}
                placeholder="Paste code, script, URL, or prompt text to scan locally..."
                className="w-full rounded-xl border border-sky-200/85 dark:border-sky-400/22 bg-slate-50 dark:bg-white/[0.03] px-3.5 py-2.5 text-xs font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 resize-y"
              />
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={!scanInput.trim()}
                  onClick={() => {
                    const report = scanSnippetForSafety(scanInput);
                    const mask = redactSensitiveText(scanInput);
                    setScanReport(report);
                    setRedactedOutput(mask.count > 0 ? mask.sanitized : null);
                    onSpeakSummary(report.summary);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-40 transition-colors"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Scan locally</span>
                </button>
                {redactedOutput && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(redactedOutput);
                        setCopiedSafeText(true);
                        setTimeout(() => setCopiedSafeText(false), 1500);
                      } catch {
                        // Ignore clipboard failures
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
                  >
                    {copiedSafeText ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedSafeText ? "Copied masked text" : "Copy secret-free text"}</span>
                  </button>
                )}
              </div>

              {scanReport && (
                <div className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      Risk level: {scanReport.riskLevel}
                    </span>
                    <button
                      type="button"
                      onClick={() => onSpeakSummary(scanReport.summary)}
                      className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Speak result</span>
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{scanReport.summary}</p>
                  {scanReport.findings.length > 0 && (
                    <ul className="space-y-1.5 pt-1 text-xs text-slate-700 dark:text-slate-200">
                      {scanReport.findings.map((f, idx) => (
                        <li key={idx} className="rounded-lg border border-sky-200/70 dark:border-sky-400/15 px-3 py-2">
                          <span className="font-semibold">[{f.severity.toUpperCase()}] {f.label}:</span>{" "}
                          <span className="text-slate-600 dark:text-slate-300">{f.detail}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-5 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Zero-Quota Offline Utilities (Also works by voice)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Run unit &amp; Tamil Nadu land conversions (cent, ground, acre, sq ft), SHA-256 hashes, Base64 encode/decode, JSON checks, and word counts locally.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  "convert 5 cent to sqft",
                  "convert 10 km to miles",
                  "convert 5 lakh to thousand",
                  "sha256 hello jarvis",
                  "base64 encode Sudharsan",
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={async () => {
                      setUtilityInput(sample);
                      const res = await tryRunLocalUltronUtility(sample);
                      if (res) {
                        setUtilityOutput(res);
                        onSpeakSummary(res.spokenSummary);
                      }
                    }}
                    className="px-2.5 py-1 rounded-md text-[11px] font-mono border border-sky-200/80 dark:border-sky-400/20 text-slate-700 dark:text-slate-200 hover:border-blue-400"
                  >
                    {sample}
                  </button>
                ))}
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={utilityInput}
                  onChange={(e) => setUtilityInput(e.target.value)}
                  placeholder="Try: convert 3 ground to sqft | sha256 my text | format json {&quot;a&quot;:1}"
                  className="flex-1 px-3.5 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-slate-50 dark:bg-white/[0.03] text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const res = await tryRunLocalUltronUtility(utilityInput);
                    if (res) {
                      setUtilityOutput(res);
                      onSpeakSummary(res.spokenSummary);
                    } else {
                      setUtilityOutput({
                        title: "Try a utility format",
                        spokenSummary: "Use convert, sha256, base64 encode, format json, or word count.",
                        highlights: [
                          "convert 5 cent to sqft | convert 25 kg to pounds | convert 37 c to f",
                          "sha256 hello | base64 encode hello | word count some text | format json {\"ok\":true}",
                        ],
                      });
                    }
                  }}
                  className="px-4 py-2 rounded-lg text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
                >
                  Run offline
                </button>
              </div>
              {utilityOutput && (
                <div className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 p-4 space-y-1.5">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">{utilityOutput.title}</div>
                  {utilityOutput.highlights.map((line, i) => (
                    <div key={i} className="text-xs font-mono text-slate-700 dark:text-slate-200 break-all">
                      {line}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
