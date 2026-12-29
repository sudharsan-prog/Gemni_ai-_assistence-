"""Security helpers: path validation, command allowlisting, secret redaction."""

from __future__ import annotations

import re
import secrets
from pathlib import Path
from typing import Iterable

BLOCKED_PATH_PARTS = {
    "windows",
    "system32",
    "syswow64",
    "program files",
    "program files (x86)",
    ".ssh",
    ".gnupg",
    ".aws",
}

ALLOWED_COMMANDS: dict[str, list[str]] = {
    "python_version": ["python", "--version"],
    "node_version": ["node", "--version"],
    "git_status": ["git", "status", "--short"],
    "git_branch": ["git", "branch", "--show-current"],
    "npm_lint": ["npm", "run", "lint"],
    "npm_build": ["npm", "run", "build"],
    "whoami": ["whoami"],
}

SECRET_REGEXES: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\bAIza[0-9A-Za-z_-]{30,45}\b"), "[REDACTED_GOOGLE_KEY]"),
    (re.compile(r"\bsk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{20,}\b"), "[REDACTED_API_KEY]"),
    (re.compile(r"\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b"), "[REDACTED_GITHUB_TOKEN]"),
    (re.compile(r"\bBearer\s+[A-Za-z0-9._-]{16,}\b", re.I), "Bearer [REDACTED_TOKEN]"),
    (
        re.compile(
            r"\b(password|passwd|secret|api[_-]?key|token|otp|cvv)\s*[:=]\s*['\"]?([^\s'\"]{4,})['\"]?",
            re.I,
        ),
        r"\1=[REDACTED]",
    ),
]


def redact_secrets(text: str) -> str:
    if not text:
        return text
    cleaned = text
    for pattern, repl in SECRET_REGEXES:
        cleaned = pattern.sub(repl, cleaned)
    return cleaned


def validate_safe_path(raw_path: str, allowed_roots: Iterable[Path]) -> Path:
    """Resolve raw_path and ensure it lives inside an allowed root and avoids sensitive dirs."""
    if not raw_path or not isinstance(raw_path, str):
        raise ValueError("Path must be a non-empty string.")
    if "\x00" in raw_path:
        raise ValueError("Path contains invalid null byte.")

    roots = [r.resolve() for r in allowed_roots]
    candidate = Path(raw_path).expanduser()
    if not candidate.is_absolute():
        candidate = (roots[0] / candidate).resolve()
    else:
        candidate = candidate.resolve()

    if candidate.name.lower() in {".env", ".env.local", "id_rsa", "id_ed25519"}:
        raise PermissionError(f"Access to sensitive file '{candidate.name}' is blocked.")

    lowered_parts = {part.lower() for part in candidate.parts}
    blocked_hit = lowered_parts & BLOCKED_PATH_PARTS
    if blocked_hit:
        raise PermissionError(
            f"Access to protected directory ({', '.join(sorted(blocked_hit))}) is blocked."
        )

    for root in roots:
        try:
            candidate.relative_to(root)
            return candidate
        except ValueError:
            continue

    allowed_str = ", ".join(str(r) for r in roots)
    raise PermissionError(
        f"Path '{candidate}' is outside allowed roots ({allowed_str})."
    )


def validate_safe_url(url: str) -> str:
    cleaned = (url or "").strip()
    if not re.match(r"^https?://", cleaned, re.I):
        raise ValueError("Only http:// and https:// URLs are allowed.")
    return cleaned


def get_allowlisted_command(command_key: str) -> list[str]:
    key = (command_key or "").strip().lower()
    if key not in ALLOWED_COMMANDS:
        raise PermissionError(
            f"Command '{command_key}' is not allowlisted. Allowed: {', '.join(sorted(ALLOWED_COMMANDS))}."
        )
    return list(ALLOWED_COMMANDS[key])


def generate_approval_id() -> str:
    return f"apr_{secrets.token_hex(8)}"


def is_localhost_host(host: str | None) -> bool:
    if not host:
        return False
    clean = host.strip().lower()
    return clean in {"127.0.0.1", "localhost", "::1", "testclient"}
