import argparse
import asyncio
import json

import uvicorn

from .agent import OptimizeBatchRequest, OptimizeProductRequest, PythonSeoAgent


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Python LangChain SEO Agent (OpenRouter free models + OpenSEO + Store MCP)"
    )
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("status", help="Show agent and MCP configuration status")

    opt = sub.add_parser("optimize", help="Optimize SEO for a single product")
    opt.add_argument("product_id", type=int, help="Product ID")
    opt.add_argument("--live", action="store_true", help="Persist changes (disables dry-run)")
    opt.add_argument("--force", action="store_true", help="Override LOCKED seoStatus")
    opt.add_argument("--locale", default=None, help="Target locale (e.g. ar-EG, en-US)")
    opt.add_argument("--country", default=None, help="Target country (e.g. EG, US)")
    opt.add_argument("--max-cost", type=float, default=None, help="Max OpenSEO cost USD")
    opt.add_argument("--instructions", default=None, help="Extra instructions for the agent")

    batch = sub.add_parser("optimize-batch", help="Optimize a batch of products")
    batch.add_argument("--limit", type=int, default=5, help="Max products to process")
    batch.add_argument("--status", default="pending", help="SEO status filter")
    batch.add_argument("--live", action="store_true", help="Persist changes (disables dry-run)")
    batch.add_argument("--force", action="store_true", help="Override LOCKED seoStatus")
    batch.add_argument("--locale", default=None, help="Target locale")
    batch.add_argument("--country", default=None, help="Target country")
    batch.add_argument("--max-cost", type=float, default=None, help="Max OpenSEO cost USD")

    serve = sub.add_parser("serve", help="Run the FastAPI server")
    serve.add_argument("--host", default="127.0.0.1")
    serve.add_argument("--port", type=int, default=8001)

    args = parser.parse_args()
    agent = PythonSeoAgent()

    if args.command == "status":
        print(json.dumps(agent.get_status(), indent=2))
    elif args.command == "optimize":
        res = asyncio.run(
            agent.optimize_product(
                args.product_id,
                OptimizeProductRequest(
                    dry_run=not args.live,
                    force=args.force,
                    target_locale=args.locale,
                    target_country=args.country,
                    max_cost_usd=args.max_cost,
                    instructions=args.instructions,
                ),
            )
        )
        print(json.dumps(res, indent=2, default=str))
    elif args.command == "optimize-batch":
        res = asyncio.run(
            agent.optimize_batch(
                OptimizeBatchRequest(
                    limit=args.limit,
                    status=args.status,
                    dry_run=not args.live,
                    force=args.force,
                    target_locale=args.locale,
                    target_country=args.country,
                    max_cost_usd=args.max_cost,
                )
            )
        )
        print(json.dumps(res, indent=2, default=str))
    elif args.command == "serve":
        uvicorn.run("seo_agent.api:app", host=args.host, port=args.port, reload=False)


if __name__ == "__main__":
    main()
