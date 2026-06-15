# CPR Trader

A Delta Exchange India dashboard for intraday crypto traders. Shows real-time prices, session gainers/losers (from 5:30 AM IST), a CPR calculator, pre-trade checklist, and trade journal.

## Run & Operate

- `pnpm --filter @workspace/cpr-trader run dev` — run the frontend (Vite, uses PORT env)
- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080, not required for frontend)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React + Vite (no backend required — calls Delta Exchange API directly)
- API: Express 5 (api-server, not used by CPR Trader frontend)
- Build: Vite

## Where things live

- `artifacts/cpr-trader/src/pages/Dashboard.tsx` — main dashboard with gainers/losers
- `artifacts/cpr-trader/src/utils/market.ts` — Delta Exchange API helpers + Session% fix
- `artifacts/cpr-trader/src/pages/CPRCalc.tsx` — CPR calculator + AI analysis
- `artifacts/cpr-trader/src/pages/Checklist.tsx` — pre-trade checklist
- `artifacts/cpr-trader/src/pages/Journal.tsx` — trade journal (localStorage)

## Architecture decisions

- **Session% fix**: `t.open` from the Delta tickers API is a 24h *rolling* open (price 24h ago). For Session% from 5:30 AM IST, we fetch the daily OHLCV candle (`resolution=1d`) whose `open` is the price at midnight UTC = 5:30 AM IST exactly. Baselines are cached in localStorage per day to avoid re-fetching.
- **Efficiency**: Rather than fetching candles for all ~150 symbols, we take the top 30 + bottom 30 by rough `t.open` sort, fetch their daily candles (40 deduped, 10 at a time), then re-rank to get accurate top/bottom 10.
- **No backend**: The entire app runs client-side against the public Delta Exchange India API. No auth, no DB needed.
- **Journal persistence**: Trade journal stored in localStorage (`cpr_trades_v2`).

## Product

- Live price cards for BTC, ETH, SOL, XAU
- Top 10 Gainers / Top 10 Losers since 5:30 AM IST (accurate via daily candle open)
- CPR Calculator (Pivot, TC, BC, R1, R2, S1, S2, PDH, PDL) with bias detection
- AI Trade Analysis (calls Anthropic API — requires user's own API key in the browser)
- Pre-trade Checklist (6-point, score-gated)
- Trade Journal with P&L and R:R tracking

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Delta Exchange India API is public and CORS-enabled. No API key needed for read operations.
- The daily OHLCV candle endpoint: `GET /v2/history/candles?resolution=1d&symbol={symbol}&start={midnightUTC}&end={now}`. The `open` field = price at midnight UTC = 5:30 AM IST.
- Baselines reset daily (localStorage key includes today's IST date).
- AI analysis in CPR Calc and Checklist calls Anthropic API directly from the browser — will fail without a valid API key set in browser (CORS may also block it; ideally route through a proxy).

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
