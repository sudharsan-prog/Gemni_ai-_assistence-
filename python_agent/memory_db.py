"""Persistent SQLite conversation memory, preferences, approvals, and execution audit logs.

Uses keyword / FTS5 relevance retrieval so prompts only receive the most relevant context
instead of the entire conversation history.
"""

from __future__ import annotations

import json
import re
import sqlite3
import threading
import time
import uuid
from pathlib import Path
from typing import Any

from .security import generate_approval_id, redact_secrets

STOP_WORDS = {
    "the", "and", "for", "with", "that", "this", "from", "you", "your", "are", "was",
    "were", "have", "has", "had", "not", "but", "can", "will", "just", "what", "when",
    "where", "who", "how", "why", "please", "tell", "about", "into", "our", "out",
    "all", "one", "two", "more", "some", "also", "very", "like", "here", "there",
}


def _extract_keywords(text: str, limit: int = 8) -> list[str]:
    tokens = re.findall(r"[A-Za-z0-9\u0B80-\u0BFF\u0D00-\u0D7F\u0C80-\u0CFF\u0900-\u097F]{2,}", text.lower())
    seen: list[str] = []
    for tok in tokens:
        if tok in STOP_WORDS or tok in seen:
            continue
        seen.append(tok)
        if len(seen) >= limit:
            break
    return seen


