from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuration for the Python OpenRouter + OpenSEO agent."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    openrouter_api_key: str | None = None
    openrouter_base_url: str = "https://openrouter.ai/api/v1"
    openrouter_model: str = "nvidia/nemotron-3-ultra-550b-a55b:free"
    openrouter_fallback_models: str = (
        "nvidia/nemotron-3.5-super-vl:free,"
        "nvidia/nemotron-3-nano-30b-a3b:free,"
        "openrouter/free"
    )
    openrouter_site_url: str = "http://localhost:3001"
    openrouter_app_name: str = "NestJS Store SEO Agent"

    store_mcp_url: str = "http://localhost:3000/mcp"
    store_mcp_api_key: str | None = None

    openseo_mcp_url: str = "https://app.openseo.so/mcp"
    openseo_api_key: str | None = None
    openseo_max_cost_usd: float = 0.10

    seo_agent_api_key: str | None = None

    @property
    def candidate_models(self) -> list[str]:
        """Return deduplicated primary + fallback OpenRouter free model IDs."""
        raw = [self.openrouter_model, *self.openrouter_fallback_models.split(",")]
        seen: set[str] = set()
        models: list[str] = []
        for item in raw:
            name = item.strip()
            if name and name not in seen:
                seen.add(name)
                models.append(name)
        return models or ["openrouter/free"]
