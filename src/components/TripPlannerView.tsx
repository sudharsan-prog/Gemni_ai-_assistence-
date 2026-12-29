import { useCallback, useEffect, useRef, useState } from "react";
import {
  AdvancedMarker,
  APILoadingStatus,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from "@vis.gl/react-google-maps";
import {
  BookmarkPlus,
  Compass,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  Plus,
  Sparkles,
  Trash2,
  Volume2,
} from "lucide-react";
import { createId } from "../lib/storage";
import type {
  GeminiTextModel,
  SupportedLang,
  TripPlaceLink,
  TripPlanResult,
  TripTravelMode,
} from "../types/jarvis";

interface TripPlannerViewProps {
  language: SupportedLang;
  geminiModel: GeminiTextModel;
  initialPlan?: TripPlanResult | null;
  quotaExceeded: boolean;
  onSpeakSummary: (text: string) => void;
  onSaveTripNote: (title: string, content: string) => void;
  onAddTripTask: (title: string) => void;
}

interface LatLngLiteral {
  lat: number;
  lng: number;
}

interface LatLngLike {
  lat: (() => number) | number;
  lng: (() => number) | number;
}

interface PolylineLike {
  setOptions: (opts: { strokeColor?: string; strokeWeight?: number; strokeOpacity?: number }) => void;
  setMap: (map: unknown) => void;
}

interface RouteLegLike {
  startLocation?: LatLngLike | null;
  endLocation?: LatLngLike | null;
}

interface RouteResultLike {
  createPolylines: () => PolylineLike[];
  viewport?: unknown;
  distanceMeters?: number;
  durationMillis?: number;
  path?: LatLngLike[];
  legs?: RouteLegLike[];
}

interface RouteMarkerPoint {
  id: string;
  label: string;
  role: "origin" | "stop" | "destination";
  position: LatLngLiteral;
}

interface RouteMetrics {
  distanceMeters: number;
  durationMillis: number;
}

function serializeEndpoint(value: string): string {
  return value.trim();
}

function isQuotaOrAuthFailure(err: unknown): {
  isQuota: boolean;
  halt: boolean;
  message: string;
} {
  const anyErr = err as { status?: number; code?: number; message?: string };
  const msg = String(anyErr?.message || err || "");
  const lower = msg.toLowerCase();
  const isQuota =
    anyErr?.status === 429 ||
    lower.includes("429") ||
    lower.includes("resource_exhausted") ||
    lower.includes("over_query_limit") ||
    lower.includes("quota");
  const isAuthOrBadReq =
    anyErr?.status === 403 ||
    anyErr?.status === 400 ||
    lower.includes("permission_denied") ||
    lower.includes("request_denied") ||
    lower.includes("invalid_request");
  return {
    isQuota,
    halt: isQuota || isAuthOrBadReq,
    message: isQuota
      ? "Google Maps daily quota reached. Route preview paused."
      : msg || "Could not compute route on Google Maps.",
  };
}

function formatDuration(ms: number): string {
  const totalMinutes = Math.max(1, Math.round(ms / 60000));
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hrs === 0) return `${mins} min`;
  return mins === 0 ? `${hrs} hr` : `${hrs} hr ${mins} min`;
}

function toLatLngLiteral(
  loc: LatLngLike | null | undefined
): LatLngLiteral | null {
  if (!loc) return null;
  if (typeof loc.lat === "function" && typeof loc.lng === "function") {
    return { lat: loc.lat(), lng: loc.lng() };
  }
  if (typeof loc.lat === "number" && typeof loc.lng === "number") {
    return { lat: loc.lat, lng: loc.lng };
  }
  return null;
}

