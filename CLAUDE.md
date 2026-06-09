# USA Stock Signals — project CLAUDE.md

> GLOBAL rules live in `workspace/CLAUDE.md`. This file holds THIS project's specifics.

## What it is
A real-time-ish US stock market dashboard. Tracks a watchlist of major US stocks,
shows live prices + daily change, and computes a transparent **technical signal**
per stock (bullish / bearish-shortable / neutral) so the user can spot trending
names, likely gainers, and shortable losers. Includes a daily market report.

**Honesty note:** signals are explainable technical indicators, NOT guaranteed
predictions. The UI carries a "not financial advice" disclaimer everywhere.

## Stack
- Backend: **FastAPI** (Python). Market data via **yfinance** (free, ~15-min delayed).
- Signal engine: pandas/numpy — RSI(14), SMA20/50 crossover, 10-day momentum, volume.
- Frontend: server-rendered Jinja2 + **Tailwind (CDN)** + **Chart.js** + vanilla JS.
  Single service, no build step — deploys cleanly to Render.

## Structure
- `app/main.py` — FastAPI app, API routes, serves dashboard
- `app/market.py` — batched yfinance fetch + in-memory cache (60s TTL)
- `app/signals.py` — indicator math + signal scoring (explainable)
- `app/universe.py` — the tracked tickers (symbol -> name)
- `templates/index.html` — dashboard shell
- `static/app.js` / `static/styles.css` — UI logic + styling
- `render.yaml` — Render web-service blueprint

## How to run
```bash
cd workspace/usa-stock-signals
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000   # http://localhost:8000
```

## API
- `GET /api/stocks` — all tracked stocks + summary + asOf timestamp
- `GET /api/stocks/{symbol}` — single stock detail
- `GET /api/report` — daily summary (top gainers/losers, most bullish/bearish)
- `GET /healthz` — health check

## Environment
None required (yfinance needs no key). To upgrade to true real-time, swap
`app/market.py` for a Finnhub/Polygon client and add the key to `.env`.

## Decisions & notes
- Curated watchlist (~44 large caps) keeps free data fast/reliable vs. all ~8000 US tickers.
- One batched `yf.download` per refresh, cached 60s, run in a threadpool (yfinance is blocking).
- Signal scoring is additive and fully explained in the UI ("Why this signal").

## Status
deployed — live URL recorded in `workspace/PROJECTS.md`.
