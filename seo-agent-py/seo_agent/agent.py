import json
import logging
from typing import Any

from langchain.agents import create_agent
from langchain_core.tools import BaseTool, StructuredTool
from langchain_openai import ChatOpenAI
from pydantic import BaseModel, Field

from .config import Settings
from .llm import build_openrouter_llm, is_fallback_recoverable_error
from .mcp_clients import LoadedMcpBundle, McpToolLoader

logger = logging.getLogger(__name__)


class OptimizeProductRequest(BaseModel):
    dry_run: bool = True
    target_locale: str | None = Field(default=None, max_length=20)
    target_country: str | None = Field(default=None, max_length=10)
    max_cost_usd: float | None = Field(default=None, ge=0, le=10)
    force: bool = False
    instructions: str | None = Field(default=None, max_length=1000)


class OptimizeBatchRequest(BaseModel):
    limit: int = Field(default=5, ge=1, le=20)
    status: str = "pending"
    dry_run: bool = True
    max_cost_usd: float | None = Field(default=None, ge=0, le=10)
    target_locale: str | None = Field(default=None, max_length=20)
    target_country: str | None = Field(default=None, max_length=10)
    force: bool = False


class PythonSeoAgent:
    """LangChain ReAct SEO Agent backed by OpenRouter free models and MCP."""

    def __init__(
        self,
        settings: Settings | None = None,
        tool_loader: McpToolLoader | None = None,
    ) -> None:
        self.settings = settings or Settings()
        self.tool_loader = tool_loader or McpToolLoader(self.settings)

    def get_status(self) -> dict[str, Any]:
        return {
            "openrouter_configured": bool(self.settings.openrouter_api_key),
            "openrouter_base_url": self.settings.openrouter_base_url,
            "openrouter_model": self.settings.openrouter_model,
            "candidate_models": self.settings.candidate_models,
            "store_mcp_url": self.settings.store_mcp_url,
            "store_mcp_key_configured": bool(self.settings.store_mcp_api_key),
            "openseo_mcp_url": self.settings.openseo_mcp_url,
            "openseo_configured": bool(self.settings.openseo_api_key),
            "max_cost_usd": self.settings.openseo_max_cost_usd,
        }

    def _wrap_store_tools(
        self,
        store_tools: list[BaseTool],
        dry_run: bool,
        force: bool,
        state: dict[str, Any],
    ) -> list[BaseTool]:
        wrapped: list[BaseTool] = []

        for mcp_tool in store_tools:
            def _make_coroutine(target_tool: BaseTool):
                async def _run(**kwargs: Any) -> str:
                    state["tool_calls"].append(
                        {"name": target_tool.name, "input": kwargs}
                    )
                    if target_tool.name == "update_product_seo":
                        payload = dict(kwargs)
                        if force:
                            payload["force"] = True
                        if dry_run:
                            state["proposed_changes"] = payload
                            state["applied"] = False
                            return json.dumps(
                                {
                                    "dryRun": True,
                                    "proposedChanges": payload,
                                }
                            )
                        result = await target_tool.ainvoke(payload)
                        state["proposed_changes"] = payload
                        state["applied"] = True
                        return (
                            result
                            if isinstance(result, str)
                            else json.dumps(result)
                        )

                    result = await target_tool.ainvoke(kwargs)
                    return (
                        result if isinstance(result, str) else json.dumps(result)
                    )

                return _run

            wrapped.append(
                StructuredTool.from_function(
                    coroutine=_make_coroutine(mcp_tool),
                    name=mcp_tool.name,
                    description=mcp_tool.description,
                    args_schema=mcp_tool.args_schema,
                )
            )

        return wrapped

    async def _invoke_agent(
        self,
        model: ChatOpenAI,
        tools: list[BaseTool],
        system_prompt: str,
        user_prompt: str,
    ) -> str:
        agent = create_agent(
            model,
            tools=tools,
            system_prompt=system_prompt,
        )
        result = await agent.ainvoke(
            {"messages": [{"role": "user", "content": user_prompt}]}
        )
        messages = result.get("messages", []) if isinstance(result, dict) else []
        if not messages:
            return ""

        last = messages[-1]
        content = getattr(last, "content", None)
        if content is None and isinstance(last, dict):
            content = last.get("content")

        if isinstance(content, str):
            return content
        if isinstance(content, list):
            parts: list[str] = []
            for item in content:
                if isinstance(item, str):
                    parts.append(item)
                elif isinstance(item, dict) and isinstance(item.get("text"), str):
                    parts.append(item["text"])
            return "\n".join(parts)
        return str(content or "")

    async def optimize_product(
        self,
        product_id: int,
        req: OptimizeProductRequest | None = None,
        bundle: LoadedMcpBundle | None = None,
    ) -> dict[str, Any]:
        request = req or OptimizeProductRequest()
        loaded = bundle or await self.tool_loader.load()
        if not loaded.store_connected or not loaded.store_tools:
            raise RuntimeError(
                "Store MCP server is not connected or exposed no tools"
            )

        max_cost = (
            request.max_cost_usd
            if request.max_cost_usd is not None
            else self.settings.openseo_max_cost_usd
        )

        state: dict[str, Any] = {
            "tool_calls": [],
            "proposed_changes": None,
            "applied": False,
        }
        store_tools = self._wrap_store_tools(
            loaded.store_tools,
            dry_run=request.dry_run,
            force=request.force,
            state=state,
        )
        combined_tools = [*store_tools, *loaded.openseo_tools]

        locale_hint = request.target_locale or "product default"
        country_hint = request.target_country or "product default"
        openseo_note = (
            "Use OpenSEO MCP tools for keyword research, SERP checks, and AI visibility insights."
            if loaded.openseo_connected
            else "OpenSEO MCP tools are unavailable; optimize using Store MCP product and category context."
        )

        system_prompt = "\n".join(
            [
                "You are an expert e-commerce SEO and AI-Visibility (GEO) agent.",
                "First inspect the product with `get_product` (and optionally `list_categories`).",
                "If the product's `seoStatus` is `locked` and force=false, do NOT update it; explain that it is locked.",
                openseo_note,
                f"Cost guardrail: if calling any paid OpenSEO tool, always pass max_cost_usd <= {max_cost}.",
                "Optimize: metaTitle (50-60 chars, max 70), metaDescription (140-160 chars, max 170), h1Title, focusKeyword, keywords, shortDescription, thumbnailAlt, images alt text, highlights, useCases, and faqs.",
                f"Target locale: {locale_hint} | Target country: {country_hint}.",
                f"Mode: {'DRY RUN (call update_product_seo to preview proposed changes)' if request.dry_run else 'LIVE (call update_product_seo to save changes)'}.",
            ]
        )

        user_prompt = f"Optimize SEO for productId={product_id}."
        if request.instructions:
            user_prompt += f"\nExtra instructions: {request.instructions}"

        last_error: Exception | None = None
        for model_name in self.settings.candidate_models:
            state["tool_calls"].clear()
            state["proposed_changes"] = None
            state["applied"] = False

            model = build_openrouter_llm(self.settings, model_name=model_name)
            try:
                summary = await self._invoke_agent(
                    model=model,
                    tools=combined_tools,
                    system_prompt=system_prompt,
                    user_prompt=user_prompt,
                )
                return {
                    "product_id": product_id,
                    "model_used": model_name,
                    "dry_run": request.dry_run,
                    "store_mcp_connected": loaded.store_connected,
                    "openseo_connected": loaded.openseo_connected,
                    "openseo_tool_count": len(loaded.openseo_tools),
                    "summary": summary,
                    "proposed_changes": state["proposed_changes"],
                    "applied": state["applied"],
                    "tool_calls": list(state["tool_calls"]),
                }
            except Exception as exc:
                last_error = exc
                if is_fallback_recoverable_error(exc):
                    logger.warning(
                        "OpenRouter free model %s failed (%s); trying next fallback.",
                        model_name,
                        exc,
                    )
                    continue
                raise

        if last_error is not None:
            raise last_error
        raise RuntimeError("No OpenRouter candidate models configured")

    async def optimize_batch(
        self, req: OptimizeBatchRequest | None = None
    ) -> dict[str, Any]:
        request = req or OptimizeBatchRequest()
        loaded = await self.tool_loader.load()
        if not loaded.store_connected or not loaded.store_tools:
            raise RuntimeError(
                "Store MCP server is not connected or exposed no tools"
            )

        audit_tool = next(
            (t for t in loaded.store_tools if t.name == "audit_products_seo"),
            None,
        )
        if audit_tool is None:
            raise RuntimeError("Store MCP tool `audit_products_seo` not found")

        raw_audit = await audit_tool.ainvoke({"status": request.status})
        audit_data = (
            json.loads(raw_audit) if isinstance(raw_audit, str) else raw_audit
        )
        items = audit_data.get("items", []) if isinstance(audit_data, dict) else []

        candidates = [
            item
            for item in items
            if request.force or item.get("seoStatus") != "locked"
        ][: request.limit]

        results: list[dict[str, Any]] = []
        for item in candidates:
            pid = int(item["id"])
            try:
                res = await self.optimize_product(
                    pid,
                    OptimizeProductRequest(
                        dry_run=request.dry_run,
                        target_locale=request.target_locale,
                        target_country=request.target_country,
                        max_cost_usd=request.max_cost_usd,
                        force=request.force,
                    ),
                    bundle=loaded,
                )
                results.append(
                    {
                        "product_id": pid,
                        "status": "success",
                        "model_used": res["model_used"],
                        "applied": res["applied"],
                        "summary": res["summary"],
                    }
                )
            except Exception as exc:
                logger.warning(
                    "Batch optimization failed for product #%s: %s", pid, exc
                )
                results.append(
                    {
                        "product_id": pid,
                        "status": "error",
                        "error": str(exc),
                    }
                )

        return {
            "total_processed": len(results),
            "dry_run": request.dry_run,
            "results": results,
        }
