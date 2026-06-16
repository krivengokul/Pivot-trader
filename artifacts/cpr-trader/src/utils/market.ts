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

/** Fetch all perpetual futures tickers from Delta */
export async function fetchAllTickers(): Promise<Ticker[]> {
  const res = await fetch(`${DELTA_BASE}/tickers?contract_types=perpetual_futures`);
  const data = await res.json();
  return (data.result || []) as Ticker[];
}

/**
 * Fetch the session open price (5:30 AM IST = midnight UTC) for a symbol.
 * Uses the 1h candle starting at midnight UTC — this candle is already
 * completed by 1 AM UTC (6:30 AM IST) and reliably returns the exact
 * 5:30 AM IST open price. Falls back to 5m candle if 1h returns nothing.
 */
export async function fetchDailyOpen(symbol: string): Promise<number | null> {
  try {
    const start = getTodayUTCMidnightSeconds();
    const end = start + 3600; // just the first hour window
    const res = await fetch(
      `${DELTA_BASE}/history/candles?resolution=1h&symbol=${symbol}&start=${start}&end=${end}`
    );
    const data = await res.json();
    const candles = data.result || [];
    if (candles.length > 0) {
      // API returns candles sorted descending (newest first); find the one at session start
      const sessionCandle = candles.find((c: Record<string,unknown>) => Number(c.time) === start) || candles[candles.length - 1];
      const open = parseFloat(String(sessionCandle.open ?? sessionCandle[1] ?? '0'));
      if (open > 0) return open;
    }
    // Fallback: try 5m candle right at session start
    const res2 = await fetch(
      `${DELTA_BASE}/history/candles?resolution=5m&symbol=${symbol}&start=${start}&end=${start + 300}`
    );
    const data2 = await res2.json();
    const candles2 = data2.result || [];
    if (candles2.length > 0) {
      const sessionCandle2 = candles2.find((c: Record<string,unknown>) => Number(c.time) === start) || candles2[candles2.length - 1];
      const open2 = parseFloat(String(sessionCandle2.open ?? sessionCandle2[1] ?? '0'));
      if (open2 > 0) return open2;
    }
    return null;
  } catch {
    return null;
  }
}

const BASELINE_KEY = 'cpr_baseline_v4'; // v4: fixed resolution string (1h), corrected candle selection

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
 * Get the accurate Session% for symbols using daily candle opens.
 * 
 * THE FIX: t.open from Delta's tickers API is a 24h rolling open (the price
 * 24 hours ago from now). For Session% from 5:30 AM IST (= midnight UTC), we
 * need the daily candle open — which is the price at exactly midnight UTC.
 *
 * Strategy:
 * 1. Sort all tickers by rough % using t.open as a proxy
 * 2. Take top 30 / bottom 30 candidates (wider net to ensure correct top 10)
 * 3. Fetch daily candle opens for those ~60 symbols (deduped)
 * 4. Cache in localStorage (resets daily)
 * 5. Re-sort with accurate session% and return top 10 / bottom 10
 */
export async function computeSessionPercentages(tickers: Ticker[], forceRefresh = false): Promise<{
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
  if (baseline.date !== todayKey || forceRefresh) baseline = { date: todayKey, data: {} };

  // Filter valid perp symbols
  const perps = tickers.filter(t => {
    const price = parseFloat(t.mark_price || t.close || '0');
    return price > 0 && t.symbol && !t.symbol.includes('C-') && !t.symbol.includes('P-');
  });

  // Rough sort using t.open (24h rolling) to find candidates
  const roughSorted = perps.map(t => {
    const price = parseFloat(t.mark_price || t.close || '0');
    const apiOpen = parseFloat(t.open || '0');
    const roughPct = apiOpen > 0 ? (price - apiOpen) / apiOpen * 100 : 0;
    return { t, price, roughPct };
  });
  roughSorted.sort((a, b) => b.roughPct - a.roughPct);

  // Take top 30 and bottom 30 as candidates (wider net for accurate ranking)
  const candidateUp = roughSorted.slice(0, 30);
  const candidateDown = roughSorted.slice(-30);
  const candidates = new Map<string, { t: Ticker; price: number }>();
  for (const c of [...candidateUp, ...candidateDown]) {
    if (!candidates.has(c.t.symbol)) candidates.set(c.t.symbol, { t: c.t, price: c.price });
  }

  // Fetch daily candle opens for candidates not yet in baseline
  const symbolsToFetch = [...candidates.keys()].filter(sym => !baseline.data[sym]);

  if (symbolsToFetch.length > 0) {
    // Batch fetch with concurrency limit of 10
    const BATCH = 10;
    for (let i = 0; i < symbolsToFetch.length; i += BATCH) {
      const batch = symbolsToFetch.slice(i, i + BATCH);
      const results = await Promise.all(batch.map(sym => fetchDailyOpen(sym)));
      batch.forEach((sym, idx) => {
        const open = results[idx];
        if (open !== null) {
          baseline.data[sym] = open;
        } else {
          // Fallback to t.open if candle fetch fails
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

  // Compute accurate session% for candidates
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
