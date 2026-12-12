import logging
from dataclasses import dataclass

from langchain_core.tools import BaseTool
from langchain_mcp_adapters.client import MultiServerMCPClient

from .config import Settings

logger = logging.getLogger(__name__)


@dataclass
class LoadedMcpBundle:
    """Tools discovered from the Store MCP and OpenSEO MCP servers."""

    store_tools: list[BaseTool]
    openseo_tools: list[BaseTool]
    store_connected: bool
    openseo_connected: bool


class McpToolLoader:
    """Loads LangChain-compatible tools from Store MCP and OpenSEO MCP."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    async def load(self) -> LoadedMcpBundle:
        store_headers: dict[str, str] = {}
        if self.settings.store_mcp_api_key:
            store_headers["x-mcp-api-key"] = self.settings.store_mcp_api_key

        store_tools: list[BaseTool] = []
        store_connected = False
        try:
            store_client = MultiServerMCPClient(
                {
                    "store": {
                        "transport": "streamable_http",
                        "url": self.settings.store_mcp_url,
                        "headers": store_headers,
                    }
                }
            )
            store_tools = await store_client.get_tools()
            store_connected = len(store_tools) > 0
        except Exception as exc:
            logger.warning("Failed to connect to Store MCP: %s", exc)

        openseo_tools: list[BaseTool] = []
        openseo_connected = False
        if not self.settings.openseo_api_key:
            logger.warning(
                "OPENSEO_API_KEY is not set; continuing with Store MCP tools only."
            )
        else:
            try:
                openseo_client = MultiServerMCPClient(
                    {
                        "openseo": {
                            "transport": "streamable_http",
                            "url": self.settings.openseo_mcp_url,
                            "headers": {
                                "Authorization": f"Bearer {self.settings.openseo_api_key}",
                            },
                        }
                    }
                )
                openseo_tools = await openseo_client.get_tools()
                openseo_connected = len(openseo_tools) > 0
            except Exception as exc:
                logger.warning("Failed to connect to OpenSEO MCP: %s", exc)

        return LoadedMcpBundle(
            store_tools=store_tools,
            openseo_tools=openseo_tools,
            store_connected=store_connected,
            openseo_connected=openseo_connected,
        )
