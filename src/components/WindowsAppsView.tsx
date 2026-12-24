import { useState } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Monitor,
  Sparkles,
  Volume2,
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
