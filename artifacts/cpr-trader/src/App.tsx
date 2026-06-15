import { useState } from 'react';
import Dashboard from './pages/Dashboard';
import CPRCalc from './pages/CPRCalc';
import Checklist from './pages/Checklist';
import Journal from './pages/Journal';

type Page = 'dashboard' | 'cpr' | 'checklist' | 'journal';

const TABS: { id: Page; label: string }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'cpr', label: 'CPR Calc' },
  { id: 'checklist', label: 'Checklist' },
  { id: 'journal', label: 'Journal' },
];

export default function App() {
  const [page, setPage] = useState<Page>('dashboard');

  return (
    <>
      <div className="topbar">
        <div className="logo">CPR<span>Trader</span></div>
        <nav className="nav-tabs">
          {TABS.map(t => (
            <button
              key={t.id}
              className={`nav-tab ${page === t.id ? 'active' : ''}`}
              onClick={() => setPage(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>
        <div style={{ width: 160 }} />
      </div>

      <div className="main">
        {page === 'dashboard' && <Dashboard />}
        {page === 'cpr' && <CPRCalc />}
        {page === 'checklist' && <Checklist />}
        {page === 'journal' && <Journal />}
      </div>
    </>
  );
}
