import { useCallback, useEffect, useRef, useState } from "react";
import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";

export type AirMouseGesture = "none" | "moving" | "pinching" | "scrolling";

export interface AirMouseState {
  active: boolean;
  initializing: boolean;
  error: string | null;
  handDetected: boolean;
  gesture: AirMouseGesture;
  cursorX: number;
  cursorY: number;
  pinchStrength: number; // 0..1 (1 = full pinch)
  dwellProgress: number; // 0..1
  hoveredLabel: string | null;
  lastClickedLabel: string | null;
  clickCount: number;
  clickPulseAt: number;
  pinchLocked: boolean;
  confidenceLabel: string;
}

export interface AirMouseSettings {
  smoothing: number; // 0.15..0.85 (controls One-Euro responsiveness)
  dwellClick: boolean;
  pinchLock: boolean;
  margin: number; // 0.08..0.22 active webcam box inset
}

const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

class OneEuroFilter {
  private xPrev: number | null = null;
  private dxPrev = 0;
  private tPrev: number | null = null;

  private alpha(cutoff: number, dt: number): number {
    const tau = 1 / (2 * Math.PI * Math.max(cutoff, 0.01));
    return 1 / (1 + tau / Math.max(dt, 1e-4));
  }

  reset() {
    this.xPrev = null;
    this.dxPrev = 0;
    this.tPrev = null;
  }

  filter(x: number, tSec: number, minCutoff: number, beta: number, dCutoff = 1.0): number {
    if (this.tPrev === null || this.xPrev === null) {
      this.tPrev = tSec;
      this.xPrev = x;
      return x;
    }
    const dt = Math.max(tSec - this.tPrev, 1e-4);
    this.tPrev = tSec;

    const dx = (x - this.xPrev) / dt;
    const aD = this.alpha(dCutoff, dt);
    const dxHat = aD * dx + (1 - aD) * this.dxPrev;
    this.dxPrev = dxHat;

    const cutoff = minCutoff + beta * Math.abs(dxHat);
    const a = this.alpha(cutoff, dt);
    const xHat = a * x + (1 - a) * this.xPrev;
    this.xPrev = xHat;
    return xHat;
  }
}

