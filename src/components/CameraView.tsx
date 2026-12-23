import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  RefreshCw,
  ScanSearch,
  Upload,
  Volume2,
} from "lucide-react";
import type { SupportedLang, VisionScanResult } from "../types/jarvis";

interface CameraViewProps {
  language?: SupportedLang;
  onSpeakSummary: (text: string) => void;
  onScanComplete: (result: VisionScanResult) => void;
}

export function CameraView({ language = "en", onSpeakSummary, onScanComplete }: CameraViewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [result, setResult] = useState<VisionScanResult | null>(null);
  const [frozenPreview, setFrozenPreview] = useState<string | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  }, []);

  const startCamera = useCallback(
    async (mode: "environment" | "user") => {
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
            facingMode: { ideal: mode },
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

  useEffect(() => {
    startCamera(facingMode);
    return () => stopStream();
  }, [facingMode, startCamera, stopStream]);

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
    analyzeImage(dataUrl, "image/jpeg");
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        analyzeImage(reader.result, file.type || "image/jpeg");
      }
    };
    reader.readAsDataURL(file);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return (
    <div className="h-full overflow-y-auto px-4 md:px-8 py-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Camera Scanner
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Hold an object in front of the camera and Jarvis will identify it and speak a summary.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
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
        </div>

        {/* Camera viewport + result split */}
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

          {/* Recognition summary panel */}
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
    </div>
  );
}
