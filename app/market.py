"""Market data layer.

Fetches recent daily price history for the whole watchlist in one batched
yfinance call, runs the signal engine over each ticker, and caches the result
in memory with a short TTL. Swapping this module for a real-time provider
(Finnhub / Polygon) is all that's needed to upgrade from delayed to live data.
"""

from __future__ import annotations

import time
import threading
import warnings

import pandas as pd
import yfinance as yf

# yfinance triggers internal pandas chained-assignment FutureWarnings; keep logs clean.
warnings.filterwarnings("ignore", category=FutureWarning)

from .signals import analyze
from .universe import SYMBOLS, TICKERS

_CACHE_TTL = 60  # seconds
_cache: dict = {"ts": 0.0, "data": None}
_lock = threading.Lock()


def _fetch_history() -> pd.DataFrame:
    """Batched 6-month daily history for every symbol."""
    return yf.download(
        tickers=SYMBOLS,
        period="6mo",
        interval="1d",
        group_by="ticker",
        auto_adjust=True,
        threads=True,
        progress=False,
    )


def _build() -> dict:
    raw = _fetch_history()
    stocks: list[dict] = []

    for sym in SYMBOLS:
        try:
            if isinstance(raw.columns, pd.MultiIndex):
                if sym not in raw.columns.get_level_values(0):
                    continue
                df = raw[sym]
            else:
                df = raw  # single-ticker fallback
            result = analyze(sym, TICKERS.get(sym, sym), df)
            if result:
                stocks.append(result)
        except Exception:
            # one bad ticker should never break the whole board
            continue

    stocks.sort(key=lambda s: s["score"], reverse=True)
    return {
        "stocks": stocks,
        "summary": _summarize(stocks),
        "count": len(stocks),
    }


def _summarize(stocks: list[dict]) -> dict:
    if not stocks:
        return {}
    by_change = sorted(stocks, key=lambda s: s["changePct"], reverse=True)
    by_score = sorted(stocks, key=lambda s: s["score"], reverse=True)
    gainers = [s for s in stocks if s["changePct"] > 0]
    losers = [s for s in stocks if s["changePct"] < 0]
    return {
        "topGainers": by_change[:5],
        "topLosers": by_change[-5:][::-1],
        "mostBullish": by_score[:5],
        "mostBearish": by_score[-5:][::-1],
        "gainersCount": len(gainers),
        "losersCount": len(losers),
        "bullishCount": len([s for s in stocks if s["action"] == "up"]),
        "bearishCount": len([s for s in stocks if s["action"] == "down"]),
        "trendingCount": len([s for s in stocks if s["trending"]]),
    }


def get_market(force: bool = False) -> dict:
    """Return cached market data, refreshing if the TTL has expired."""
    now = time.time()
    with _lock:
        fresh = _cache["data"] is not None and (now - _cache["ts"]) < _CACHE_TTL
        if fresh and not force:
            payload = _cache["data"]
        else:
            payload = _build()
            _cache["data"] = payload
            _cache["ts"] = now
            now = _cache["ts"]
    return {**payload, "asOf": int(now)}


def get_stock(symbol: str) -> dict | None:
    symbol = symbol.upper()
    market = get_market()
    for s in market["stocks"]:
        if s["symbol"] == symbol:
            return s
    return None
