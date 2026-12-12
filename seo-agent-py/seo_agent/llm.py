from langchain_openai import ChatOpenAI

from .config import Settings


def build_openrouter_llm(
    settings: Settings,
    model_name: str | None = None,
) -> ChatOpenAI:
    """Create a ChatOpenAI client pointing at OpenRouter free models."""
    if not settings.openrouter_api_key:
        raise RuntimeError("OPENROUTER_API_KEY is not configured")

    return ChatOpenAI(
        model=model_name or settings.openrouter_model,
        api_key=settings.openrouter_api_key,
        base_url=settings.openrouter_base_url,
        temperature=0.2,
        max_retries=2,
        default_headers={
            "HTTP-Referer": settings.openrouter_site_url,
            "X-Title": settings.openrouter_app_name,
        },
    )


def is_rate_limit_error(exc: Exception) -> bool:
    """Detect HTTP 429 / rate-limit errors so the agent can try a fallback model."""
    status_code = getattr(exc, "status_code", None)
    if status_code == 429:
        return True
    message = str(exc).lower()
    return "429" in message or "rate limit" in message or "rate_limit" in message
