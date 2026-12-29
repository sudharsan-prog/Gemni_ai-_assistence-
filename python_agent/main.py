"""FastAPI local desktop agent backend for Jarvis.

Runs on http://127.0.0.1:8765 by default (localhost-only CORS).
Provides:
  - System status & running windows inspection
  - Structured tool calling & multi-step execution
  - Single-use confirmation queue for destructive / sensitive actions
  - Persistent SQLite conversation memory with FTS5 relevance retrieval
  - WebSocket event stream (/ws/agent)
"""

from __future__ import annotations

import asyncio
import json
import time
from typing import Any

from fastapi import FastAPI, HTTPException, Query, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .config import AgentConfig, DEFAULT_CONFIG
from .memory_db import MemoryDB
from .security import is_localhost_host
from .tools import ToolRegistry
from .windows_automation import get_system_status, list_allowed_apps, list_running_apps


class MemoryMessageIn(BaseModel):
    conversation_id: str = "default"
    role: str
    content: str
    provider: str | None = None
    latency_ms: int | None = None


class PreferenceIn(BaseModel):
    key: str
    value: Any


class ToolExecuteIn(BaseModel):
    tool: str
    arguments: dict[str, Any] = Field(default_factory=dict)


class PlanExecuteIn(BaseModel):
    steps: list[dict[str, Any]] = Field(default_factory=list)


class ApprovalDecisionIn(BaseModel):
    decision: str  # "approve" | "reject"


