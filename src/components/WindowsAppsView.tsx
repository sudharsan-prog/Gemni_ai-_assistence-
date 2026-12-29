import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Check,
  Copy,
  Database,
  Download,
  ExternalLink,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import { downloadTextFile } from "../lib/storage";
import type { WindowsActionPlan } from "../types/jarvis";

interface WindowsAppsViewProps {
  onSpeakSummary: (text: string) => void;
}

const APP_SHORTCUTS: Array<{ name: string; desc: string; url: string }> = [
  { name: "WhatsApp Web", desc: "Open chats & send messages", url: "https://web.whatsapp.com" },
  { name: "VS Code", desc: "Launch local editor", url: "vscode://" },
  { name: "YouTube", desc: "Watch videos & tutorials", url: "https://www.youtube.com" },
  { name: "Spotify", desc: "Music & focus playlists", url: "https://open.spotify.com" },
  { name: "Google Docs", desc: "Write & edit documents", url: "https://docs.google.com" },
  { name: "Google Calendar", desc: "Schedules & reminders", url: "https://calendar.google.com" },
  { name: "Windows Settings", desc: "Open PC system settings", url: "ms-settings:" },
  { name: "Default Mail", desc: "Compose email locally", url: "mailto:" },
];

const EXAMPLE_WORKFLOWS = [
  "Open WhatsApp, go to chat, search Mom, and message her hi mom where are you and send.",
  "Open VS Code, create a new React folder, and run npm install.",
  "Open Calculator and Notepad side by side for monthly expense tracking.",
  "Open Spotify and play calm Tamil instrumental music.",
];

