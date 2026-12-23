import { useState } from "react";
import {
  Check,
  Code2,
  Copy,
  Play,
  Plus,
  Trash2,
  Volume2,
} from "lucide-react";
import type { CustomSkill } from "../types/jarvis";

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
  onApplySkill: (skill: Omit<CustomSkill, "id" | "version" | "updatedAt" | "enabled">) => void;
  onToggleSkill: (id: string) => void;
  onDeleteSkill: (id: string) => void;
  onTestSkill: (skill: CustomSkill) => void;
  onSpeakSummary: (text: string) => void;
}

export function CodeStudioView({
  skills,
  onApplySkill,
  onToggleSkill,
  onDeleteSkill,
  onTestSkill,
  onSpeakSummary,
}: CodeStudioViewProps) {
  const [prompt, setPrompt] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<DraftSkill | null>(null);
  const [copiedDraft, setCopiedDraft] = useState(false);

  const handleGenerate = async (e: React.FormEvent) => {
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

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedDraft(true);
      setTimeout(() => setCopiedDraft(false), 1600);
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

  return (
    <div className="h-full overflow-y-auto px-4 md:px-8 py-6">
      <div className="max-w-4xl mx-auto space-y-6 pb-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Self-Update &amp; Code Studio
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Describe a new voice skill or code snippet. Review the generated update before applying it locally to Jarvis.
          </p>
        </div>

        {/* Request new self-update */}
        <form
          onSubmit={handleGenerate}
          className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#141820] p-4 space-y-3"
        >
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={2}
            placeholder="Example: When I say 'study break', remind me to drink water, stand up, and stretch my shoulders for 3 minutes..."
            className="w-full resize-none bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/80 dark:border-white/[0.06]">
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

        {/* Draft review card */}
        {draft && (
          <section className="rounded-2xl border border-blue-500/40 bg-white dark:bg-[#141820] p-5 space-y-4">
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Speak</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.06]">
                <div className="text-slate-500 dark:text-slate-400">Voice trigger</div>
                <div className="font-mono font-medium text-slate-900 dark:text-white mt-1">
                  &ldquo;{draft.triggerPhrase}&rdquo;
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.06]">
                <div className="text-slate-500 dark:text-slate-400">Action type</div>
                <div className="font-mono font-medium text-slate-900 dark:text-white mt-1">
                  {draft.actionType}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.06]">
                <div className="text-slate-500 dark:text-slate-400">Output / target</div>
                <div className="text-slate-900 dark:text-white mt-1 truncate" title={draft.actionValue}>
                  {draft.actionValue}
                </div>
              </div>
            </div>

            {draft.codeSnippet && (
              <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0B0D11] overflow-hidden">
                <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-200 dark:border-white/[0.08] text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono">skill.ts</span>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(draft.codeSnippet)}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    {copiedDraft ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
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

        {/* Active local custom skills */}
        <section className="space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Installed custom skills
          </h2>

          <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#141820] divide-y divide-slate-200/80 dark:divide-white/[0.06]">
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
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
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
    </div>
  );
}
