import { useRef, useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Film,
  Link2,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
} from "lucide-react";
import { SUPPORTED_LANGUAGES } from "../types/jarvis";
import type { SupportedLang, VideoSummaryResult } from "../types/jarvis";

interface VideoSummaryViewProps {
  history: VideoSummaryResult[];
  defaultLanguage: SupportedLang;
  onSaveSummary: (result: Omit<VideoSummaryResult, "id" | "createdAt">) => void;
  onDeleteSummary: (id: string) => void;
  onSpeakText: (text: string, lang: SupportedLang) => void;
}

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // ~15 MB file -> ~20 MB base64 JSON

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Could not read video file."));
    reader.readAsDataURL(file);
  });
}

export function VideoSummaryView({
  history,
  defaultLanguage,
  onSaveSummary,
  onDeleteSummary,
  onSpeakText,
}: VideoSummaryViewProps) {
  const [mode, setMode] = useState<"upload" | "url">("upload");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState("");
  const [focusPrompt, setFocusPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(history[0]?.id ?? null);
  const [displayLang, setDisplayLang] = useState<SupportedLang | "all">(defaultLanguage);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeItem = history.find((h) => h.id === activeId) ?? history[0] ?? null;

  const handleFileChange = (file: File | null) => {
    setError(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (!file.type.startsWith("video/")) {
      setError("Please select a valid video file (MP4, WebM, or MOV).");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError(
        `That video is ${(file.size / (1024 * 1024)).toFixed(1)} MB. For direct upload, please choose a clip under 15 MB, or paste its YouTube/web link instead.`
      );
      return;
    }
    setSelectedFile(file);
  };

  const handleSummarize = async () => {
    if (loading) return;
    setError(null);

    if (mode === "upload" && !selectedFile) {
      setError("Please upload a short video file first.");
      return;
    }
    if (mode === "url" && !videoUrl.trim()) {
      setError("Please paste a YouTube or video URL.");
      return;
    }

    setLoading(true);
    try {
      let payload: Record<string, string> = {
        focusPrompt: focusPrompt.trim(),
      };
      if (mode === "upload" && selectedFile) {
        const base64 = await fileToBase64(selectedFile);
        payload = {
          ...payload,
          videoBase64: base64,
          mimeType: selectedFile.type || "video/mp4",
          fileName: selectedFile.name,
        };
      } else {
        payload = {
          ...payload,
          videoUrl: videoUrl.trim(),
        };
      }

      const res = await fetch("/api/jarvis/video-summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as Partial<VideoSummaryResult> & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Could not summarize that video.");
      }
      if (!data.summaries) {
        throw new Error("Server returned an incomplete summary.");
      }

      onSaveSummary({
        title: data.title || selectedFile?.name || "Video Summary",
        sourceLabel: data.sourceLabel || (mode === "upload" ? selectedFile?.name || "Video" : videoUrl.trim()),
        sourceType: data.sourceType === "url" ? "url" : "upload",
        sourceUrl: data.sourceUrl,
        summaries: data.summaries,
        sources: Array.isArray(data.sources) ? data.sources : [],
      });
      setActiveId(null);
      setFocusPrompt("");
      if (mode === "url") setVideoUrl("");
      if (mode === "upload") setSelectedFile(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to summarize video.");
    } finally {
      setLoading(false);
    }
  };

  const copyLangText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // clipboard unavailable
    }
  };

  const languagesToRender =
    displayLang === "all"
      ? SUPPORTED_LANGUAGES
      : SUPPORTED_LANGUAGES.filter((l) => l.code === displayLang);

  return (
    <div className="h-full overflow-y-auto px-4 md:px-6 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <section className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#061630]/70 backdrop-blur-md p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-300 flex items-center justify-center shrink-0">
              <Film className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Video Summarizer (All 5 Languages)
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Upload a video clip (up to 15 MB) or share a YouTube/web video link. Jarvis understands it and generates spoken summaries in English, Tamil, Malayalam, Kannada, and Hindi.
              </p>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setMode("upload");
                setError(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
                mode === "upload"
                  ? "bg-blue-600 text-white border-blue-600"
                  : "border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Video File</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("url");
                setError(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
                mode === "url"
                  ? "bg-blue-600 text-white border-blue-600"
                  : "border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Paste Video Link</span>
            </button>
          </div>

          {mode === "upload" ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="rounded-xl border border-dashed border-sky-300/80 dark:border-sky-400/30 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 p-6 text-center cursor-pointer hover:border-blue-500/60 transition-colors"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime,video/*"
                className="hidden"
                onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
              />
              <Upload className="w-6 h-6 mx-auto text-slate-400 mb-2" />
              {selectedFile ? (
                <div className="text-sm font-medium text-slate-900 dark:text-white">
                  {selectedFile.name}{" "}
                  <span className="text-xs text-slate-500 font-normal">
                    ({(selectedFile.size / (1024 * 1024)).toFixed(2)} MB)
                  </span>
                </div>
              ) : (
                <div className="text-sm text-slate-600 dark:text-slate-300">
                  Click to choose a video clip (MP4, WebM, MOV · max 15 MB)
                </div>
              )}
            </div>
          ) : (
            <input
              type="url"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              className="w-full px-3.5 py-2.5 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={focusPrompt}
              onChange={(e) => setFocusPrompt(e.target.value)}
              placeholder="Optional focus (e.g., list steps, key numbers, or main lesson)"
              className="flex-1 px-3.5 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 text-sm text-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={handleSummarize}
              disabled={loading || (mode === "upload" ? !selectedFile : !videoUrl.trim())}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium disabled:opacity-50 shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              <span>{loading ? "Analyzing video..." : "Summarize in All Languages"}</span>
            </button>
          </div>

          {error && (
            <div className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 rounded-lg px-3.5 py-2.5">
              {error}
            </div>
          )}
        </section>

        {/* Results */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
              History ({history.length})
            </div>
            {history.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-white/[0.1] p-5 text-sm text-slate-500 dark:text-slate-400">
                Your summarized videos will be saved here for instant replay in all 5 languages.
              </div>
            ) : (
              history.map((item) => {
                const isSel = activeItem?.id === item.id;
                return (
                  <div
                    key={item.id}
                    onClick={() => setActiveId(item.id)}
                    className={`rounded-xl border p-3.5 cursor-pointer transition-colors ${
                      isSel
                        ? "border-blue-500/50 bg-blue-50/60 dark:bg-blue-500/10"
                        : "border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#061630]/70 backdrop-blur-md hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                          {item.title}
                        </div>
                        <div className="text-xs text-slate-500 truncate mt-0.5">
                          {item.sourceType === "upload" ? "Uploaded file" : "Shared link"} ·{" "}
                          {item.sourceLabel}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteSummary(item.id);
                        }}
                        className="p-1 text-slate-400 hover:text-red-500 rounded"
                        aria-label={`Delete ${item.title}`}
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
            {activeItem ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#061630]/70 backdrop-blur-md p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                        {activeItem.title}
                      </h2>
                      <div className="text-xs text-slate-500 mt-0.5 break-all">
                        {activeItem.sourceUrl ? (
                          <a
                            href={activeItem.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline"
                          >
                            <span>{activeItem.sourceUrl}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          activeItem.sourceLabel
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Language selector */}
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setDisplayLang("all")}
                      className={`px-3 py-1 rounded-lg text-xs font-medium border transition-colors ${
                        displayLang === "all"
                          ? "bg-blue-600 text-white border-blue-600"
                          : "border-sky-200/85 dark:border-sky-400/22 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      All 5 Languages
                    </button>
                    {SUPPORTED_LANGUAGES.map((lang) => (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() => setDisplayLang(lang.code)}
                        className={`px-3 py-1 rounded-lg text-xs font-medium border transition-colors ${
                          displayLang === lang.code
                            ? "bg-blue-600 text-white border-blue-600"
                            : "border-sky-200/85 dark:border-sky-400/22 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        {lang.nativeLabel}
                      </button>
                    ))}
                  </div>
                </div>

                {languagesToRender.map((lang) => {
                  const block = activeItem.summaries[lang.code];
                  if (!block) return null;
                  const fullText = [
                    block.summary,
                    ...block.keyTakeaways,
                  ]
                    .filter(Boolean)
                    .join(". ");
                  const key = `${activeItem.id}-${lang.code}`;
                  return (
                    <article
                      key={lang.code}
                      className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#061630]/70 backdrop-blur-md p-5 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-semibold text-sm text-slate-900 dark:text-white">
                          {lang.label}{" "}
                          <span className="text-slate-500 font-normal">
                            ({lang.nativeLabel})
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSpeakText(fullText, lang.code)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-sky-200/85 dark:border-sky-400/22 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>Listen</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => copyLangText(key, fullText)}
                            className="p-1.5 rounded-lg border border-sky-200/85 dark:border-sky-400/22 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                            aria-label={`Copy ${lang.label} summary`}
                          >
                            {copiedKey === key ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                        {block.summary}
                      </p>

                      {block.keyTakeaways.length > 0 && (
                        <div>
                          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            Key Takeaways
                          </div>
                          <ul className="space-y-1 text-sm text-slate-700 dark:text-slate-300">
                            {block.keyTakeaways.map((pt, i) => (
                              <li key={i} className="flex items-start gap-2">
                                <span className="text-blue-500 mt-1">•</span>
                                <span>{pt}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {block.timelineHighlights.length > 0 && (
                        <div>
                          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            Highlights
                          </div>
                          <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
                            {block.timelineHighlights.map((hl, i) => (
                              <li key={i}>
                                {i + 1}. {hl}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#061630]/70 backdrop-blur-md p-10 text-center space-y-2">
                <Film className="w-8 h-8 mx-auto text-slate-400" />
                <div className="font-medium text-slate-900 dark:text-white">
                  Share any video to understand it
                </div>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Upload a clip or paste a link above to get summaries in English, Tamil, Malayalam, Kannada, and Hindi.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
