import { useState } from 'react';
import { formatPrice } from '../utils/market';

interface CPRLevels {
  pivot: number;
  bc: number;
  tc: number;
  r1: number;
  r2: number;
  s1: number;
  s2: number;
  PDH: number | null;
  PDL: number | null;
  H: number;
  L: number;
  C: number;
  widthPct: number;
  isNarrow: boolean;
}

export default function CPRCalc() {
  const [form, setForm] = useState({ high: '', low: '', close: '', pdh: '', pdl: '', pair: 'BTCUSDT' });
  const [aiForm, setAiForm] = useState({ cmp: '', obs: '' });
  const [levels, setLevels] = useState<CPRLevels | null>(null);
  const [bias, setBias] = useState<{ type: string; icon: string; title: string; desc: string } | null>(null);
  const [aiResult, setAiResult] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  function f(v: string): number { return parseFloat(v) || 0; }

  function calcCPR() {
    const H = f(form.high), L = f(form.low), C = f(form.close);
    const PDH = f(form.pdh) || null, PDL = f(form.pdl) || null;
    if (!H || !L || !C || H <= L) { alert('Please enter valid High, Low, Close values.'); return; }

    const pivot = (H + L + C) / 3;
    const bc = (H + L) / 2;
    const tc = (pivot - bc) + pivot;
    const r1 = 2 * pivot - L;
    const r2 = pivot + (H - L);
    const s1 = 2 * pivot - H;
    const s2 = pivot - (H - L);
    const width = Math.abs(tc - bc);
    const widthPct = (width / pivot * 100);
    const isNarrow = widthPct < 0.5;

    setLevels({ pivot, bc, tc, r1, r2, s1, s2, PDH, PDL, H, L, C, widthPct, isNarrow });

    if (C > pivot && C > bc) {
      setBias({ type: 'bullish', icon: '🟢', title: 'Bullish Bias', desc: 'Close above Pivot & BC — look for LONG setups near TC or on pullback to BC' });
    } else if (C < pivot && C < bc) {
      setBias({ type: 'bearish', icon: '🔴', title: 'Bearish Bias', desc: 'Close below Pivot & BC — look for SHORT setups. Wait for body close below BC for confirmation' });
    } else {
      setBias({ type: 'neutral', icon: '⚖️', title: 'Neutral / Wait', desc: 'Price inside CPR range — avoid fighting the range. Wait for a decisive breakout' });
    }
  }

  function dp(H: number) { return H > 10000 ? 0 : H > 100 ? 2 : 4; }
  function fmt(v: number | null, decimals: number) { return v !== null ? v.toFixed(decimals) : '—'; }

  async function getAI() {
    if (!aiForm.obs.trim()) { alert('Describe your observation first.'); return; }
    setAiLoading(true);
    setAiResult('Analysing…');

    const ctx = levels
      ? `CPR Levels: TC=${levels.tc.toFixed(2)}, Pivot=${levels.pivot.toFixed(2)}, BC=${levels.bc.toFixed(2)}, R1=${levels.r1.toFixed(2)}, R2=${levels.r2.toFixed(2)}, S1=${levels.s1.toFixed(2)}, S2=${levels.s2.toFixed(2)}, PDH=${levels.PDH || 'not set'}, PDL=${levels.PDL || 'not set'}, CPR Width=${levels.widthPct.toFixed(3)}% (${levels.isNarrow ? 'Narrow' : 'Wide'}). CMP=${aiForm.cmp || 'not provided'}.`
      : `CMP=${aiForm.cmp || 'not provided'}. No CPR levels calculated yet.`;

    const prompt = `You are a professional intraday crypto trader using CPR (Central Pivot Range), S/R levels, and PDH/PDL on 5m and 15m timeframes. Trading on Delta Exchange India.\n\n${ctx}\n\nTrader's observation: "${aiForm.obs}"\n\nGive a concise trade analysis (5-8 lines max):\n1. Is this a valid setup based on CPR methodology?\n2. Key confirmation needed before entry (focus on 5m body close beyond BC/TC)\n3. Ideal entry, SL, and target zones based on the levels\n4. Risk warning if setup has weaknesses\n\nBe direct. Use technical language. No fluff.`;

    try {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'claude-sonnet-4-20250514', max_tokens: 1000, messages: [{ role: 'user', content: prompt }] })
      });
      const data = await res.json();
      const text = data.content?.find((c: { type: string; text: string }) => c.type === 'text')?.text || 'No response';
      setAiResult(text);
    } catch {
      setAiResult('AI unavailable. Check your internet connection.');
    }
    setAiLoading(false);
  }

  const decPlaces = levels ? dp(levels.H) : 2;

  return (
    <div className="grid2">
      <div className="card">
        <div className="card-title">CPR Calculator</div>
        <div className="form-row">
          <div className="form-group">
            <label>Pair</label>
            <select value={form.pair} onChange={e => setForm(p => ({ ...p, pair: e.target.value }))}>
              <option value="BTCUSDT">BTC/USDT</option>
              <option value="ETHUSDT">ETH/USDT</option>
              <option value="XAUTUSDT">XAU/USDT</option>
              <option value="SOLUSDT">SOL/USDT</option>
              <option value="BNBUSDT">BNB/USDT</option>
            </select>
          </div>
          <div className="form-group">
            <label>Yesterday High</label>
            <input type="number" placeholder="0.00" step="0.01" value={form.high} onChange={e => setForm(p => ({ ...p, high: e.target.value }))} />
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>Yesterday Low</label>
            <input type="number" placeholder="0.00" step="0.01" value={form.low} onChange={e => setForm(p => ({ ...p, low: e.target.value }))} />
          </div>
          <div className="form-group">
            <label>Yesterday Close</label>
            <input type="number" placeholder="0.00" step="0.01" value={form.close} onChange={e => setForm(p => ({ ...p, close: e.target.value }))} />
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>Prev-Prev High (for PDH)</label>
            <input type="number" placeholder="0.00" step="0.01" value={form.pdh} onChange={e => setForm(p => ({ ...p, pdh: e.target.value }))} />
          </div>
          <div className="form-group">
            <label>Prev-Prev Low (for PDL)</label>
            <input type="number" placeholder="0.00" step="0.01" value={form.pdl} onChange={e => setForm(p => ({ ...p, pdl: e.target.value }))} />
          </div>
        </div>
        <button className="btn btn-primary" style={{ width: '100%', marginTop: 4 }} onClick={calcCPR}>
          Calculate Levels
        </button>

        {levels && (
          <>
            <div className="cpr-result">
              <div className="level-box tc"><div className="level-label">TC (Top)</div><div className="level-value">{fmt(levels.tc, decPlaces)}</div></div>
              <div className="level-box pivot"><div className="level-label">Pivot</div><div className="level-value">{fmt(levels.pivot, decPlaces)}</div></div>
              <div className="level-box bc"><div className="level-label">BC (Bottom)</div><div className="level-value">{fmt(levels.bc, decPlaces)}</div></div>
            </div>
            <div className="sr-grid">
              <div className="sr-box r"><div className="level-label">R2</div><div className="level-value">{fmt(levels.r2, decPlaces)}</div></div>
              <div className="sr-box r"><div className="level-label">R1</div><div className="level-value">{fmt(levels.r1, decPlaces)}</div></div>
              <div className="sr-box s"><div className="level-label">S1</div><div className="level-value">{fmt(levels.s1, decPlaces)}</div></div>
              <div className="sr-box s"><div className="level-label">S2</div><div className="level-value">{fmt(levels.s2, decPlaces)}</div></div>
            </div>
            <div className="sr-grid" style={{ marginTop: 10, gridTemplateColumns: '1fr 1fr' }}>
              <div className="sr-box r"><div className="level-label">PDH</div><div className="level-value">{levels.PDH ? fmt(levels.PDH, decPlaces) : '—'}</div></div>
              <div className="sr-box s"><div className="level-label">PDL</div><div className="level-value">{levels.PDL ? fmt(levels.PDL, decPlaces) : '—'}</div></div>
            </div>
            {bias && (
              <div className={`bias-box ${bias.type}`}>
                <div className="bias-icon">{bias.icon}</div>
                <div className="bias-text">
                  <strong>{bias.title}</strong>
                  <span>{bias.desc}</span>
                </div>
              </div>
            )}
            <div style={{ marginTop: 12 }}>
              {levels.isNarrow
                ? <span className="tag-narrow">🎯 Narrow CPR ({levels.widthPct.toFixed(3)}%) — Trending day likely. Trade the breakout direction.</span>
                : <span className="tag-wide">↔️ Wide CPR ({levels.widthPct.toFixed(2)}%) — Choppy/Reversal day. Be selective, fade extremes.</span>
              }
            </div>
          </>
        )}
      </div>

      <div className="card">
        <div className="card-title">AI Trade Analysis</div>
        <div className="form-group mb-16">
          <label>Current Market Price</label>
          <input type="number" placeholder="Enter current price" step="0.01" value={aiForm.cmp} onChange={e => setAiForm(p => ({ ...p, cmp: e.target.value }))} />
        </div>
        <div className="form-group mb-16">
          <label>Your Observation</label>
          <textarea rows={4} placeholder="e.g. Price rejected BC twice on 5m, narrow CPR, above yesterday's close, looking for long above TC..." value={aiForm.obs} onChange={e => setAiForm(p => ({ ...p, obs: e.target.value }))} />
        </div>
        <button className="btn btn-primary" style={{ width: '100%' }} onClick={getAI} disabled={aiLoading}>
          {aiLoading ? 'Analysing…' : 'Get AI Analysis ↗'}
        </button>
        {aiResult && (
          <div className="ai-box" style={{ marginTop: 16 }}>
            {aiResult.split('\n').map((line, i) => <span key={i}>{line}<br /></span>)}
          </div>
        )}
      </div>
    </div>
  );
}
