"""Transparent technical-analysis signal engine.

Given a price history (daily closes + volume) it computes well-known indicators
and combines them into a single directional score in [-100, +100]:

    >= +40  Strong Buy        (strong bullish, likely up)
    +15..40 Buy               (bullish bias)
    -15..15 Neutral           (no clear edge)
    -40..-15 Sell / Short     (bearish bias, shortable)
    <= -40  Strong Sell/Short (strong bearish, likely down)

Every score ships with the human-readable reasons that produced it. This is a
deterministic, explainable model — NOT a guaranteed predictor of the future.
"""

from __future__ import annotations

import numpy as np
import pandas as pd


def rsi(close: pd.Series, period: int = 14) -> float:
    """Classic Wilder-style RSI. Returns the most recent value (0-100)."""
    delta = close.diff()
    gain = delta.clip(lower=0).rolling(period).mean()
    loss = (-delta.clip(upper=0)).rolling(period).mean()
    rs = gain / loss.replace(0, np.nan)
    out = 100 - (100 / (1 + rs))
    val = out.iloc[-1]
    return float(val) if pd.notna(val) else 50.0


def _safe(series: pd.Series, idx: int = -1):
    try:
        v = series.iloc[idx]
        return float(v) if pd.notna(v) else None
    except (IndexError, ValueError):
        return None


def analyze(symbol: str, name: str, df: pd.DataFrame) -> dict | None:
    """Compute price snapshot + indicators + signal for one ticker.

    `df` must have columns Close and Volume indexed by date (ascending).
    Returns None if there isn't enough clean data.
    """
    df = df.dropna(subset=["Close"])
    if len(df) < 30:
        return None

    close = df["Close"].astype(float)
    volume = df["Volume"].astype(float) if "Volume" in df else pd.Series(dtype=float)

    price = _safe(close, -1)
    prev = _safe(close, -2)
    if price is None or prev is None or prev == 0:
        return None

    change = price - prev
    change_pct = change / prev * 100

    sma20 = _safe(close.rolling(20).mean())
    sma50 = _safe(close.rolling(50).mean()) if len(close) >= 50 else None
    rsi_val = rsi(close)

    # 10-day momentum (% change)
    momentum = None
    if len(close) >= 11:
        base = close.iloc[-11]
        if base:
            momentum = float((price / base - 1) * 100)

    last_vol = _safe(volume) if not volume.empty else None
    avg_vol = _safe(volume.rolling(20).mean()) if not volume.empty else None
    vol_ratio = (last_vol / avg_vol) if (last_vol and avg_vol) else None

    # ---- Scoring (transparent, additive) ----
    score = 0.0
    reasons: list[str] = []

    # Trend: price vs moving averages
    if sma20 is not None:
        if price > sma20:
            score += 15
            reasons.append(f"Price above 20-day average (${sma20:,.2f}) — short-term uptrend.")
        else:
            score -= 15
            reasons.append(f"Price below 20-day average (${sma20:,.2f}) — short-term downtrend.")
    if sma20 is not None and sma50 is not None:
        if sma20 > sma50:
            score += 15
            reasons.append("20-day average above 50-day (golden-cross bias) — bullish.")
        else:
            score -= 15
            reasons.append("20-day average below 50-day (death-cross bias) — bearish.")

    # RSI: overbought / oversold
    if rsi_val >= 70:
        score -= 15
        reasons.append(f"RSI {rsi_val:.0f} — overbought, pullback/short risk.")
    elif rsi_val <= 30:
        score += 15
        reasons.append(f"RSI {rsi_val:.0f} — oversold, potential bounce.")
    else:
        reasons.append(f"RSI {rsi_val:.0f} — neutral momentum.")

    # Momentum
    if momentum is not None:
        score += float(np.clip(momentum, -10, 10)) * 2  # -20..+20
        if momentum > 3:
            reasons.append(f"+{momentum:.1f}% over 10 days — positive momentum.")
        elif momentum < -3:
            reasons.append(f"{momentum:.1f}% over 10 days — negative momentum.")

    # Volume confirmation
    if vol_ratio and vol_ratio > 1.5:
        boost = 8 if change_pct >= 0 else -8
        score += boost
        reasons.append(f"Volume {vol_ratio:.1f}x average — strong conviction behind the move.")

    score = float(np.clip(score, -100, 100))

    if score >= 40:
        label, action = "Strong Buy", "up"
    elif score >= 15:
        label, action = "Buy", "up"
    elif score <= -40:
        label, action = "Strong Sell / Short", "down"
    elif score <= -15:
        label, action = "Sell / Short", "down"
    else:
        label, action = "Neutral", "flat"

    # Trend tag used by the UI filters
    trending = bool((momentum is not None and abs(momentum) > 5) or (vol_ratio and vol_ratio > 1.5))

    history = [round(float(x), 2) for x in close.tail(30).tolist()]

    return {
        "symbol": symbol,
        "name": name,
        "price": round(price, 2),
        "change": round(change, 2),
        "changePct": round(change_pct, 2),
        "rsi": round(rsi_val, 1),
        "sma20": round(sma20, 2) if sma20 is not None else None,
        "sma50": round(sma50, 2) if sma50 is not None else None,
        "momentum": round(momentum, 2) if momentum is not None else None,
        "volume": int(last_vol) if last_vol else None,
        "volRatio": round(vol_ratio, 2) if vol_ratio else None,
        "score": round(score),
        "signal": label,
        "action": action,            # up | down | flat
        "trending": trending,
        "reasons": reasons,
        "history": history,
    }
