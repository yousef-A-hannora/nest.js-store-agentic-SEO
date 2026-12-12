# Python LangChain SEO Agent (OpenRouter Free NVIDIA Nemotron + OpenSEO)

Standalone Python SEO agent powered by **LangChain** and **OpenRouter's free NVIDIA Nemotron models** (`nvidia/nemotron-3-ultra-550b-a55b:free` as the primary brain with automatic fallback across `nvidia/nemotron-3.5-super-vl:free`, `nvidia/nemotron-3-nano-30b-a3b:free`, and `openrouter/free`), connected to the **NestJS Store MCP server** (`/mcp`) and **OpenSEO MCP** (`https://app.openseo.so/mcp`).

## Setup

```powershell
cd seo-agent-py
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
Copy-Item .env.example .env
```

Edit `.env` and fill in:
- `OPENROUTER_API_KEY` (required; defaults to `OPENROUTER_MODEL=nvidia/nemotron-3-ultra-550b-a55b:free`)
- `OPENROUTER_FALLBACK_MODELS` (defaults to `nvidia/nemotron-3.5-super-vl:free,nvidia/nemotron-3-nano-30b-a3b:free,openrouter/free`)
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
