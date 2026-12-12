import json
from typing import Any
from unittest.mock import AsyncMock, patch

import pytest
from langchain_core.tools import StructuredTool

from seo_agent.agent import (
    OptimizeBatchRequest,
    OptimizeProductRequest,
    PythonSeoAgent,
)
from seo_agent.config import Settings
from seo_agent.llm import (
    build_openrouter_llm,
    is_fallback_recoverable_error,
    is_rate_limit_error,
)
from seo_agent.mcp_clients import LoadedMcpBundle


def _make_mock_store_tools(
    update_spy: AsyncMock,
    audit_payload: dict[str, Any] | None = None,
) -> list[StructuredTool]:
    async def _get_product(id: int | None = None, slug: str | None = None) -> str:
        return json.dumps({"id": id or 1, "slug": slug or "sample", "seoStatus": "pending"})

    async def _audit_products_seo(status: str | None = None) -> str:
        return json.dumps(
            audit_payload
            or {
                "total": 3,
                "items": [
                    {"id": 1, "seoStatus": "locked"},
                    {"id": 2, "seoStatus": "pending"},
                    {"id": 3, "seoStatus": "pending"},
                ],
            }
        )

    async def _update_product_seo(**kwargs: Any) -> str:
        return await update_spy(**kwargs)

    return [
        StructuredTool.from_function(
            coroutine=_get_product,
            name="get_product",
            description="Get product",
            args_schema={
                "type": "object",
                "properties": {
                    "id": {"type": "integer"},
                    "slug": {"type": "string"},
                },
            },
        ),
        StructuredTool.from_function(
            coroutine=_audit_products_seo,
            name="audit_products_seo",
            description="Audit SEO",
            args_schema={
                "type": "object",
                "properties": {"status": {"type": "string"}},
            },
        ),
        StructuredTool.from_function(
            coroutine=_update_product_seo,
            name="update_product_seo",
            description="Update product SEO",
            args_schema={
                "type": "object",
                "properties": {
                    "productId": {"type": "integer"},
                    "metaTitle": {"type": "string"},
                    "force": {"type": "boolean"},
                },
                "required": ["productId"],
            },
        ),
    ]


def test_settings_defaults_to_nvidia_free_brain_and_deduplicates_candidates():
    settings = Settings(_env_file=None)
    assert settings.openrouter_model == "nvidia/nemotron-3-ultra-550b-a55b:free"
    assert settings.candidate_models == [
        "nvidia/nemotron-3-ultra-550b-a55b:free",
        "nvidia/nemotron-3.5-super-vl:free",
        "nvidia/nemotron-3-nano-30b-a3b:free",
        "openrouter/free",
    ]


def test_build_openrouter_llm_requires_api_key_and_sets_base_url():
    empty_settings = Settings(_env_file=None, openrouter_api_key=None)
    with pytest.raises(RuntimeError, match="OPENROUTER_API_KEY"):
        build_openrouter_llm(empty_settings)

    configured = Settings(
        _env_file=None,
        openrouter_api_key="or-test-key",
    )
    llm = build_openrouter_llm(configured)
    assert llm.model_name == "nvidia/nemotron-3-ultra-550b-a55b:free"
    assert str(llm.openai_api_base) == "https://openrouter.ai/api/v1"


def test_error_classifiers_detect_429_and_503():
    assert is_rate_limit_error(RuntimeError("Error code: 429 - Rate limit exceeded"))
    assert is_fallback_recoverable_error(RuntimeError("503 Model overloaded"))
    assert not is_fallback_recoverable_error(ValueError("Invalid input"))


