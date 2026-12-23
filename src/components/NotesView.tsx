import { useMemo, useState } from "react";
import { Eye, PenLine, Plus, Search, Trash2 } from "lucide-react";
import { MarkdownText } from "./MarkdownText";
import type { NoteItem } from "../types/jarvis";

interface NotesViewProps {
  notes: NoteItem[];
  onCreateNote: () => NoteItem;
  onUpdateNote: (id: string, patch: Partial<Pick<NoteItem, "title" | "content" | "category">>) => void;
  onDeleteNote: (id: string) => void;
}

const CATEGORIES = ["All", "Memory", "Personal", "Work", "Ideas", "Reference"];

export function NotesView({
  notes,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
}: NotesViewProps) {
  const [selectedId, setSelectedId] = useState<string>(notes[0]?.id || "");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [previewMode, setPreviewMode] = useState(false);

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes
      .filter((n) => {
        if (category !== "All" && n.category !== category) return false;
        if (
          q &&
          !n.title.toLowerCase().includes(q) &&
          !n.content.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [notes, search, category]);

  const activeNote =
    notes.find((n) => n.id === selectedId) || filteredNotes[0] || null;

  const handleNew = () => {
    const created = onCreateNote();
    setSelectedId(created.id);
    setPreviewMode(false);
  };

  return (
    <div className="h-full flex flex-col lg:flex-row min-h-0">
      {/* Left list pane */}
      <div className="lg:w-80 shrink-0 border-b lg:border-b-0 lg:border-r border-sky-200/80 dark:border-sky-400/18 flex flex-col max-h-[42vh] lg:max-h-none min-h-0">
        <div className="p-4 space-y-3 border-b border-sky-200/70 dark:border-sky-400/14 shrink-0">
          <div className="flex items-center justify-between">
            <h1 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
              Notes &amp; Memory
            </h1>
            <button
              type="button"
              onClick={handleNew}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New</span>
            </button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  category === cat
                    ? "bg-slate-200/80 dark:bg-white/[0.1] text-slate-900 dark:text-white"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-200/70 dark:divide-white/[0.05]">
          {filteredNotes.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              No saved notes found. Create one or ask Jarvis to remember something.
            </div>
          ) : (
            filteredNotes.map((note) => {
              const isSelected = activeNote?.id === note.id;
              return (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => setSelectedId(note.id)}
                  className={`w-full text-left px-4 py-3 transition-colors ${
                    isSelected
                      ? "bg-blue-50/70 dark:bg-blue-500/10"
                      : "hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                  }`}
                >
                  <div className="text-[14px] font-medium text-slate-900 dark:text-slate-100 truncate">
                    {note.title || "Untitled note"}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <span>{note.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {new Date(note.updatedAt).toLocaleDateString([], {
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                  </div>
                  {note.content && (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                      {note.content}
                    </p>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Editor pane */}
      <div className="flex-1 min-w-0 flex flex-col min-h-0">
        {activeNote ? (
          <>
            <div className="flex items-center justify-between gap-3 px-6 py-3 border-b border-sky-200/70 dark:border-sky-400/14 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <select
                  value={activeNote.category}
                  onChange={(e) =>
                    onUpdateNote(activeNote.id, { category: e.target.value })
                  }
                  aria-label="Note category"
                  className="bg-slate-100 dark:bg-white/[0.06] rounded-md px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {CATEGORIES.filter((c) => c !== "All").map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <span className="text-xs text-slate-400 dark:text-slate-500 font-mono tabular-nums hidden sm:inline">
                  Updated{" "}
                  {new Date(activeNote.updatedAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setPreviewMode((p) => !p)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
                >
                  {previewMode ? (
                    <>
                      <PenLine className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteNote(activeNote.id);
                    setSelectedId("");
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
                  aria-label="Delete note"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-6 max-w-3xl w-full mx-auto">
              <input
                type="text"
                value={activeNote.title}
                onChange={(e) =>
                  onUpdateNote(activeNote.id, { title: e.target.value })
                }
                placeholder="Note title"
                className="w-full bg-transparent text-2xl font-display font-semibold tracking-tight text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none mb-4"
              />
              {previewMode ? (
                <div className="text-slate-700 dark:text-slate-200">
                  {activeNote.content ? (
                    <MarkdownText content={activeNote.content} />
                  ) : (
                    <p className="text-sm text-slate-400">Nothing written yet.</p>
                  )}
                </div>
              ) : (
                <textarea
                  value={activeNote.content}
                  onChange={(e) =>
                    onUpdateNote(activeNote.id, { content: e.target.value })
                  }
                  placeholder="Write markdown notes or facts you want Jarvis to remember..."
                  className="w-full min-h-[52vh] resize-none bg-transparent text-[15px] leading-[1.7] text-slate-700 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none"
                />
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Select a note or create a new one
            </p>
            <button
              type="button"
              onClick={handleNew}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Create note</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
