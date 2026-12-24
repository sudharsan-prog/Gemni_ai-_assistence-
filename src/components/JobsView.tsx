import { useMemo, useState } from "react";
import {
  Briefcase,
  Check,
  Copy,
  Download,
  ExternalLink,
  Mic,
  MousePointerClick,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { buildJobPortalLinks, downloadTextFile } from "../lib/storage";
import type { JobApplication, JobStatus } from "../types/jarvis";

interface JobsViewProps {
  applications: JobApplication[];
  onAddApplication: (entry: Omit<JobApplication, "id" | "updatedAt">) => void;
  onUpdateStatus: (id: string, status: JobStatus) => void;
  onDeleteApplication: (id: string) => void;
  onAskVoiceSearch: (prompt: string) => void;
}

const STATUS_OPTIONS: JobStatus[] = [
  "Saved",
  "Applied",
  "Interview",
  "Offer",
  "Rejected",
];

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function JobsView({
  applications,
  onAddApplication,
  onUpdateStatus,
  onDeleteApplication,
  onAskVoiceSearch,
}: JobsViewProps) {
  const [role, setRole] = useState("Software Developer");
  const [location, setLocation] = useState("Remote");
  const [experience, setExperience] = useState<"any" | "fresher" | "mid" | "senior">("any");

  // Save application form
  const [jobTitle, setJobTitle] = useState("");
  const [company, setCompany] = useState("");
  const [jobUrl, setJobUrl] = useState("");
  const [statusFilter, setStatusFilter] = useState<JobStatus | "All">("All");

  // Cursor/Mouse auto-apply script helper state
  const [showApplyHelper, setShowApplyHelper] = useState(false);
  const [candidateName, setCandidateName] = useState("Sudharsan");
  const [candidateEmail, setCandidateEmail] = useState("");
  const [candidatePhone, setCandidatePhone] = useState("");
  const [candidateSkills, setCandidateSkills] = useState("Python, Power BI, SQL");
  const [resumePath, setResumePath] = useState("C:\\Users\\Sudharsan\\Documents\\Resume.pdf");
  const [applyScript, setApplyScript] = useState<{ filename: string; script: string } | null>(null);
  const [buildingScript, setBuildingScript] = useState(false);
  const [scriptError, setScriptError] = useState<string | null>(null);
  const [copiedScript, setCopiedScript] = useState(false);
  const [confirmApplyDownload, setConfirmApplyDownload] = useState(false);

  const portals = useMemo(
    () => buildJobPortalLinks(role, location, experience === "any" ? undefined : experience),
    [role, location, experience]
  );

  const filteredApps = useMemo(() => {
    return applications
      .filter((a) => statusFilter === "All" || a.status === statusFilter)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [applications, statusFilter]);

  const handleSaveJob = (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobTitle.trim() || !company.trim()) return;
    const cleanedUrl = jobUrl.trim();
    const safeUrl = cleanedUrl && isSafeHttpUrl(cleanedUrl) ? cleanedUrl : portals[0].url;
    onAddApplication({
      title: jobTitle.trim(),
      company: company.trim(),
      location: location.trim() || "Unspecified",
      url: safeUrl,
      source: cleanedUrl ? "Direct link" : "LinkedIn search",
      status: "Applied",
    });
    setJobTitle("");
    setCompany("");
    setJobUrl("");
  };

  const handleBuildApplyScript = async (e: React.FormEvent) => {
    e.preventDefault();
    if (buildingScript) return;
    setBuildingScript(true);
    setScriptError(null);
    try {
      const res = await fetch("/api/jarvis/job-apply-script", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          location,
          portalUrl: portals[0]?.url,
          fullName: candidateName,
          email: candidateEmail,
          phone: candidatePhone,
          skills: candidateSkills,
          resumePath,
        }),
      });
      const data = (await res.json()) as {
        filename?: string;
        script?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || `Failed to build script (${res.status})`);
      }
      if (data.script) {
        setApplyScript({
          filename: data.filename || "jarvis-apply-helper.py",
          script: data.script,
        });
        setConfirmApplyDownload(false);
      }
    } catch (err) {
      setScriptError(
        err instanceof Error ? err.message : "Could not generate auto-apply script."
      );
    } finally {
      setBuildingScript(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 md:px-8 py-6">
      <div className="max-w-5xl mx-auto space-y-6 pb-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Jobs &amp; Apply Tracker
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Search live openings across major job boards, open apply pages directly, and track every application locally.
          </p>
        </div>

        {/* Search & open portals */}
        <section className="rounded-2xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <label className="sm:col-span-2 space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Role or skills
              </span>
              <input
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="React Developer, Data Analyst..."
                className="w-full px-3 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-slate-50 dark:bg-white/[0.03] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Location
              </span>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Chennai, Remote..."
                className="w-full px-3 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-slate-50 dark:bg-white/[0.03] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Experience
              </span>
              <select
                value={experience}
                onChange={(e) =>
                  setExperience(e.target.value as "any" | "fresher" | "mid" | "senior")
                }
                className="w-full px-3 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-slate-50 dark:bg-white/[0.03] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              >
                <option value="any">Any level</option>
                <option value="fresher">Fresher / Entry</option>
                <option value="mid">Mid-level</option>
                <option value="senior">Senior</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            {portals.map((p) => (
              <a
                key={p.portal}
                href={p.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 bg-slate-50 dark:bg-white/[0.03] text-slate-800 dark:text-slate-100 hover:border-blue-500/50 hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Apply on {p.portal}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ))}

            <button
              type="button"
              onClick={() =>
                onAskVoiceSearch(
                  `Search for ${experience === "any" ? "" : experience + " "}${role.trim() || "software developer"} jobs in ${location.trim() || "remote"} and give me a spoken summary with direct apply links.`
                )
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Voice summary &amp; live search</span>
            </button>
            <button
              type="button"
              onClick={() => setShowApplyHelper((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
            >
              <MousePointerClick className="w-3.5 h-3.5" />
              <span>{showApplyHelper ? "Hide cursor auto-apply helper" : "Cursor auto-apply script"}</span>
            </button>
          </div>
        </section>

        {/* Cursor/Mouse Local Auto-Apply Script Helper */}
        {showApplyHelper && (
          <section className="rounded-2xl border border-blue-500/35 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-5 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Local cursor &amp; mouse auto-apply assistant (Python)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Web browsers cannot take control of your Windows mouse cursor on external job portals for security. Generate this safe local <code className="font-mono">pyautogui</code> script to run in VS Code—move your mouse to the top-left corner anytime to stop immediately, and review before clicking Submit.
              </p>
            </div>

            <form onSubmit={handleBuildApplyScript} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <input
                type="text"
                value={candidateName}
                onChange={(e) => setCandidateName(e.target.value)}
                placeholder="Full name"
                className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-sky-200/80 dark:border-sky-400/20 text-xs text-slate-900 dark:text-slate-100"
              />
              <input
                type="email"
                value={candidateEmail}
                onChange={(e) => setCandidateEmail(e.target.value)}
                placeholder="Email address"
                className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-sky-200/80 dark:border-sky-400/20 text-xs text-slate-900 dark:text-slate-100"
              />
              <input
                type="tel"
                value={candidatePhone}
                onChange={(e) => setCandidatePhone(e.target.value)}
                placeholder="Phone number"
                className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-sky-200/80 dark:border-sky-400/20 font-mono text-xs text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={candidateSkills}
                onChange={(e) => setCandidateSkills(e.target.value)}
                placeholder="Key skills (Python, Power BI, SQL...)"
                className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-sky-200/80 dark:border-sky-400/20 text-xs text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={resumePath}
                onChange={(e) => setResumePath(e.target.value)}
                placeholder="Resume PDF path on Windows"
                className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-sky-200/80 dark:border-sky-400/20 font-mono text-xs text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={buildingScript}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40 transition-colors"
              >
                <MousePointerClick className="w-3.5 h-3.5" />
                <span>{buildingScript ? "Building..." : "Generate Python script"}</span>
              </button>
            </form>

            {scriptError && (
              <p className="text-xs text-red-600 dark:text-red-400">{scriptError}</p>
            )}

            {applyScript && (
              <div className="space-y-3">
                <label className="flex items-center gap-2 rounded-lg border border-sky-200/80 dark:border-sky-400/20 bg-[#F0F7FF]/70 dark:bg-[#041026]/65 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmApplyDownload}
                    onChange={(e) => setConfirmApplyDownload(e.target.checked)}
                    className="rounded border-sky-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>I reviewed the script below and confirm downloading it to run locally.</span>
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!confirmApplyDownload}
                    onClick={() =>
                      downloadTextFile(
                        applyScript.filename,
                        applyScript.script,
                        "text/x-python;charset=utf-8"
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-40"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download {applyScript.filename}</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(applyScript.script);
                        setCopiedScript(true);
                        setTimeout(() => setCopiedScript(false), 1500);
                      } catch {
                        // Ignore clipboard failures
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
                  >
                    {copiedScript ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedScript ? "Copied" : "Copy script"}</span>
                  </button>
                </div>
                <pre className="p-3.5 rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 overflow-x-auto text-[11px] font-mono leading-relaxed text-slate-800 dark:text-slate-200 max-h-64">
                  <code>{applyScript.script}</code>
                </pre>
              </div>
            )}
          </section>
        )}

        {/* Track application form */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Saved applications
            </h2>
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {(["All", ...STATUS_OPTIONS] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === st
                      ? "bg-slate-200/90 dark:bg-white/[0.1] text-slate-900 dark:text-white"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <form
            onSubmit={handleSaveJob}
            className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 p-3 rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md"
          >
            <input
              type="text"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              placeholder="Job title"
              className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-sky-200/80 dark:border-sky-400/20 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
            />
            <input
              type="text"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Company name"
              className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-sky-200/80 dark:border-sky-400/20 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
            />
            <input
              type="url"
              value={jobUrl}
              onChange={(e) => setJobUrl(e.target.value)}
              placeholder="Apply URL (optional)"
              className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-sky-200/80 dark:border-sky-400/20 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
            />
            <button
              type="submit"
              disabled={!jobTitle.trim() || !company.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Track job</span>
            </button>
          </form>

          <div className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md divide-y divide-slate-200/80 dark:divide-white/[0.06]">
            {filteredApps.length === 0 ? (
              <div className="px-6 py-12 text-center space-y-1.5">
                <Briefcase className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  No applications logged yet
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Open a portal above to apply, then log the role here to track follow-ups.
                </p>
              </div>
            ) : (
              filteredApps.map((app) => (
                <div
                  key={app.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {app.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                      <span>{app.company}</span>
                      <span aria-hidden="true">·</span>
                      <span>{app.location}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {new Date(app.updatedAt).toLocaleDateString([], {
                          month: "short",
                          day: "numeric",
                        })}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={app.status}
                      onChange={(e) =>
                        onUpdateStatus(app.id, e.target.value as JobStatus)
                      }
                      aria-label={`Status for ${app.title}`}
                      className="px-2.5 py-1.5 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-slate-50 dark:bg-white/[0.04] text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>

                    <a
                      href={app.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Search className="w-3 h-3" />
                      <span>Open apply</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => onDeleteApplication(app.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
                      aria-label={`Delete ${app.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