function dist2D(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function describeElement(el: Element | null): string | null {
  if (!el) return null;
  const target =
    el.closest("button, a, label, [role='button'], [role='switch'], input, select") || el;
  const aria = target.getAttribute("aria-label")?.trim();
  if (aria) return aria.slice(0, 42);
  if (target instanceof HTMLSelectElement) {
    const selected = target.options[target.selectedIndex]?.text?.trim();
    return selected ? `${selected.slice(0, 32)} ▾` : "Dropdown";
  }
  const text = target.textContent?.replace(/\s+/g, " ").trim();
  if (text) return text.slice(0, 42);
  return null;
}

function triggerClickAt(x: number, y: number): string | null {
  const rawEl = document.elementFromPoint(x, y);
  if (!rawEl) return null;

  const interactive =
    (rawEl.closest(
      "button, a, input, select, textarea, label, [role='button'], [role='switch'], [tabindex]"
    ) as HTMLElement | null) || (rawEl as HTMLElement);

  if (interactive instanceof HTMLButtonElement && interactive.disabled) {
    return null;
  }

  const label = describeElement(interactive);
  const mouseInit: MouseEventInit = {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
    view: window,
  };

  try {
    interactive.dispatchEvent(new PointerEvent("pointerdown", { ...mouseInit, pointerId: 1 }));
    interactive.dispatchEvent(new MouseEvent("mousedown", mouseInit));
    interactive.dispatchEvent(new PointerEvent("pointerup", { ...mouseInit, pointerId: 1 }));
    interactive.dispatchEvent(new MouseEvent("mouseup", mouseInit));

    if (interactive instanceof HTMLSelectElement) {
      interactive.focus();
      const pickerCapable = interactive as HTMLSelectElement & { showPicker?: () => void };
      if (typeof pickerCapable.showPicker === "function") {
        try {
          pickerCapable.showPicker();
        } catch {
          interactive.click();
        }
      } else {
        interactive.click();
      }
    } else if (typeof interactive.click === "function") {
      interactive.click();
    } else {
      interactive.dispatchEvent(new MouseEvent("click", mouseInit));
    }

    if (
      interactive instanceof HTMLInputElement ||
      interactive instanceof HTMLTextAreaElement
    ) {
      interactive.focus();
    }
  } catch {
    // Ignore DOM dispatch errors gracefully
  }

  return label || "Option selected";
}

function scrollContainerAt(x: number, y: number, deltaPx: number): void {
  let node = document.elementFromPoint(x, y) as HTMLElement | null;
  while (node && node !== document.body) {
    const style = window.getComputedStyle(node);
    const scrollable =
      (style.overflowY === "auto" || style.overflowY === "scroll") &&
      node.scrollHeight > node.clientHeight + 4;
    if (scrollable) {
      node.scrollBy({ top: deltaPx, behavior: "auto" });
      return;
    }
    node = node.parentElement;
  }
  window.scrollBy({ top: deltaPx, behavior: "auto" });
}

export function useAirMouse() {
  const [settings, setSettings] = useState<AirMouseSettings>({
    smoothing: 0.45,
    dwellClick: false,
    pinchLock: true,
    margin: 0.13,
  });
  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const [state, setState] = useState<AirMouseState>({
    active: false,
    initializing: false,
    error: null,
    handDetected: false,
    gesture: "none",
    cursorX: typeof window !== "undefined" ? window.innerWidth * 0.5 : 400,
    cursorY: typeof window !== "undefined" ? window.innerHeight * 0.5 : 300,
    pinchStrength: 0,
    dwellProgress: 0,
    hoveredLabel: null,
    lastClickedLabel: null,
    clickCount: 0,
    clickPulseAt: 0,
    pinchLocked: false,
    confidenceLabel: "Precision One-Euro",
  });

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pipCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const rafRef = useRef<number | null>(null);
  const activeRef = useRef(false);

  const filterXRef = useRef(new OneEuroFilter());
  const filterYRef = useRef(new OneEuroFilter());
  const smoothPosRef = useRef({ x: 400, y: 300 });
  const pinchDownRef = useRef(false);
  const lastClickAtRef = useRef(0);
  const prevScrollYRef = useRef<number | null>(null);
  const dwellAnchorRef = useRef<{ x: number; y: number; startedAt: number; clicked: boolean }>({
    x: 0,
    y: 0,
    startedAt: 0,
    clicked: false,
  });
  const lastVideoTimeRef = useRef(-1);

  const attachPreviewCanvas = useCallback((el: HTMLCanvasElement | null) => {
    previewCanvasRef.current = el;
  }, []);

  const attachPipCanvas = useCallback((el: HTMLCanvasElement | null) => {
    pipCanvasRef.current = el;
  }, []);

  const stop = useCallback(() => {
    activeRef.current = false;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
      videoRef.current = null;
    }
    pinchDownRef.current = false;
    prevScrollYRef.current = null;
    filterXRef.current.reset();
    filterYRef.current.reset();
    setState((prev) => ({
      ...prev,
      active: false,
      initializing: false,
      handDetected: false,
      gesture: "none",
      pinchStrength: 0,
      dwellProgress: 0,
      hoveredLabel: null,
      pinchLocked: false,
    }));
  }, []);

  const drawCanvasFrame = useCallback(
    (
      canvas: HTMLCanvasElement | null,
      video: HTMLVideoElement,
      landmarks: Array<{ x: number; y: number }> | null,
      isPinching: boolean,
      isLocked: boolean
    ) => {
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      const margin = settingsRef.current.margin;
      ctx.save();
      ctx.clearRect(0, 0, w, h);
      // Mirror horizontally for natural webcam feel
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, w, h);

      // Active control zone box
      ctx.strokeStyle = isLocked
        ? "rgba(16, 185, 129, 0.7)"
        : "rgba(56, 189, 248, 0.45)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(w * margin, h * margin, w * (1 - 2 * margin), h * (1 - 2 * margin));

      if (landmarks && landmarks.length >= 21) {
        ctx.strokeStyle = isPinching ? "#34D399" : "#38BDF8";
        ctx.lineWidth = 2;
        for (const [a, b] of HAND_CONNECTIONS) {
          const p1 = landmarks[a];
          const p2 = landmarks[b];
          ctx.beginPath();
          ctx.moveTo(p1.x * w, p1.y * h);
          ctx.lineTo(p2.x * w, p2.y * h);
          ctx.stroke();
        }

        for (let i = 0; i < landmarks.length; i++) {
          const pt = landmarks[i];
          const isTip = i === 4 || i === 8 || i === 12;
          ctx.beginPath();
          ctx.arc(pt.x * w, pt.y * h, isTip ? 5 : 2.5, 0, Math.PI * 2);
          ctx.fillStyle =
            i === 8
              ? isPinching
                ? "#10B981"
                : "#FACC15"
              : i === 4
              ? "#F472B6"
              : "#E0F2FE";
          ctx.fill();
        }
      }
      ctx.restore();
    },
    []
  );

  const start = useCallback(async () => {
    if (activeRef.current) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setState((prev) => ({
        ...prev,
        error: "Camera access is not available in this browser.",
      }));
      return;
    }

    setState((prev) => ({ ...prev, initializing: true, error: null }));

    try {
      if (!landmarkerRef.current) {
        const vision = await FilesetResolver.forVisionTasks("/mediapipe-wasm");
        try {
          landmarkerRef.current = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: "/models/hand_landmarker.task",
              delegate: "GPU",
            },
            runningMode: "VIDEO",
            numHands: 1,
            minHandDetectionConfidence: 0.65,
            minHandPresenceConfidence: 0.65,
            minTrackingConfidence: 0.65,
          });
        } catch {
          landmarkerRef.current = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: "/models/hand_landmarker.task",
              delegate: "CPU",
            },
            runningMode: "VIDEO",
            numHands: 1,
            minHandDetectionConfidence: 0.65,
            minHandPresenceConfidence: 0.65,
            minTrackingConfidence: 0.65,
          });
        }
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "user" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30 },
        },
        audio: false,
      });

      const video = document.createElement("video");
      video.playsInline = true;
      video.muted = true;
      video.srcObject = stream;
      await video.play();

      streamRef.current = stream;
      videoRef.current = video;
      activeRef.current = true;
      lastVideoTimeRef.current = -1;
      filterXRef.current.reset();
      filterYRef.current.reset();
      smoothPosRef.current = {
        x: window.innerWidth * 0.5,
        y: window.innerHeight * 0.5,
      };
      dwellAnchorRef.current = {
        x: smoothPosRef.current.x,
        y: smoothPosRef.current.y,
        startedAt: performance.now(),
        clicked: false,
      };

      setState((prev) => ({
        ...prev,
        active: true,
        initializing: false,
        error: null,
      }));

      const tick = () => {
        if (!activeRef.current || !videoRef.current || !landmarkerRef.current) return;
        const vid = videoRef.current;

        if (vid.readyState >= 2 && vid.currentTime !== lastVideoTimeRef.current) {
          lastVideoTimeRef.current = vid.currentTime;
          const nowMs = performance.now();
          const nowSec = nowMs / 1000;
          let landmarks: Array<{ x: number; y: number }> | null = null;

          try {
            const res = landmarkerRef.current.detectForVideo(vid, nowMs);
            if (res.landmarks && res.landmarks.length > 0) {
              landmarks = res.landmarks[0];
            }
          } catch {
            // Skip occasional dropped frame cleanly
          }

          if (landmarks && landmarks.length >= 21) {
            const wrist = landmarks[0];
            const indexMcp = landmarks[5];
            const midMcp = landmarks[9];
            const pinkyMcp = landmarks[17];
            const palm = Math.max(
              0.05,
              (dist2D(wrist, midMcp) + dist2D(indexMcp, pinkyMcp)) * 0.55
            );

            const thumb = landmarks[4];
            const indexTip = landmarks[8];
            const indexDip = landmarks[7];
            const indexPip = landmarks[6];
            const middleTip = landmarks[12];
            const middlePip = landmarks[10];

            // Weighted fingertip + DIP blend suppresses single-landmark flicker
            const aimX = indexTip.x * 0.85 + indexDip.x * 0.15;
            const aimY = indexTip.y * 0.85 + indexDip.y * 0.15;

            const margin = settingsRef.current.margin;
            const normX = clamp01(((1 - aimX) - margin) / (1 - 2 * margin));
            const normY = clamp01((aimY - margin) / (1 - 2 * margin));

            const rawTargetX = normX * window.innerWidth;
            const rawTargetY = normY * window.innerHeight;

            // One-Euro adaptive smoothing: steady at low speed, responsive on sweeps
            const speedNorm = settingsRef.current.smoothing; // 0.15..0.85
            const minCutoff = 0.8 + speedNorm * 1.4;
            const beta = 0.004 + speedNorm * 0.022;
            const filteredX = filterXRef.current.filter(rawTargetX, nowSec, minCutoff, beta);
            const filteredY = filterYRef.current.filter(rawTargetY, nowSec, minCutoff, beta);

            const pinchRatio = dist2D(thumb, indexTip) / palm;
            const pinchStrength = clamp01((0.58 - pinchRatio) / 0.27);
            const twoFingerGap = dist2D(indexTip, middleTip) / palm;
            const twoFingersUp =
              indexTip.y < indexPip.y &&
              middleTip.y < middlePip.y &&
              twoFingerGap < 0.34 &&
              pinchRatio > 0.44;

            // Pinch-lock: stabilize cursor right as thumb & index close so clicks stay locked on target
            const pinchLocked = settingsRef.current.pinchLock && pinchRatio < 0.38 && !twoFingersUp;
            let nextX = smoothPosRef.current.x;
            let nextY = smoothPosRef.current.y;
            if (!pinchLocked) {
              const deltaPx = Math.hypot(filteredX - nextX, filteredY - nextY);
              if (deltaPx > 1.35) {
                nextX = filteredX;
                nextY = filteredY;
                smoothPosRef.current = { x: nextX, y: nextY };
              }
            }

            let gesture: AirMouseGesture = "moving";
            let clickedLabel: string | null = null;
            let didClick = false;
            let dwellProgress = 0;

            if (twoFingersUp) {
              gesture = "scrolling";
              if (prevScrollYRef.current !== null) {
                const dy = prevScrollYRef.current - indexTip.y;
                if (Math.abs(dy) > 0.0045) {
                  scrollContainerAt(nextX, nextY, -dy * 950);
                }
              }
              prevScrollYRef.current = indexTip.y;
              dwellAnchorRef.current = { x: nextX, y: nextY, startedAt: nowMs, clicked: false };
            } else {
              prevScrollYRef.current = null;

              if (pinchRatio < 0.31) {
                gesture = "pinching";
                if (!pinchDownRef.current && nowMs - lastClickAtRef.current > 340) {
                  lastClickAtRef.current = nowMs;
                  clickedLabel = triggerClickAt(nextX, nextY);
                  didClick = true;
                }
                pinchDownRef.current = true;
              } else if (pinchRatio > 0.44) {
                pinchDownRef.current = false;
              }

              // Optional hover-dwell auto click
              if (settingsRef.current.dwellClick && !pinchDownRef.current) {
                const moved = Math.hypot(
                  nextX - dwellAnchorRef.current.x,
                  nextY - dwellAnchorRef.current.y
                );
                if (moved > 18) {
                  dwellAnchorRef.current = { x: nextX, y: nextY, startedAt: nowMs, clicked: false };
                } else if (!dwellAnchorRef.current.clicked) {
                  const elapsed = nowMs - dwellAnchorRef.current.startedAt;
                  dwellProgress = clamp01(elapsed / 950);
                  if (elapsed >= 950 && nowMs - lastClickAtRef.current > 450) {
                    const hoverTarget = document.elementFromPoint(nextX, nextY);
                    if (
                      hoverTarget?.closest(
                        "button, a, label, [role='button'], [role='switch'], input, select"
                      )
                    ) {
                      lastClickAtRef.current = nowMs;
                      clickedLabel = triggerClickAt(nextX, nextY);
                      didClick = true;
                      dwellAnchorRef.current.clicked = true;
                    }
                  }
                }
              }
            }

            const hoveredLabel = describeElement(document.elementFromPoint(nextX, nextY));

            drawCanvasFrame(
              previewCanvasRef.current,
              vid,
              landmarks,
              gesture === "pinching",
              pinchLocked
            );
            drawCanvasFrame(
              pipCanvasRef.current,
              vid,
              landmarks,
              gesture === "pinching",
              pinchLocked
            );

            setState((prev) => ({
              ...prev,
              handDetected: true,
              gesture,
              cursorX: nextX,
              cursorY: nextY,
              pinchStrength,
              dwellProgress,
              hoveredLabel,
              lastClickedLabel: didClick ? clickedLabel || prev.lastClickedLabel : prev.lastClickedLabel,
              clickCount: didClick ? prev.clickCount + 1 : prev.clickCount,
              clickPulseAt: didClick ? nowMs : prev.clickPulseAt,
              pinchLocked,
            }));
          } else {
            prevScrollYRef.current = null;
            pinchDownRef.current = false;
            drawCanvasFrame(previewCanvasRef.current, vid, null, false, false);
            drawCanvasFrame(pipCanvasRef.current, vid, null, false, false);

            setState((prev) =>
              prev.handDetected || prev.gesture !== "none"
                ? {
                    ...prev,
                    handDetected: false,
                    gesture: "none",
                    pinchStrength: 0,
                    dwellProgress: 0,
                    hoveredLabel: null,
                    pinchLocked: false,
                  }
                : prev
            );
          }
        }

        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      stop();
      setState((prev) => ({
        ...prev,
        initializing: false,
        error:
          err instanceof Error && err.name === "NotAllowedError"
            ? "Camera permission was denied. Allow webcam access in your browser bar and try again."
            : err instanceof Error
            ? err.message
            : "Could not start Finger Air Mouse.",
      }));
    }
  }, [drawCanvasFrame, stop]);

  useEffect(() => {
    return () => {
      stop();
      landmarkerRef.current?.close();
      landmarkerRef.current = null;
    };
  }, [stop]);

  return {
    state,
    settings,
    setSettings,
    start,
    stop,
    attachPreviewCanvas,
    attachPipCanvas,
  };
}
