from fastapi import Depends, FastAPI, Header, HTTPException, status

from .agent import OptimizeBatchRequest, OptimizeProductRequest, PythonSeoAgent
from .config import Settings


def create_app(agent: PythonSeoAgent | None = None) -> FastAPI:
    seo_agent = agent or PythonSeoAgent(Settings())
    app = FastAPI(
        title="Python OpenRouter SEO Agent",
        version="1.0.0",
        description="LangChain SEO Agent powered by OpenRouter free models, Store MCP, and OpenSEO MCP.",
    )

    def verify_api_key(
        x_agent_api_key: str | None = Header(default=None),
    ) -> None:
        expected = seo_agent.settings.seo_agent_api_key
        if expected and x_agent_api_key != expected:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or missing x-agent-api-key",
            )

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/status", dependencies=[Depends(verify_api_key)])
    def get_status() -> dict:
        return seo_agent.get_status()

    @app.post("/optimize/{product_id}", dependencies=[Depends(verify_api_key)])
    async def optimize_product(
        product_id: int,
        body: OptimizeProductRequest | None = None,
    ) -> dict:
        try:
            return await seo_agent.optimize_product(product_id, body)
        except RuntimeError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=str(exc),
            ) from exc

    @app.post("/optimize-batch", dependencies=[Depends(verify_api_key)])
    async def optimize_batch(
        body: OptimizeBatchRequest | None = None,
    ) -> dict:
        try:
            return await seo_agent.optimize_batch(body)
        except RuntimeError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=str(exc),
            ) from exc

    return app


app = create_app()