class MemoryDB:
    def __init__(self, db_path: Path) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._fts_enabled = False
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path), timeout=10.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL")
        conn.execute("PRAGMA foreign_keys=ON")
        return conn

    def _init_schema(self) -> None:
        with self._lock, self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS conversations (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    language TEXT NOT NULL DEFAULT 'en',
                    created_at REAL NOT NULL,
                    updated_at REAL NOT NULL
                );

                CREATE TABLE IF NOT EXISTS messages (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    conversation_id TEXT NOT NULL,
                    role TEXT NOT NULL CHECK(role IN ('user', 'assistant', 'tool')),
                    content TEXT NOT NULL,
                    provider TEXT,
                    latency_ms INTEGER,
                    created_at REAL NOT NULL,
                    FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
                );

                CREATE INDEX IF NOT EXISTS idx_messages_convo_time
                    ON messages(conversation_id, created_at DESC);

                CREATE TABLE IF NOT EXISTS preferences (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL,
                    updated_at REAL NOT NULL
                );

                CREATE TABLE IF NOT EXISTS execution_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    tool_name TEXT NOT NULL,
                    risk_level TEXT NOT NULL,
                    status TEXT NOT NULL,
                    arguments_json TEXT NOT NULL,
                    result_summary TEXT NOT NULL,
                    duration_ms INTEGER NOT NULL,
                    error TEXT,
                    created_at REAL NOT NULL
                );

                CREATE TABLE IF NOT EXISTS pending_approvals (
                    id TEXT PRIMARY KEY,
                    tool_name TEXT NOT NULL,
                    description TEXT NOT NULL,
                    arguments_json TEXT NOT NULL,
                    status TEXT NOT NULL CHECK(status IN ('pending', 'approved', 'rejected', 'executed', 'failed')),
                    result_json TEXT,
                    created_at REAL NOT NULL,
                    resolved_at REAL
                );
                """
            )
            try:
                conn.execute(
                    """
                    CREATE VIRTUAL TABLE IF NOT EXISTS messages_fts
                    USING fts5(content, message_id UNINDEXED, conversation_id UNINDEXED)
                    """
                )
                self._fts_enabled = True
            except sqlite3.OperationalError:
                self._fts_enabled = False
            conn.commit()

    def ensure_conversation(self, conversation_id: str | None = None, title: str = "Default Session", language: str = "en") -> str:
        now = time.time()
        cid = (conversation_id or "default").strip() or "default"
        with self._lock, self._connect() as conn:
            row = conn.execute("SELECT id FROM conversations WHERE id = ?", (cid,)).fetchone()
            if not row:
                conn.execute(
                    "INSERT INTO conversations(id, title, language, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
                    (cid, title[:120], language[:12], now, now),
                )
            else:
                conn.execute("UPDATE conversations SET updated_at = ? WHERE id = ?", (now, cid))
            conn.commit()
        return cid

    def add_message(
        self,
        role: str,
        content: str,
        conversation_id: str = "default",
        provider: str | None = None,
        latency_ms: int | None = None,
    ) -> int:
        if role not in {"user", "assistant", "tool"}:
            raise ValueError(f"Unsupported role: {role}")
        safe_content = redact_secrets(content.strip())
        if not safe_content:
            raise ValueError("Message content cannot be empty.")
        cid = self.ensure_conversation(conversation_id)
        now = time.time()
        with self._lock, self._connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO messages(conversation_id, role, content, provider, latency_ms, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (cid, role, safe_content, provider, latency_ms, now),
            )
            msg_id = int(cur.lastrowid)
            if self._fts_enabled:
                conn.execute(
                    "INSERT INTO messages_fts(content, message_id, conversation_id) VALUES (?, ?, ?)",
                    (safe_content, msg_id, cid),
                )
            conn.execute("UPDATE conversations SET updated_at = ? WHERE id = ?", (now, cid))
            conn.commit()
        return msg_id

    def get_recent_messages(self, conversation_id: str = "default", limit: int = 10) -> list[dict[str, Any]]:
        clamped = max(1, min(100, int(limit)))
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                """
                SELECT id, conversation_id, role, content, provider, latency_ms, created_at
                FROM messages
                WHERE conversation_id = ?
                ORDER BY created_at DESC, id DESC
                LIMIT ?
                """,
                (conversation_id, clamped),
            ).fetchall()
        return [dict(r) for r in reversed(rows)]

    def retrieve_relevant_context(
        self,
        query: str,
        conversation_id: str = "default",
        max_items: int = 5,
        recent_fallback: int = 2,
    ) -> list[dict[str, Any]]:
        """Select compact, relevant past snippets instead of sending full history."""
        clamped = max(1, min(15, int(max_items)))
        keywords = _extract_keywords(query, limit=6)
        found: list[dict[str, Any]] = []
        seen_ids: set[int] = set()

        with self._lock, self._connect() as conn:
            if keywords and self._fts_enabled:
                fts_expr = " OR ".join(f'"{kw}"*' for kw in keywords)
                try:
                    rows = conn.execute(
                        """
                        SELECT m.id, m.conversation_id, m.role, m.content, m.created_at
                        FROM messages_fts f
                        JOIN messages m ON m.id = f.message_id
                        WHERE messages_fts MATCH ?
                        ORDER BY rank, m.created_at DESC
                        LIMIT ?
                        """,
                        (fts_expr, clamped),
                    ).fetchall()
                    for r in rows:
                        d = dict(r)
                        if d["id"] not in seen_ids:
                            seen_ids.add(d["id"])
                            found.append(d)
                except sqlite3.OperationalError:
                    pass
            elif keywords:
                like_clauses = " OR ".join("LOWER(content) LIKE ?" for _ in keywords)
                params: list[Any] = [f"%{kw}%" for kw in keywords] + [clamped]
                rows = conn.execute(
                    f"""
                    SELECT id, conversation_id, role, content, created_at
                    FROM messages
                    WHERE {like_clauses}
                    ORDER BY created_at DESC
                    LIMIT ?
                    """,
                    params,
                ).fetchall()
                for r in rows:
                    d = dict(r)
                    if d["id"] not in seen_ids:
                        seen_ids.add(d["id"])
                        found.append(d)

            if len(found) < recent_fallback:
                rows = conn.execute(
                    """
                    SELECT id, conversation_id, role, content, created_at
                    FROM messages
                    WHERE conversation_id = ?
                    ORDER BY created_at DESC, id DESC
                    LIMIT ?
                    """,
                    (conversation_id, recent_fallback),
                ).fetchall()
                for r in reversed(rows):
                    d = dict(r)
                    if d["id"] not in seen_ids:
                        seen_ids.add(d["id"])
                        found.append(d)

        return found[:clamped]

    def search_messages(self, query: str, limit: int = 25) -> list[dict[str, Any]]:
        clamped = max(1, min(100, int(limit)))
        clean = (query or "").strip()
        if not clean:
            return self.get_recent_messages("default", clamped)
        return self.retrieve_relevant_context(clean, max_items=clamped, recent_fallback=0)

    def clear_conversation(self, conversation_id: str = "default") -> int:
        with self._lock, self._connect() as conn:
            cur = conn.execute("DELETE FROM messages WHERE conversation_id = ?", (conversation_id,))
            if self._fts_enabled:
                conn.execute("DELETE FROM messages_fts WHERE conversation_id = ?", (conversation_id,))
            conn.commit()
            return int(cur.rowcount)

    def list_conversations(self, limit: int = 25) -> list[dict[str, Any]]:
        clamped = max(1, min(100, int(limit)))
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                """
                SELECT c.id, c.title, c.language, c.created_at, c.updated_at,
                       (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count
                FROM conversations c
                ORDER BY c.updated_at DESC
                LIMIT ?
                """,
                (clamped,),
            ).fetchall()
        return [dict(r) for r in rows]

    def set_preference(self, key: str, value: Any) -> None:
        clean_key = (key or "").strip()
        if not clean_key:
            raise ValueError("Preference key is required.")
        now = time.time()
        serialized = json.dumps(value)
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO preferences(key, value, updated_at)
                VALUES (?, ?, ?)
                ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
                """,
                (clean_key, serialized, now),
            )
            conn.commit()

    def get_preferences(self) -> dict[str, Any]:
        with self._lock, self._connect() as conn:
            rows = conn.execute("SELECT key, value FROM preferences ORDER BY key").fetchall()
        out: dict[str, Any] = {}
        for r in rows:
            try:
                out[r["key"]] = json.loads(r["value"])
            except json.JSONDecodeError:
                out[r["key"]] = r["value"]
        return out

    def log_execution(
        self,
        tool_name: str,
        risk_level: str,
        status: str,
        arguments: dict[str, Any],
        result_summary: str,
        duration_ms: int,
        error: str | None = None,
    ) -> int:
        now = time.time()
        safe_args = redact_secrets(json.dumps(arguments, ensure_ascii=False))[:2000]
        safe_summary = redact_secrets(result_summary)[:1000]
        safe_err = redact_secrets(error)[:500] if error else None
        with self._lock, self._connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO execution_logs(
                    tool_name, risk_level, status, arguments_json, result_summary, duration_ms, error, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (tool_name, risk_level, status, safe_args, safe_summary, int(duration_ms), safe_err, now),
            )
            conn.commit()
            return int(cur.lastrowid)

    def get_execution_logs(self, limit: int = 50) -> list[dict[str, Any]]:
        clamped = max(1, min(200, int(limit)))
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                """
                SELECT id, tool_name, risk_level, status, arguments_json, result_summary, duration_ms, error, created_at
                FROM execution_logs
                ORDER BY id DESC
                LIMIT ?
                """,
                (clamped,),
            ).fetchall()
        return [dict(r) for r in rows]

    def create_approval(self, tool_name: str, description: str, arguments: dict[str, Any]) -> dict[str, Any]:
        aid = generate_approval_id()
        now = time.time()
        safe_args = json.dumps(arguments, ensure_ascii=False)
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO pending_approvals(id, tool_name, description, arguments_json, status, created_at)
                VALUES (?, ?, ?, ?, 'pending', ?)
                """,
                (aid, tool_name, description[:500], safe_args, now),
            )
            conn.commit()
        return {
            "id": aid,
            "tool_name": tool_name,
            "description": description[:500],
            "arguments": arguments,
            "status": "pending",
            "created_at": now,
        }

    def get_approval(self, approval_id: str) -> dict[str, Any] | None:
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM pending_approvals WHERE id = ?", (approval_id,)
            ).fetchone()
        if not row:
            return None
        d = dict(row)
        d["arguments"] = json.loads(d.pop("arguments_json") or "{}")
        if d.get("result_json"):
            try:
                d["result"] = json.loads(d.pop("result_json"))
            except json.JSONDecodeError:
                d["result"] = d.pop("result_json")
        else:
            d.pop("result_json", None)
        return d

    def list_approvals(self, status: str | None = None, limit: int = 50) -> list[dict[str, Any]]:
        clamped = max(1, min(200, int(limit)))
        with self._lock, self._connect() as conn:
            if status:
                rows = conn.execute(
                    "SELECT * FROM pending_approvals WHERE status = ? ORDER BY created_at DESC LIMIT ?",
                    (status, clamped),
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT * FROM pending_approvals ORDER BY created_at DESC LIMIT ?",
                    (clamped,),
                ).fetchall()
        out: list[dict[str, Any]] = []
        for row in rows:
            d = dict(row)
            d["arguments"] = json.loads(d.pop("arguments_json") or "{}")
            if d.get("result_json"):
                try:
                    d["result"] = json.loads(d.pop("result_json"))
                except json.JSONDecodeError:
                    d["result"] = d.pop("result_json")
            else:
                d.pop("result_json", None)
            out.append(d)
        return out

    def resolve_approval(self, approval_id: str, new_status: str, result: dict[str, Any] | None = None) -> None:
        if new_status not in {"approved", "rejected", "executed", "failed"}:
            raise ValueError(f"Invalid approval status: {new_status}")
        now = time.time()
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                UPDATE pending_approvals
                SET status = ?, result_json = ?, resolved_at = ?
                WHERE id = ?
                """,
                (new_status, json.dumps(result, ensure_ascii=False) if result is not None else None, now, approval_id),
            )
            conn.commit()

    def stats(self) -> dict[str, Any]:
        with self._lock, self._connect() as conn:
            convos = conn.execute("SELECT COUNT(*) FROM conversations").fetchone()[0]
            msgs = conn.execute("SELECT COUNT(*) FROM messages").fetchone()[0]
            logs = conn.execute("SELECT COUNT(*) FROM execution_logs").fetchone()[0]
            pending = conn.execute("SELECT COUNT(*) FROM pending_approvals WHERE status = 'pending'").fetchone()[0]
        return {
            "db_path": str(self.db_path),
            "fts_enabled": self._fts_enabled,
            "conversations": int(convos),
            "messages": int(msgs),
            "execution_logs": int(logs),
            "pending_approvals": int(pending),
        }


def new_conversation_id() -> str:
    return f"conv_{uuid.uuid4().hex[:12]}"