class WSManager:
    def __init__(self) -> None:
        self._connections: set[WebSocket] = set()

    async def connect(self, ws: WebSocket) -> None:
        await ws.accept()
        self._connections.add(ws)

    def disconnect(self, ws: WebSocket) -> None:
        self._connections.discard(ws)

    async def broadcast(self, event: dict[str, Any]) -> None:
        dead: list[WebSocket] = []
        payload = json.dumps(event, ensure_ascii=False)
        for ws in list(self._connections):
            try:
                await ws.send_text(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self._connections.discard(ws)


def create_app(config: AgentConfig | None = None) -> FastAPI:
    cfg = config or DEFAULT_CONFIG
    cfg.ensure_dirs()
    memory = MemoryDB(cfg.db_path)
    registry = ToolRegistry(cfg, memory)
    ws_manager = WSManager()

    app = FastAPI(title="Jarvis Desktop Agent", version="1.0.0")
    app.state.config = cfg
    app.state.memory = memory
    app.state.registry = registry
    app.state.ws_manager = ws_manager

    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.allowed_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type"],
    )

    @app.middleware("http")
    async def localhost_only_guard(request: Request, call_next):
        client_host = request.client.host if request.client else None
        if not is_localhost_host(client_host):
            raise HTTPException(status_code=403, detail="Localhost access only.")
        return await call_next(request)

    @app.get("/")
    async def root() -> dict[str, Any]:
        return {
            "ok": True,
            "service": "jarvis-python-agent",
            "message": "Backend API is running. Open the Jarvis UI at http://localhost:3000",
            "health": "/health",
            "docs": "/docs",
            "websocket": "/ws/agent",
        }

    @app.get("/health")
    async def health() -> dict[str, Any]:
        return {
            "ok": True,
            "service": "jarvis-python-agent",
            "version": "1.0.0",
            "time": time.time(),
            "memory": memory.stats(),
            "integrations": cfg.integration_status(),
        }

    @app.get("/windows/status")
    async def windows_status() -> dict[str, Any]:
        return get_system_status()

    @app.get("/windows/apps")
    async def windows_apps() -> dict[str, Any]:
        return {
            "allowed": list_allowed_apps(),
            "running": list_running_apps(limit=15),
        }

    @app.get("/tools")
    async def list_tools() -> dict[str, Any]:
        return {"tools": registry.list_tools()}

    @app.post("/tools/execute")
    async def execute_tool(body: ToolExecuteIn) -> dict[str, Any]:
        try:
            outcome = await registry.execute_tool(body.tool, body.arguments)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        await ws_manager.broadcast({"type": "tool_event", "payload": outcome})
        return outcome

    @app.post("/tools/plan")
    async def execute_plan(body: PlanExecuteIn) -> dict[str, Any]:
        outcome = await registry.execute_plan(body.steps)
        await ws_manager.broadcast({"type": "plan_event", "payload": outcome})
        return outcome

    @app.get("/approvals")
    async def list_approvals(status: str | None = Query(default=None)) -> dict[str, Any]:
        return {"approvals": memory.list_approvals(status=status)}

    @app.post("/approvals/{approval_id}")
    async def decide_approval(approval_id: str, body: ApprovalDecisionIn) -> dict[str, Any]:
        approval = memory.get_approval(approval_id)
        if not approval:
            raise HTTPException(status_code=404, detail="Approval not found.")
        if approval["status"] != "pending":
            raise HTTPException(status_code=409, detail=f"Approval already '{approval['status']}'.")

        decision = body.decision.strip().lower()
        if decision == "reject":
            memory.resolve_approval(approval_id, "rejected", {"message": "Rejected by user."})
            memory.log_execution(
                tool_name=approval["tool_name"],
                risk_level="confirm",
                status="rejected",
                arguments=approval["arguments"],
                result_summary=f"Rejected approval {approval_id}",
                duration_ms=0,
            )
            updated = memory.get_approval(approval_id)
            await ws_manager.broadcast({"type": "approval_resolved", "payload": updated})
            return {"status": "rejected", "approval": updated}

        if decision != "approve":
            raise HTTPException(status_code=400, detail="decision must be 'approve' or 'reject'.")

        memory.resolve_approval(approval_id, "approved")
        outcome = await registry.execute_tool(
            approval["tool_name"],
            approval["arguments"],
            bypass_approval=True,
        )
        final_status = "executed" if outcome.get("status") == "ok" else "failed"
        memory.resolve_approval(approval_id, final_status, outcome)
        updated = memory.get_approval(approval_id)
        await ws_manager.broadcast({"type": "approval_resolved", "payload": updated})
        return {"status": final_status, "approval": updated, "outcome": outcome}

    @app.get("/logs")
    async def get_logs(limit: int = Query(default=40, ge=1, le=200)) -> dict[str, Any]:
        return {"logs": memory.get_execution_logs(limit=limit)}

    @app.get("/integrations/status")
    async def integrations_status() -> dict[str, Any]:
        return {"integrations": cfg.integration_status()}

    @app.get("/memory/stats")
    async def memory_stats() -> dict[str, Any]:
        return memory.stats()

    @app.get("/memory/conversations")
    async def memory_conversations(limit: int = Query(default=25, ge=1, le=100)) -> dict[str, Any]:
        return {"conversations": memory.list_conversations(limit=limit)}

    @app.get("/memory/messages")
    async def memory_messages(
        conversation_id: str = Query(default="default"),
        limit: int = Query(default=20, ge=1, le=100),
    ) -> dict[str, Any]:
        return {"messages": memory.get_recent_messages(conversation_id=conversation_id, limit=limit)}

    @app.get("/memory/context")
    async def memory_context(
        q: str = Query(default=""),
        conversation_id: str = Query(default="default"),
        limit: int = Query(default=5, ge=1, le=15),
    ) -> dict[str, Any]:
        return {
            "items": memory.retrieve_relevant_context(
                query=q,
                conversation_id=conversation_id,
                max_items=limit,
            )
        }

    @app.post("/memory/messages")
    async def memory_add_message(body: MemoryMessageIn) -> dict[str, Any]:
        try:
            msg_id = memory.add_message(
                role=body.role,
                content=body.content,
                conversation_id=body.conversation_id,
                provider=body.provider,
                latency_ms=body.latency_ms,
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        return {"ok": True, "id": msg_id}

    @app.delete("/memory/conversations/{conversation_id}")
    async def memory_clear_conversation(conversation_id: str) -> dict[str, Any]:
        deleted = memory.clear_conversation(conversation_id)
        return {"ok": True, "deleted_messages": deleted}

    @app.get("/memory/preferences")
    async def memory_get_prefs() -> dict[str, Any]:
        return {"preferences": memory.get_preferences()}

    @app.post("/memory/preferences")
    async def memory_set_pref(body: PreferenceIn) -> dict[str, Any]:
        try:
            memory.set_preference(body.key, body.value)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        return {"ok": True, "key": body.key}

    @app.websocket("/ws/agent")
    async def ws_agent(websocket: WebSocket) -> None:
        await ws_manager.connect(websocket)
        try:
            await websocket.send_text(
                json.dumps(
                    {
                        "type": "connected",
                        "service": "jarvis-python-agent",
                        "memory": memory.stats(),
                    }
                )
            )
            while True:
                raw = await websocket.receive_text()
                try:
                    msg = json.loads(raw)
                except json.JSONDecodeError:
                    await websocket.send_text(json.dumps({"type": "error", "error": "Invalid JSON"}))
                    continue

                if msg.get("type") == "ping":
                    await websocket.send_text(json.dumps({"type": "pong", "time": time.time()}))
                elif msg.get("type") == "execute_tool":
                    tool_name = str(msg.get("tool") or "")
                    tool_args = dict(msg.get("arguments") or {})
                    try:
                        outcome = await registry.execute_tool(tool_name, tool_args)
                        await websocket.send_text(json.dumps({"type": "tool_result", "payload": outcome}))
                    except KeyError as exc:
                        await websocket.send_text(json.dumps({"type": "error", "error": str(exc)}))
                else:
                    await websocket.send_text(json.dumps({"type": "ack", "received": msg.get("type")}))
        except WebSocketDisconnect:
            pass
        finally:
            ws_manager.disconnect(websocket)

    return app


app = create_app()


def run() -> None:
    import uvicorn

    uvicorn.run(
        "python_agent.main:app",
        host=DEFAULT_CONFIG.host,
        port=DEFAULT_CONFIG.port,
        reload=False,
    )


if __name__ == "__main__":
    run()
