import { useRef, useState } from "react";
import {
  Download,
  ExternalLink,
  FileSearch,
  FileUp,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Volume2,
} from "lucide-react";
import { downloadTextFile } from "../lib/storage";
import type { ResearchReport, SupportedLang } from "../types/jarvis";

interface ResearchVaultViewProps {
  reports: ResearchReport[];
  language: SupportedLang;
  onSaveReport: (report: Omit<ResearchReport, "id" | "createdAt">) => void;
  onDeleteReport: (id: string) => void;
  onSpeakText: (text: string) => void;
}

const MAX_DOC_BYTES = 10 * 1024 * 1024;

function reportToMarkdown(report: ResearchReport): string {
  const findings = report.keyFindings.map((f) => `- ${f}`).join("\n");
  const risks = report.risks.map((r) => `- ${r}`).join("\n");
  const refs = report.sources
    .map((s) => `- ${s.title || s.url} — ${s.url}`)
    .join("\n");

  return [
    `# ${report.title}`,
    "",
    `> Objective: ${report.objective}`,
    report.officialTnreginetOnly ? `> Scope: Official TNREGINET (tnreginet.gov.in)` : "",
    "",
    "## Executive Summary",
    report.executiveSummary,
    "",
    "## Key Findings",
    findings || "- None",
    "",
    "## Detailed Analysis",
    report.detailedAnalysis,
    "",
    "## Source Comparison",
    report.sourceComparison,
    "",
    "## Risks and Limitations",
    risks || "- None",
    "",
    "## Conclusion",
    report.conclusion,
    "",
    "## References",
    refs || "No external references collected.",
    "",
  ]
    .filter((line) => line !== undefined)
    .join("\n");
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const s = String(reader.result || "");
      const idx = s.indexOf(",");
      resolve(idx >= 0 ? s.slice(idx + 1) : s);
    };
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.readAsDataURL(file);
  });
}