async def test_optimize_product_dry_run_does_not_mutate_store():
    settings = Settings(
        _env_file=None,
        openrouter_api_key="or-test-key",
    )
    update_spy = AsyncMock(return_value=json.dumps({"id": 2, "seoStatus": "optimized"}))
    bundle = LoadedMcpBundle(
        store_tools=_make_mock_store_tools(update_spy),
        openseo_tools=[],
        store_connected=True,
        openseo_connected=False,
    )
    agent = PythonSeoAgent(settings=settings)

    async def fake_invoke(model, tools, system_prompt, user_prompt):
        update_tool = next(t for t in tools if t.name == "update_product_seo")
        await update_tool.ainvoke(
            {"productId": 2, "metaTitle": "Wireless Mouse - Ergonomic Silent"}
        )
        return "Dry-run preview complete."

    with patch.object(agent, "_invoke_agent", side_effect=fake_invoke):
        res = await agent.optimize_product(
            2, OptimizeProductRequest(dry_run=True), bundle=bundle
        )

    assert res["dry_run"] is True
    assert res["applied"] is False
    assert res["model_used"] == "nvidia/nemotron-3-ultra-550b-a55b:free"
    assert res["proposed_changes"]["metaTitle"] == "Wireless Mouse - Ergonomic Silent"
    update_spy.assert_not_awaited()


async def test_optimize_product_live_and_fallback_across_nvidia_free_models():
    settings = Settings(
        _env_file=None,
        openrouter_api_key="or-test-key",
    )
    update_spy = AsyncMock(return_value=json.dumps({"id": 3, "seoStatus": "optimized"}))
    bundle = LoadedMcpBundle(
        store_tools=_make_mock_store_tools(update_spy),
        openseo_tools=[],
        store_connected=True,
        openseo_connected=True,
    )
    agent = PythonSeoAgent(settings=settings)
    attempts: list[str] = []

    async def fake_invoke(model, tools, system_prompt, user_prompt):
        attempts.append(model.model_name)
        if len(attempts) == 1:
            raise RuntimeError("429 Rate limit reached")
        if len(attempts) == 2:
            raise RuntimeError("503 Service unavailable")
        update_tool = next(t for t in tools if t.name == "update_product_seo")
        await update_tool.ainvoke(
            {"productId": 3, "metaTitle": "Mechanical Keyboard - Tactile RGB"}
        )
        return "Applied with fallback NVIDIA free model."

    with patch.object(agent, "_invoke_agent", side_effect=fake_invoke):
        res = await agent.optimize_product(
            3, OptimizeProductRequest(dry_run=False, force=True), bundle=bundle
        )

    assert attempts == [
        "nvidia/nemotron-3-ultra-550b-a55b:free",
        "nvidia/nemotron-3.5-super-vl:free",
        "nvidia/nemotron-3-nano-30b-a3b:free",
    ]
    assert res["model_used"] == "nvidia/nemotron-3-nano-30b-a3b:free"
    assert res["applied"] is True
    update_spy.assert_awaited_once()
    called_kwargs = update_spy.await_args.kwargs
    assert called_kwargs["force"] is True


async def test_optimize_batch_skips_locked_and_respects_limit():
    settings = Settings(_env_file=None, openrouter_api_key="or-test-key")
    update_spy = AsyncMock()
    bundle = LoadedMcpBundle(
        store_tools=_make_mock_store_tools(update_spy),
        openseo_tools=[],
        store_connected=True,
        openseo_connected=False,
    )

    loader = AsyncMock()
    loader.load = AsyncMock(return_value=bundle)
    agent = PythonSeoAgent(settings=settings, tool_loader=loader)

    with patch.object(
        agent,
        "optimize_product",
        new=AsyncMock(
            return_value={
                "model_used": "nvidia/nemotron-3-ultra-550b-a55b:free",
                "applied": False,
                "summary": "Done",
            }
        ),
    ) as opt_mock:
        res = await agent.optimize_batch(
            OptimizeBatchRequest(limit=1, status="pending", dry_run=True)
        )

    assert res["total_processed"] == 1
    opt_mock.assert_awaited_once()
    assert opt_mock.await_args.args[0] == 2
