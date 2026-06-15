import { useState, useEffect } from 'react';

interface Trade {
  id: string;
  date: string;
  pair: string;
  dir: 'LONG' | 'SHORT';
  entry: number;
  sl: number;
  exit: number;
  qty: number;
  score: number;
  notes: string;
  pnl: number;
  rr: number;
  result: 'WIN' | 'LOSS';
}

function calcTrade(dir: string, entry: number, sl: number, exit: number, qty: number): { pnl: number; rr: number; result: 'WIN' | 'LOSS' } {
  const direction = dir === 'LONG' ? 1 : -1;
  const pnl = (exit - entry) * direction * qty;
  const risk = Math.abs(entry - sl);
  const reward = Math.abs(exit - entry);
  const rr = risk > 0 ? reward / risk : 0;
  const result: 'WIN' | 'LOSS' = pnl >= 0 ? 'WIN' : 'LOSS';
  return { pnl, rr, result };
}

const STORAGE_KEY = 'cpr_trades_v2';

function loadTrades(): Trade[] {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); } catch { return []; }
}
function saveTrades(trades: Trade[]) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(trades)); } catch { /* ignore */ }
}

export default function Journal() {
  const [trades, setTrades] = useState<Trade[]>(loadTrades);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState({ date: '', pair: 'BTCUSDT', dir: 'LONG', entry: '', sl: '', exit: '', qty: '', score: '6', notes: '' });

  useEffect(() => { saveTrades(trades); }, [trades]);

  function openModal() {
    const today = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' });
    setForm(p => ({ ...p, date: today }));
    setModal(true);
  }

  function saveTrade() {
    const entry = parseFloat(form.entry), sl = parseFloat(form.sl), exit = parseFloat(form.exit), qty = parseFloat(form.qty);
    if (!entry || !sl || !exit || !qty) { alert('Fill in Entry, SL, Exit, and Qty.'); return; }
    const { pnl, rr, result } = calcTrade(form.dir, entry, sl, exit, qty);
    const trade: Trade = {
      id: Date.now().toString(),
      date: form.date,
      pair: form.pair,
      dir: form.dir as 'LONG' | 'SHORT',
      entry, sl, exit, qty,
      score: parseInt(form.score),
      notes: form.notes,
      pnl, rr, result,
    };
    setTrades(prev => [trade, ...prev]);
    setModal(false);
    setForm({ date: '', pair: 'BTCUSDT', dir: 'LONG', entry: '', sl: '', exit: '', qty: '', score: '6', notes: '' });
  }

  function deleteTrade(id: string) {
    if (confirm('Delete this trade?')) setTrades(prev => prev.filter(t => t.id !== id));
  }

  const totalTrades = trades.length;
  const wins = trades.filter(t => t.result === 'WIN').length;
  const winRate = totalTrades > 0 ? (wins / totalTrades * 100).toFixed(1) + '%' : '—';
  const totalPnl = trades.reduce((sum, t) => sum + t.pnl, 0);
  const avgRR = totalTrades > 0 ? (trades.reduce((sum, t) => sum + t.rr, 0) / totalTrades).toFixed(2) + 'R' : '—';

  return (
    <>
      <div className="stats-row">
        <div className="stat-card"><div className="stat-val">{totalTrades}</div><div className="stat-lbl">Total Trades</div></div>
        <div className="stat-card"><div className="stat-val">{winRate}</div><div className="stat-lbl">Win Rate</div></div>
        <div className="stat-card"><div className={`stat-val ${totalPnl < 0 ? 'neg' : ''}`}>₹{totalPnl.toFixed(2)}</div><div className="stat-lbl">Total P&L</div></div>
        <div className="stat-card"><div className="stat-val">{avgRR}</div><div className="stat-lbl">Avg R:R</div></div>
      </div>

      <div className="card">
        <div className="section-header">
          <div className="section-title">Trade Journal</div>
          <button className="btn btn-primary" onClick={openModal}>+ New Trade</button>
        </div>
        <div className="journal-table-wrap">
          <table className="journal-table">
            <thead>
              <tr>
                <th>Date</th><th>Pair</th><th>Dir</th><th>Entry</th><th>SL</th><th>Exit</th><th>Qty</th><th>P&L</th><th>R:R</th><th>Score</th><th>Result</th><th>Notes</th><th></th>
              </tr>
            </thead>
            <tbody>
              {trades.length === 0 ? (
                <tr><td colSpan={13}><div className="empty-state">No trades yet. Add your first trade above.</div></td></tr>
              ) : trades.map(t => (
                <tr key={t.id}>
                  <td>{t.date}</td>
                  <td>{t.pair}</td>
                  <td><span className={`badge ${t.dir === 'LONG' ? 'badge-long' : 'badge-short'}`}>{t.dir}</span></td>
                  <td>{t.entry}</td>
                  <td>{t.sl}</td>
                  <td>{t.exit}</td>
                  <td>{t.qty}</td>
                  <td style={{ color: t.pnl >= 0 ? 'var(--accent)' : 'var(--red)' }}>{t.pnl >= 0 ? '+' : ''}₹{t.pnl.toFixed(2)}</td>
                  <td>{t.rr.toFixed(2)}R</td>
                  <td>{t.score}/6</td>
                  <td><span className={`badge ${t.result === 'WIN' ? 'badge-win' : 'badge-loss'}`}>{t.result}</span></td>
                  <td style={{ maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.notes}</td>
                  <td><button className="btn btn-danger" style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => deleteTrade(t.id)}>✕</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal */}
      <div className={`modal-bg ${modal ? 'open' : ''}`} onClick={e => { if (e.target === e.currentTarget) setModal(false); }}>
        <div className="modal">
          <div className="modal-title">Log New Trade</div>
          <div className="form-row">
            <div className="form-group">
              <label>Date</label>
              <input type="text" placeholder="DD/MM/YYYY" value={form.date} onChange={e => setForm(p => ({ ...p, date: e.target.value }))} />
            </div>
            <div className="form-group">
              <label>Pair</label>
              <select value={form.pair} onChange={e => setForm(p => ({ ...p, pair: e.target.value }))}>
                <option>BTCUSDT</option><option>ETHUSDT</option><option>XAUTUSDT</option><option>SOLUSDT</option><option>BNBUSDT</option>
              </select>
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Direction</label>
              <select value={form.dir} onChange={e => setForm(p => ({ ...p, dir: e.target.value }))}>
                <option value="LONG">LONG</option><option value="SHORT">SHORT</option>
              </select>
            </div>
            <div className="form-group">
              <label>Qty</label>
              <input type="number" placeholder="0" value={form.qty} onChange={e => setForm(p => ({ ...p, qty: e.target.value }))} />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Entry</label>
              <input type="number" step="0.01" placeholder="0.00" value={form.entry} onChange={e => setForm(p => ({ ...p, entry: e.target.value }))} />
            </div>
            <div className="form-group">
              <label>Stop Loss</label>
              <input type="number" step="0.01" placeholder="0.00" value={form.sl} onChange={e => setForm(p => ({ ...p, sl: e.target.value }))} />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Exit Price</label>
              <input type="number" step="0.01" placeholder="0.00" value={form.exit} onChange={e => setForm(p => ({ ...p, exit: e.target.value }))} />
            </div>
            <div className="form-group">
              <label>Checklist Score</label>
              <select value={form.score} onChange={e => setForm(p => ({ ...p, score: e.target.value }))}>
                <option value="6">6/6 ✅</option>
                <option value="5">5/6</option>
                <option value="4">4/6</option>
                <option value="3">3/6</option>
              </select>
            </div>
          </div>
          <div className="form-group mb-16">
            <label>Notes</label>
            <textarea rows={3} placeholder="What worked? What went wrong?" value={form.notes} onChange={e => setForm(p => ({ ...p, notes: e.target.value }))} />
          </div>
          <div className="modal-footer">
            <button className="btn btn-secondary" onClick={() => setModal(false)}>Cancel</button>
            <button className="btn btn-primary" onClick={saveTrade}>Save Trade</button>
          </div>
        </div>
      </div>
    </>
  );
}
