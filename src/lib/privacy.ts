export interface RedactionResult {
  sanitized: string;
  redactions: string[];
  count: number;
}

export interface SafetyFinding {
  severity: "high" | "medium" | "low";
  label: string;
  detail: string;
}

export interface SafetyScanReport {
  riskLevel: "Low" | "Medium" | "High";
  summary: string;
  findings: SafetyFinding[];
}

const SECRET_PATTERNS: Array<{ label: string; regex: RegExp; replacement: string }> = [
  {
    label: "Private key block",
    regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
    replacement: "[REDACTED_PRIVATE_KEY]",
  },
  {
    label: "Google API key",
    regex: /\bAIza[0-9A-Za-z_-]{30,45}\b/g,
    replacement: "[REDACTED_GOOGLE_KEY]",
  },
  {
    label: "API secret key",
    regex: /\bsk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{20,}\b/g,
    replacement: "[REDACTED_API_KEY]",
  },
  {
    label: "GitHub token",
    regex: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b|\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
    replacement: "[REDACTED_GITHUB_TOKEN]",
  },
  {
    label: "Slack or AWS token",
    regex: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b|\bAKIA[0-9A-Z]{16}\b/g,
    replacement: "[REDACTED_CLOUD_TOKEN]",
  },
  {
    label: "Bearer token",
    regex: /\bBearer\s+[A-Za-z0-9._-]{16,}\b/gi,
    replacement: "Bearer [REDACTED_TOKEN]",
  },
  {
    label: "JWT token",
    regex: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
    replacement: "[REDACTED_JWT]",
  },
  {
    label: "Inline credential or OTP",
    regex: /\b(password|passwd|secret|api[_-]?key|token|otp|pin|cvv|aadhaar)\s*[:=]\s*["']?([^\s"']{4,})["']?/gi,
    replacement: "$1=[REDACTED]",
  },
  {
    label: "Payment card pattern",
    regex: /\b(?:\d[ -]*?){13,16}\b/g,
    replacement: "[REDACTED_CARD_NUMBER]",
  },
];

function looksLikePaymentCard(raw: string): boolean {
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 13 || digits.length > 16) return false;
  // Luhn check reduces false positives on timestamps or plain IDs
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = Number(digits[i]);
    if (shouldDouble) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

/**
 * Masks accidental API keys, tokens, private keys, passwords, and Luhn-valid card
 * numbers before text leaves the browser or server for an AI model.
 */
export function redactSensitiveText(input: string): RedactionResult {
  let sanitized = input;
  const labels = new Set<string>();
  let count = 0;

  for (const rule of SECRET_PATTERNS) {
    if (rule.label === "Payment card pattern") {
      sanitized = sanitized.replace(rule.regex, (match) => {
        if (!looksLikePaymentCard(match)) return match;
        labels.add(rule.label);
        count += 1;
        return rule.replacement;
      });
      continue;
    }

    sanitized = sanitized.replace(rule.regex, (...args) => {
      labels.add(rule.label);
      count += 1;
      if (rule.label === "Inline credential or OTP") {
        const keyName = String(args[1] || "secret");
        return `${keyName}=[REDACTED]`;
      }
      return rule.replacement;
    });
  }

  return {
    sanitized,
    redactions: Array.from(labels),
    count,
  };
}

/**
 * Offline code, script, and link safety scanner adapted from OpenUltron's
 * security scanner concepts. Runs 100% locally in the browser with zero API quota.
 */
export function scanSnippetForSafety(input: string): SafetyScanReport {
  const text = input.trim();
  const findings: SafetyFinding[] = [];

  if (!text) {
    return {
      riskLevel: "Low",
      summary: "Paste code, a script, or a URL to scan locally.",
      findings: [],
    };
  }

  const secretCheck = redactSensitiveText(text);
  if (secretCheck.count > 0) {
    findings.push({
      severity: "high",
      label: "Possible exposed secret or credential",
      detail: `Detected ${secretCheck.count} match(es): ${secretCheck.redactions.join(", ")}. Remove or move to Secrets before sharing.`,
    });
  }

  if (/\b(?:javascript|vbscript|data:text\/html):/i.test(text)) {
    findings.push({
      severity: "high",
      label: "Unsafe script link scheme",
      detail: "Links starting with javascript:, vbscript:, or data:text/html can run unwanted scripts when opened.",
    });
  }

  if (/\b(?:169\.254\.169\.254|metadata\.google\.internal|100\.100\.100\.200)\b/i.test(text)) {
    findings.push({
      severity: "high",
      label: "Cloud metadata address detected",
      detail: "References internal cloud instance metadata endpoints that should stay blocked from external requests.",
    });
  }

  if (/(?:\bcurl\b|\bwget\b|\birm\b|\biwr\b)[^\n|]*\|\s*(?:bash|sh|zsh|powershell|pwsh|iex)\b/i.test(text)) {
    findings.push({
      severity: "high",
      label: "Remote download piped straight into a shell",
      detail: "Avoid piping unverified internet scripts directly into bash or PowerShell; download and read the file first.",
    });
  }

  if (/\b(?:rm\s+-rf\s+\/(?:\s|$)|del\s+\/f\s+\/s\s+\/q\s+[a-z]:\\|format\s+[a-z]:)/i.test(text)) {
    findings.push({
      severity: "high",
      label: "Destructive file deletion or disk command",
      detail: "Contains a broad recursive delete or format command that could wipe files.",
    });
  }

  if (/\bshell\s*=\s*True\b|\bos\.system\s*\(|\beval\s*\(|\bexec\s*\(|\bnew\s+Function\s*\(/i.test(text)) {
    findings.push({
      severity: "medium",
      label: "Dynamic code or shell execution",
      detail: "Uses eval/exec/shell=True/os.system. Pass argument arrays without a shell or validate all inputs strictly.",
    });
  }

  if (/dangerouslySetInnerHTML\b|innerHTML\s*=|document\.write\s*\(/i.test(text)) {
    findings.push({
      severity: "medium",
      label: "Raw HTML injection sink",
      detail: "Writing unescaped HTML directly into the DOM can trigger script injection if fed user input.",
    });
  }

  if (/\bhttp:\/\/(?!localhost\b|127\.0\.0\.1\b|0\.0\.0\.0\b)/i.test(text)) {
    findings.push({
      severity: "low",
      label: "Unencrypted HTTP link",
      detail: "Prefer HTTPS instead of plain HTTP for external websites or downloads.",
    });
  }

  const hasHigh = findings.some((f) => f.severity === "high");
  const hasMedium = findings.some((f) => f.severity === "medium");
  const riskLevel: "Low" | "Medium" | "High" = hasHigh ? "High" : hasMedium ? "Medium" : "Low";

  const summary =
    findings.length === 0
      ? "No obvious secrets, unsafe links, or risky shell patterns found in this snippet."
      : `Found ${findings.length} potential issue${findings.length === 1 ? "" : "s"} (${riskLevel} risk). Review the notes below before running or sharing.`;

  return { riskLevel, summary, findings };
}
