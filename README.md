# 📈 USA Stock Signals

A real-time US stock market dashboard with **transparent technical signals** — see which
stocks are trending, likely to go **up**, or look **shortable** (likely down), plus a daily
market report.

> ⚠️ **Not financial advice.** Signals are computed from technical indicators (RSI, moving
> averages, momentum, volume) and do **not** guarantee future prices. No tool can predict
> the market with certainty. Trade at your own risk. Data via Yahoo Finance may be ~15-min delayed.

## Features
- Live watchlist of major US stocks with price + 24h change
- **Signal engine**: bullish / bearish-shortable / neutral, scored −100…+100, fully explained
- Filters: Trending 🔥 · Likely Up ▲ · Shortable ▼ · Gainers · Losers
- Search, sortable columns, mini price sparklines
- Per-stock detail modal with price chart and "why this signal" breakdown
- Daily market report: top gainers/losers, most bullish/bearish
- Auto-refreshes every 60s · loading/empty/error states · mobile-first

## Stack
FastAPI · yfinance · pandas/numpy · Jinja2 · Tailwind (CDN) · Chart.js — single service, no build step.

## Run locally
```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
# open http://localhost:8000
```

## Going truly real-time
yfinance is free but delayed. To get tick-level real-time data, replace `app/market.py`
with a Finnhub/Polygon client and add your API key to `.env` — the rest of the app is unchanged.

## Configure tracked stocks
Edit the `TICKERS` dict in `app/universe.py`.
