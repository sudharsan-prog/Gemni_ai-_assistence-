"""Configuration for the local Jarvis FastAPI desktop agent.

All secrets and credentials come strictly from environment variables (never hardcoded).
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def _parse_origins(raw: str) -> list[str]:
    defaults = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]
    if not raw.strip():
        return defaults
    extra = [o.strip().rstrip("/") for o in raw.split(",") if o.strip()]
    seen: list[str] = []
    for origin in [*defaults, *extra]:
        if origin not in seen:
            seen.append(origin)
    return seen


def _parse_allowed_roots(raw: str) -> list[Path]:
    roots: list[Path] = [BASE_DIR.resolve()]
    if raw.strip():
        for part in raw.split(os.pathsep):
            cleaned = part.strip()
            if not cleaned:
                continue
            try:
                p = Path(cleaned).expanduser().resolve()
                if p not in roots:
                    roots.append(p)
            except OSError:
                continue
    return roots


@dataclass(frozen=True)
class AgentConfig:
    host: str = os.getenv("PYTHON_AGENT_HOST", "127.0.0.1")
    port: int = int(os.getenv("PYTHON_AGENT_PORT", "8765"))
    data_dir: Path = Path(
        os.getenv("JARVIS_DATA_DIR", str(BASE_DIR / "data"))
    ).expanduser().resolve()
    db_path: Path = Path(
        os.getenv("JARVIS_DB_PATH", str(BASE_DIR / "data" / "jarvis_memory.sqlite3"))
    ).expanduser().resolve()
    screenshot_dir: Path = Path(
        os.getenv("JARVIS_SCREENSHOT_DIR", str(BASE_DIR / "data" / "screenshots"))
    ).expanduser().resolve()
    allowed_roots: list[Path] = field(
        default_factory=lambda: _parse_allowed_roots(os.getenv("JARVIS_ALLOWED_ROOTS", ""))
    )
    allowed_origins: list[str] = field(
        default_factory=lambda: _parse_origins(os.getenv("JARVIS_ALLOWED_ORIGINS", ""))
    )
    # Integration credentials status (never returned as raw values)
    tavily_api_key: str = os.getenv("TAVILY_API_KEY", "").strip()
    gmail_credentials_path: str = os.getenv("GMAIL_CREDENTIALS_PATH", "").strip()
    google_calendar_credentials_path: str = os.getenv(
        "GOOGLE_CALENDAR_CREDENTIALS_PATH", ""
    ).strip()

    def ensure_dirs(self) -> None:
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.screenshot_dir.mkdir(parents=True, exist_ok=True)

    def integration_status(self) -> dict[str, dict[str, object]]:
        gmail_file_ok = bool(
            self.gmail_credentials_path and Path(self.gmail_credentials_path).exists()
        )
        cal_file_ok = bool(
            self.google_calendar_credentials_path
            and Path(self.google_calendar_credentials_path).exists()
        )
        return {
            "web_search": {
                "configured": True,
                "provider": "tavily" if self.tavily_api_key else "duckduckgo_instant",
                "note": "Tavily API key active." if self.tavily_api_key else "Using keyless DuckDuckGo fallback (set TAVILY_API_KEY for deeper search).",
            },
            "gmail": {
                "configured": gmail_file_ok,
                "provider": "google_oauth2",
                "env_var": "GMAIL_CREDENTIALS_PATH",
                "note": "OAuth credentials file found." if gmail_file_ok else "Set GMAIL_CREDENTIALS_PATH to a Google OAuth client secrets JSON to enable Gmail.",
            },
            "google_calendar": {
                "configured": cal_file_ok,
                "provider": "google_oauth2",
                "env_var": "GOOGLE_CALENDAR_CREDENTIALS_PATH",
                "note": "OAuth credentials file found." if cal_file_ok else "Set GOOGLE_CALENDAR_CREDENTIALS_PATH to a Google OAuth client secrets JSON to enable Calendar.",
            },
        }


DEFAULT_CONFIG = AgentConfig()
