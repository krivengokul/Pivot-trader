import { useState } from 'react';

const CHECKS = [
  { title: 'Price at a meaningful level', desc: 'CPR (TC/BC), PDH, PDL, or key S/R zone — not mid-air' },
  { title: '15m structure agrees with direction', desc: "Don't trade against the higher timeframe bias" },
  { title: 'CPR width assessed', desc: 'Narrow = trending day, Wide = reversal day — trade accordingly' },
  { title: 'Price TESTED level and showed rejection', desc: "Don't enter on first touch — wait for a reaction/wick" },
  { title: '5m candle BODY closed confirming move', desc: '⚠️ Wick below/above BC ≠ confirmation. Body must close beyond level' },
  { title: 'SL clearly defined beyond the level', desc: 'Know your exact exit before entry. No SL = no trade' },
];

export default function Checklist() {
  const [checked, setChecked] = useState<boolean[]>(Array(CHECKS.length).fill(false));
  const [setupForm, setSetupForm] = useState({ pair: 'BTCUSDT', dir: 'LONG', entry: '', sl: '', t1: '', t2: '', why: '' });
  const [aiResult, setAiResult] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  const score = checked.filter(Boolean).length;
  const pct = (score / CHECKS.length) * 100;
  const pass = score >= 5;

  function toggle(i: number) {
    setChecked(prev => prev.map((v, idx) => idx === i ? !v : v));
  }

  function reset() {
    setChecked(Array(CHECKS.length).fill(false));
    setAiResult('');
  }

  async function getAI() {
    setAiLoading(true);
    setAiResult('Reviewing setup…');

    const entry = parseFloat(setupForm.entry);
    const sl = parseFloat(setupForm.sl);
    const t1 = parseFloat(setupForm.t1);
    const rr = (entry && sl && t1 && !isNaN(entry) && !isNaN(sl) && !isNaN(t1))
      ? Math.abs(t1 - entry) / Math.abs(entry - sl)
      : null;

    const prompt = `You are a strict CPR-based intraday trading mentor. Review this trade setup:

Pair: ${setupForm.pair} | Direction: ${setupForm.dir}
Entry: ${setupForm.entry || 'not set'} | SL: ${setupForm.sl || 'not set'} | T1: ${setupForm.t1 || 'not set'} | T2: ${setupForm.t2 || 'not set'}
R:R ratio: ${rr ? rr.toFixed(2) + 'R' : 'not calculable'}
Checklist score: ${score}/6
Trader's reasoning: ${setupForm.why || 'not provided'}

Pre-trade checklist result: ${pass ? '✅ PASS' : `❌ FAIL — ${CHECKS.length - score} criteria missing`}

Assess in 4-5 lines:
1. Is this trade worth taking? (score + R:R + reasoning)
2. Key risk in this setup
3. One improvement or what to wait for
Be blunt. If score < 5, tell them to NOT take this trade.`;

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
      setAiResult('AI unavailable.');
    }
    setAiLoading(false);
  }

  return (
    <div className="grid2">
      <div className="card">
        <div className="card-title">Pre-Trade Checklist</div>
        <div className="checklist">
          {CHECKS.map((c, i) => (
            <div key={i} className={`check-item ${checked[i] ? 'checked' : ''}`} onClick={() => toggle(i)}>
              <div className="check-box">{checked[i] ? '✓' : ''}</div>
              <div className="check-label">
                <strong>{c.title}</strong>
                <span>{c.desc}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="score-bar" style={{ marginTop: 16 }}>
          <div className="score-display">
            <div>
              <div className={`score-num ${pass ? 'pass' : 'fail'}`}>{score} / {CHECKS.length}</div>
              <div className="score-label">{pass ? '✅ Ready to trade' : 'Need minimum 5/6 to trade'}</div>
            </div>
            <button className="btn btn-secondary" onClick={reset}>Reset</button>
          </div>
          <div className="progress-track">
            <div className={`progress-fill ${pass ? '' : 'fail'}`} style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-title">Trade Setup Notes</div>
        <div className="form-row">
          <div className="form-group">
            <label>Pair</label>
            <select value={setupForm.pair} onChange={e => setSetupForm(p => ({ ...p, pair: e.target.value }))}>
              <option>BTCUSDT</option><option>ETHUSDT</option><option>XAUTUSDT</option><option>SOLUSDT</option><option>BNBUSDT</option>
            </select>
          </div>
          <div className="form-group">
            <label>Direction</label>
            <select value={setupForm.dir} onChange={e => setSetupForm(p => ({ ...p, dir: e.target.value }))}>
              <option value="LONG">LONG</option>
              <option value="SHORT">SHORT</option>
            </select>
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>Entry Zone</label>
            <input type="number" placeholder="0.00" value={setupForm.entry} onChange={e => setSetupForm(p => ({ ...p, entry: e.target.value }))} />
          </div>
          <div className="form-group">
            <label>Stop Loss</label>
            <input type="number" placeholder="0.00" value={setupForm.sl} onChange={e => setSetupForm(p => ({ ...p, sl: e.target.value }))} />
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>Target 1</label>
            <input type="number" placeholder="0.00" value={setupForm.t1} onChange={e => setSetupForm(p => ({ ...p, t1: e.target.value }))} />
          </div>
          <div className="form-group">
            <label>Target 2</label>
            <input type="number" placeholder="0.00" value={setupForm.t2} onChange={e => setSetupForm(p => ({ ...p, t2: e.target.value }))} />
          </div>
        </div>
        <div className="form-group mb-16">
          <label>Why this trade?</label>
          <textarea rows={3} placeholder="CPR position, structure, confluence..." value={setupForm.why} onChange={e => setSetupForm(p => ({ ...p, why: e.target.value }))} />
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn btn-primary" style={{ flex: 1 }} onClick={getAI} disabled={aiLoading}>
            {aiLoading ? 'Reviewing…' : 'AI Review ↗'}
          </button>
        </div>
        {aiResult && (
          <div className="ai-box" style={{ marginTop: 16 }}>
            {aiResult.split('\n').map((line, i) => <span key={i}>{line}<br /></span>)}
          </div>
        )}
      </div>
    </div>
  );
}