function MapStatusAndRouteLayer({
  origin,
  destination,
  stops,
  travelMode,
  routeTrigger,
  onRouteComputed,
  onMarkersResolved,
  onRouteError,
}: {
  origin: string;
  destination: string;
  stops: string[];
  travelMode: TripTravelMode;
  routeTrigger: number;
  onRouteComputed: (metrics: RouteMetrics | null) => void;
  onMarkersResolved: (markers: RouteMarkerPoint[]) => void;
  onRouteError: (msg: string | null) => void;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary("routes");
  const loadingStatus = useApiLoadingStatus();

  const polylinesRef = useRef<PolylineLike[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const haltedKeyRef = useRef<string | null>(null);
  const originRef = useRef(origin);
  const destinationRef = useRef(destination);
  const stopsRef = useRef(stops);

  useEffect(() => {
    originRef.current = origin;
    destinationRef.current = destination;
    stopsRef.current = stops;
  });

  const originKey = serializeEndpoint(origin);
  const destinationKey = serializeEndpoint(destination);
  const stopsKey = stops.map(serializeEndpoint).filter(Boolean).join("|");

  useEffect(() => {
    if (loadingStatus === APILoadingStatus.AUTH_FAILURE) {
      window.dispatchEvent(new Event("gmp-quota-exceeded"));
      onRouteError("Google Maps authentication or daily limit reached.");
    }
  }, [loadingStatus, onRouteError]);

  useEffect(() => {
    if (!originKey || !destinationKey || routeTrigger === 0) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      onRouteComputed(null);
      return;
    }

    if (!routesLib || !map) return;

    const requestKey = `${originKey}->${stopsKey}->${destinationKey}:${travelMode}:${routeTrigger}`;
    if (
      lastFetchedKeyRef.current === requestKey ||
      haltedKeyRef.current === requestKey
    ) {
      return;
    }

    let cancelled = false;
    lastFetchedKeyRef.current = requestKey;
    onRouteError(null);

    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    const activeStops = stopsRef.current.map(serializeEndpoint).filter(Boolean);
    const request: Record<string, unknown> = {
      origin: originRef.current.trim(),
      destination: destinationRef.current.trim(),
      ...(activeStops.length > 0
        ? { intermediates: activeStops.map((location) => ({ location })) }
        : {}),
      travelMode,
      fields: ["path", "distanceMeters", "durationMillis", "viewport", "legs"],
    };

    const routeService = routesLib as unknown as {
      Route: {
        computeRoutes: (
          req: Record<string, unknown>
        ) => Promise<{ routes?: RouteResultLike[] }>;
      };
    };

    routeService.Route.computeRoutes(request)
      .then(({ routes }) => {
        if (cancelled) return;
        if (!routes || routes.length === 0) {
          onRouteComputed(null);
          onMarkersResolved([]);
          onRouteError("No route found between those locations.");
          return;
        }

        const primaryRoute = routes[0];
        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline: PolylineLike) => {
          polyline.setOptions({
            strokeColor: "#0284c7",
            strokeWeight: 5,
            strokeOpacity: 0.9,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          (map as unknown as { fitBounds: (b: unknown) => void }).fitBounds(
            primaryRoute.viewport
          );
        }

        onRouteComputed({
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
        });

        const resolvedMarkers: RouteMarkerPoint[] = [];
        const pathPts = primaryRoute.path || [];
        const legs = primaryRoute.legs || [];

        const startPt =
          toLatLngLiteral(legs[0]?.startLocation) ||
          (pathPts.length > 0 ? toLatLngLiteral(pathPts[0]) : null);
        if (startPt) {
          resolvedMarkers.push({
            id: "origin-marker",
            label: originRef.current.trim(),
            role: "origin",
            position: startPt,
          });
        }

        if (legs.length > 1) {
          for (let i = 0; i < legs.length - 1; i++) {
            const stopPt = toLatLngLiteral(legs[i]?.endLocation);
            if (stopPt) {
              resolvedMarkers.push({
                id: `stop-${i}`,
                label: activeStops[i] || `Stop ${i + 1}`,
                role: "stop",
                position: stopPt,
              });
            }
          }
        }

        const endPt =
          toLatLngLiteral(legs[legs.length - 1]?.endLocation) ||
          (pathPts.length > 1 ? toLatLngLiteral(pathPts[pathPts.length - 1]) : null);
        if (endPt) {
          resolvedMarkers.push({
            id: "destination-marker",
            label: destinationRef.current.trim(),
            role: "destination",
            position: endPt,
          });
        }

        onMarkersResolved(resolvedMarkers);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const status = isQuotaOrAuthFailure(err);
        if (status.halt) {
          haltedKeyRef.current = requestKey;
        }
        if (status.isQuota) {
          window.dispatchEvent(new Event("gmp-quota-exceeded"));
        }
        onRouteComputed(null);
        onRouteError(status.message);
      });

    return () => {
      cancelled = true;
    };
  }, [
    routesLib,
    map,
    originKey,
    destinationKey,
    stopsKey,
    travelMode,
    routeTrigger,
    onRouteComputed,
    onMarkersResolved,
    onRouteError,
  ]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

function InteractiveTripMap({
  apiKey,
  language,
  origin,
  destination,
  stops,
  travelMode,
  routeTrigger,
  userCoords,
  onRouteComputed,
  onRouteError,
}: {
  apiKey: string;
  language: SupportedLang;
  origin: string;
  destination: string;
  stops: string[];
  travelMode: TripTravelMode;
  routeTrigger: number;
  userCoords: LatLngLiteral | null;
  onRouteComputed: (metrics: RouteMetrics | null) => void;
  onRouteError: (msg: string | null) => void;
}) {
  const [markers, setMarkers] = useState<RouteMarkerPoint[]>([]);
  const [activeMarker, setActiveMarker] = useState<RouteMarkerPoint | null>(null);
  const [selectedAnchor, setSelectedAnchor] = useState<unknown>(null);

  const handleMarkerRef = useCallback(
    (pt: RouteMarkerPoint, el: unknown) => {
      if (el && activeMarker?.id === pt.id) {
        setSelectedAnchor(el);
      }
    },
    [activeMarker?.id]
  );

  const defaultCenter: LatLngLiteral = userCoords || {
    lat: 13.0827,
    lng: 80.2707,
  };

  return (
    <APIProvider
      apiKey={apiKey}
      libraries={["routes", "marker"]}
      language={language === "ta" ? "ta" : "en"}
    >
      <div className="w-full h-[430px] min-h-[380px] rounded-xl overflow-hidden border border-sky-200/85 dark:border-sky-400/22 bg-slate-100 dark:bg-[#041026]">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={defaultCenter}
          defaultZoom={11}
          gestureHandling="greedy"
          internalUsageAttributionIds={["gmp_mcp_codeassist_v1_aistudio"]}
          className="w-full h-full"
        >
          <MapStatusAndRouteLayer
            origin={origin}
            destination={destination}
            stops={stops}
            travelMode={travelMode}
            routeTrigger={routeTrigger}
            onRouteComputed={onRouteComputed}
            onMarkersResolved={setMarkers}
            onRouteError={onRouteError}
          />

          {userCoords && (
            <AdvancedMarker position={userCoords} title="Your current GPS location">
              <Pin background="#0ea5e9" borderColor="#0369a1" glyphColor="#ffffff" />
            </AdvancedMarker>
          )}

          {markers.map((pt) => (
            <AdvancedMarker
              key={pt.id}
              position={pt.position}
              title={pt.label}
              ref={(el) => handleMarkerRef(pt, el)}
              onClick={() => {
                setActiveMarker(pt);
              }}
            >
              <Pin
                background={
                  pt.role === "origin"
                    ? "#10b981"
                    : pt.role === "destination"
                    ? "#ef4444"
                    : "#f59e0b"
                }
                borderColor="#0f172a"
                glyphColor="#ffffff"
              />
            </AdvancedMarker>
          ))}

          {activeMarker && selectedAnchor ? (
            <InfoWindow
              anchor={selectedAnchor as never}
              onCloseClick={() => {
                setActiveMarker(null);
                setSelectedAnchor(null);
              }}
            >
              <div className="text-xs text-slate-900 font-medium px-1 py-0.5">
                {activeMarker.role.toUpperCase()}: {activeMarker.label}
              </div>
            </InfoWindow>
          ) : null}
        </GoogleMap>
      </div>
    </APIProvider>
  );
}

export function TripPlannerView({
  language,
  geminiModel,
  initialPlan,
  quotaExceeded,
  onSpeakSummary,
  onSaveTripNote,
  onAddTripTask,
}: TripPlannerViewProps) {
  const mapsApiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "").trim();

  const [query, setQuery] = useState(
    initialPlan?.query ||
      "Plan a 2-day weekend trip from Chennai to Pondicherry with great South Indian food stops, beaches, and cafes."
  );
  const [origin, setOrigin] = useState(initialPlan?.origin || "Chennai, Tamil Nadu");
  const [destination, setDestination] = useState(
    initialPlan?.destination || "Puducherry"
  );
  const [stops, setStops] = useState<string[]>(initialPlan?.stops || ["Mahabalipuram"]);
  const [newStop, setNewStop] = useState("");
  const [days, setDays] = useState(initialPlan?.days || 2);
  const [travelMode, setTravelMode] = useState<TripTravelMode>(
    initialPlan?.travelMode || "DRIVING"
  );
  const [routeTrigger, setRouteTrigger] = useState(1);

  const [userCoords, setUserCoords] = useState<LatLngLiteral | null>(
    null
  );
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [routeMetrics, setRouteMetrics] = useState<RouteMetrics | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);

  const [planning, setPlanning] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [planResult, setPlanResult] = useState<TripPlanResult | null>(
    initialPlan || null
  );
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (initialPlan) {
      setPlanResult(initialPlan);
      if (initialPlan.origin) setOrigin(initialPlan.origin);
      if (initialPlan.destination) setDestination(initialPlan.destination);
      if (initialPlan.stops.length > 0) setStops(initialPlan.stops);
      if (initialPlan.query) setQuery(initialPlan.query);
    }
  }, [initialPlan]);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setGpsStatus("Geolocation is unavailable in this browser.");
      return;
    }
    setGpsStatus("Getting your GPS location...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        };
        setUserCoords(coords);
        setOrigin(`${coords.lat}, ${coords.lng}`);
        setGpsStatus(`Location locked (${coords.lat}, ${coords.lng})`);
        setRouteTrigger((n) => n + 1);
      },
      () => {
        setGpsStatus("Location permission denied. Enter an origin city or address.");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleAddStop = () => {
    const clean = newStop.trim();
    if (!clean) return;
    setStops((prev) => [...prev, clean]);
    setNewStop("");
  };

  const handleComputeRouteClick = () => {
    if (!origin.trim() || !destination.trim()) return;
    setRouteTrigger((n) => n + 1);
  };

  const handlePlanTrip = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!query.trim() && !destination.trim()) return;
    setPlanning(true);
    setPlanError(null);
    setSavedNotice(null);

    if (origin.trim() && destination.trim()) {
      setRouteTrigger((n) => n + 1);
    }

    try {
      const res = await fetch("/api/jarvis/trip/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: query.trim(),
          origin: origin.trim(),
          destination: destination.trim(),
          stops,
          days,
          travelMode,
          latitude: userCoords?.lat,
          longitude: userCoords?.lng,
          language,
          geminiModel,
        }),
      });
      const data = (await res.json()) as {
        itineraryMarkdown?: string;
        places?: TripPlaceLink[];
        error?: string;
      };
      if (res.status === 429) {
        window.dispatchEvent(new Event("gmp-quota-exceeded"));
      }
      if (!res.ok) {
        throw new Error(data.error || "Could not generate Google Maps trip plan.");
      }
      const nextPlan: TripPlanResult = {
        id: createId("trip"),
        query: query.trim(),
        origin: origin.trim(),
        destination: destination.trim(),
        stops,
        travelMode,
        days,
        itineraryMarkdown: data.itineraryMarkdown || "Trip plan ready.",
        places: Array.isArray(data.places) ? data.places : [],
        createdAt: Date.now(),
      };
      setPlanResult(nextPlan);
    } catch (err) {
      setPlanError(
        err instanceof Error ? err.message : "Failed to plan trip with Google Maps."
      );
    } finally {
      setPlanning(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 md:px-8 py-6">
      <div className="max-w-6xl mx-auto space-y-6 pb-12">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
              <Compass className="w-6 h-6 text-sky-600 dark:text-sky-400" />
              <span>Trip Planning AI &amp; Google Maps</span>
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Ask any Google Maps question, compute live routes, inspect verified places &amp; reviews, and plan multi-day itineraries in your selected language.
            </p>
          </div>
          <button
            type="button"
            onClick={handleUseMyLocation}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 bg-white/80 dark:bg-[#071936]/75 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.06] whitespace-nowrap shrink-0"
          >
            <Navigation className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            <span>Use my GPS</span>
          </button>
        </div>

        {gpsStatus && (
          <p className="text-xs text-sky-700 dark:text-sky-300 font-mono">
            {gpsStatus}
          </p>
        )}

        {/* Controls + Prompt */}
        <form
          onSubmit={(e) => void handlePlanTrip(e)}
          className="rounded-2xl border border-sky-200/85 dark:border-sky-400/22 bg-white/78 dark:bg-[#071936]/72 backdrop-blur-md p-5 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <label className="md:col-span-4 space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Origin
              </span>
              <input
                type="text"
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                placeholder="Chennai, Tamil Nadu"
                className="w-full px-3 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-white/90 dark:bg-[#041026]/80 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
              />
            </label>

            <label className="md:col-span-4 space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Destination
              </span>
              <input
                type="text"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder="Puducherry, Ooty, Madurai..."
                className="w-full px-3 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-white/90 dark:bg-[#041026]/80 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
              />
            </label>

            <label className="md:col-span-2 space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Travel Mode
              </span>
              <select
                value={travelMode}
                onChange={(e) => setTravelMode(e.target.value as TripTravelMode)}
                className="w-full px-3 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-white/90 dark:bg-[#041026]/80 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
              >
                <option value="DRIVING">Car / Drive</option>
                <option value="TWO_WHEELER">Bike / Two-Wheeler</option>
                <option value="TRANSIT">Public Transit</option>
                <option value="WALKING">Walking</option>
              </select>
            </label>

            <label className="md:col-span-2 space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Days
              </span>
              <input
                type="number"
                min={1}
                max={14}
                value={days}
                onChange={(e) =>
                  setDays(Math.max(1, Math.min(14, Number(e.target.value) || 1)))
                }
                className="w-full px-3 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-white/90 dark:bg-[#041026]/80 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
              />
            </label>
          </div>

          {/* Stops / Waypoints */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Stops:
            </span>
            {stops.map((st, idx) => (
              <span
                key={`${st}-${idx}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs bg-sky-500/12 dark:bg-sky-400/15 text-sky-900 dark:text-sky-100 border border-sky-300/50 dark:border-sky-400/25"
              >
                <span>{st}</span>
                <button
                  type="button"
                  onClick={() =>
                    setStops((prev) => prev.filter((_, i) => i !== idx))
                  }
                  aria-label={`Remove ${st}`}
                  className="text-slate-500 hover:text-red-500"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </span>
            ))}
            <div className="inline-flex items-center gap-1.5">
              <input
                type="text"
                value={newStop}
                onChange={(e) => setNewStop(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddStop();
                  }
                }}
                placeholder="Add stop..."
                className="px-2.5 py-1 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-white/90 dark:bg-[#041026]/80 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 w-36"
              />
              <button
                type="button"
                onClick={handleAddStop}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
              >
                <Plus className="w-3 h-3" />
                <span>Add</span>
              </button>
            </div>
          </div>

          {/* Ask Trip & Google Maps AI */}
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Ask Jarvis Trip &amp; Google Maps AI
            </span>
            <textarea
              rows={2}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ask anything: Best vegetarian restaurants near Marina Beach, weekend road trip from Chennai to Kodaikanal, or distance and stops to Madurai..."
              className="w-full px-3 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-white/90 dark:bg-[#041026]/80 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 resize-y"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="submit"
              disabled={planning}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-50 transition-colors"
            >
              {planning ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{planning ? "Planning with Google Maps..." : "Ask Trip AI"}</span>
            </button>

            <button
              type="button"
              onClick={handleComputeRouteClick}
              disabled={!origin.trim() || !destination.trim() || quotaExceeded}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 bg-white/80 dark:bg-[#071936]/75 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.06] disabled:opacity-40"
            >
              <MapPin className="w-3.5 h-3.5 text-emerald-500" />
              <span>Update Route on Map</span>
            </button>

            {routeMetrics && (
              <div className="ml-auto flex items-center gap-4 text-xs font-mono tabular-nums text-slate-700 dark:text-sky-200">
                <span>
                  Distance: <strong>{(routeMetrics.distanceMeters / 1000).toFixed(1)} km</strong>
                </span>
                <span>
                  Est. Time: <strong>{formatDuration(routeMetrics.durationMillis)}</strong>
                </span>
              </div>
            )}
          </div>
        </form>

        {/* Interactive Google Map */}
        <div className="space-y-2">
          {quotaExceeded ? (
            <div className="w-full h-[220px] rounded-2xl border border-amber-300 dark:border-amber-500/40 bg-amber-50/80 dark:bg-amber-950/30 p-6 flex flex-col justify-center items-center text-center gap-2">
              <p className="text-sm font-medium text-amber-900 dark:text-amber-100">
                Interactive map paused because the daily Google Maps quota limit was reached.
              </p>
              <p className="text-xs text-amber-700 dark:text-amber-300">
                Trip AI answers and saved notes below remain available.
              </p>
            </div>
          ) : mapsApiKey ? (
            <InteractiveTripMap
              apiKey={mapsApiKey}
              language={language}
              origin={origin}
              destination={destination}
              stops={stops}
              travelMode={travelMode}
              routeTrigger={routeTrigger}
              userCoords={userCoords}
              onRouteComputed={setRouteMetrics}
              onRouteError={setRouteError}
            />
          ) : (
            <div className="w-full h-[220px] rounded-2xl border border-sky-200/85 dark:border-sky-400/22 bg-white/75 dark:bg-[#071936]/70 p-6 flex flex-col justify-center items-center text-center gap-2">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
                Google Maps interactive canvas is waiting for VITE_GOOGLE_MAPS_API_KEY.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                You can still use Trip AI below for Google Maps grounded places and itineraries.
              </p>
            </div>
          )}

          {routeError && (
            <p className="text-xs text-amber-600 dark:text-amber-400">{routeError}</p>
          )}
        </div>

        {/* Grounded AI Response + Google Maps Places & Attribution */}
        {planError && (
          <div className="rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50/80 dark:bg-red-950/30 p-4 text-sm text-red-700 dark:text-red-200">
            {planError}
          </div>
        )}

        {planResult && (
          <section className="rounded-2xl border border-sky-200/85 dark:border-sky-400/22 bg-white/78 dark:bg-[#071936]/72 backdrop-blur-md p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-white/[0.08] pb-3">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Google Maps Grounded Itinerary · {planResult.days} day(s) · {planResult.travelMode}
                </div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {planResult.origin && planResult.destination
                    ? `${planResult.origin} → ${planResult.destination}`
                    : planResult.query}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSpeakSummary(planResult.itineraryMarkdown)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Speak itinerary</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSaveTripNote(
                      `Trip: ${planResult.origin || "Route"} to ${planResult.destination || "Plan"}`,
                      planResult.itineraryMarkdown
                    );
                    onAddTripTask(
                      `Prepare trip: ${planResult.destination || planResult.query.slice(0, 48)}`
                    );
                    setSavedNotice("Saved itinerary to Notes and added a prep task.");
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  <span>Save trip</span>
                </button>
              </div>
            </div>

            {savedNotice && (
              <p className="text-xs text-emerald-600 dark:text-emerald-400">
                {savedNotice}
              </p>
            )}

            <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-200">
              {planResult.itineraryMarkdown}
            </div>

            {planResult.places.length > 0 && (
              <div className="pt-4 border-t border-slate-200/80 dark:border-white/[0.08] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Google Maps Sources &amp; Places
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Source: Google Maps
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {planResult.places.map((pl, idx) => (
                    <a
                      key={`${pl.url}-${idx}`}
                      href={pl.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-3 rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-slate-50/70 dark:bg-white/[0.03] hover:border-sky-400/60 transition-colors space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {pl.title}
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                      </div>
                      {pl.reviewSnippets && pl.reviewSnippets.length > 0 && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                          &ldquo;{pl.reviewSnippets[0]}&rdquo;
                        </p>
                      )}
                    </a>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
