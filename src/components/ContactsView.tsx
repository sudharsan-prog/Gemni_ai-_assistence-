import { useMemo, useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  MessageSquare,
  Phone,
  Plus,
  Search,
  Smartphone,
  Trash2,
  Volume2,
} from "lucide-react";
import { sanitizePhoneForTel } from "../lib/storage";
import type { ContactItem } from "../types/jarvis";

interface ContactsViewProps {
  contacts: ContactItem[];
  userName: string;
  iosPhoneNumber: string;
  pendingBriefingText: string;
  onAddContact: (name: string, phone: string, relationship?: string) => void;
  onDeleteContact: (id: string) => void;
  onSpeakBriefing: (text: string) => void;
  onUpdateIosPhone: (phone: string) => void;
}

export function ContactsView({
  contacts,
  userName,
  iosPhoneNumber,
  pendingBriefingText,
  onAddContact,
  onDeleteContact,
  onSpeakBriefing,
  onUpdateIosPhone,
}: ContactsViewProps) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [relationship, setRelationship] = useState("");
  const [search, setSearch] = useState("");
  const [copiedTip, setCopiedTip] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.relationship || "").toLowerCase().includes(q)
      );
    });
  }, [contacts, search]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;
    onAddContact(name.trim(), phone.trim(), relationship.trim() || undefined);
    setName("");
    setPhone("");
    setRelationship("");
  };

  const iosDigits = sanitizePhoneForTel(iosPhoneNumber);
  const encodedBriefing = encodeURIComponent(pendingBriefingText);
  const iosTelUrl = iosDigits ? `tel:${iosDigits}` : "";
  const iosSmsUrl = iosDigits ? `sms:${iosDigits}&body=${encodedBriefing}` : "";
  const iosWaUrl = iosDigits
    ? `https://wa.me/${iosDigits.replace(/^\+/, "")}?text=${encodedBriefing}`
    : "";

  const shortcutTip = `On iPhone Shortcuts: Create a Personal Automation (e.g. Time of Day 9:00 AM) -> Action "Open URLs" (${window.location.origin}) -> Action "Speak Text" ("${pendingBriefingText}").`;

  const handleCopyTip = async () => {
    try {
      await navigator.clipboard.writeText(shortcutTip);
      setCopiedTip(true);
      setTimeout(() => setCopiedTip(false), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 md:px-8 py-6">
      <div className="max-w-4xl mx-auto space-y-6 pb-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Contacts &amp; iPhone Briefing
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Save phone numbers locally to call by voice, or send your pending works briefing straight to your iPhone.
          </p>
        </div>

        {/* iPhone Briefing Call panel */}
        <section className="rounded-2xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Smartphone className="w-4.5 h-4.5" />
            </div>
            <div className="space-y-1 min-w-0">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {userName || "Sudharsan"}&rsquo;s iOS briefing call
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Save your iPhone number to call, SMS, or WhatsApp your pending tasks summary in one tap.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="tel"
              value={iosPhoneNumber}
              onChange={(e) => onUpdateIosPhone(e.target.value)}
              placeholder="Your iPhone number (e.g. +91 98765 43210)"
              className="flex-1 px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-sky-200/80 dark:border-sky-400/20 font-mono text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
            />
            <button
              type="button"
              onClick={() => onSpeakBriefing(pendingBriefingText)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] whitespace-nowrap shrink-0"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Speak briefing</span>
            </button>
          </div>

          <p className="rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-sky-200/70 dark:border-sky-400/14 p-3 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
            {pendingBriefingText}
          </p>

          {iosDigits && (
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={iosTelUrl}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Call my iPhone</span>
              </a>
              <a
                href={iosSmsUrl}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Send via SMS</span>
              </a>
              <a
                href={iosWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-sky-200/85 dark:border-sky-400/22 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Send via WhatsApp</span>
              </a>
            </div>
          )}

          <div className="pt-2 border-t border-sky-200/70 dark:border-sky-400/14 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span>Tip: Use iPhone Shortcuts for automated daily spoken reminders.</span>
            <button
              type="button"
              onClick={handleCopyTip}
              className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline"
            >
              {copiedTip ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{copiedTip ? "Copied setup" : "Copy iOS Shortcut tip"}</span>
            </button>
          </div>
        </section>

        {/* Add contact form */}
        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 p-3 rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md"
        >
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name (e.g. Mom)"
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-sky-200/80 dark:border-sky-400/20 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
          />
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone number"
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-sky-200/80 dark:border-sky-400/20 font-mono text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
          />
          <input
            type="text"
            value={relationship}
            onChange={(e) => setRelationship(e.target.value)}
            placeholder="Note (optional)"
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-sky-200/80 dark:border-sky-400/20 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            disabled={!name.trim() || !phone.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Save contact</span>
          </button>
        </form>

        {contacts.length > 0 && (
          <div className="relative sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search contacts..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
            />
          </div>
        )}

        <div className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md divide-y divide-slate-200/80 dark:divide-white/[0.06]">
          {filtered.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                No contacts saved yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Add a phone number above so Jarvis can dial by name when you ask.
              </p>
            </div>
          ) : (
            filtered.map((contact) => {
              const tel = `tel:${sanitizePhoneForTel(contact.phone)}`;
              return (
                <div
                  key={contact.id}
                  className="flex items-center justify-between gap-4 px-4 py-3.5"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {contact.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5">
                      <span className="font-mono tabular-nums">{contact.phone}</span>
                      {contact.relationship && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{contact.relationship}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={tel}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Call</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => onDeleteContact(contact.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
                      aria-label={`Delete ${contact.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
