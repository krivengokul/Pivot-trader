import { useState, useEffect, useCallback, useRef } from 'react';
import { fetchAllTickers, computeSessionPercentages, formatPrice, TickerResult, Ticker } from '../utils/market';

// Watched pair config — match by symbol prefix so we handle BTCUSDT, BTCUSD, etc.
const WATCHED_BASES = ['BTC', 'ETH', 'SOL', 'XAUT'];
const WATCHED_DISPLAY: Record<string, string> = {
  BTC: 'BTC/USDT',
  ETH: 'ETH/USDT',
  SOL: 'SOL/USDT',
  XAUT: 'XAU/USDT',
};

interface WatchedPair {
  base: string;
  symbol: string;
  price: number;
  pct: number;
}

export default function Dashboard() {
  const [watched, setWatched] = useState<WatchedPair[]>(
    WATCHED_BASES.map(base => ({ base, symbol: base, price: 0, pct: 0 }))
  );
  const [gainers, setGainers] = useState<TickerResult[]>([]);
  const [losers, setLosers] = useState<TickerResult[]>([]);
  const [sessionLabel, setSessionLabel] = useState('Loading…');
  const [lastUpdate, setLastUpdate] = useState('Connecting…');
  const [loading, setLoading] = useState(true);
  const [tip, setTip] = useState('');
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchMarket = useCallback(async (forceRefresh = false) => {
    try {
      const tickers = await fetchAllTickers();

      // Find best matching ticker for each watched base (handles BTCUSDT, BTCUSD, etc.)
      const watchedData: WatchedPair[] = WATCHED_BASES.map(base => {
        // Prefer USDT-quoted, then USD-quoted, then any
        const candidates = tickers.filter((x: Ticker) =>
          x.symbol.startsWith(base) &&
          !x.symbol.includes('C-') && !x.symbol.includes('P-')
        );
        const t = candidates.find((x: Ticker) => x.symbol === base + 'USDT') ||
                  candidates.find((x: Ticker) => x.symbol === base + 'USD') ||
                  candidates[0];
        if (!t) return { base, symbol: base, price: 0, pct: 0 };
        const price = parseFloat(t.mark_price || t.close || '0');
        const open = parseFloat(t.open || '0');
        const pct = open > 0 ? (price - open) / open * 100 : 0;
        return { base, symbol: t.symbol, price, pct };
      });
      setWatched(watchedData);

      // Compute session % using 1h candle opens from 5:30 AM IST
      const { gainers: g, losers: l, sessionLabel: sl } = await computeSessionPercentages(tickers, forceRefresh);
      setGainers(g);
      setLosers(l);
      setSessionLabel(sl);

      if (g.length > 0) {
        setTip(
          `📈 <strong>${g[0].symbol}</strong> leads gains at <strong>+${g[0].pct.toFixed(2)}%</strong> since 5:30 AM IST. ` +
          `📉 <strong>${l[0]?.symbol}</strong> is the biggest loser at <strong>${l[0]?.pct.toFixed(2)}%</strong>. ` +
          `Use the CPR Calc tab to set your levels before trading any mover.`
        );
      }

      setLastUpdate('Updated ' + new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      setLoading(false);
    } catch {
      setLastUpdate('API error — retrying');
    }
  }, []);

  useEffect(() => {
    fetchMarket();
    timerRef.current = setInterval(fetchMarket, 30000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [fetchMarket]);

  function tvLink(sym: string) {
    const tvSym = sym.endsWith('USDT') ? sym : sym.replace(/USD$/, 'USDT');
    return `https://in.tradingview.com/chart/N1W2F3QW/?symbol=BINANCE%3A${tvSym}`;
  }

  function displaySymbol(sym: string) {
    const tvSym = sym.endsWith('USDT') ? sym : sym.replace(/USD$/, 'USDT');
    const base = tvSym.replace('USDT', '');
    return <>{base}<span style={{ color: 'var(--text3)' }}>/USDT</span></>;
  }

  return (
    <>
      {/* Last update badge */}
      <div style={{ position: 'fixed', top: 14, right: 24, zIndex: 101 }}>
        <div className="live-badge">
          <div className="dot" />
          <span>{lastUpdate}</span>
        </div>
      </div>

      {/* Watched Pairs */}
      <div className="price-grid">
        {watched.map(d => (
          <div className="price-card" key={d.base}>
            <div className="pc-symbol">{WATCHED_DISPLAY[d.base]}</div>
            <div className="pc-price">{d.price ? formatPrice(d.price) : '—'}</div>
            <div className={`pc-change ${d.pct >= 0 ? 'up' : 'dn'}`}>
              {d.price ? `${d.pct >= 0 ? '▲ +' : '▼ '}${d.pct.toFixed(2)}%` : '—'}
            </div>
          </div>
        ))}
      </div>

      {/* Gainers / Losers */}
      <div className="gl-grid">
        {([
          { label: '🟢 Top 10 Gainers', data: gainers, isGainer: true },
          { label: '🔴 Top 10 Losers', data: losers, isGainer: false },
        ] as const).map(({ label, data, isGainer }) => (
          <div className="card" key={label}>
            <div className="card-title">
              <span>
                {label}
                <span className="session-label">{sessionLabel}</span>
              </span>
              <button className="refresh-btn" onClick={() => fetchMarket(true)}>↻</button>
            </div>
            <table className="gl-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Symbol</th>
                  <th>Price</th>
                  <th>{isGainer ? 'Gain %' : 'Loss %'}</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={4} className="loading-cell">Loading market data…</td></tr>
                ) : data.length === 0 ? (
                  <tr><td colSpan={4} className="loading-cell">No data</td></tr>
                ) : data.map((item, i) => (
                  <tr key={item.symbol}>
                    <td className="rank">{i + 1}</td>
                    <td>
                      <a
                        href={tvLink(item.symbol)}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: 'var(--text)', textDecoration: 'none', fontWeight: 600, borderBottom: '1px dashed var(--text3)' }}
                      >
                        {displaySymbol(item.symbol)}
                      </a>
                    </td>
                    <td>{formatPrice(item.price)}</td>
                    <td
                      className={isGainer ? 'change-up' : 'change-dn'}
                      title={`5:30 AM baseline: ${formatPrice(item.sessionOpen)}`}
                    >
                      {isGainer ? '+' : ''}{item.pct.toFixed(2)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>

      {/* Quick Tip */}
      <div className="card">
        <div className="card-title">⚡ Quick Market Insight</div>
        <div className={`ai-box ${!tip ? 'loading' : ''}`}>
          {tip
            ? <span dangerouslySetInnerHTML={{ __html: tip }} />
            : 'Loading market data…'}
        </div>
      </div>
    </>
  );
}
