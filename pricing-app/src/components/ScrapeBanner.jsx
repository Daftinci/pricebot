import { useState } from 'react';
import { AlertTriangle, LogIn, RefreshCw, ShieldAlert, Square, WifiOff } from 'lucide-react';
import { useData } from '../lib/dataContext';

function StopButton() {
  const { stopScrape } = useData();
  const [stopping, setStopping] = useState(false);
  async function stop() {
    setStopping(true);
    try { await stopScrape(); } finally { setTimeout(() => setStopping(false), 4000); }
  }
  return (
    <button
      onClick={stop}
      disabled={stopping}
      className="ml-auto shrink-0 flex items-center gap-1.5 px-3 py-1 text-xs font-medium bg-white border border-red-300 text-red-600 rounded-md hover:bg-red-50 disabled:opacity-60"
    >
      <Square size={11} className="fill-current" /> {stopping ? 'Stopping…' : 'Stop'}
    </button>
  );
}

export default function ScrapeBanner() {
  const { scrape, busy, error } = useData();

  if (error) {
    return (
      <div className="flex items-center gap-3 px-6 py-2.5 bg-red-50 border-b border-red-200 text-sm text-red-700">
        <WifiOff size={16} />
        <span>
          Can't reach the PriceBot API ({error}). Start it in <code>shopee-scraper</code> with{' '}
          <code className="bg-red-100 px-1 rounded">venv\Scripts\python.exe -m uvicorn api:app --port 8000</code>
        </span>
      </div>
    );
  }
  if (scrape.state === 'captcha') {
    return (
      <div className="flex items-center gap-3 px-6 py-2.5 bg-amber-50 border-b border-amber-200 text-sm text-amber-800">
        <ShieldAlert size={16} />
        <span><strong>Shopee is asking for a captcha.</strong> Solve it in the Chrome window; scraping continues automatically (5 min limit).</span>
        <StopButton />
      </div>
    );
  }
  if (scrape.state === 'waiting_for_login') {
    return (
      <div className="flex items-center gap-3 px-6 py-2.5 bg-amber-50 border-b border-amber-200 text-sm text-amber-800">
        <LogIn size={16} />
        <span><strong>Shopee login needed.</strong> Log in in the Chrome window that just opened; scraping continues automatically (5 min limit).</span>
        <StopButton />
      </div>
    );
  }
  if (busy) {
    return (
      <div className="flex items-center gap-3 px-6 py-2.5 bg-indigo-50 border-b border-indigo-200 text-sm text-indigo-700">
        <RefreshCw size={16} className="animate-spin" />
        <span>
          {scrape.state === 'starting' ? 'Starting Chrome…' : `Scraping Shopee${scrape.current ? `: ${scrape.current}` : ''}…`}
          {scrape.queued.length > 1 && ` (${scrape.queued.length} products queued)`}
        </span>
        <span className="ml-auto text-xs text-indigo-500 truncate max-w-md">{scrape.log.at(-1)}</span>
        <StopButton />
      </div>
    );
  }
  if (scrape.lastError) {
    return (
      <div className="flex items-center gap-3 px-6 py-2.5 bg-red-50 border-b border-red-200 text-sm text-red-700">
        <AlertTriangle size={16} />
        <span>Last scrape failed: {scrape.lastError}</span>
      </div>
    );
  }
  return null;
}