export function ResearchVaultView({
  reports,
  language,
  onSaveReport,
  onDeleteReport,
  onSpeakText,
}: ResearchVaultViewProps) {
  const [tab, setTab] = useState<"research" | "vault">("research");

  // Deep Research state
  const [query, setQuery] = useState("");
  const [officialOnly, setOfficialOnly] = useState(false);
  const [researchLoading, setResearchLoading] = useState(false);
  const [researchError, setResearchError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(reports[0]?.id ?? null);

  // Document Vault Q&A state
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docText, setDocText] = useState("");
  const [docQuestion, setDocQuestion] = useState("");
  const [docLoading, setDocLoading] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);
  const [docResult, setDocResult] = useState<{
    fileName: string;
    answer: string;
    keyPoints: string[];
    quotes: string[];
  } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const activeReport =
    reports.find((r) => r.id === selectedId) ?? reports[0] ?? null;

  const runResearch = async () => {
    const clean = query.trim();
    if (!clean || researchLoading) return;
    setResearchLoading(true);
    setResearchError(null);
    try {
      const res = await fetch("/api/jarvis/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: clean,
          officialTnreginetOnly: officialOnly,
          language,
        }),
      });
      const data = (await res.json()) as Partial<ResearchReport> & { error?: string };
      if (!res.ok) throw new Error(data.error || "Research failed.");
      onSaveReport({
        title: data.title || clean,
        objective: data.objective || clean,
        officialTnreginetOnly: Boolean(data.officialTnreginetOnly),
        executiveSummary: data.executiveSummary || "",
        keyFindings: Array.isArray(data.keyFindings) ? data.keyFindings : [],
        detailedAnalysis: data.detailedAnalysis || "",
        sourceComparison: data.sourceComparison || "",
        risks: Array.isArray(data.risks) ? data.risks : [],
        conclusion: data.conclusion || "",
        sources: Array.isArray(data.sources) ? data.sources : [],
      });
      setQuery("");
      setSelectedId(null);
    } catch (err) {
      setResearchError(err instanceof Error ? err.message : "Failed to run research.");
    } finally {
      setResearchLoading(false);
    }
  };

  const handleSelectDoc = async (file: File | null) => {
    setDocError(null);
    setDocResult(null);
    if (!file) {
      setDocFile(null);
      return;
    }
    if (file.size > MAX_DOC_BYTES) {
      setDocError("File must be under 10 MB.");
      return;
    }
    setDocFile(file);
    if (
      file.type.startsWith("text/") ||
      /\.(txt|md|csv|json|py|ts|sql)$/i.test(file.name)
    ) {
      const txt = await file.text();
      setDocText(txt);
    }
  };

  const runDocQa = async () => {
    const q = docQuestion.trim();
    if (!q || docLoading) return;
    if (!docFile && !docText.trim()) {
      setDocError("Upload a PDF/TXT/CSV/MD file or paste document text first.");
      return;
    }
    setDocLoading(true);
    setDocError(null);
    try {
      const isPdf =
        docFile &&
        (docFile.type === "application/pdf" || /\.pdf$/i.test(docFile.name));
      let payload: Record<string, string> = {
        question: q,
        fileName: docFile?.name || "Pasted document",
        language,
      };
      if (isPdf && docFile) {
        payload = {
          ...payload,
          mimeType: "application/pdf",
          documentBase64: await fileToBase64(docFile),
        };
      } else {
        payload = {
          ...payload,
          documentText: docText.trim(),
        };
      }

      const res = await fetch("/api/jarvis/document-qa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        fileName?: string;
        answer?: string;
        keyPoints?: string[];
        quotes?: string[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Document Q&A failed.");
      setDocResult({
        fileName: data.fileName || docFile?.name || "Document",
        answer: data.answer || "",
        keyPoints: Array.isArray(data.keyPoints) ? data.keyPoints : [],
        quotes: Array.isArray(data.quotes) ? data.quotes : [],
      });
    } catch (err) {
      setDocError(err instanceof Error ? err.message : "Could not analyze document.");
    } finally {
      setDocLoading(false);
    }
  };

  const exportReport = (report: ResearchReport, fmt: "md" | "txt") => {
    const slug = report.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "jarvis-report";
    const md = reportToMarkdown(report);
    const content = fmt === "md" ? md : md.replace(/^#+\s*/gm, "").replace(/^>\s*/gm, "");
    downloadTextFile(
      `${slug}.${fmt}`,
      content,
      fmt === "md" ? "text/markdown;charset=utf-8" : "text/plain;charset=utf-8"
    );
  };

  return (
    <div className="h-full overflow-y-auto px-4 md:px-6 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <FileSearch className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Research &amp; Document Vault
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Brought over from your Ollama_Friday_ai repo: exportable web research reports &amp; PDF/TXT document Q&amp;A.
              </p>
            </div>
          </div>

          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setTab("research")}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
                tab === "research"
                  ? "bg-blue-600 text-white border-blue-600"
                  : "border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-300"
              }`}
            >
              Deep Research Reports
            </button>
            <button
              type="button"
              onClick={() => setTab("vault")}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
                tab === "vault"
                  ? "bg-blue-600 text-white border-blue-600"
                  : "border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-300"
              }`}
            >
              Document Vault Q&amp;A
            </button>
          </div>
        </div>

        {tab === "research" ? (
          <>
            <section className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#061630]/70 backdrop-blur-md p-5 space-y-4">
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") runResearch();
                  }}
                  placeholder="e.g., EV market trends in India 2026 or EC application rules on TNREGINET"
                  className="flex-1 px-3.5 py-2.5 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 text-sm text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={runResearch}
                  disabled={researchLoading || !query.trim()}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium disabled:opacity-50 shrink-0"
                >
                  <Search className="w-4 h-4" />
                  <span>{researchLoading ? "Researching..." : "Generate Report"}</span>
                </button>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={officialOnly}
                  onChange={(e) => setOfficialOnly(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                <span>Official TNREGINET mode (prioritize site:tnreginet.gov.in)</span>
              </label>
              {researchError && (
                <div className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 rounded-lg px-3.5 py-2">
                  {researchError}
                </div>
              )}
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-4 space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
                  Reports ({reports.length})
                </div>
                {reports.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-white/[0.1] p-5 text-sm text-slate-500 dark:text-slate-400">
                    Run your first deep research query to create a downloadable Markdown or TXT report.
                  </div>
                ) : (
                  reports.map((r) => (
                    <div
                      key={r.id}
                      onClick={() => setSelectedId(r.id)}
                      className={`rounded-xl border p-3.5 cursor-pointer transition-colors ${
                        activeReport?.id === r.id
                          ? "border-blue-500/50 bg-blue-50/60 dark:bg-blue-500/10"
                          : "border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#061630]/70 backdrop-blur-md"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                            {r.title}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {r.officialTnreginetOnly ? "TNREGINET Official" : "Web Research"} ·{" "}
                            {r.sources.length} sources
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteReport(r.id);
                          }}
                          className="p-1 text-slate-400 hover:text-red-500 rounded"
                          aria-label={`Delete ${r.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="lg:col-span-8">
                {activeReport ? (
                  <article className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#061630]/70 backdrop-blur-md p-5 md:p-6 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                          {activeReport.title}
                        </h2>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {activeReport.officialTnreginetOnly
                            ? "Official TNREGINET public information"
                            : "Public web research"}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => onSpeakText(activeReport.executiveSummary)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-sky-200/85 dark:border-sky-400/22 text-xs font-medium text-slate-700 dark:text-slate-200"
                        >
                          <Volume2 className="w-3.5 h-3.5" /> Listen
                        </button>
                        <button
                          type="button"
                          onClick={() => exportReport(activeReport, "md")}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-sky-200/85 dark:border-sky-400/22 text-xs font-medium text-slate-700 dark:text-slate-200"
                        >
                          <Download className="w-3.5 h-3.5" /> .MD
                        </button>
                        <button
                          type="button"
                          onClick={() => exportReport(activeReport, "txt")}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-sky-200/85 dark:border-sky-400/22 text-xs font-medium text-slate-700 dark:text-slate-200"
                        >
                          <Download className="w-3.5 h-3.5" /> .TXT
                        </button>
                      </div>
                    </div>

                    <div className="space-y-3 text-sm text-slate-700 dark:text-slate-200">
                      <div>
                        <h3 className="text-xs font-semibold uppercase text-slate-500 mb-1">Executive Summary</h3>
                        <p className="leading-relaxed">{activeReport.executiveSummary}</p>
                      </div>
                      {activeReport.keyFindings.length > 0 && (
                        <div>
                          <h3 className="text-xs font-semibold uppercase text-slate-500 mb-1">Key Findings</h3>
                          <ul className="space-y-1">
                            {activeReport.keyFindings.map((f, i) => (
                              <li key={i}>• {f}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      <div>
                        <h3 className="text-xs font-semibold uppercase text-slate-500 mb-1">Detailed Analysis</h3>
                        <p className="leading-relaxed whitespace-pre-line">{activeReport.detailedAnalysis}</p>
                      </div>
                      {activeReport.sourceComparison && (
                        <div>
                          <h3 className="text-xs font-semibold uppercase text-slate-500 mb-1">Source Comparison</h3>
                          <p className="leading-relaxed">{activeReport.sourceComparison}</p>
                        </div>
                      )}
                      {activeReport.risks.length > 0 && (
                        <div>
                          <h3 className="text-xs font-semibold uppercase text-slate-500 mb-1">Risks &amp; Limitations</h3>
                          <ul className="space-y-1 text-slate-600 dark:text-slate-300">
                            {activeReport.risks.map((r, i) => (
                              <li key={i}>• {r}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      <div>
                        <h3 className="text-xs font-semibold uppercase text-slate-500 mb-1">Conclusion</h3>
                        <p className="leading-relaxed">{activeReport.conclusion}</p>
                      </div>
                    </div>

                    {activeReport.sources.length > 0 && (
                      <div className="pt-3 border-t border-slate-100 dark:border-white/[0.06] space-y-1.5">
                        <div className="text-xs font-semibold text-slate-500">References</div>
                        <div className="flex flex-wrap gap-2">
                          {activeReport.sources.map((s, i) => (
                            <a
                              key={i}
                              href={s.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F0F7FF]/80 dark:bg-[#041026]/78 border border-sky-200/80 dark:border-sky-400/20 text-xs text-slate-600 dark:text-slate-300 hover:text-blue-600"
                            >
                              <span className="truncate max-w-[200px]">{s.title || s.url}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </article>
                ) : (
                  <div className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#061630]/70 backdrop-blur-md p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    Structured research reports with cited sources and .MD / .TXT downloads appear here.
                  </div>
                )}
              </div>
            </div>
          </>
        ) : (
          <section className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#061630]/70 backdrop-blur-md p-5 space-y-4">
            <div
              onClick={() => fileRef.current?.click()}
              className="rounded-xl border border-dashed border-sky-300/80 dark:border-sky-400/30 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 p-6 text-center cursor-pointer hover:border-blue-500/60"
            >
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.txt,.md,.csv,.json,.py,.ts,.sql,application/pdf,text/*"
                className="hidden"
                onChange={(e) => handleSelectDoc(e.target.files?.[0] ?? null)}
              />
              <FileUp className="w-6 h-6 mx-auto text-slate-400 mb-2" />
              <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                {docFile
                  ? `${docFile.name} (${(docFile.size / 1024).toFixed(0)} KB)`
                  : "Upload PDF, TXT, CSV, MD, or code file (max 10 MB)"}
              </div>
            </div>

            {(!docFile || !/\.pdf$/i.test(docFile.name)) && (
              <textarea
                rows={4}
                value={docText}
                onChange={(e) => setDocText(e.target.value)}
                placeholder="Or paste document text, land deed clauses, notes, or CSV rows directly here..."
                className="w-full px-3.5 py-2.5 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 text-sm text-slate-900 dark:text-white"
              />
            )}

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={docQuestion}
                onChange={(e) => setDocQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") runDocQa();
                }}
                placeholder="Ask a question about this document..."
                className="flex-1 px-3.5 py-2.5 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 text-sm text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={runDocQa}
                disabled={docLoading || !docQuestion.trim()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium disabled:opacity-50 shrink-0"
              >
                <Sparkles className="w-4 h-4" />
                <span>{docLoading ? "Reading..." : "Ask Document"}</span>
              </button>
            </div>

            {docError && (
              <div className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 rounded-lg px-3.5 py-2">
                {docError}
              </div>
            )}

            {docResult && (
              <div className="rounded-xl border border-sky-200/75 dark:border-sky-400/18 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                    Answer from {docResult.fileName}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSpeakText(docResult.answer)}
                    className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300 hover:underline"
                  >
                    <Volume2 className="w-3.5 h-3.5" /> Read aloud
                  </button>
                </div>
                <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                  {docResult.answer}
                </p>
                {docResult.keyPoints.length > 0 && (
                  <ul className="text-sm text-slate-700 dark:text-slate-300 space-y-1">
                    {docResult.keyPoints.map((pt, i) => (
                      <li key={i}>• {pt}</li>
                    ))}
                  </ul>
                )}
                {docResult.quotes.length > 0 && (
                  <div className="space-y-1 pt-2 border-t border-sky-200/80 dark:border-sky-400/20">
                    <div className="text-[11px] font-semibold text-slate-500">Relevant excerpts</div>
                    {docResult.quotes.map((qt, i) => (
                      <div key={i} className="text-xs italic text-slate-600 dark:text-slate-400">
                        &ldquo;{qt}&rdquo;
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
