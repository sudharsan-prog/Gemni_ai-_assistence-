import { useState } from "react";
import {
  Bike,
  Check,
  Copy,
  ExternalLink,
  Film,
  Plus,
  Ticket,
  Train,
  Trash2,
  Utensils,
} from "lucide-react";
import { buildBookingLinks } from "../lib/storage";
import type {
  BookingCategory,
  BookingItem,
  BookingStatus,
} from "../types/jarvis";

interface BookingsViewProps {
  bookings: BookingItem[];
  onAddBooking: (
    booking: Omit<BookingItem, "id" | "createdAt">,
    alsoAddTask?: boolean
  ) => void;
  onUpdateStatus: (id: string, status: BookingStatus) => void;
  onDeleteBooking: (id: string) => void;
  onSpeakText: (text: string) => void;
}

const CATEGORIES: Array<{
  id: BookingCategory;
  label: string;
  defaultProvider: string;
  icon: typeof Bike;
}> = [
  { id: "ride", label: "Auto / Ride", defaultProvider: "Rapido", icon: Bike },
  { id: "movie", label: "Movie Tickets", defaultProvider: "BookMyShow", icon: Film },
  { id: "travel", label: "Train / Bus / Flight", defaultProvider: "RedBus / IRCTC", icon: Train },
  { id: "food", label: "Food Delivery", defaultProvider: "Swiggy", icon: Utensils },
  { id: "other", label: "Other Booking", defaultProvider: "Custom", icon: Ticket },
];

const STATUSES: BookingStatus[] = ["Planned", "Booked", "Completed", "Cancelled"];

