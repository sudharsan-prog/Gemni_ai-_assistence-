import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  AppWindow,
  Camera,
  Check,
  Copy,
  Download,
  ExternalLink,
  Hand,
  Monitor,
  MousePointerClick,
  RefreshCw,
  ScanSearch,
  Sparkles,
  Square,
  Upload,
  Volume2,
} from "lucide-react";
import { downloadTextFile } from "../lib/storage";
import type { AirMouseSettings, AirMouseState } from "../hooks/useAirMouse";
import type {
  GeminiTextModel,
  ScreenAnalysisResult,
  SupportedLang,
  ViewId,
  VisionScanResult,
} from "../types/jarvis";

export type CameraTabMode = "scanner" | "airmouse" | "screen";

interface CameraViewProps {
  language?: SupportedLang;
  geminiModel?: GeminiTextModel;
  mode: CameraTabMode;
  onChangeMode: (mode: CameraTabMode) => void;
  onSpeakSummary: (text: string) => void;
  onScanComplete: (result: VisionScanResult) => void;
  onScreenAnalysisComplete?: (result: ScreenAnalysisResult) => void;
  onNavigate?: (view: ViewId) => void;
  airMouse: {
    state: AirMouseState;
    settings: AirMouseSettings;
    setSettings: (
      updater: AirMouseSettings | ((prev: AirMouseSettings) => AirMouseSettings)
    ) => void;
    start: () => Promise<void>;
    stop: () => void;
    attachPreviewCanvas: (el: HTMLCanvasElement | null) => void;
  };
}

