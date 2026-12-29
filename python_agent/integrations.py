"""External service integrations: web search, safe browser open, and OAuth-gated Gmail/Calendar.

Never hardcodes API keys and clearly reports when credentials are not configured.
"""

from __future__ import annotations

import webbrowser
from typing import Any
from urllib.parse import quote_plus

import httpx

from .config import AgentConfig
from .security import validate_safe_url


def open_url_in_browser(url: str) -> dict[str, Any]:
    safe_url = validate_safe_url(url)
    opened = webbrowser.open(safe_url, new=2)
    return {"ok": bool(opened), "url": safe_url}


async def web_search(query: str, config: AgentConfig, max_results: int = 5) -> dict[str, Any]:
    clean = (query or "").strip()
    if not clean:
        raise ValueError("Search query cannot be empty.")

    if config.tavily_api_key:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                "https://api.tavily.com/search",
                json={
                    "api_key": config.tavily_api_key,
                    "query": clean,
                    "max_results": max(1, min(10, int(max_results))),
                },
            )
            resp.raise_for_status()
            data = resp.json()
            results = [
                {
                    "title": item.get("title", ""),
                    "url": item.get("url", ""),
                    "snippet": item.get("content", ""),
                }
                for item in data.get("results", [])[:max_results]
            ]
            return {"provider": "tavily", "query": clean, "results": results}

    # Keyless DuckDuckGo Instant Answer JSON fallback
    ddg_url = f"https://api.duckduckgo.com/?q={quote_plus(clean)}&format=json&no_redirect=1&no_html=1"
    async with httpx.AsyncClient(timeout=8.0, follow_redirects=True) as client:
        resp = await client.get(ddg_url)
        resp.raise_for_status()
        data = resp.json()

    results: list[dict[str, str]] = []
    if data.get("AbstractText"):
        results.append(
            {
                "title": data.get("Heading") or clean,
                "url": data.get("AbstractURL") or "",
                "snippet": data["AbstractText"],
            }
        )
    for topic in data.get("RelatedTopics", []):
        if isinstance(topic, dict) and topic.get("Text"):
            results.append(
                {
                    "title": str(topic.get("Text", ""))[:80],
                    "url": str(topic.get("FirstURL", "")),
                    "snippet": str(topic.get("Text", "")),
                }
            )
        if len(results) >= max_results:
            break

    return {
        "provider": "duckduckgo_instant",
        "query": clean,
        "results": results,
    }


def gmail_status(config: AgentConfig) -> dict[str, Any]:
    return config.integration_status()["gmail"]


def calendar_status(config: AgentConfig) -> dict[str, Any]:
    return config.integration_status()["google_calendar"]