export function BookingsView({
  bookings,
  onAddBooking,
  onUpdateStatus,
  onDeleteBooking,
  onSpeakText,
}: BookingsViewProps) {
  const [category, setCategory] = useState<BookingCategory>("ride");
  const [title, setTitle] = useState("");
  const [provider, setProvider] = useState("Rapido");
  const [fromLocation, setFromLocation] = useState("");
  const [toLocation, setToLocation] = useState("");
  const [dateTimeLabel, setDateTimeLabel] = useState("");
  const [guestsOrSeats, setGuestsOrSeats] = useState("");
  const [notes, setNotes] = useState("");
  const [alsoAddTask, setAlsoAddTask] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleSelectCategory = (cat: BookingCategory) => {
    setCategory(cat);
    const info = CATEGORIES.find((c) => c.id === cat);
    if (info) setProvider(info.defaultProvider);
  };

  const handleCreate = () => {
    const cleanTitle =
      title.trim() ||
      (category === "ride" && (fromLocation || toLocation)
        ? `${provider} ride ${fromLocation || "here"} to ${toLocation || "destination"}`
        : "");
    if (!cleanTitle) return;

    const links = buildBookingLinks(category, cleanTitle, fromLocation, toLocation);
    onAddBooking(
      {
        category,
        title: cleanTitle,
        provider: provider.trim() || "Provider",
        fromLocation: fromLocation.trim() || undefined,
        toLocation: toLocation.trim() || undefined,
        dateTimeLabel: dateTimeLabel.trim() || undefined,
        guestsOrSeats: guestsOrSeats.trim() || undefined,
        notes: notes.trim() || undefined,
        status: "Planned",
        links,
      },
      alsoAddTask
    );
    onSpeakText(
      `Prepared your ${provider || category} booking for ${cleanTitle}. Tap the provider link below to confirm OTP and payment.`
    );
    setTitle("");
    setFromLocation("");
    setToLocation("");
    setDateTimeLabel("");
    setGuestsOrSeats("");
    setNotes("");
  };

  const copyDetails = async (item: BookingItem) => {
    const text = [
      `${item.provider}: ${item.title}`,
      item.fromLocation ? `From: ${item.fromLocation}` : "",
      item.toLocation ? `To: ${item.toLocation}` : "",
      item.dateTimeLabel ? `When: ${item.dateTimeLabel}` : "",
      item.guestsOrSeats ? `Count/Seats: ${item.guestsOrSeats}` : "",
      item.notes ? `Notes: ${item.notes}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 md:px-6 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <section className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#061630]/70 backdrop-blur-md p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-300 flex items-center justify-center shrink-0">
              <Ticket className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Personal Booking Hub
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Prepare Rapido auto rides, movie tickets, travel, or food orders with ready launch links and task tracking. Final OTP and UPI/card checkout always happen safely in the official app.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleSelectCategory(cat.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    active
                      ? "bg-blue-600 text-white border-blue-600"
                      : "border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                category === "ride"
                  ? "e.g., Morning office auto"
                  : category === "movie"
                  ? "e.g., Leo 7PM IMAX"
                  : category === "food"
                  ? "e.g., Chicken Biryani from Dindigul Thalappakatti"
                  : "Booking title"
              }
              className="md:col-span-5 px-3.5 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 text-sm text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              placeholder="App / Provider"
              className="md:col-span-3 px-3.5 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 text-sm text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={dateTimeLabel}
              onChange={(e) => setDateTimeLabel(e.target.value)}
              placeholder="When (e.g., Today 7:00 PM)"
              className="md:col-span-4 px-3.5 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 text-sm text-slate-900 dark:text-white"
            />

            {(category === "ride" || category === "travel" || category === "other") && (
              <>
                <input
                  type="text"
                  value={fromLocation}
                  onChange={(e) => setFromLocation(e.target.value)}
                  placeholder="Pickup / From"
                  className="md:col-span-4 px-3.5 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 text-sm text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={toLocation}
                  onChange={(e) => setToLocation(e.target.value)}
                  placeholder="Drop / To"
                  className="md:col-span-4 px-3.5 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 text-sm text-slate-900 dark:text-white"
                />
              </>
            )}
            <input
              type="text"
              value={guestsOrSeats}
              onChange={(e) => setGuestsOrSeats(e.target.value)}
              placeholder={category === "movie" ? "Seats / count (e.g., 2)" : "Passengers / items"}
              className="md:col-span-4 px-3.5 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 text-sm text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional notes (theater, preference, landmark)"
              className="md:col-span-8 px-3.5 py-2 rounded-lg border border-sky-200/85 dark:border-sky-400/22 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={alsoAddTask}
                onChange={(e) => setAlsoAddTask(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Also add to Tasks checklist</span>
            </label>
            <button
              type="button"
              onClick={handleCreate}
              disabled={!title.trim() && !(category === "ride" && (fromLocation.trim() || toLocation.trim()))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              <span>Prepare Booking</span>
            </button>
          </div>
        </section>

        {/* Booking Tracker */}
        <section className="space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
            Your Bookings ({bookings.length})
          </div>
          {bookings.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-white/[0.1] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No bookings prepared yet. Ask Jarvis by voice like &ldquo;Book a Rapido auto from T Nagar to Tambaram&rdquo; or create one above.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {bookings.map((item) => (
                <article
                  key={item.id}
                  className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#061630]/70 backdrop-blur-md p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
                        {item.provider} · {item.category}
                      </div>
                      <h3 className="font-semibold text-sm text-slate-900 dark:text-white mt-0.5">
                        {item.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => copyDetails(item)}
                        className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded"
                        aria-label="Copy booking details"
                      >
                        {copiedId === item.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteBooking(item.id)}
                        className="p-1.5 text-slate-400 hover:text-red-500 rounded"
                        aria-label="Delete booking"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                    {(item.fromLocation || item.toLocation) && (
                      <div>
                        <strong>Route:</strong> {item.fromLocation || "—"} → {item.toLocation || "—"}
                      </div>
                    )}
                    {item.dateTimeLabel && (
                      <div>
                        <strong>When:</strong> {item.dateTimeLabel}
                      </div>
                    )}
                    {item.guestsOrSeats && (
                      <div>
                        <strong>Count:</strong> {item.guestsOrSeats}
                      </div>
                    )}
                    {item.notes && (
                      <div>
                        <strong>Note:</strong> {item.notes}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {item.links.map((lk, i) => (
                      <a
                        key={i}
                        href={lk.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F0F7FF]/80 dark:bg-[#041026]/78 border border-sky-200/80 dark:border-sky-400/20 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-blue-500/50"
                      >
                        <span>{lk.label}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ))}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-white/[0.06]">
                    <span className="text-[11px] text-slate-500">Status</span>
                    <select
                      value={item.status}
                      onChange={(e) =>
                        onUpdateStatus(item.id, e.target.value as BookingStatus)
                      }
                      className="text-xs px-2.5 py-1 rounded-md border border-sky-200/85 dark:border-sky-400/22 bg-[#F0F7FF]/80 dark:bg-[#041026]/78 text-slate-900 dark:text-white"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
