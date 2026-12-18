import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import TopBar from '../components/TopBar';
import StatusBadge from '../components/StatusBadge';
import { useData } from '../lib/dataContext';
import { api } from '../lib/api';
import { timeAgo } from '../lib/format';
import { Clock, Play, Pause, RefreshCw, Square } from 'lucide-react';

const FREQ_OPTIONS = [
  [30, 'Every 30 minutes'],
  [60, 'Every 1 hour'],
  [120, 'Every 2 hours'],
  [180, 'Every 3 hours'],
  [360, 'Every 6 hours'],
  [720, 'Every 12 hours'],
  [1440, 'Once daily'],
];
const freqLabel = (m) => FREQ_OPTIONS.find(([v]) => v === m)?.[1] ?? `Every ${m} minutes`;

function useNow(intervalMs = 30000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

const RUN_STATUS = {
  done: 'bg-emerald-100 text-emerald-700',
  failed: 'bg-red-100 text-red-700',
  running: 'bg-blue-100 text-blue-700',
};

export default function Scraping() {
  const { scrape, busy, startScrape, stopScrape, products } = useData();
  const [schedule, setSchedule] = useState(null);
  const [err, setErr] = useState(null);
  const now = useNow();

  useEffect(() => {
    api.schedule().then(setSchedule).catch((e) => setErr(e.message));
  }, [scrape.recentRuns]);

  async function patch(body) {
    setErr(null);
    try { setSchedule(await api.updateSchedule(body)); } catch (e) { setErr(e.message); }
  }

  async function runNow() {
    setErr(null);
    try { await startScrape(undefined, schedule?.pages ?? 2); } catch (e) { setErr(e.message); }
  }

  const lastRun = scrape.recentRuns[0]?.finished_at ?? schedule?.lastRun;

  return (
    <div>
      <TopBar title="Auto Scraper" subtitle="Automated Shopee scraping (Selenium)" />
      <div className="mx-6 mt-6 bg-amber-50 border border-amber-200 rounded-xl px-5 py-3 text-sm text-amber-800">
        Shopee usually blocks the automated browser with captchas. Use <Link to="/capture" className="underline font-medium">Capture Prices</Link> instead;
        this page is kept for when automated scraping works again.
      </div>
      <div className="p-6 space-y-5">
        {err && <p className="text-sm text-red-600">{err}</p>}

        <div className="bg-indigo-50 border border-indigo-200 rounded-xl px-5 py-3 flex items-center gap-3">
          <Clock size={18} className="text-indigo-600" />
          <span className="text-sm text-indigo-700">
            {schedule?.enabled
              ? <>Automatic scraping is <strong>on</strong>: {freqLabel(schedule.intervalMinutes).toLowerCase()}, next run {schedule.nextRun ? new Date(schedule.nextRun).toLocaleString() : 'soon'}.</>
              : <>Automatic scraping is <strong>off</strong>. It runs only when you click “Run now”.</>}
            {busy && ' Scraping in progress...'}
          </span>
          {busy && <RefreshCw size={14} className="text-indigo-600 animate-spin ml-auto" />}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="text-xs text-slate-500 bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="text-left px-5 py-3">Shop</th>
                <th className="text-left px-4 py-3">Frequency</th>
                <th className="text-left px-4 py-3">Pages / search</th>
                <th className="text-left px-4 py-3">Last Run</th>
                <th className="text-left px-4 py-3">Status</th>
                <th className="text-left px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {schedule && (
                <tr className="border-b border-slate-100">
                  <td className="px-5 py-4">
                    <div className="font-medium text-slate-800">Shopee Indonesia</div>
                    <div className="text-xs text-slate-400">{products.length} products</div>
                  </td>
                  <td className="px-4 py-4">
                    <select
                      value={schedule.intervalMinutes}
                      onChange={(e) => patch({ intervalMinutes: Number(e.target.value) })}
                      className="border border-slate-200 rounded-lg px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                    >
                      {FREQ_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </td>
                  <td className="px-4 py-4">
                    <select
                      value={schedule.pages}
                      onChange={(e) => patch({ pages: Number(e.target.value) })}
                      className="border border-slate-200 rounded-lg px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                    >
                      {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </td>
                  <td className="px-4 py-4 text-sm text-slate-500">{timeAgo(lastRun, now)}</td>
                  <td className="px-4 py-4"><StatusBadge status={schedule.enabled ? 'active' : 'paused'} /></td>
                  <td className="px-4 py-4">
                    <div className="flex items-center gap-2">
                      {busy ? (
                        <button
                          onClick={() => stopScrape().catch((e) => setErr(e.message))}
                          className="flex items-center gap-1 px-2 py-1 text-xs bg-red-100 hover:bg-red-200 text-red-700 rounded-md transition-colors"
                        >
                          <Square size={11} className="fill-current" /> Stop
                        </button>
                      ) : (
                        <button
                          onClick={runNow}
                          disabled={products.length === 0}
                          className="flex items-center gap-1 px-2 py-1 text-xs bg-slate-100 hover:bg-indigo-100 hover:text-indigo-700 text-slate-600 rounded-md transition-colors disabled:opacity-50"
                        >
                          <RefreshCw size={12} /> Run now
                        </button>
                      )}
                      <button
                        onClick={() => patch({ enabled: !schedule.enabled })}
                        className={`flex items-center gap-1 px-2 py-1 text-xs rounded-md transition-colors ${
                          schedule.enabled
                            ? 'bg-amber-100 text-amber-700 hover:bg-amber-200'
                            : 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                        }`}
                      >
                        {schedule.enabled ? <><Pause size={12} /> Pause</> : <><Play size={12} /> Enable</>}
                      </button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-slate-400">
          Scheduled scrapes only run while the PriceBot API is running, and they open a visible Chrome window on this computer.
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h3 className="font-semibold text-slate-800 mb-3">Scraper log</h3>
            <pre className="text-xs bg-slate-900 text-slate-200 rounded-lg p-3 h-64 overflow-y-auto whitespace-pre-wrap">
              {scrape.log.length ? scrape.log.join('\n') : 'No activity since the API started.'}
            </pre>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h3 className="font-semibold text-slate-800 mb-3">Recent runs</h3>
            {scrape.recentRuns.length === 0 ? (
              <p className="text-sm text-slate-400">No scrapes yet.</p>
            ) : (
              <div className="space-y-1.5 max-h-64 overflow-y-auto">
                {scrape.recentRuns.map((r) => (
                  <div key={r.id} className="flex items-center gap-3 text-sm border-b border-slate-100 pb-1.5">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${RUN_STATUS[r.status] ?? ''}`}>{r.status}</span>
                    <span className="text-slate-700 truncate flex-1" title={r.error ?? ''}>
                      {r.product_name}
                      {r.error && <span className="text-red-500 text-xs"> · {r.error}</span>}
                    </span>
                    <span className="text-xs text-slate-400">{r.item_count} listings</span>
                    <span className="text-xs text-slate-400 w-24 text-right">{timeAgo(r.finished_at ?? r.started_at, now)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
