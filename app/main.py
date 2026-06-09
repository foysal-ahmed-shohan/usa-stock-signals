"""FastAPI app: JSON API + server-rendered dashboard."""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from starlette.concurrency import run_in_threadpool
from starlette.requests import Request

from .market import get_market, get_stock

BASE = Path(__file__).resolve().parent.parent
templates = Jinja2Templates(directory=str(BASE / "templates"))

app = FastAPI(title="USA Stock Signals", version="1.0.0")
app.mount("/static", StaticFiles(directory=str(BASE / "static")), name="static")


@app.get("/healthz")
async def healthz():
    return {"ok": True}


@app.get("/api/stocks")
async def api_stocks():
    data = await run_in_threadpool(get_market)
    return JSONResponse(data)


@app.get("/api/report")
async def api_report():
    data = await run_in_threadpool(get_market)
    return JSONResponse({"summary": data.get("summary", {}), "asOf": data.get("asOf")})


@app.get("/api/stocks/{symbol}")
async def api_stock(symbol: str):
    stock = await run_in_threadpool(get_stock, symbol)
    if not stock:
        raise HTTPException(status_code=404, detail=f"{symbol} not tracked")
    return JSONResponse(stock)


@app.get("/")
async def index(request: Request):
    return templates.TemplateResponse("index.html", {"request": request})
