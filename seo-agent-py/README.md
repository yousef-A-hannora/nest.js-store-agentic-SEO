# Python LangChain SEO Agent (OpenRouter Free Models + OpenSEO)

Standalone Python SEO agent powered by **LangChain**, **OpenRouter free models** (`openrouter/free` with automatic 429 fallback), the **NestJS Store MCP server** (`/mcp`), and **OpenSEO MCP** (`https://app.openseo.so/mcp`).

## Setup

```powershell
cd seo-agent-py
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
Copy-Item .env.example .env
```

Edit `.env` and fill in:
- `OPENROUTER_API_KEY` (required; defaults to `OPENROUTER_MODEL=openrouter/free`, which automatically routes to free tool-capable models)
- `OPENROUTER_FALLBACK_MODELS` (comma-separated fallback free models, e.g. `openrouter/free,nvidia/nemotron-3-nano-30b-a3b:free`)
- `STORE_MCP_URL` & `STORE_MCP_API_KEY` (matching `MCP_API_KEY` in NestJS `.env`)
- `OPENSEO_API_KEY` (optional; if omitted, the agent runs with Store MCP tools only)

## Usage

### CLI
```powershell
.\.venv\Scripts\python.exe -m seo_agent status
.\.venv\Scripts\python.exe -m seo_agent optimize 1            # dry-run preview
.\.venv\Scripts\python.exe -m seo_agent optimize 1 --live     # persist changes
.\.venv\Scripts\python.exe -m seo_agent optimize-batch --limit 5 --live
```

### FastAPI Service
```powershell
.\.venv\Scripts\python.exe -m seo_agent serve --port 8001
```

Endpoints:
- `GET /health`
- `GET /status`
- `POST /optimize/{product_id}`
- `POST /optimize-batch`

## Tests
```powershell
.\.venv\Scripts\python.exe -m pytest tests -v
```