export function WindowsAppsView({ onSpeakSummary }: WindowsAppsViewProps) {
  const [command, setCommand] = useState("");
  const [plan, setPlan] = useState<WindowsActionPlan | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmPlanDownload, setConfirmPlanDownload] = useState(false);
  const [confirmBridgeDownload, setConfirmBridgeDownload] = useState(false);

  // Live Python FastAPI Desktop Agent state
  const [agentOnline, setAgentOnline] = useState<boolean | null>(null);
  const [agentSys, setAgentSys] = useState<{
    cpu_percent?: number | null;
    ram_percent?: number | null;
    disk_percent?: number | null;
    gpu?: string | null;
  } | null>(null);
  const [allowedApps, setAllowedApps] = useState<Array<{ id: string; label: string }>>([]);
  const [approvals, setApprovals] = useState<
    Array<{ id: string; tool_name: string; description: string; arguments: Record<string, unknown>; status: string }>
  >([]);
  const [execLogs, setExecLogs] = useState<
    Array<{ id: number; tool_name: string; risk_level: string; status: string; result_summary: string; duration_ms: number; error?: string | null }>
  >([]);
  const [memoryStats, setMemoryStats] = useState<{
    messages: number;
    conversations: number;
    pending_approvals: number;
    fts_enabled: boolean;
  } | null>(null);
  const [memoryQuery, setMemoryQuery] = useState("");
  const [memoryItems, setMemoryItems] = useState<Array<{ id: number; role: string; content: string }>>([]);
  const [agentNote, setAgentNote] = useState<string | null>(null);

  const refreshAgent = useCallback(async () => {
    try {
      const hRes = await fetch("/api/jarvis/agent/health");
      if (!hRes.ok) {
        setAgentOnline(false);
        return;
      }
      const hData = (await hRes.json()) as {
        ok?: boolean;
        memory?: { messages: number; conversations: number; pending_approvals: number; fts_enabled: boolean };
      };
      if (!hData.ok) {
        setAgentOnline(false);
        return;
      }
      setAgentOnline(true);
      if (hData.memory) setMemoryStats(hData.memory);

      const [sysRes, appsRes, aprRes, logRes] = await Promise.all([
        fetch("/api/jarvis/agent/windows/status"),
        fetch("/api/jarvis/agent/windows/apps"),
        fetch("/api/jarvis/agent/approvals?status=pending"),
        fetch("/api/jarvis/agent/logs?limit=10"),
      ]);
      if (sysRes.ok) setAgentSys(await sysRes.json());
      if (appsRes.ok) {
        const aData = (await appsRes.json()) as { allowed?: Array<{ id: string; label: string }> };
        setAllowedApps(Array.isArray(aData.allowed) ? aData.allowed : []);
      }
      if (aprRes.ok) {
        const pData = (await aprRes.json()) as {
          approvals?: Array<{ id: string; tool_name: string; description: string; arguments: Record<string, unknown>; status: string }>;
        };
        setApprovals(Array.isArray(pData.approvals) ? pData.approvals : []);
      }
      if (logRes.ok) {
        const lData = (await logRes.json()) as {
          logs?: Array<{ id: number; tool_name: string; risk_level: string; status: string; result_summary: string; duration_ms: number; error?: string | null }>;
        };
        setExecLogs(Array.isArray(lData.logs) ? lData.logs : []);
      }
    } catch {
      setAgentOnline(false);
    }
  }, []);

  useEffect(() => {
    void refreshAgent();
  }, [refreshAgent]);

  const runAgentTool = async (tool: string, args: Record<string, unknown> = {}) => {
    setAgentNote(null);
    try {
      const res = await fetch("/api/jarvis/agent/tools/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tool, arguments: args }),
      });
      const data = (await res.json()) as { status?: string; message?: string; error?: string };
      if (data.status === "approval_required") {
        setAgentNote(data.message || `Approval queued for ${tool}.`);
      } else if (data.status === "ok") {
        setAgentNote(`Executed ${tool} successfully.`);
      } else {
        setAgentNote(data.error || `Tool ${tool} returned ${data.status || res.status}.`);
      }
      void refreshAgent();
    } catch {
      setAgentNote("Could not reach Python Desktop Agent.");
    }
  };

  const decideApproval = async (id: string, decision: "approve" | "reject") => {
    try {
      const res = await fetch(`/api/jarvis/agent/approvals/${encodeURIComponent(id)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const data = (await res.json()) as { status?: string };
      setAgentNote(`Approval ${decision === "approve" ? "executed" : "rejected"} (${data.status || res.status}).`);
      void refreshAgent();
    } catch {
      setAgentNote("Approval request failed.");
    }
  };

  const searchMemory = async () => {
    try {
      const res = await fetch(`/api/jarvis/agent/memory/context?q=${encodeURIComponent(memoryQuery)}&limit=8`);
      if (!res.ok) return;
      const data = (await res.json()) as { items?: Array<{ id: number; role: string; content: string }> };
      setMemoryItems(Array.isArray(data.items) ? data.items : []);
    } catch {
      setAgentNote("Memory search failed.");
    }
  };

  const clearMemory = async () => {
    try {
      await fetch("/api/jarvis/agent/memory/conversations/default", { method: "DELETE" });
      setMemoryItems([]);
      setAgentNote("Cleared default SQLite conversation memory.");
      void refreshAgent();
    } catch {
      setAgentNote("Could not clear SQLite memory.");
    }
  };

  const generatePlan = async (text: string) => {
    const cleaned = text.trim();
    if (!cleaned || isLoading) return;

    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/jarvis/windows-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ command: cleaned }),
      });
      const data = (await res.json()) as WindowsActionPlan & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Failed to build Windows plan (${res.status})`);
      }
      setPlan(data);
      setConfirmPlanDownload(false);
      if (data.summary) onSpeakSummary(data.summary);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not generate Windows action plan."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyScript = async () => {
    if (!plan?.scriptCode) return;
    try {
      await navigator.clipboard.writeText(plan.scriptCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownloadScript = () => {
    if (!plan?.scriptCode) return;
    const ext = plan.scriptLanguage === "python" ? "py" : "ps1";
    const safeName = plan.appName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "jarvis-action";
    downloadTextFile(
      `jarvis-${safeName}.${ext}`,
      plan.scriptCode,
      "text/plain;charset=utf-8"
    );
  };

  return (
    <div className="h-full overflow-y-auto px-4 md:px-8 py-6">
      <div className="max-w-5xl mx-auto space-y-6 pb-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Windows Apps &amp; Deep Workflows
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Launch Windows apps directly or describe a multi-step workflow to get a step plan, direct link, and downloadable local PowerShell/Python script.
          </p>
        </div>

        {/* Multi-step workflow command box */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void generatePlan(command);
          }}
          className="rounded-2xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-4 space-y-3"
        >
          <textarea
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            rows={2}
            placeholder="Example: Open WhatsApp, go to chat, search Mom, type 'Hi Mom where are you?' and send..."
            className="w-full resize-none bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-sky-200/70 dark:border-sky-400/14">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Browsers cannot click inside native Windows apps directly — review and run the generated script locally.
            </span>
            <button
              type="submit"
              disabled={!command.trim() || isLoading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              <span>{isLoading ? "Building plan..." : "Plan & build script"}</span>
            </button>
          </div>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {EXAMPLE_WORKFLOWS.map((wf) => (
            <button
              key={wf}
              type="button"
              onClick={() => {
                setCommand(wf);
                void generatePlan(wf);
              }}
              className="px-3 py-1.5 rounded-lg text-[11px] font-medium border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/[0.2] transition-colors"
            >
              {wf}
            </button>
          ))}
        </div>

        {error && (
          <div className="rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-800 dark:text-red-200">
            {error}
          </div>
        )}

        {/* Active generated action plan */}
        {plan && (
          <section className="rounded-2xl border border-blue-500/35 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
                  {plan.appName} · {plan.scriptLanguage === "python" ? "Python" : "PowerShell"} automation
                </div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                  {plan.goal}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onSpeakSummary(plan.summary)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Speak</span>
              </button>
            </div>

            {plan.summary && (
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {plan.summary}
              </p>
            )}

            {plan.steps.length > 0 && (
              <ol className="space-y-1.5 list-decimal pl-5 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {plan.steps.map((s, idx) => (
                  <li key={idx}>{s}</li>
                ))}
              </ol>
            )}

            <label className="flex items-center gap-2 rounded-lg border border-sky-200/80 dark:border-sky-400/20 bg-[#F0F7FF]/70 dark:bg-[#041026]/65 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmPlanDownload}
                onChange={(e) => setConfirmPlanDownload(e.target.checked)}
                className="rounded border-sky-300 text-blue-600 focus:ring-blue-500"
              />
              <span>I have inspected the steps &amp; code below and confirm downloading this local script.</span>
            </label>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {plan.launchUrl && (
                <a
                  href={plan.launchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{plan.launchLabel || `Launch ${plan.appName}`}</span>
                </a>
              )}
              <button
                type="button"
                disabled={!confirmPlanDownload}
                onClick={handleDownloadScript}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-40 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  Download .{plan.scriptLanguage === "python" ? "py" : "ps1"} script
                </span>
              </button>
              <button
                type="button"
                onClick={handleCopyScript}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? "Copied" : "Copy script"}</span>
              </button>
            </div>

            {plan.scriptCode && (
              <div className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 overflow-hidden">
                <div className="px-3 py-1.5 border-b border-sky-200/80 dark:border-sky-400/20 text-xs font-mono text-slate-500 dark:text-slate-400">
                  jarvis-action.{plan.scriptLanguage === "python" ? "py" : "ps1"}
                </div>
                <pre className="p-3.5 overflow-x-auto text-xs font-mono leading-relaxed text-slate-800 dark:text-slate-200">
                  <code>{plan.scriptCode}</code>
                </pre>
              </div>
            )}
          </section>
        )}

        {/* Quick launcher grid */}
        <section className="space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Quick app launchers
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {APP_SHORTCUTS.map((app) => (
              <a
                key={app.name}
                href={app.url}
                target={app.url.startsWith("http") ? "_blank" : undefined}
                rel={app.url.startsWith("http") ? "noopener noreferrer" : undefined}
                className="p-4 rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md hover:border-slate-300 dark:hover:border-white/[0.2] transition-colors flex items-start justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-white">
                    <Monitor className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span className="truncate">{app.name}</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-snug">
                    {app.desc}
                  </p>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
              </a>
            ))}
          </div>
        </section>

        {/* Live Python FastAPI Desktop Agent Panel */}
        <section className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Activity className="w-4.5 h-4.5 text-blue-600 dark:text-blue-400" />
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Live Desktop Agent (FastAPI + SQLite)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {agentOnline
                    ? `Connected · ${memoryStats?.messages ?? 0} saved memory messages · ${approvals.length} pending approvals`
                    : agentOnline === false
                    ? "Offline — run .venv\\Scripts\\python -m python_agent.main"
                    : "Checking local agent..."}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void refreshAgent()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
          </div>

          {agentNote && (
            <div className="rounded-lg border border-blue-400/35 bg-blue-50/70 dark:bg-blue-950/30 px-3 py-2 text-xs text-blue-800 dark:text-blue-200">
              {agentNote}
            </div>
          )}

          {agentOnline && (
            <div className="space-y-4">
              {agentSys && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="rounded-lg bg-[#F0F7FF]/80 dark:bg-[#041026]/75 border border-sky-200/70 dark:border-sky-400/15 px-3 py-2">
                    <div className="text-slate-500 dark:text-slate-400">CPU</div>
                    <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                      {agentSys.cpu_percent ?? "—"}%
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#F0F7FF]/80 dark:bg-[#041026]/75 border border-sky-200/70 dark:border-sky-400/15 px-3 py-2">
                    <div className="text-slate-500 dark:text-slate-400">RAM</div>
                    <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                      {agentSys.ram_percent ?? "—"}%
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#F0F7FF]/80 dark:bg-[#041026]/75 border border-sky-200/70 dark:border-sky-400/15 px-3 py-2">
                    <div className="text-slate-500 dark:text-slate-400">Disk</div>
                    <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                      {agentSys.disk_percent ?? "—"}%
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#F0F7FF]/80 dark:bg-[#041026]/75 border border-sky-200/70 dark:border-sky-400/15 px-3 py-2">
                    <div className="text-slate-500 dark:text-slate-400">SQLite FTS5</div>
                    <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                      {memoryStats?.fts_enabled ? "Active" : "LIKE fallback"}
                    </div>
                  </div>
                </div>
              )}

              {allowedApps.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Direct Windows App Launch (allowlisted)
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {allowedApps.map((app) => (
                      <button
                        key={app.id}
                        type="button"
                        onClick={() => void runAgentTool("open_app", { app_id: app.id })}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#041026]/70 text-slate-700 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-sky-400/15"
                      >
                        Open {app.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => void runAgentTool("take_screenshot", {})}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium border border-amber-300/80 dark:border-amber-400/30 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200"
                    >
                      Take Screenshot (Confirm)
                    </button>
                  </div>
                </div>
              )}

              {approvals.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Pending Confirmation Approvals</span>
                  </div>
                  <div className="space-y-2">
                    {approvals.map((apr) => (
                      <div
                        key={apr.id}
                        className="rounded-lg border border-amber-300/70 dark:border-amber-400/25 bg-amber-50/50 dark:bg-amber-950/20 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white">
                            {apr.tool_name}
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate max-w-md">
                            {apr.description} · {JSON.stringify(apr.arguments)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void decideApproval(apr.id, "approve")}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-emerald-600 text-white hover:bg-emerald-700"
                          >
                            <Check className="w-3 h-3" />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void decideApproval(apr.id, "reject")}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-red-600 text-white hover:bg-red-700"
                          >
                            <X className="w-3 h-3" />
                            <span>Reject</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                  <Database className="w-3.5 h-3.5" />
                  <span>Persistent SQLite Memory</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={memoryQuery}
                    onChange={(e) => setMemoryQuery(e.target.value)}
                    placeholder="Search past memory..."
                    className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-sky-200/80 dark:border-sky-400/20 bg-[#F0F7FF]/80 dark:bg-[#041026]/80 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => void searchMemory()}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white"
                  >
                    Search
                  </button>
                  <button
                    type="button"
                    onClick={() => void clearMemory()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 border border-red-300/60 dark:border-red-500/30"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                </div>
                {memoryItems.length > 0 && (
                  <div className="rounded-lg border border-sky-200/70 dark:border-sky-400/15 divide-y divide-sky-200/50 dark:divide-white/[0.06] text-xs">
                    {memoryItems.map((m) => (
                      <div key={m.id} className="px-3 py-2 text-slate-700 dark:text-slate-200">
                        <span className="font-mono text-[10px] uppercase text-sky-600 dark:text-sky-400 mr-2">
                          {m.role}
                        </span>
                        {m.content}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {execLogs.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Recent Execution Audit Log
                  </div>
                  <div className="rounded-lg border border-sky-200/70 dark:border-sky-400/15 divide-y divide-sky-200/50 dark:divide-white/[0.06] text-[11px] max-h-40 overflow-y-auto">
                    {execLogs.map((log) => (
                      <div key={log.id} className="px-3 py-1.5 flex items-center justify-between gap-2">
                        <span className="font-mono text-slate-800 dark:text-slate-100 truncate">
                          {log.tool_name} · {log.status}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                          {log.duration_ms} ms
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Local Python Companion (from Ollama_Friday_ai) */}
        <section className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Local Python Companion (Ollama_Friday_ai features)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-2xl">
                Adds native Windows features browsers cannot run directly: CPU/RAM/Disk/GPU monitor (<code className="font-mono">psutil</code>), brightness (<code className="font-mono">screen-brightness-control</code>), volume/mute (<code className="font-mono">pycaw</code>), and offline &ldquo;Hey Jarvis&rdquo; wake word (<code className="font-mono">openWakeWord</code>).
              </p>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 shrink-0">
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmBridgeDownload}
                  onChange={(e) => setConfirmBridgeDownload(e.target.checked)}
                  className="rounded border-sky-300 text-blue-600 focus:ring-blue-500"
                />
                <span>Confirm local bridge download</span>
              </label>
              <button
                type="button"
                disabled={!confirmBridgeDownload}
                onClick={async () => {
                  try {
                    const res = await fetch("/api/jarvis/local-bridge-script");
                    const data = (await res.json()) as { filename?: string; script?: string };
                    if (data.script) {
                      downloadTextFile(
                        data.filename || "jarvis_local_bridge.py",
                        data.script,
                        "text/x-python;charset=utf-8"
                      );
                    }
                  } catch {
                    // ignored
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-40 shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download jarvis_local_bridge.py</span>
              </button>
            </div>
          </div>
          <div className="rounded-lg bg-[#F0F7FF]/80 dark:bg-[#041026]/78 border border-sky-200/80 dark:border-sky-400/20 px-3 py-2 font-mono text-[11px] text-slate-700 dark:text-slate-300 overflow-x-auto">
            pip install psutil screen-brightness-control pycaw comtypes openwakeword sounddevice numpy
          </div>
        </section>
      </div>
    </div>
  );
}
