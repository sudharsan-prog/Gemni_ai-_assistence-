import { useRef } from "react";
import {
  ArrowRight,
  Briefcase,
  CloudSun,
  ExternalLink,
  HeartPulse,
  Mail,
  Phone,
  PlaySquare,
  ScanSearch,
  ShoppingBag,
  Upload,
  Volume2,
  X,
} from "lucide-react";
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
    <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#131720] p-5 text-left transition-all">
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
                className="w-full sm:w-32 h-28 object-cover rounded-xl border border-slate-200 dark:border-white/[0.08] shrink-0"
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
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors"
            >
              <span>Open camera</span>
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
                    className="p-3 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.02] hover:border-slate-300 dark:hover:border-white/[0.2] transition-colors space-y-1"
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
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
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

      {/* Phone Call Dialer Card */}
      {card.kind === "call" && (
        <div>
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Phone className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {card.matchedFromContacts ? "Saved contact" : "Direct dial"}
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

          {card.phone ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
              <span className="font-mono text-lg tabular-nums text-slate-800 dark:text-slate-100">
                {card.phone}
              </span>
              <a
                href={card.telUrl}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium bg-emerald-600 text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
              >
                <Phone className="w-4 h-4" />
                <span>Call now</span>
              </a>
            </div>
          ) : (
            <div className="mt-3 space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                No saved phone number found for &ldquo;{card.recipient}&rdquo;. Add it in Contacts or speak the full number.
              </p>
              <button
                type="button"
                onClick={() => onNavigate("contacts")}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors"
              >
                <span>Open Contacts</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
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
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-white/[0.03] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
            />
            <input
              type="text"
              value={mailDraft.subject}
              onChange={(e) =>
                onUpdateMailDraft({ ...mailDraft, subject: e.target.value })
              }
              placeholder="Subject"
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-white/[0.03] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
            />
          </div>

          <textarea
            value={mailDraft.body}
            onChange={(e) =>
              onUpdateMailDraft({ ...mailDraft, body: e.target.value })
            }
            rows={4}
            placeholder="Paste email text here, or import a .eml / .txt file..."
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-white/[0.03] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 resize-y"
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
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.05] transition-colors whitespace-nowrap shrink-0"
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
