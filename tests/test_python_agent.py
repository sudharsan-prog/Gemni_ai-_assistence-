"""Comprehensive pytest suite for the Jarvis Python FastAPI desktop agent."""

from __future__ import annotations

from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from python_agent.config import AgentConfig
from python_agent.main import create_app
from python_agent.memory_db import MemoryDB
from python_agent.security import get_allowlisted_command, redact_secrets, validate_safe_path, validate_safe_url


def _make_config(tmp_path: Path) -> AgentConfig:
    return AgentConfig(
        data_dir=tmp_path / "data",
        db_path=tmp_path / "data" / "test_memory.sqlite3",
        screenshot_dir=tmp_path / "data" / "screenshots",
        allowed_roots=[tmp_path],
    )


def test_security_path_validation(tmp_path: Path) -> None:
    ok_path = validate_safe_path(str(tmp_path / "notes.txt"), [tmp_path])
    assert ok_path == (tmp_path / "notes.txt").resolve()

    with pytest.raises(PermissionError):
        validate_safe_path(str(tmp_path / ".." / "escape.txt"), [tmp_path])

    with pytest.raises(PermissionError):
        validate_safe_path(str(tmp_path / ".env"), [tmp_path])

    with pytest.raises(PermissionError):
        validate_safe_path("C:\\Windows\\System32\\cmd.exe", [tmp_path])


def test_security_command_allowlist_and_redaction() -> None:
    assert get_allowlisted_command("python_version") == ["python", "--version"]
    with pytest.raises(PermissionError):
        get_allowlisted_command("rm_rf_everything")

    assert validate_safe_url("https://example.com") == "https://example.com"
    with pytest.raises(ValueError):
        validate_safe_url("javascript:alert(1)")

    redacted = redact_secrets("api_key=supersecret12345")
    assert "supersecret12345" not in redacted
    assert "[REDACTED]" in redacted


def test_sqlite_memory_persistence_and_retrieval(tmp_path: Path) -> None:
    db_file = tmp_path / "mem.sqlite3"
    db = MemoryDB(db_file)
    db.add_message("user", "My favorite programming language is Python and Power BI.")
    db.add_message("assistant", "Got it! I will remember Python and Power BI.")
    db.add_message("user", "Remind me about Chennai petrol price later.")
    db.set_preference("language", "ta")

    # Reload from disk to confirm real persistence
    db2 = MemoryDB(db_file)
    assert db2.get_preferences()["language"] == "ta"
    hits = db2.retrieve_relevant_context("Power BI dashboard", max_items=3)
    assert any("Power BI" in h["content"] for h in hits)
    assert db2.stats()["messages"] == 3

    deleted = db2.clear_conversation("default")
    assert deleted == 3
    assert db2.stats()["messages"] == 0


def test_fastapi_health_tools_and_approval_flow(tmp_path: Path) -> None:
    cfg = _make_config(tmp_path)
    app = create_app(cfg)
    client = TestClient(app)

    root = client.get("/")
    assert root.status_code == 200
    assert root.json()["ok"] is True

    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["ok"] is True

    # Safe tool executes directly
    status_res = client.post("/tools/execute", json={"tool": "system_status", "arguments": {}})
    assert status_res.status_code == 200
    assert status_res.json()["status"] == "ok"

    # File write requires explicit approval
    target = str(tmp_path / "approved_note.txt")
    pending = client.post(
        "/tools/execute",
        json={"tool": "write_file", "arguments": {"path": target, "content": "Hello Jarvis"}},
    )
    assert pending.status_code == 200
    assert pending.json()["status"] == "approval_required"
    approval_id = pending.json()["approval"]["id"]
    assert not Path(target).exists()

    # Approve executes the action once
    approved = client.post(f"/approvals/{approval_id}", json={"decision": "approve"})
    assert approved.status_code == 200
    assert approved.json()["status"] == "executed"
    assert Path(target).read_text(encoding="utf-8") == "Hello Jarvis"

    # Second resolution returns conflict
    repeat = client.post(f"/approvals/{approval_id}", json={"decision": "reject"})
    assert repeat.status_code == 409

    # Reject flow for delete_file leaves file intact
    del_pending = client.post("/tools/execute", json={"tool": "delete_file", "arguments": {"path": target}})
    del_id = del_pending.json()["approval"]["id"]
    rejected = client.post(f"/approvals/{del_id}", json={"decision": "reject"})
    assert rejected.status_code == 200
    assert rejected.json()["status"] == "rejected"
    assert Path(target).exists()

    # Audit logs captured everything
    logs = client.get("/logs").json()["logs"]
    assert len(logs) >= 4


def test_open_app_allowlist_and_mocked_launch(tmp_path: Path) -> None:
    cfg = _make_config(tmp_path)
    app = create_app(cfg)
    client = TestClient(app)

    blocked = client.post("/tools/execute", json={"tool": "open_app", "arguments": {"app_id": "malware"}})
    assert blocked.status_code == 200
    assert blocked.json()["status"] == "error"

    with patch("python_agent.windows_automation.subprocess.Popen") as mock_popen:
        mock_popen.return_value.pid = 4242
        ok = client.post("/tools/execute", json={"tool": "open_app", "arguments": {"app_id": "notepad"}})
        assert ok.status_code == 200
        assert ok.json()["status"] == "ok"
        assert ok.json()["result"]["pid"] == 4242


def test_websocket_ping_and_integrations_status(tmp_path: Path) -> None:
    cfg = _make_config(tmp_path)
    app = create_app(cfg)
    client = TestClient(app)

    integrations = client.get("/integrations/status").json()["integrations"]
    assert integrations["gmail"]["configured"] is False
    assert integrations["google_calendar"]["configured"] is False
    assert integrations["web_search"]["configured"] is True

    with client.websocket_connect("/ws/agent") as ws:
        hello = ws.receive_json()
        assert hello["type"] == "connected"
        ws.send_json({"type": "ping"})
        pong = ws.receive_json()
        assert pong["type"] == "pong"
