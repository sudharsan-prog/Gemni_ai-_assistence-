import { useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Check,
  ChefHat,
  CloudSun,
  Coins,
  Compass,
  Copy,
  Download,
  ExternalLink,
  Film,
  GraduationCap,
  HeartPulse,
  Mail,
  MessageSquare,
  Monitor,
  Newspaper,
  Package,
  Phone,
  PlaySquare,
  ScanSearch,
  ShoppingBag,
  Ticket,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import { downloadTextFile } from "../lib/storage";
import type { AgentCardPayload, LocalEmailDraft, ViewId, WebSource } from "../types/jarvis";

interface AgentActionCardProps {
  card: AgentCardPayload;
  mailDraft: LocalEmailDraft;
  onUpdateMailDraft: (draft: LocalEmailDraft) => void;
  onReadMailDraft: (draft: LocalEmailDraft) => void;
  onSpeakText: (text: string) => void;
  onNavigate: (view: ViewId) => void;
  onDismiss: () => void;
}

function formatLastUpdated(ts?: number): string | null {
  if (!ts || !Number.isFinite(ts)) return null;
  return new Date(ts).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });
}

function SourceLinks({ sources }: { sources: WebSource[] }) {
  if (!sources.length) return null;
  return (
    <div className="mt-4 pt-3 border-t border-slate-200/80 dark:border-white/[0.07] flex flex-wrap gap-x-4 gap-y-2">
      {sources.slice(0, 5).map((src, idx) => (
        <a
          key={`${src.url}-${idx}`}
          href={src.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 hover:underline max-w-[260px] truncate"
        >
          <ExternalLink className="w-3 h-3 shrink-0" />
          <span className="truncate">
            {src.title || src.url.replace(/^https?:\/\//, "")}
          </span>
        </a>
      ))}
    </div>
  );
}

export function AgentActionCard({
  card,
  mailDraft,
  onUpdateMailDraft,
  onReadMailDraft,
  onSpeakText,
  onNavigate,
  onDismiss,
}: AgentActionCardProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [copiedScript, setCopiedScript] = useState(false);
  const [confirmedScript, setConfirmedScript] = useState(false);

  const handleLoadMailFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const subjectMatch = /^Subject:\s*(.*)$/im.exec(text);
    const fromMatch = /^From:\s*(.*)$/im.exec(text);
    const splitIdx = text.indexOf("\n\n");
    const body = splitIdx !== -1 ? text.slice(splitIdx + 2).trim() : text.trim();
    onUpdateMailDraft({
      subject: subjectMatch ? subjectMatch[1].trim() : file.name,
      sender: fromMatch ? fromMatch[1].trim() : "",
      body: body.slice(0, 5000),
    });
    if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <div className="w-full max-w-2xl rounded-2xl border border-sky-200/85 dark:border-sky-400/22 bg-white/78 dark:bg-[#071936]/72 backdrop-blur-md p-5 text-left transition-all">
      {/* Camera Vision Identification Card */}
      {card.kind === "vision" && (
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <ScanSearch className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Camera identification · {card.result.category}
                </div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                  {card.result.objectName}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              aria-label="Close card"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-4">
            {card.result.imagePreview && (
              <img
                src={card.result.imagePreview}
                alt={card.result.objectName}
                className="w-full sm:w-32 h-28 object-cover rounded-xl border border-sky-200/80 dark:border-sky-400/20 shrink-0"
              />
            )}
            <div className="space-y-2 min-w-0">
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {card.result.summary}
              </p>
              {card.result.keyDetails.length > 0 && (
                <ul className="space-y-1 list-disc pl-4 text-xs text-slate-500 dark:text-slate-400">
                  {card.result.keyDetails.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() =>
                onSpeakText(`${card.result.objectName}. ${card.result.summary}`)
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Speak summary</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate("camera")}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors"
            >
              <span>Open camera</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Full Screen Vision End-to-End Card */}
      {card.kind === "screen" && (
        <div className="space-y-3.5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-300 flex items-center justify-center shrink-0">
                <Monitor className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Full Screen Vision · Active workspace
                </div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                  {card.result.activeApp}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              aria-label="Close card"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-4">
            {card.result.imagePreview && (
              <img
                src={card.result.imagePreview}
                alt={card.result.activeApp}
                className="w-full sm:w-40 h-28 object-cover rounded-xl border border-sky-200/80 dark:border-sky-400/20 shrink-0"
              />
            )}
            <div className="space-y-2 min-w-0">
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                {card.result.summary}
              </p>
              {card.result.openedWindowsAndTabs.length > 0 && (
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-medium text-slate-800 dark:text-slate-100">
                    Opened windows &amp; tabs:{" "}
                  </span>
                  {card.result.openedWindowsAndTabs.slice(0, 5).join(" · ")}
                </div>
              )}
              {card.result.runningActivities.length > 0 && (
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-medium text-slate-800 dark:text-slate-100">
                    Running:{" "}
                  </span>
                  {card.result.runningActivities.slice(0, 4).join(" · ")}
                </div>
              )}
            </div>
          </div>

          {card.result.detectedIssuesOrErrors.length > 0 && (
            <div className="pt-2.5 border-t border-slate-200/80 dark:border-white/[0.07] text-xs text-amber-700 dark:text-amber-300">
              <span className="font-medium">Visible issues: </span>
              {card.result.detectedIssuesOrErrors.join(" · ")}
            </div>
          )}

          {card.result.actionableNextSteps.length > 0 && (
            <ol className="pt-2.5 border-t border-slate-200/80 dark:border-white/[0.07] space-y-1 list-decimal pl-4 text-xs text-slate-600 dark:text-slate-300">
              {card.result.actionableNextSteps.slice(0, 3).map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => onSpeakText(card.result.summary)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Speak summary</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate("camera")}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors"
            >
              <span>Open Full Screen Analyzer</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Doctor Health Tips + YouTube Suggestions Card */}
      {card.kind === "health" && (
        <div className="space-y-3.5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <HeartPulse className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Doctor health tips &amp; video summary
                </div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                  {card.topic}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              aria-label="Close card"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
            {card.summary}
          </p>

          {card.tips.length > 0 && (
            <ul className="space-y-1.5 list-disc pl-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {card.tips.map((tip, idx) => (
                <li key={idx}>{tip}</li>
              ))}
            </ul>
          )}

          {card.videos.length > 0 && (
            <div className="pt-3 border-t border-slate-200/80 dark:border-white/[0.07] space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200">
                <PlaySquare className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                <span>Related YouTube videos</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {card.videos.map((vid, idx) => (
                  <a
                    key={`${vid.url}-${idx}`}
                    href={vid.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-3 rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-slate-50/70 dark:bg-white/[0.02] hover:border-slate-300 dark:hover:border-white/[0.2] transition-colors space-y-1"
                  >
                    <div className="text-xs font-medium text-slate-900 dark:text-white">
                      {vid.title}
                    </div>
                    {vid.reason && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                        {vid.reason}
                      </p>
                    )}
                    <div className="inline-flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400">
                      <span>Open on YouTube</span>
                      <ExternalLink className="w-3 h-3" />
                    </div>
                  </a>
                ))}
              </div>
            </div>
          )}

          <div className="pt-2.5 border-t border-slate-200/80 dark:border-white/[0.07] text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            {card.whenToSeeDoctor ? `${card.whenToSeeDoctor} ` : ""}
            General wellness information only; consult a licensed doctor for diagnosis or urgent symptoms.
          </div>

          <SourceLinks sources={card.sources} />
        </div>
      )}

      {/* Tamil Nadu Land Legal Documentation Card */}
      {card.kind === "land" && (
        <div className="space-y-3.5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <BookOpen className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Saved to TN Land Brain
                </div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                  {card.entry.topic}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              aria-label="Close card"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
            {card.entry.summary}
          </p>

          {card.entry.steps.length > 0 && (
            <ol className="space-y-1.5 list-decimal pl-5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {card.entry.steps.slice(0, 6).map((step, idx) => (
                <li key={idx}>{step}</li>
              ))}
            </ol>
          )}

          {card.entry.documentsRequired.length > 0 && (
            <div className="pt-2 border-t border-slate-200/80 dark:border-white/[0.07]">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Required documents
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-200">
                {card.entry.documentsRequired.join(" · ")}
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <a
              href={card.entry.officialPortalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
            >
              <span>{card.entry.officialPortalLabel}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={() => onNavigate("land")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
            >
              <span>Open TN Land Brain</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onSpeakText(`${card.entry.topic}. ${card.entry.summary}`)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Listen</span>
            </button>
          </div>

          {card.entry.videos.length > 0 && (
            <div className="pt-2 border-t border-slate-200/80 dark:border-white/[0.07] flex flex-wrap gap-2">
              {card.entry.videos.slice(0, 3).map((v, idx) => (
                <a
                  key={`${v.url}-${idx}`}
                  href={v.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-sky-200/80 dark:border-sky-400/20 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/[0.2]"
                >
                  <PlaySquare className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                  <span>{v.title}</span>
                </a>
              ))}
            </div>
          )}

          <SourceLinks sources={card.entry.sources} />
        </div>
      )}

      {/* Windows Laptop Multi-Step Automation Card */}
      {card.kind === "windows" && (
        <div className="space-y-3.5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <Monitor className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Windows workflow · {card.plan.appName}
                </div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                  {card.plan.goal}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              aria-label="Close card"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {card.plan.steps.length > 0 && (
            <ol className="space-y-1.5 list-decimal pl-5 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
              {card.plan.steps.map((step, idx) => (
                <li key={idx}>{step}</li>
              ))}
            </ol>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {card.plan.launchUrl && (
              <a
                href={card.plan.launchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{card.plan.launchLabel || `Launch ${card.plan.appName}`}</span>
              </a>
            )}
            {card.plan.scriptCode && (
              <>
                <label className="w-full flex items-center gap-2 rounded-lg border border-sky-200/80 dark:border-sky-400/20 bg-[#F0F7FF]/70 dark:bg-[#041026]/65 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmedScript}
                    onChange={(e) => setConfirmedScript(e.target.checked)}
                    className="rounded border-sky-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>I have reviewed these steps and want to download this local script.</span>
                </label>
                <button
                  type="button"
                  disabled={!confirmedScript}
                  onClick={() => {
                    const ext = card.plan.scriptLanguage === "python" ? "py" : "ps1";
                    downloadTextFile(
                      `jarvis-${card.plan.appName.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "action"}.${ext}`,
                      card.plan.scriptCode,
                      "text/plain;charset=utf-8"
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-40 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    Download .{card.plan.scriptLanguage === "python" ? "py" : "ps1"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(card.plan.scriptCode);
                      setCopiedScript(true);
                      setTimeout(() => setCopiedScript(false), 1500);
                    } catch {
                      // Ignore clipboard failures
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
                >
                  {copiedScript ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedScript ? "Copied" : "Copy script"}</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => onNavigate("windows")}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
            >
              <span>Windows Apps</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Professor Lesson Card */}
      {card.kind === "professor" && (
        <div className="space-y-3.5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <GraduationCap className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Professor Mode · {card.lesson.track} · {card.lesson.level}
                </div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                  {card.lesson.title}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              aria-label="Close card"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
            {card.lesson.summary}
          </p>
          {card.lesson.codeExample && (
            <pre className="p-3 rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 overflow-x-auto text-xs font-mono text-slate-800 dark:text-slate-200">
              <code>{card.lesson.codeExample}</code>
            </pre>
          )}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => onNavigate("professor")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500"
            >
              <span>Open full lesson &amp; quiz</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onSpeakText(`${card.lesson.title}. ${card.lesson.explanation}`)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Listen</span>
            </button>
          </div>
        </div>
      )}

      {/* Package / Knowledge Self-Update Card */}
      {card.kind === "package" && (
        <div className="space-y-3.5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Package className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Package &amp; knowledge updated · {card.update.targetFilePath}
                </div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                  {card.update.topic}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              aria-label="Close card"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
            {card.update.knowledgeNote || card.update.summary}
          </p>
          {card.update.installCommand && (
            <div className="rounded-lg bg-slate-100 dark:bg-white/[0.05] px-3 py-2 font-mono text-xs text-slate-800 dark:text-slate-200">
              {card.update.installCommand}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  card.update.targetFilePath.split("/").pop() || "jarvis-patch.ts",
                  card.update.codePatch,
                  "text/typescript;charset=utf-8"
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download VS Code patch</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate("code")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
            >
              <span>Open Code Studio</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <SourceLinks sources={card.update.sources} />
        </div>
      )}

      {/* Cooking Intel Recipe Card */}
      {card.kind === "cooking" && (
        <div className="space-y-3.5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <ChefHat className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Cooking Intel · {card.recipe.cuisine} · {card.recipe.cookTime}
                </div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                  {card.recipe.title}
                </h2>
              </div>
            </div>
            <button type="button" onClick={onDismiss} className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200" aria-label="Close card">
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">{card.recipe.summary}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => onNavigate("cooking")} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500">
              <span>Open full recipe</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => onSpeakText(`${card.recipe.title}. ${card.recipe.summary}`)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]">
              <Volume2 className="w-3.5 h-3.5" />
              <span>Listen</span>
            </button>
          </div>
        </div>
      )}

      {/* Live Gold & Finance Card */}
      {card.kind === "finance" && (
        <div className="space-y-3.5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Coins className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Live Gold &amp; Silver Spot · INR
                  {card.snapshot.fetchedAt ? ` · Last updated ${formatLastUpdated(card.snapshot.fetchedAt)}` : ""}
                </div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                  22K ₹{card.snapshot.gold22kPerGramInr.toLocaleString("en-IN")}/g · 24K ₹{card.snapshot.gold24kPerGramInr.toLocaleString("en-IN")}/g
                </h2>
              </div>
            </div>
            <button type="button" onClick={onDismiss} className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200" aria-label="Close card">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="rounded-lg bg-[#F0F7FF]/80 dark:bg-[#041026]/78 border border-sky-200/70 dark:border-sky-400/14 p-2.5">
              <div className="text-slate-500">8g Sovereign (22K)</div>
              <div className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                ₹{card.snapshot.gold22kPerSovereign8gInr.toLocaleString("en-IN")}
              </div>
            </div>
            <div className="rounded-lg bg-[#F0F7FF]/80 dark:bg-[#041026]/78 border border-sky-200/70 dark:border-sky-400/14 p-2.5">
              <div className="text-slate-500">Silver / 1g</div>
              <div className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                ₹{card.snapshot.silverPerGramInr.toLocaleString("en-IN")}
              </div>
            </div>
            <div className="rounded-lg bg-[#F0F7FF]/80 dark:bg-[#041026]/78 border border-sky-200/70 dark:border-sky-400/14 p-2.5">
              <div className="text-slate-500">USD / INR</div>
              <div className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                ₹{card.snapshot.usdToInr.toFixed(2)}
              </div>
            </div>
          </div>
          {card.summary && <p className="text-xs text-slate-600 dark:text-slate-300">{card.summary}</p>}
          <button type="button" onClick={() => onNavigate("finance")} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500">
            <span>Open Live Finance &amp; Calculator</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Personal Booking Card */}
      {card.kind === "booking" && (
        <div className="space-y-3.5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <Ticket className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Booking Ready · {card.booking.provider}
                </div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                  {card.booking.title}
                </h2>
              </div>
            </div>
            <button type="button" onClick={onDismiss} className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200" aria-label="Close card">
              <X className="w-4 h-4" />
            </button>
          </div>
          {(card.booking.fromLocation || card.booking.toLocation) && (
            <div className="text-xs text-slate-600 dark:text-slate-300">
              {card.booking.fromLocation || "Current"} → {card.booking.toLocation || "Destination"}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {card.booking.links.map((lk, i) => (
              <a
                key={i}
                href={lk.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500"
              >
                <span>{lk.label}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            ))}
            <button type="button" onClick={() => onNavigate("bookings")} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200">
              <span>Track Bookings</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Trip Planning AI & Google Maps Card */}
      {card.kind === "trip" && (
        <div className="space-y-3.5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-300 flex items-center justify-center shrink-0">
                <Compass className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Google Maps Grounded · {card.plan.places.length} verified places
                </div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                  {card.plan.origin && card.plan.destination
                    ? `${card.plan.origin} → ${card.plan.destination}`
                    : card.plan.query}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              aria-label="Close card"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed line-clamp-4 whitespace-pre-wrap">
            {card.plan.itineraryMarkdown}
          </p>

          {card.plan.places.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {card.plan.places.slice(0, 6).map((pl, i) => (
                <a
                  key={`${pl.url}-${i}`}
                  href={pl.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-sky-200/80 dark:border-sky-400/20 bg-slate-50/70 dark:bg-white/[0.03] text-sky-700 dark:text-sky-300 hover:underline max-w-[230px] truncate"
                >
                  <ExternalLink className="w-3 h-3 shrink-0" />
                  <span className="truncate">{pl.title}</span>
                </a>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => onSpeakText(card.plan.itineraryMarkdown)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Speak plan</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate("trip")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
            >
              <span>Open Trip &amp; Maps</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Video Summarizer Card */}
      {card.kind === "video" && (
        <div className="space-y-3.5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
                <Film className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs text-slate-500 dark:text-slate-400">Video Summary · All 5 languages</div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white truncate">{card.result.title}</h2>
              </div>
            </div>
            <button type="button" onClick={onDismiss} className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200" aria-label="Close card">
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-sm text-slate-700 dark:text-slate-200">{card.result.summaries.en.summary}</p>
          <button type="button" onClick={() => onNavigate("video")} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500">
            <span>View all 5 languages</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Today's News Card */}
      {card.kind === "news" && (
        <div className="space-y-3.5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <Newspaper className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Today&apos;s News Briefing
                  {card.briefing.fetchedAt ? ` · Last updated ${formatLastUpdated(card.briefing.fetchedAt)}` : ""}
                </div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white truncate">{card.briefing.category}</h2>
              </div>
            </div>
            <button type="button" onClick={onDismiss} className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200" aria-label="Close card">
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-sm text-slate-700 dark:text-slate-200">{card.briefing.overview}</p>
          {card.briefing.headlines.length > 0 && (
            <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
              {card.briefing.headlines.slice(0, 4).map((h, i) => (
                <li key={i}>• <strong>{h.title}</strong></li>
              ))}
            </ul>
          )}
          <button type="button" onClick={() => onNavigate("news")} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500">
            <span>Open full news</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Job Search & Direct Apply Links Card */}
      {card.kind === "jobs" && (
        <div className="space-y-3.5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <Briefcase className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Job search · {card.location || "Any location"}
                </div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                  {card.role}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              aria-label="Close card"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {card.summary}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            {card.portals.map((p) => (
              <a
                key={p.portal}
                href={p.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Apply · {p.portal}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ))}
            <button
              type="button"
              onClick={() => onNavigate("jobs")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Open tracker</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <SourceLinks sources={card.sources} />
        </div>
      )}

      {/* Amazon Low-Cost Search Card */}
      {card.kind === "amazon" && (
        <div>
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <ShoppingBag className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {card.marketplace} · Sorted low to high
                </div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                  {card.query}
                  {card.maxPrice ? ` under ${card.currency === "USD" ? "$" : "₹"}${card.maxPrice}` : ""}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              aria-label="Close card"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {card.summary}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <a
              href={card.searchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Open Amazon results</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          <SourceLinks sources={card.sources} />
        </div>
      )}

      {/* Weather & Climate Card */}
      {card.kind === "weather" && (
        <div>
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <CloudSun className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Weather &amp; climate
                  {card.fetchedAt ? ` · Last updated ${formatLastUpdated(card.fetchedAt)}` : ""}
                </div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                  {card.location}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              aria-label="Close card"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {(card.temperature || card.condition || card.humidity || card.wind) && (
            <div className="mt-4 flex flex-wrap items-baseline gap-x-6 gap-y-2 pb-3 border-b border-slate-200/80 dark:border-white/[0.07]">
              {card.temperature && (
                <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                  {card.temperature}
                </span>
              )}
              {card.condition && (
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  {card.condition}
                </span>
              )}
              {card.humidity && (
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  Humidity {card.humidity}
                </span>
              )}
              {card.wind && (
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  Wind {card.wind}
                </span>
              )}
            </div>
          )}

          <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {card.summary}
          </p>

          <SourceLinks sources={card.sources} />
        </div>
      )}

      {/* Phone Call Dialer & iOS Briefing Card */}
      {card.kind === "call" && (
        <div className="space-y-3.5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Phone className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {card.briefingText
                    ? "iOS briefing call"
                    : card.matchedFromContacts
                    ? "Saved contact"
                    : "Direct dial"}
                  {card.relationship ? ` · ${card.relationship}` : ""}
                </div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                  {card.recipient}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              aria-label="Close card"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {card.briefingText && (
            <div className="rounded-xl border border-sky-200/75 dark:border-sky-400/18 bg-slate-50/70 dark:bg-white/[0.03] p-3.5 space-y-2">
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                {card.briefingText}
              </p>
              <button
                type="button"
                onClick={() => onSpeakText(card.briefingText!)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Speak pending briefing</span>
              </button>
            </div>
          )}

          {card.phone ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="font-mono text-lg tabular-nums text-slate-800 dark:text-slate-100">
                {card.phone}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {card.smsUrl && (
                  <a
                    href={card.smsUrl}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Send SMS</span>
                  </a>
                )}
                {card.whatsappUrl && (
                  <a
                    href={card.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </a>
                )}
                <a
                  href={card.telUrl}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Call now</span>
                </a>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                No saved phone number found for &ldquo;{card.recipient}&rdquo;. Add your iPhone number in Settings or Contacts to dial directly.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate("contacts")}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors"
                >
                  <span>Open Contacts</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("settings")}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
                >
                  <span>Set iPhone number</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Local Mail Reader Card */}
      {card.kind === "mail" && (
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-slate-200/70 dark:bg-white/[0.08] text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                <Mail className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Local mail reader · Gmail not connected
                </div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Paste or load an email to read aloud
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              aria-label="Close card"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              value={mailDraft.sender}
              onChange={(e) =>
                onUpdateMailDraft({ ...mailDraft, sender: e.target.value })
              }
              placeholder="From (optional)"
              className="px-3 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-slate-50 dark:bg-white/[0.03] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
            />
            <input
              type="text"
              value={mailDraft.subject}
              onChange={(e) =>
                onUpdateMailDraft({ ...mailDraft, subject: e.target.value })
              }
              placeholder="Subject"
              className="px-3 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-slate-50 dark:bg-white/[0.03] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
            />
          </div>

          <textarea
            value={mailDraft.body}
            onChange={(e) =>
              onUpdateMailDraft({ ...mailDraft, body: e.target.value })
            }
            rows={4}
            placeholder="Paste email text here, or import a .eml / .txt file..."
            className="w-full px-3 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-slate-50 dark:bg-white/[0.03] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 resize-y"
          />

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={!mailDraft.body.trim()}
              onClick={() => onReadMailDraft(mailDraft)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Read &amp; summarize aloud</span>
            </button>

            <input
              ref={fileRef}
              type="file"
              accept=".eml,.txt,text/plain,message/rfc822"
              onChange={handleLoadMailFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.05] transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Load .eml file</span>
            </button>
          </div>
        </div>
      )}

      {/* Structured Rules / Reference Info Card */}
      {card.kind === "info" && (
        <div>
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {card.category}
              </div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {card.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              aria-label="Close card"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {card.highlights.length > 0 && (
            <ul className="mt-3 space-y-1.5 list-disc pl-5 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
              {card.highlights.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          )}

          <SourceLinks sources={card.sources} />
        </div>
      )}

      {/* General Action Feedback Card */}
      {card.kind === "action" && (
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-sm font-medium text-slate-900 dark:text-white">
              {card.title}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {card.detail}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {card.navigateTo && (
              <button
                type="button"
                onClick={() => onNavigate(card.navigateTo!)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/[0.08] text-slate-800 dark:text-slate-100 hover:bg-slate-200/80 dark:hover:bg-white/[0.12] transition-colors whitespace-nowrap shrink-0"
              >
                <span>Open</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onDismiss}
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              aria-label="Close card"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
