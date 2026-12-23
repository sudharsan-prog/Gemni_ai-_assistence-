import { useMemo, useState } from "react";
import { Check, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import type { Priority, TaskItem } from "../types/jarvis";

interface TasksViewProps {
  tasks: TaskItem[];
  onAddTask: (title: string, priority: Priority, dueLabel?: string) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onAskJarvisPrioritize: () => void;
}

type TaskFilter = "all" | "active" | "completed";

export function TasksView({
  tasks,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onAskJarvisPrioritize,
}: TasksViewProps) {
  const [filter, setFilter] = useState<TaskFilter>("all");
  const [search, setSearch] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newPriority, setNewPriority] = useState<Priority>("medium");
  const [newDue, setNewDue] = useState("");

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (filter === "active" && t.completed) return false;
      if (filter === "completed" && !t.completed) return false;
      if (q && !t.title.toLowerCase().includes(q) && !(t.dueLabel || "").toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [tasks, filter, search]);

  const activeCount = tasks.filter((t) => !t.completed).length;
  const doneCount = tasks.filter((t) => t.completed).length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onAddTask(newTitle.trim(), newPriority, newDue.trim() || undefined);
    setNewTitle("");
    setNewDue("");
    setNewPriority("medium");
  };

  return (
    <div className="h-full overflow-y-auto px-4 md:px-8 py-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header summary */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Tasks
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 tabular-nums">
              {activeCount} open · {doneCount} completed
            </p>
          </div>
          {activeCount > 0 && (
            <button
              type="button"
              onClick={onAskJarvisPrioritize}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border border-sky-200/85 dark:border-sky-400/22 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.05] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Prioritize by voice</span>
            </button>
          )}
        </div>

        {/* Add task form */}
        <form
          onSubmit={handleSubmit}
          className="flex flex-col sm:flex-row gap-2.5 p-3 rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md"
        >
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Add a task..."
            className="flex-1 min-w-0 bg-transparent px-3 py-2 text-[14px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newDue}
              onChange={(e) => setNewDue(e.target.value)}
              placeholder="Due (optional)"
              className="w-28 bg-slate-50 dark:bg-white/[0.04] border border-sky-200/80 dark:border-sky-400/20 rounded-lg px-2.5 py-2 text-xs text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
            />
            <select
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value as Priority)}
              aria-label="Task priority"
              className="bg-slate-50 dark:bg-white/[0.04] border border-sky-200/80 dark:border-sky-400/20 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
            <button
              type="submit"
              disabled={!newTitle.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add</span>
            </button>
          </div>
        </form>

        {/* Controls row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div
            className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-white/[0.06] self-start"
            role="tablist"
            aria-label="Filter tasks"
          >
            {(
              [
                { id: "all", label: "All" },
                { id: "active", label: "Active" },
                { id: "completed", label: "Completed" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filter === tab.id}
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  filter === tab.id
                    ? "bg-white dark:bg-[#0D2B54]/85 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        {/* Task list */}
        <div className="rounded-xl border border-sky-200/80 dark:border-sky-400/20 bg-white/75 dark:bg-[#071936]/68 backdrop-blur-md divide-y divide-slate-200/80 dark:divide-white/[0.06]">
          {filteredTasks.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                No tasks match this view
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Add a task above, or tell Jarvis in chat to remember one for you.
              </p>
            </div>
          ) : (
            filteredTasks.map((task) => {
              const priorityLabel =
                task.priority === "high"
                  ? "High priority"
                  : task.priority === "medium"
                  ? "Medium"
                  : "Low";
              const priorityColor =
                task.priority === "high"
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-slate-500 dark:text-slate-400";

              return (
                <div
                  key={task.id}
                  className="group flex items-center justify-between gap-4 px-4 py-3 hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onToggleTask(task.id)}
                      className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                        task.completed
                          ? "bg-blue-600 border-blue-600 text-white"
                          : "border-slate-300 dark:border-slate-600 hover:border-blue-500"
                      }`}
                      aria-label={task.completed ? "Mark incomplete" : "Mark complete"}
                    >
                      {task.completed && <Check className="w-3.5 h-3.5" />}
                    </button>
                    <div className="min-w-0">
                      <div
                        className={`text-[14px] leading-snug ${
                          task.completed
                            ? "line-through text-slate-400 dark:text-slate-500"
                            : "text-slate-900 dark:text-slate-100"
                        }`}
                      >
                        {task.title}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className={task.completed ? "" : priorityColor}>
                          {priorityLabel}
                        </span>
                        {task.dueLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{task.dueLabel}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-white/[0.06] opacity-70 group-hover:opacity-100 transition-all shrink-0"
                    aria-label={`Delete ${task.title}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
