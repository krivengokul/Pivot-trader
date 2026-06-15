export function formatPrice(p: number): string {
  if (p >= 10000) return p.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  if (p >= 100) return p.toFixed(2);
  if (p >= 1) return p.toFixed(4);
  return p.toFixed(6);
}

export interface Ticker {
  symbol: string;
  mark_price: string;
  close: string;
  open: string;
}

export interface TickerResult {
  symbol: string;
  price: number;
  pct: number;
  sessionOpen: number;
}

const DELTA_BASE = 'https://api.india.delta.exchange/v2';

/** Get today's UTC midnight timestamp in seconds (= 5:30 AM IST) */
export function getTodayUTCMidnightSeconds(): number {
  const now = new Date();
  const midnight = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0));
  return Math.floor(midnight.getTime() / 1000);
}

/** Get today's date string in IST (UTC+5:30) for localStorage keying */
export function getTodayISTKey(): string {
  const nowIST = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  return nowIST.toISOString().slice(0, 10);
}

/** Check if current time is past 5:30 AM IST (= midnight UTC) */
export function isPastSessionStart(): boolean {
  const nowIST = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  const h = nowIST.getUTCHours();
  const m = nowIST.getUTCMinutes();
  return h > 5 || (h === 5 && m >= 30);
}

/**
 * Fetch all perpetual futures tickers from Delta Exchange India.
 *
 * FIX: The correct param name is `contract_type` (singular), not `contract_types`.
 * Using the wrong name silently returns ALL product types (or an empty result),
 * causing the perps array to be empty and Gainers/Losers to show "No data".
 */
export async function fetchAllTickers(): Promise<Ticker[]> {
  const res = await fetch(`${DELTA_BASE}/tickers?contract_type=perpetual_futures`);
  if (!res.ok) throw new Error(`Tickers fetch failed: ${res.status}`);
  const data = await res.json();
  const result = (data.result || []) as Ticker[];

  // Safety: if API returned 0 items with the typed param, fall back to unfiltered
  // and filter client-side by symbol pattern (XXXUSD / XXXUSDT, no options C-/P-)
  if (result.length === 0) {
    const fallback = await fetch(`${DELTA_BASE}/tickers`);
    if (!fallback.ok) throw new Error(`Tickers fallback failed: ${fallback.status}`);
    const fb = await fallback.json();
    return ((fb.result || []) as Ticker[]).filter(
      t => !t.symbol.includes('C-') && !t.symbol.includes('P-') &&
           (t.symbol.endsWith('USD') || t.symbol.endsWith('USDT'))
    );
  }

  return result;
}

/**
 * Fetch the daily candle open price for a symbol.
 * The daily candle starts at midnight UTC = 5:30 AM IST.
 *
 * FIX: Delta Exchange India /v2/history/candles uses `start_time` and `end_time`
 * as query params — NOT `start` and `end`. Using wrong param names causes the API
 * to return 0 candles, so open is never fetched and pct collapses to 0 for all symbols.
 */
export async function fetchDailyOpen(symbol: string): Promise<number | null> {
  try {
    const start = getTodayUTCMidnightSeconds();
    const end = Math.floor(Date.now() / 1000);

    const res = await fetch(
      // ✅ Correct param names: start_time / end_time
      `${DELTA_BASE}/history/candles?resolution=1d&symbol=${symbol}&start_time=${start}&end_time=${end}`
    );
    if (!res.ok) return null;

    const data = await res.json();
    const candles = data.result || [];

    if (candles.length > 0) {
      // Candles can come back as objects { open, high, low, close, volume, time }
      // OR as arrays [time, open, high, low, close, volume] depending on version
      const c = candles[0];
      const open = typeof c === 'object' && !Array.isArray(c)
        ? parseFloat(c.open || '0')
        : parseFloat(c[1] || '0'); // index 1 = open in OHLCV array
      if (open > 0) return open;
    }
    return null;
  } catch {
    return null;
  }
}

const BASELINE_KEY = 'cpr_baseline_v2';

interface BaselineStore {
  date: string;
  data: Record<string, number>;
}