export function CameraView({
  language = "en",
  geminiModel = "gemini-helium",
  mode,
  onChangeMode,
  onSpeakSummary,
  onScanComplete,
  onScreenAnalysisComplete,
  onNavigate,
  airMouse,
}: CameraViewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Screen analyzer refs & state
  const screenVideoRef = useRef<HTMLVideoElement>(null);
  const screenCanvasRef = useRef<HTMLCanvasElement>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const screenFileInputRef = useRef<HTMLInputElement>(null);

  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [result, setResult] = useState<VisionScanResult | null>(null);
  const [frozenPreview, setFrozenPreview] = useState<string | null>(null);

  // Screen analyzer state
  const [screenSharing, setScreenSharing] = useState(false);
  const [screenError, setScreenError] = useState<string | null>(null);
  const [isAnalyzingScreen, setIsAnalyzingScreen] = useState(false);
  const [screenQuestion, setScreenQuestion] = useState(
    "Identify every opened app, window, browser tab, running activity, and spot any visible errors or next steps."
  );
  const [screenAutoWatch, setScreenAutoWatch] = useState(false);
  const [screenPreview, setScreenPreview] = useState<string | null>(null);
  const [screenResult, setScreenResult] = useState<ScreenAnalysisResult | null>(null);

  // Air mouse playground & desktop script download state
  const [selectedTestOption, setSelectedTestOption] = useState<string>("Option A");
  const [confirmDesktopScript, setConfirmDesktopScript] = useState(false);
  const [copiedDesktopCmd, setCopiedDesktopCmd] = useState(false);

  const isInIframe = typeof window !== "undefined" && window.self !== window.top;
  const currentUrl = typeof window !== "undefined" ? window.location.href : "";

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  }, []);

  const stopScreenShare = useCallback(() => {
    setScreenAutoWatch(false);
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((track) => track.stop());
      screenStreamRef.current = null;
    }
    if (screenVideoRef.current) {
      screenVideoRef.current.srcObject = null;
    }
    setScreenSharing(false);
  }, []);

  const startCamera = useCallback(
    async (camMode: "environment" | "user") => {
      stopStream();
      setCameraError(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          "Camera access is not available in this browser. You can upload a photo below to identify an object."
        );
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: camMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraReady(true);
      } catch {
        setCameraError(
          "Camera permission was denied or no camera was detected. Allow camera access or upload a photo to scan."
        );
      }
    },
    [stopStream]
  );

  // Claim webcam only in Object Scanner mode and when Air Mouse isn't active
  useEffect(() => {
    if (mode !== "scanner" || airMouse.state.active) {
      stopStream();
      return;
    }
    startCamera(facingMode);
    return () => stopStream();
  }, [mode, airMouse.state.active, facingMode, startCamera, stopStream]);

  // Cleanup screen share stream when leaving Screen mode or unmounting
  useEffect(() => {
    if (mode !== "screen") {
      stopScreenShare();
    }
    return () => {
      stopScreenShare();
    };
  }, [mode, stopScreenShare]);

  const analyzeImage = useCallback(
    async (dataUrl: string, mimeType: string) => {
      setIsScanning(true);
      setScanError(null);
      setFrozenPreview(dataUrl);
      try {
        const res = await fetch("/api/jarvis/vision", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageBase64: dataUrl,
            mimeType,
            language,
          }),
        });
        const data = (await res.json()) as {
          objectName?: string;
          category?: string;
          summary?: string;
          keyDetails?: string[];
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || `Failed to analyze image (${res.status})`);
        }
        const scanResult: VisionScanResult = {
          objectName: data.objectName || "Object detected",
          category: data.category || "General",
          summary: data.summary || "Object scanned.",
          keyDetails: Array.isArray(data.keyDetails) ? data.keyDetails : [],
          imagePreview: dataUrl,
          scannedAt: Date.now(),
        };
        setResult(scanResult);
        onScanComplete(scanResult);
        onSpeakSummary(`${scanResult.objectName}. ${scanResult.summary}`);
      } catch (err) {
        setScanError(
          err instanceof Error ? err.message : "Could not identify the object."
        );
      } finally {
        setIsScanning(false);
      }
    },
    [language, onScanComplete, onSpeakSummary]
  );

  const analyzeScreenFrame = useCallback(
    async (dataUrl: string, mimeType: string, speakResult = true) => {
      setIsAnalyzingScreen(true);
      setScreenError(null);
      setScreenPreview(dataUrl);
      try {
        const res = await fetch("/api/jarvis/screen-analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageBase64: dataUrl,
            mimeType,
            question: screenQuestion.trim(),
            language,
            geminiModel,
          }),
        });
        const data = (await res.json()) as Partial<ScreenAnalysisResult> & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || `Screen analysis failed (${res.status})`);
        }
        const normalized: ScreenAnalysisResult = {
          activeApp: data.activeApp || "Full Screen Workspace",
          summary: data.summary || "Screen captured and analyzed.",
          openedWindowsAndTabs: Array.isArray(data.openedWindowsAndTabs)
            ? data.openedWindowsAndTabs.map(String).filter(Boolean)
            : [],
          runningActivities: Array.isArray(data.runningActivities)
            ? data.runningActivities.map(String).filter(Boolean)
            : [],
          detectedIssuesOrErrors: Array.isArray(data.detectedIssuesOrErrors)
            ? data.detectedIssuesOrErrors.map(String).filter(Boolean)
            : [],
          actionableNextSteps: Array.isArray(data.actionableNextSteps)
            ? data.actionableNextSteps.map(String).filter(Boolean)
            : [],
          imagePreview: dataUrl,
          analyzedAt: typeof data.analyzedAt === "number" ? data.analyzedAt : Date.now(),
        };
        setScreenResult(normalized);
        onScreenAnalysisComplete?.(normalized);
        if (speakResult) {
          onSpeakSummary(normalized.summary);
        }
      } catch (err) {
        setScreenError(
          err instanceof Error ? err.message : "Could not analyze this screen frame."
        );
      } finally {
        setIsAnalyzingScreen(false);
      }
    },
    [geminiModel, language, onScreenAnalysisComplete, onSpeakSummary, screenQuestion]
  );

  const captureAndAnalyzeSharedScreen = useCallback(
    (speakResult = true) => {
      const video = screenVideoRef.current;
      const canvas = screenCanvasRef.current;
      if (!video || !canvas || !screenSharing) return;
      const w = video.videoWidth || 1280;
      const h = video.videoHeight || 720;
      const maxWidth = 1600;
      const scale = Math.min(1, maxWidth / Math.max(1, w));
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.86);
      void analyzeScreenFrame(dataUrl, "image/jpeg", speakResult);
    },
    [analyzeScreenFrame, screenSharing]
  );

  const handleStartScreenShare = useCallback(async () => {
    setScreenError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      setScreenError(
        "Screen capture API is unavailable here. Open Jarvis in a full browser tab, or press Win+Shift+S and Ctrl+V paste a screenshot below."
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          displaySurface: "monitor",
        } as MediaTrackConstraints,
        audio: false,
      });
      screenStreamRef.current = stream;
      const [track] = stream.getVideoTracks();
      if (track) {
        track.onended = () => {
          stopScreenShare();
        };
      }
      if (screenVideoRef.current) {
        screenVideoRef.current.srcObject = stream;
        await screenVideoRef.current.play().catch(() => {});
      }
      setScreenSharing(true);
      setScreenPreview(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (isInIframe || /disallowed|permission|security|notallowed/i.test(msg)) {
        setScreenError(
          "This embedded preview blocks full-screen capture permission. Click 'Open in Browser Tab' below for live full-screen capture, or press Ctrl+V to paste any screenshot."
        );
      } else {
        setScreenError(
          "Screen sharing was cancelled or blocked. You can share again, paste a screenshot (Ctrl+V), or upload a screenshot image."
        );
      }
    }
  }, [isInIframe, stopScreenShare]);

  // Auto-watch interval when enabled during active screen share
  useEffect(() => {
    if (mode !== "screen" || !screenSharing || !screenAutoWatch) return;
    const id = window.setInterval(() => {
      if (!isAnalyzingScreen) {
        captureAndAnalyzeSharedScreen(false);
      }
    }, 15000);
    return () => window.clearInterval(id);
  }, [captureAndAnalyzeSharedScreen, isAnalyzingScreen, mode, screenAutoWatch, screenSharing]);

  // Global Ctrl+V clipboard screenshot paste while in Full Screen Vision mode
  useEffect(() => {
    if (mode !== "screen") return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const blob = item.getAsFile();
          if (!blob) continue;
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === "string") {
              void analyzeScreenFrame(reader.result, item.type || "image/png", true);
            }
          };
          reader.readAsDataURL(blob);
          e.preventDefault();
          break;
        }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [analyzeScreenFrame, mode]);

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !cameraReady) return;

    const maxDim = 960;
    const w = video.videoWidth || 640;
    const h = video.videoHeight || 480;
    const scale = Math.min(1, maxDim / Math.max(w, h));
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.84);
    void analyzeImage(dataUrl, "image/jpeg");
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        void analyzeImage(reader.result, file.type || "image/jpeg");
      }
    };
    reader.readAsDataURL(file);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleScreenFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        void analyzeScreenFrame(reader.result, file.type || "image/png", true);
      }
    };
    reader.readAsDataURL(file);
    if (screenFileInputRef.current) screenFileInputRef.current.value = "";
  };

  const handleDownloadDesktopHandMouse = async () => {
    try {
      const res = await fetch("/api/jarvis/hand-mouse-script");
      const data = (await res.json()) as { filename?: string; script?: string };
      if (data.script) {
        downloadTextFile(
          data.filename || "jarvis_hand_mouse.py",
          data.script,
          "text/x-python;charset=utf-8"
        );
      }
    } catch {
      // Ignore transient download error
    }
  };

  const handleDownloadLocalBridge = async () => {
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
      // Ignore transient download error
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 md:px-8 py-6">
      <div className="max-w-5xl mx-auto space-y-6 pb-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Camera, Air Mouse &amp; Full Screen Vision
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {mode === "airmouse"
                ? "Adaptive One-Euro precision finger cursor across all Jarvis tabs and your full Windows desktop."
                : mode === "screen"
                ? "Share your entire monitor, window, or browser tab so Gemini can inspect everything open and running end-to-end."
                : "Hold an object in front of the camera and Jarvis will identify it and speak a summary."}
            </p>
          </div>

          <div className="inline-flex flex-wrap p-1 rounded-xl bg-slate-100 dark:bg-white/[0.06] gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onChangeMode("scanner")}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                mode === "scanner"
                  ? "bg-white dark:bg-[#0D2B54]/85 text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              <ScanSearch className="w-3.5 h-3.5" />
              <span>Object Scanner</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeMode("airmouse")}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                mode === "airmouse"
                  ? "bg-white dark:bg-[#0D2B54]/85 text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              <Hand className="w-3.5 h-3.5" />
              <span>Finger Air Mouse</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeMode("screen")}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                mode === "screen"
                  ? "bg-white dark:bg-[#0D2B54]/85 text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Full Screen Vision</span>
            </button>
          </div>
        </div>

        {/* MODE 1: High-Accuracy One-Euro Finger Air Mouse */}
        {mode === "airmouse" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 items-start">
              {/* Hand tracking live preview */}
              <div className="lg:col-span-3 space-y-3">
                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-sky-200/85 dark:border-sky-400/22 bg-slate-950 flex items-center justify-center">
                  <canvas
                    ref={airMouse.attachPreviewCanvas}
                    width={640}
                    height={480}
                    className={`w-full h-full object-cover ${airMouse.state.active ? "block" : "hidden"}`}
                  />

                  {!airMouse.state.active && (
                    <div className="px-6 text-center space-y-3">
                      <Hand className="w-10 h-10 text-sky-400 mx-auto" />
                      <p className="text-sm text-slate-200 max-w-sm">
                        {airMouse.state.initializing
                          ? "Loading high-accuracy hand tracking model..."
                          : "Start Finger Air Mouse with One-Euro jitter stabilization and Target Lock to navigate every Jarvis tab hands-free."}
                      </p>
                      <button
                        type="button"
                        disabled={airMouse.state.initializing}
                        onClick={() => void airMouse.start()}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium bg-sky-600 hover:bg-sky-500 text-white disabled:opacity-50 transition-colors"
                      >
                        <Hand className="w-4 h-4" />
                        <span>
                          {airMouse.state.initializing
                            ? "Starting hand tracker..."
                            : "Start Finger Air Mouse"}
                        </span>
                      </button>
                    </div>
                  )}

                  {airMouse.state.active && (
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
                      <span className="px-2.5 py-1 rounded-lg bg-slate-950/80 border border-sky-400/30 text-[11px] font-medium text-sky-100">
                        {!airMouse.state.handDetected
                          ? "Hold one hand inside the blue zone"
                          : airMouse.state.gesture === "pinching"
                          ? "Pinch click triggered"
                          : airMouse.state.pinchLocked
                          ? "Target Lock steady (pinch to click)"
                          : airMouse.state.gesture === "scrolling"
                          ? "Two-finger scroll active"
                          : `Index finger aiming · ${airMouse.state.confidenceLabel}`}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-slate-950/80 border border-sky-400/30 font-mono text-[11px] text-emerald-300 tabular-nums">
                        Clicks: {airMouse.state.clickCount}
                      </span>
                    </div>
                  )}
                </div>

                {airMouse.state.error && (
                  <div className="rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-800 dark:text-red-200">
                    {airMouse.state.error}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  {airMouse.state.active ? (
                    <button
                      type="button"
                      onClick={airMouse.stop}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-red-600 hover:bg-red-500 text-white transition-colors"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>Stop Air Mouse</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={airMouse.state.initializing}
                      onClick={() => void airMouse.start()}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-50 transition-colors"
                    >
                      <Hand className="w-4 h-4" />
                      <span>
                        {airMouse.state.initializing ? "Loading model..." : "Start Finger Air Mouse"}
                      </span>
                    </button>
                  )}

                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate("voice")}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
                    >
                      <span>Test on Voice Screen</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onChangeMode("screen")}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    <span>Open Full Screen Vision</span>
                  </button>
                </div>
              </div>

              {/* Gesture guide + One-Euro tuning + interactive test options */}
              <div className="lg:col-span-2 space-y-4">
                <section className="rounded-2xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-5 space-y-4">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Precision Gestures &amp; Tuning
                  </h2>
                  <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    <li>
                      <strong className="text-slate-900 dark:text-white">Point index finger:</strong>{" "}
                      One-Euro filter removes micro-shake when hovering small buttons and moves fast across tabs.
                    </li>
                    <li>
                      <strong className="text-slate-900 dark:text-white">Pinch thumb + index:</strong>{" "}
                      Target Lock freezes cursor drift just before clicking links, menus, and header dropdowns.
                    </li>
                    <li>
                      <strong className="text-slate-900 dark:text-white">Index + middle fingers:</strong>{" "}
                      Move hand up/down to smoothly scroll any tab or page.
                    </li>
                  </ul>

                  <div className="pt-2 border-t border-sky-200/70 dark:border-sky-400/14 space-y-3">
                    <label className="block space-y-1">
                      <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                        <span>One-Euro responsiveness</span>
                        <span className="font-mono tabular-nums">
                          {Math.round(airMouse.settings.smoothing * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.15}
                        max={0.85}
                        step={0.05}
                        value={airMouse.settings.smoothing}
                        onChange={(e) =>
                          airMouse.setSettings((prev) => ({
                            ...prev,
                            smoothing: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-sky-500"
                      />
                    </label>

                    <label className="block space-y-1">
                      <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                        <span>Active webcam zone margin</span>
                        <span className="font-mono tabular-nums">
                          {Math.round(airMouse.settings.margin * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.08}
                        max={0.22}
                        step={0.01}
                        value={airMouse.settings.margin}
                        onChange={(e) =>
                          airMouse.setSettings((prev) => ({
                            ...prev,
                            margin: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-sky-500"
                      />
                    </label>

                    <label className="flex items-center justify-between gap-3 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                      <span>Pinch-Lock target stabilization</span>
                      <input
                        type="checkbox"
                        checked={airMouse.settings.pinchLock}
                        onChange={(e) =>
                          airMouse.setSettings((prev) => ({
                            ...prev,
                            pinchLock: e.target.checked,
                          }))
                        }
                        className="rounded border-sky-300 text-blue-600 focus:ring-blue-500"
                      />
                    </label>

                    <label className="flex items-center justify-between gap-3 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                      <span>Hover 1s to auto-select (Dwell click)</span>
                      <input
                        type="checkbox"
                        checked={airMouse.settings.dwellClick}
                        onChange={(e) =>
                          airMouse.setSettings((prev) => ({
                            ...prev,
                            dwellClick: e.target.checked,
                          }))
                        }
                        className="rounded border-sky-300 text-blue-600 focus:ring-blue-500"
                      />
                    </label>
                  </div>
                </section>

                {/* Pinch-to-Select Test Options */}
                <section className="rounded-2xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Test Selecting Options
                    </h2>
                    <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
                      Active: {selectedTestOption}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {["Option A", "Option B", "Option C", "Speak Hi"].map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          setSelectedTestOption(opt);
                          if (opt === "Speak Hi") {
                            onSpeakSummary(
                              "Hi Sudharsan! High-precision Air Mouse selection worked cleanly."
                            );
                          }
                        }}
                        className={`px-3 py-2.5 rounded-xl text-xs font-medium border transition-colors ${
                          selectedTestOption === opt
                            ? "border-emerald-400 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200"
                            : "border-sky-200/80 dark:border-sky-400/20 text-slate-700 dark:text-slate-200 hover:border-blue-400"
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                  {airMouse.state.lastClickedLabel && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Last finger-selected element:{" "}
                      <strong className="text-slate-800 dark:text-slate-200">
                        {airMouse.state.lastClickedLabel}
                      </strong>
                    </p>
                  )}
                </section>
              </div>
            </div>

            {/* Native Windows OS Whole-Computer Hand Mouse & Bridge Scripts */}
            <section className="rounded-2xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400">
                    <MousePointerClick className="w-3.5 h-3.5" />
                    <span>Whole-Computer &amp; Multi-Tab Control (Windows)</span>
                  </div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    High-Accuracy Desktop Air Mouse (<code className="font-mono text-sm">jarvis_hand_mouse.py</code>)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl leading-relaxed">
                    Uses One-Euro smoothing, palm-size pinch lock, hold-to-drag,{" "}
                    <strong className="text-slate-700 dark:text-slate-200">thumb+middle</strong> right-click,{" "}
                    <strong className="text-slate-700 dark:text-slate-200">thumb+pinky</strong> browser tab switch (<code className="font-mono">Ctrl+Tab</code>), and{" "}
                    <strong className="text-slate-700 dark:text-slate-200">thumb+ring</strong> Windows switcher (<code className="font-mono">Alt+Tab</code>) across your entire PC.
                  </p>
                </div>

                <div className="flex flex-col sm:items-end gap-2 shrink-0">
                  <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={confirmDesktopScript}
                      onChange={(e) => setConfirmDesktopScript(e.target.checked)}
                      className="rounded border-sky-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>Confirm desktop script download</span>
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={!confirmDesktopScript}
                      onClick={() => void handleDownloadDesktopHandMouse()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-40 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download jarvis_hand_mouse.py</span>
                    </button>
                    <button
                      type="button"
                      disabled={!confirmDesktopScript}
                      onClick={() => void handleDownloadLocalBridge()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] disabled:opacity-40 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Local Bridge (apps)</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-lg bg-[#F0F7FF]/80 dark:bg-[#041026]/78 border border-sky-200/80 dark:border-sky-400/20 px-3 py-2 font-mono text-[11px] text-slate-700 dark:text-slate-300 overflow-x-auto">
                <span>pip install opencv-python mediapipe pyautogui &amp;&amp; python jarvis_hand_mouse.py</span>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        "pip install opencv-python mediapipe pyautogui && python jarvis_hand_mouse.py"
                      );
                      setCopiedDesktopCmd(true);
                      setTimeout(() => setCopiedDesktopCmd(false), 1500);
                    } catch {
                      // Ignore clipboard failures
                    }
                  }}
                  className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                >
                  {copiedDesktopCmd ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedDesktopCmd ? "Copied" : "Copy"}</span>
                </button>
              </div>
            </section>
          </div>
        )}

        {/* MODE 2: Full Screen End-to-End Vision Analyzer */}
        {mode === "screen" && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {screenSharing ? (
                  <>
                    <button
                      type="button"
                      onClick={() => captureAndAnalyzeSharedScreen(true)}
                      disabled={isAnalyzingScreen}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 transition-colors"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>
                        {isAnalyzingScreen ? "Analyzing screen..." : "Analyze Full Screen Now"}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={stopScreenShare}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium bg-red-600 hover:bg-red-500 text-white transition-colors"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>Stop Sharing</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleStartScreenShare()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors"
                  >
                    <Monitor className="w-4 h-4" />
                    <span>Share Full Screen / Window / Tab</span>
                  </button>
                )}

                <input
                  ref={screenFileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleScreenFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => screenFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 bg-white/75 dark:bg-[#071936]/68 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Screenshot</span>
                </button>

                {isInIframe && currentUrl && (
                  <a
                    href={currentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 bg-white/75 dark:bg-[#071936]/68 text-blue-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-white/[0.06] transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open in Browser Tab</span>
                  </a>
                )}
              </div>

              {screenSharing && (
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={screenAutoWatch}
                    onChange={(e) => setScreenAutoWatch(e.target.checked)}
                    className="rounded border-sky-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>Auto-Watch every 15s</span>
                </label>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={screenQuestion}
                onChange={(e) => setScreenQuestion(e.target.value)}
                placeholder="Ask Gemini what to check on your full screen..."
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-sky-200/85 dark:border-sky-400/22 bg-white/75 dark:bg-[#071936]/68 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
              />
              {screenSharing && (
                <button
                  type="button"
                  onClick={() => captureAndAnalyzeSharedScreen(true)}
                  disabled={isAnalyzingScreen}
                  className="px-4 py-2.5 rounded-xl text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap"
                >
                  {isAnalyzingScreen ? "Inspecting..." : "Ask & Inspect"}
                </button>
              )}
            </div>

            {screenError && (
              <div className="rounded-xl border border-amber-300/80 dark:border-amber-500/35 bg-amber-50/90 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
                {screenError}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 items-start">
              {/* Live screen preview / last screenshot */}
              <div className="lg:col-span-3 space-y-3">
                <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-sky-200/85 dark:border-sky-400/22 bg-slate-950 flex items-center justify-center">
                  <video
                    ref={screenVideoRef}
                    playsInline
                    muted
                    className={`w-full h-full object-contain ${screenSharing ? "block" : "hidden"}`}
                  />

                  {!screenSharing && screenPreview && (
                    <img
                      src={screenPreview}
                      alt="Analyzed full screen capture"
                      className="w-full h-full object-contain"
                    />
                  )}

                  {!screenSharing && !screenPreview && (
                    <div className="px-6 text-center space-y-3">
                      <Monitor className="w-10 h-10 text-sky-400 mx-auto" />
                      <p className="text-sm text-slate-200 max-w-md">
                        Share your entire monitor to let Gemini see all open apps, browser tabs, terminal logs, and active workflows — or press{" "}
                        <kbd className="px-1.5 py-0.5 rounded bg-white/10 font-mono text-xs">
                          Ctrl+V
                        </kbd>{" "}
                        to paste a screenshot directly.
                      </p>
                    </div>
                  )}

                  {isAnalyzingScreen && (
                    <div className="absolute inset-0 bg-black/55 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 text-white">
                      <Sparkles className="w-7 h-7 animate-pulse text-sky-300" />
                      <span className="text-sm font-medium">
                        Inspecting opened apps, tabs &amp; running tasks...
                      </span>
                    </div>
                  )}
                </div>
                <canvas ref={screenCanvasRef} className="hidden" />
              </div>

              {/* End-to-End Screen Breakdown */}
              <div className="lg:col-span-2 rounded-2xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-5 space-y-4">
                {screenResult ? (
                  <>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Active workspace
                        </div>
                        <h2 className="text-lg font-semibold text-slate-900 dark:text-white mt-0.5 truncate">
                          {screenResult.activeApp}
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSpeakSummary(screenResult.summary)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] shrink-0"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Speak</span>
                      </button>
                    </div>

                    <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                      {screenResult.summary}
                    </p>

                    {screenResult.openedWindowsAndTabs.length > 0 && (
                      <div className="pt-3 border-t border-sky-200/70 dark:border-sky-400/14 space-y-1.5">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200">
                          <AppWindow className="w-3.5 h-3.5 text-sky-500" />
                          <span>Opened windows &amp; browser tabs</span>
                        </div>
                        <ul className="space-y-1 list-disc pl-4 text-xs text-slate-600 dark:text-slate-300">
                          {screenResult.openedWindowsAndTabs.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {screenResult.runningActivities.length > 0 && (
                      <div className="pt-3 border-t border-sky-200/70 dark:border-sky-400/14 space-y-1.5">
                        <div className="text-xs font-medium text-slate-700 dark:text-slate-200">
                          What is currently running
                        </div>
                        <ul className="space-y-1 list-disc pl-4 text-xs text-slate-600 dark:text-slate-300">
                          {screenResult.runningActivities.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {screenResult.detectedIssuesOrErrors.length > 0 && (
                      <div className="pt-3 border-t border-sky-200/70 dark:border-sky-400/14 space-y-1.5">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Visible issues or warnings</span>
                        </div>
                        <ul className="space-y-1 list-disc pl-4 text-xs text-amber-800 dark:text-amber-200">
                          {screenResult.detectedIssuesOrErrors.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {screenResult.actionableNextSteps.length > 0 && (
                      <div className="pt-3 border-t border-sky-200/70 dark:border-sky-400/14 space-y-1.5">
                        <div className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                          Recommended next steps
                        </div>
                        <ol className="space-y-1 list-decimal pl-4 text-xs text-slate-600 dark:text-slate-300">
                          {screenResult.actionableNextSteps.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ol>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="py-10 text-center space-y-2.5">
                    <Monitor className="w-7 h-7 text-slate-400 mx-auto" />
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                      End-to-End Screen Vision Ready
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto leading-relaxed">
                      Share your full monitor, paste a screenshot (Ctrl+V), or upload one. Jarvis reads every open window, tab, terminal, and running task.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* MODE 3: Object Scanner (Original Gemini Camera Vision) */}
        {mode === "scanner" && (
          <div className="space-y-4">
            {airMouse.state.active && (
              <div className="rounded-xl border border-amber-300/80 dark:border-amber-400/30 bg-amber-50/85 dark:bg-amber-950/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
                <span>
                  Finger Air Mouse is currently using the webcam. Stop Air Mouse to preview the Object Scanner camera.
                </span>
                <button
                  type="button"
                  onClick={airMouse.stop}
                  className="px-3 py-1 rounded-lg bg-amber-600 text-white font-medium hover:bg-amber-500"
                >
                  Stop Air Mouse
                </button>
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setFacingMode((prev) => (prev === "environment" ? "user" : "environment"))
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Switch camera</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload photo</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 items-start">
              <div className="lg:col-span-3 space-y-3">
                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-sky-200/85 dark:border-sky-400/22 bg-slate-900 flex items-center justify-center">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className={`w-full h-full object-cover ${cameraReady && !frozenPreview ? "block" : "hidden"}`}
                  />

                  {frozenPreview && (
                    <img
                      src={frozenPreview}
                      alt="Captured frame for object recognition"
                      className="w-full h-full object-cover"
                    />
                  )}

                  {!cameraReady && !frozenPreview && (
                    <div className="px-6 text-center space-y-3">
                      <Camera className="w-10 h-10 text-slate-500 mx-auto" />
                      <p className="text-sm text-slate-300 max-w-sm">
                        {cameraError || "Starting camera preview..."}
                      </p>
                      {cameraError && (
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-blue-600 text-white hover:bg-blue-500 transition-colors"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload photo instead</span>
                        </button>
                      )}
                    </div>
                  )}

                  {isScanning && (
                    <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 text-white">
                      <ScanSearch className="w-7 h-7 animate-pulse" />
                      <span className="text-sm font-medium">Identifying object...</span>
                    </div>
                  )}
                </div>

                <canvas ref={canvasRef} className="hidden" />

                <div className="flex flex-wrap items-center gap-2.5">
                  {frozenPreview ? (
                    <button
                      type="button"
                      onClick={() => {
                        setFrozenPreview(null);
                        setScanError(null);
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Camera className="w-4 h-4" />
                      <span>Scan another object</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleCaptureFrame}
                      disabled={!cameraReady || isScanning}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                    >
                      <ScanSearch className="w-4 h-4" />
                      <span>{isScanning ? "Scanning..." : "Identify object"}</span>
                    </button>
                  )}

                  {cameraError && (
                    <button
                      type="button"
                      onClick={() => startCamera(facingMode)}
                      className="px-4 py-2.5 rounded-xl text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
                    >
                      Retry camera
                    </button>
                  )}
                </div>

                {scanError && (
                  <div className="rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-800 dark:text-red-200">
                    {scanError}
                  </div>
                )}
              </div>

              <div className="lg:col-span-2 rounded-2xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-5 space-y-4">
                {result ? (
                  <>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {result.category}
                        </div>
                        <h2 className="text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                          {result.objectName}
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onSpeakSummary(`${result.objectName}. ${result.summary}`)
                        }
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors shrink-0"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Speak</span>
                      </button>
                    </div>

                    <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {result.summary}
                    </p>

                    {result.keyDetails.length > 0 && (
                      <div className="pt-3 border-t border-sky-200/70 dark:border-sky-400/14">
                        <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                          Key observations
                        </div>
                        <ul className="space-y-1.5 list-disc pl-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          {result.keyDetails.map((detail, idx) => (
                            <li key={idx}>{detail}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="py-10 text-center space-y-2">
                    <ScanSearch className="w-7 h-7 text-slate-400 mx-auto" />
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                      Ready to inspect
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto leading-relaxed">
                      Point the camera at any everyday item, bottle, plant, book, or gadget, then tap Identify object.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
