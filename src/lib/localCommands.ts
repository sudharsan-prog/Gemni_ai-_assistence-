import { evaluateExpression } from "./math";
import { convertUnitsLocally } from "./ultronTools";
import { formatTimeRemaining } from "./storage";
import type { AgentCardPayload, Priority, TaskItem, TimerItem, ViewId } from "../types/jarvis";

export interface LocalCommandContext {
  tasks: TaskItem[];
  timers: TimerItem[];
  addTask: (title: string, priority?: Priority, dueLabel?: string) => TaskItem;
  toggleTaskById: (id: string) => void;
  deleteTaskById: (id: string) => void;
  startTimer: (label: string, seconds: number) => TimerItem;
  toggleTimerById: (id: string) => void;
  deleteTimerById: (id: string) => void;
}

export interface LocalCommandResult {
  reply: string;
  card?: AgentCardPayload;
  navigateTo?: ViewId;
}

function tryEvalLocalMath(rawText: string): LocalCommandResult | null {
  const trimmed = rawText.trim().replace(/\?+$/, "").trim();
  if (!trimmed) return null;

  // Percentage phrase: "15% of 200" or "20 percent of 450" or "what is 12.5% of 800"
  const pctMatch = trimmed.match(
    /^(?:(?:what(?:'s| is)|calculate|compute|find)\s+)?(-?\d+(?:\.\d+)?)\s*(?:%|percent(?:age)?)\s+of\s+(-?\d+(?:\.\d+)?)$/i
  );
  if (pctMatch) {
    const pct = Number(pctMatch[1]);
    const base = Number(pctMatch[2]);
    if (Number.isFinite(pct) && Number.isFinite(base)) {
      const evaluated = evaluateExpression(`(${pct} / 100) * ${base}`);
      return {
        reply: `${pct}% of ${base} is ${evaluated.formatted}.`,
        card: {
          kind: "action",
          title: "Calculation",
          detail: `${pct}% of ${base} = ${evaluated.formatted}`,
        },
      };
    }
  }

  // Square root phrase: "square root of 144" or "sqrt 144"
  const sqrtMatch = trimmed.match(
    /^(?:(?:what(?:'s| is)|calculate|compute|find)\s+(?:the\s+)?)?(?:square\s+root\s+of|sqrt(?:\s+of)?)\s+(\d+(?:\.\d+)?)$/i
  );
  if (sqrtMatch) {
    const n = Number(sqrtMatch[1]);
    if (Number.isFinite(n) && n >= 0) {
      const root = Math.round(Math.sqrt(n) * 1e10) / 1e10;
      const formatted = new Intl.NumberFormat("en-US", { maximumFractionDigits: 8 }).format(root);
      return {
        reply: `The square root of ${n} is ${formatted}.`,
        card: {
          kind: "action",
          title: "Calculation",
          detail: `√${n} = ${formatted}`,
        },
      };
    }
  }

  // Direct expression or natural operator phrasing (only if strictly numeric/operator after translation)
  let candidate = trimmed
    .replace(/^(?:please\s+)?(?:calculate|compute|evaluate|solve|what(?:'s| is)(?:\s+the\s+value\s+of)?)\s+/i, "")
    .trim();

  // Do not intercept non-math queries or dates/times
  if (!candidate || /\b(?:today|time|date|weather|gold|silver|price|task|timer|version)\b/i.test(candidate)) {
    return null;
  }

  const normalized = candidate
    .replace(/\bto the power of\b/gi, "^")
    .replace(/\bmultiplied by\b/gi, "*")
    .replace(/\bdivided by\b/gi, "/")
    .replace(/\bplus\b/gi, "+")
    .replace(/\bminus\b/gi, "-")
    .replace(/\btimes\b/gi, "*")
    .replace(/\bx\b/gi, "*")
    .replace(/\bmod\b/gi, "%");

  if (!/^[0-9+\-*/().%\^\s×÷−,]+$/.test(normalized)) {
    return null;
  }
  if (!/[+\-*/%^×÷−]/.test(normalized)) {
    return null;
  }

  try {
    const evaluated = evaluateExpression(normalized);
    return {
      reply: `${candidate} equals ${evaluated.formatted}.`,
      card: {
        kind: "action",
        title: "Calculation",
        detail: `${candidate} = ${evaluated.formatted}`,
      },
    };
  } catch {
    return null;
  }
}

function tryHandleLocalTimer(
  rawText: string,
  ctx: LocalCommandContext
): LocalCommandResult | null {
  const text = rawText.trim().replace(/[.!?]+$/, "").trim();
  const lower = text.toLowerCase();
  if (!/\b(timer|countdown|alarm)\b/i.test(lower)) {
    return null;
  }

  // Check active timers status
  if (
    /\b(how much time|time left|remaining|check|status|show|list)\b.*\b(timer|timers)\b/i.test(lower) ||
    /^(?:my\s+)?timers?\??$/i.test(lower)
  ) {
    const active = ctx.timers.filter((t) => !t.completed);
    if (active.length === 0) {
      return {
        reply: "You have no active timers running right now.",
        navigateTo: "timers",
      };
    }
    const summary = active
      .slice(0, 3)
      .map(
        (t) =>
          `${t.label}: ${formatTimeRemaining(t.remainingSec)}${t.running ? " remaining" : " (paused)"}`
      )
      .join(", ");
    return {
      reply: `Active timers: ${summary}.`,
      card: {
        kind: "action",
        title: "Timers",
        detail: summary,
        navigateTo: "timers",
      },
    };
  }

  // Pause / resume / cancel / delete existing timer reliably when unambiguous
  const controlMatch = lower.match(/^(pause|resume|continue|start|stop|cancel|delete|remove)\s+(?:the\s+)?(.+?\s+)?timers?(?:\s+(?:for|called|named)\s+(.+))?$/i)
    || lower.match(/^(pause|resume|stop|cancel|delete|remove)\s+(?:my\s+)?timer$/i);
  if (controlMatch && !/\b\d+\s*(?:h|hr|hrs|hour|hours|m|min|mins|minute|minutes|s|sec|secs|second|seconds)\b/i.test(lower)) {
    const action = controlMatch[1].toLowerCase();
    const hint = (controlMatch[3] || controlMatch[2] || "").replace(/\b(my|the|active|current)\b/g, "").trim();
    const pool = ctx.timers.filter((t) => !t.completed);
    const target = hint
      ? pool.find((t) => t.label.toLowerCase().includes(hint))
      : pool.length === 1
      ? pool[0]
      : undefined;

    if (!target) {
      return null; // Ambiguous across multiple timers -> let AI ask/clarify or handle
    }

    if (action === "pause") {
      if (target.running) ctx.toggleTimerById(target.id);
      return {
        reply: `Paused timer ${target.label} with ${formatTimeRemaining(target.remainingSec)} left.`,
        card: {
          kind: "action",
          title: "Timer paused",
          detail: `${target.label} · ${formatTimeRemaining(target.remainingSec)}`,
          navigateTo: "timers",
        },
      };
    }
    if (action === "resume" || action === "continue" || action === "start") {
      if (!target.running) ctx.toggleTimerById(target.id);
      return {
        reply: `Resumed timer ${target.label}.`,
        card: {
          kind: "action",
          title: "Timer resumed",
          detail: `${target.label} · ${formatTimeRemaining(target.remainingSec)}`,
          navigateTo: "timers",
        },
      };
    }
    if (action === "stop" || action === "cancel" || action === "delete" || action === "remove") {
      ctx.deleteTimerById(target.id);
      return {
        reply: `Cancelled timer ${target.label}.`,
        card: {
          kind: "action",
          title: "Timer cancelled",
          detail: target.label,
          navigateTo: "timers",
        },
      };
    }
  }

  // Create/start countdown timer: parse hours, minutes, seconds reliably
  const looksLikeStart = /\b(set|start|create|add|begin|run|put|timer|countdown)\b/i.test(lower);
  if (!looksLikeStart) return null;

  let totalSeconds = 0;
  let matchedAnyUnit = false;
  const durationRe =
    /(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\b/gi;
  let match: RegExpExecArray | null;
  while ((match = durationRe.exec(lower)) !== null) {
    const qty = Number(match[1]);
    const unit = match[2].toLowerCase();
    if (!Number.isFinite(qty) || qty <= 0) continue;
    matchedAnyUnit = true;
    if (unit.startsWith("h")) totalSeconds += qty * 3600;
    else if (unit.startsWith("m")) totalSeconds += qty * 60;
    else totalSeconds += qty;
  }

  totalSeconds = Math.round(totalSeconds);
  if (!matchedAnyUnit || totalSeconds < 1 || totalSeconds > 86400) {
    return null;
  }

  // Extract label if specified ("for tea", "called stretch break")
  let label = "Timer";
  const labelNamedMatch = text.match(/\b(?:called|named|label(?:ed)?)\s+(.+)$/i);
  if (labelNamedMatch) {
    label = labelNamedMatch[1].trim();
  } else {
    const afterForMatch = text.match(
      /(?:hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\s+for\s+(.+)$/i
    );
    if (afterForMatch) {
      label = afterForMatch[1].trim();
    } else {
      const beforeTimerMatch = text.match(
        /^(?:set|start)\s+(?:a\s+)?(?:\d+(?:\.\d+)?\s*(?:hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\s+)+([a-zA-Z0-9\s]{2,28})\s+timer$/i
      );
      if (beforeTimerMatch) {
        label = beforeTimerMatch[1].trim();
      }
    }
  }

  const created = ctx.startTimer(label || "Timer", totalSeconds);
  const formattedDur = formatTimeRemaining(created.durationSec);
  return {
    reply: `Started a ${formattedDur} timer${created.label !== "Timer" ? ` for ${created.label}` : ""}.`,
    card: {
      kind: "action",
      title: "Timer started",
      detail: `${created.label} · ${formattedDur}`,
      navigateTo: "timers",
    },
  };
}

function tryHandleLocalTask(
  rawText: string,
  ctx: LocalCommandContext
): LocalCommandResult | null {
  const text = rawText.trim().replace(/[.!?]+$/, "").trim();
  const lower = text.toLowerCase();

  // Complete a task locally if there is a clear match
  const completeMatch =
    text.match(/^(?:complete|finish|check off)\s+(?:the\s+)?task\s+(.+)$/i) ||
    text.match(/^mark\s+(?:the\s+)?task\s+(.+?)\s+(?:as\s+)?(?:done|completed?)$/i) ||
    text.match(/^mark\s+(.+?)\s+(?:as\s+)?(?:done|completed?)$/i);
  if (completeMatch) {
    const query = completeMatch[1].trim().toLowerCase();
    if (!query || query.length < 2) return null;
    const matches = ctx.tasks.filter(
      (t) => !t.completed && t.title.toLowerCase().includes(query)
    );
    if (matches.length !== 1) return null; // Fall back to AI when 0 or ambiguous multiple matches
    const target = matches[0];
    ctx.toggleTaskById(target.id);
    return {
      reply: `Marked task done: ${target.title}.`,
      card: {
        kind: "action",
        title: "Task completed",
        detail: target.title,
        navigateTo: "tasks",
      },
    };
  }

  // Delete a task locally if there is a single clear match
  const deleteMatch = text.match(/^(?:delete|remove)\s+(?:the\s+)?task\s+(.+)$/i);
  if (deleteMatch) {
    const query = deleteMatch[1].trim().toLowerCase();
    if (!query || query.length < 2) return null;
    const matches = ctx.tasks.filter((t) => t.title.toLowerCase().includes(query));
    if (matches.length !== 1) return null;
    const target = matches[0];
    ctx.deleteTaskById(target.id);
    return {
      reply: `Removed task: ${target.title}.`,
      card: {
        kind: "action",
        title: "Task removed",
        detail: target.title,
        navigateTo: "tasks",
      },
    };
  }

  // High-priority or simple "list my tasks" / "show my tasks"
  if (/^(?:show|list|read)\s+(?:all\s+)?(?:my\s+)?tasks$/i.test(lower)) {
    const open = ctx.tasks.filter((t) => !t.completed);
    const reply =
      open.length === 0
        ? "You have no open tasks right now."
        : `You have ${open.length} open ${open.length === 1 ? "task" : "tasks"}: ${open
            .slice(0, 4)
            .map((t) => t.title)
            .join(", ")}.`;
    return {
      reply,
      navigateTo: "tasks",
    };
  }

  return null;
}

/**
 * Resolves timers, maths, unit conversions, and unambiguous task operations locally.
 * Returns null whenever ambiguous or unsupported so the turn routes seamlessly to AI.
 */
export function tryHandleLocalCommand(
  rawText: string,
  ctx: LocalCommandContext
): LocalCommandResult | null {
  const timerRes = tryHandleLocalTimer(rawText, ctx);
  if (timerRes) return timerRes;

  const taskRes = tryHandleLocalTask(rawText, ctx);
  if (taskRes) return taskRes;

  const unitRes = convertUnitsLocally(rawText);
  if (unitRes) {
    return {
      reply: unitRes.resultText,
      card: {
        kind: "info",
        title: "Unit Conversion (Offline)",
        category: "Local Utility",
        highlights: [unitRes.detail, "Computed locally with zero API usage."],
        summary: unitRes.resultText,
        sources: [],
      },
    };
  }

  const mathRes = tryEvalLocalMath(rawText);
  if (mathRes) return mathRes;

  return null;
}