export function loadBaseline(): BaselineStore {
  try {
    const raw = localStorage.getItem(BASELINE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as BaselineStore;
      const today = getTodayISTKey();
      if (parsed.date === today) return parsed;
    }
  } catch { /* ignore */ }
  return { date: getTodayISTKey(), data: {} };
}

export function saveBaseline(store: BaselineStore): void {
  try {
    localStorage.setItem(BASELINE_KEY, JSON.stringify(store));
  } catch { /* ignore */ }
}

/**
 * Compute session % for all tickers since 5:30 AM IST (midnight UTC).
 *
 * Strategy:
 * 1. Use `t.open` from the tickers API as a rough proxy to rank top/bottom 30
 * 2. Fetch accurate daily candle open for those ~60 candidates
 * 3. Cache in localStorage, reset daily
 * 4. Re-sort and return top 10 gainers / top 10 losers
 */
export async function computeSessionPercentages(tickers: Ticker[]): Promise<{
  gainers: TickerResult[];
  losers: TickerResult[];
  sessionLabel: string;
}> {
  const pastStart = isPastSessionStart();

  if (!pastStart) {
    return {
      gainers: [],
      losers: [],
      sessionLabel: '⏳ Session starts at 5:30 AM IST',
    };
  }

  const todayKey = getTodayISTKey();
  let baseline = loadBaseline();
  if (baseline.date !== todayKey) baseline = { date: todayKey, data: {} };

  // Filter: valid perpetuals with a real price
  const perps = tickers.filter(t => {
    const price = parseFloat(t.mark_price || t.close || '0');
    return price > 0 && t.symbol &&
      !t.symbol.includes('C-') && !t.symbol.includes('P-');
  });

  if (perps.length === 0) {
    return { gainers: [], losers: [], sessionLabel: 'Since 5:30 AM IST' };
  }

  // Rough sort using t.open (24h rolling) to pick candidate pool
  const roughSorted = perps.map(t => {
    const price = parseFloat(t.mark_price || t.close || '0');
    const apiOpen = parseFloat(t.open || '0');
    const roughPct = apiOpen > 0 ? (price - apiOpen) / apiOpen * 100 : 0;
    return { t, price, roughPct };
  });
  roughSorted.sort((a, b) => b.roughPct - a.roughPct);

  // Wider net: top 30 + bottom 30
  const candidateUp = roughSorted.slice(0, 30);
  const candidateDown = roughSorted.slice(-30);
  const candidates = new Map<string, { t: Ticker; price: number }>();
  for (const c of [...candidateUp, ...candidateDown]) {
    if (!candidates.has(c.t.symbol)) candidates.set(c.t.symbol, { t: c.t, price: c.price });
  }

  // Fetch candle opens only for symbols not yet cached today
  const symbolsToFetch = [...candidates.keys()].filter(sym => !baseline.data[sym]);

  if (symbolsToFetch.length > 0) {
    const BATCH = 10;
    for (let i = 0; i < symbolsToFetch.length; i += BATCH) {
      const batch = symbolsToFetch.slice(i, i + BATCH);
      const results = await Promise.all(batch.map(sym => fetchDailyOpen(sym)));
      batch.forEach((sym, idx) => {
        const open = results[idx];
        if (open !== null && open > 0) {
          baseline.data[sym] = open;
        } else {
          // Fallback: use t.open from ticker (24h rolling — less accurate but beats nothing)
          const c = candidates.get(sym);
          if (c) {
            const apiOpen = parseFloat(c.t.open || '0');
            baseline.data[sym] = apiOpen > 0 ? apiOpen : c.price;
          }
        }
      });
    }
    saveBaseline(baseline);
  }

  // Final accurate sort
  const results: TickerResult[] = [];
  for (const [sym, { price }] of candidates) {
    const sessionOpen = baseline.data[sym] || price;
    const pct = sessionOpen > 0 ? (price - sessionOpen) / sessionOpen * 100 : 0;
    results.push({ symbol: sym, price, pct, sessionOpen });
  }

  results.sort((a, b) => b.pct - a.pct);
  const gainers = results.slice(0, 10);
  const losers = [...results].sort((a, b) => a.pct - b.pct).slice(0, 10);

  return {
    gainers,
    losers,
    sessionLabel: 'Since 5:30 AM IST',
  };
}
