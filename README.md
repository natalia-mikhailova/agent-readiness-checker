# Agent-Readiness & GEO Signal Checker

A lightweight, zero-dependency Node.js CLI (`>=18`) to audit any website for **AI Agent-Readiness** and **Generative Engine Optimization (GEO)** signals.

## What It Checks (100-Point Score)
- **`/robots.txt` AI Crawler Policies:** Verifies access for `GPTBot`, `OAI-SearchBot`, `ClaudeBot`, `anthropic-ai`, `PerplexityBot`, `Google-Extended`, and `Bingbot`.
- **`/llms.txt` & `/llms-full.txt`:** Checks whether structured LLM navigation and full-text files are published.
- **RFC 8288 `Link` Headers:** Detects machine-readable discovery headers on HTTP responses.
- **Markdown Negotiation:** Tests whether sending `Accept: text/markdown` returns clean Markdown instead of heavy HTML.
- **Schema.org JSON-LD:** Extracts structured data entity types from the homepage.
- **Well-Known Discovery:** Probes `/.well-known/mcp.json` and `/.well-known/api-catalog`.

## Usage

```bash
node check.mjs https://dataart.com
```

JSON output for CI pipelines or automated audits:

```bash
node check.mjs https://dataart.com --json
```

## Example Output

```text
Agent-Readiness & GEO Audit: https://example.com
Score: 75/100

[PASS] robots.txt reachable (+10)
[PASS] AI crawlers allowed (>=5/7) (+20) (7/7 allowed)
[PASS] /llms.txt present (+20)
[MISS] /llms-full.txt present (+10)
[PASS] RFC 8288 Link header (+15)
[MISS] Markdown response for Accept: text/markdown (+10)
[PASS] Schema.org JSON-LD present (+10) (Organization, WebSite)
[MISS] Well-known MCP or API Catalog (+5)
```

## Author
Built by **Natalia Mikhailova** — Senior Product Manager (Growth, Web Strategy & AI)  
[LinkedIn](https://www.linkedin.com/in/natalia-mikhailova/)
