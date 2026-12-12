from unittest.mock import AsyncMock

from fastapi.testclient import TestClient

from seo_agent.agent import PythonSeoAgent
from seo_agent.api import create_app
from seo_agent.config import Settings


def test_fastapi_health_status_auth_and_optimize():
    settings = Settings(
        _env_file=None,
        openrouter_api_key="or-test-key",
        seo_agent_api_key="secret-agent-key",
    )
    agent = PythonSeoAgent(settings=settings)
    agent.optimize_product = AsyncMock(
        return_value={
            "product_id": 1,
            "model_used": "nvidia/nemotron-3-ultra-550b-a55b:free",
            "dry_run": True,
            "applied": False,
            "summary": "Preview ready",
        }
    )

    client = TestClient(create_app(agent))

    assert client.get("/health").json() == {"status": "ok"}

    unauthorized = client.get("/status")
    assert unauthorized.status_code == 401

    status_res = client.get("/status", headers={"x-agent-api-key": "secret-agent-key"})
    assert status_res.status_code == 200
    assert (
        status_res.json()["openrouter_model"]
        == "nvidia/nemotron-3-ultra-550b-a55b:free"
    )

    opt_res = client.post(
        "/optimize/1",
        headers={"x-agent-api-key": "secret-agent-key"},
        json={"dry_run": True},
    )
    assert opt_res.status_code == 200
    assert opt_res.json()["summary"] == "Preview ready"
