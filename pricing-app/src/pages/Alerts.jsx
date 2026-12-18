import { useState } from 'react';
import { useData } from '../lib/dataContext';
import { buildAlerts, timeAgo } from '../lib/format';
import TopBar from '../components/TopBar';
import { AlertTriangle, CheckCircle, ExternalLink, Info, Trash2, X } from 'lucide-react';

const DISMISSED_KEY = 'pricebot.dismissedAlerts';
const loadDismissed = () => {
  try { return new Set(JSON.parse(localStorage.getItem(DISMISSED_KEY) || '[]')); } catch { return new Set(); }
};

const iconMap = {
  danger: <AlertTriangle size={16} className="text-red-500" />,
  success: <CheckCircle size={16} className="text-emerald-500" />,
  info: <Info size={16} className="text-blue-500" />,
};

const bgMap = {
  danger: 'bg-red-50 border-red-200',
  success: 'bg-emerald-50 border-emerald-200',
  info: 'bg-blue-50 border-blue-200',
};

function AlertCard({ alert, onDismiss }) {
  return (
    <div className={`flex items-start gap-3 p-4 rounded-xl border ${bgMap[alert.type]}`}>
      <div className="mt-0.5">{iconMap[alert.type]}</div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold text-slate-800">{alert.product}</div>
        <div className="text-sm text-slate-600 mt-0.5">{alert.message}</div>
        <div className="text-xs text-slate-400 mt-1 flex items-center gap-2">
          {timeAgo(alert.time)}
          {alert.url && (
            <a href={alert.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-indigo-500 hover:text-indigo-700">
              cheapest listing <ExternalLink size={11} />
            </a>
          )}
        </div>
      </div>
      <button onClick={() => onDismiss(alert.id)} className="text-slate-400 hover:text-slate-700 shrink-0 mt-0.5">
        <X size={15} />
      </button>
    </div>
  );
}

const NOTIF_CHANNELS = [
  { id: 'email', label: 'Email', defaultChecked: true },
  { id: 'telegram', label: 'Telegram Bot', defaultChecked: false },
  { id: 'webhook', label: 'Webhook', defaultChecked: false },
  { id: 'browser', label: 'Browser Push', defaultChecked: true },
];

export default function Alerts() {
  const { products } = useData();
  const [dismissed, setDismissed] = useState(loadDismissed);
  const [filter, setFilter] = useState('all');
  // Alert ids include the scrape time, so a new scrape brings dismissed alerts back.
  const alerts = buildAlerts(products).filter((a) => !dismissed.has(a.id));

  function persist(next) {
    setDismissed(next);
    localStorage.setItem(DISMISSED_KEY, JSON.stringify([...next]));
  }
  function dismiss(id) {
    persist(new Set([...dismissed, id]));
  }
  function dismissAll() {
    persist(new Set([...dismissed, ...alerts.map((a) => a.id)]));
  }

  const filtered = filter === 'all' ? alerts : alerts.filter((a) => a.type === filter);

  return (
    <div>
      <TopBar title="Alerts" subtitle="Price change notifications and triggers" />
      <div className="p-6 space-y-5">
        {/* Filter + dismiss */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex gap-1 bg-slate-100 rounded-lg p-1">
            {['all', 'danger', 'success', 'info'].map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-3 py-1.5 rounded-md text-sm capitalize transition-colors ${
                  filter === f ? 'bg-white shadow text-slate-800 font-medium' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {f === 'all' ? `All (${alerts.length})` : f === 'danger' ? `Alerts (${alerts.filter(a=>a.type==='danger').length})` : f === 'success' ? `Wins (${alerts.filter(a=>a.type==='success').length})` : `Info (${alerts.filter(a=>a.type==='info').length})`}
              </button>
            ))}
          </div>
          {alerts.length > 0 && (
            <button onClick={dismissAll} className="flex items-center gap-2 text-sm text-red-500 hover:text-red-700">
              <Trash2 size={14} /> Dismiss all
            </button>
          )}
        </div>

        {/* Alert list */}
        <div className="space-y-3">
          {filtered.length === 0 ? (
            <div className="text-center py-16 text-slate-400">
              <CheckCircle size={40} className="mx-auto mb-3 opacity-30" />
              <p>No alerts. Everything looks good!</p>
            </div>
          ) : (
            filtered.map((a) => <AlertCard key={a.id} alert={a} onDismiss={dismiss} />)
          )}
        </div>

        {/* Notification settings */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="font-semibold text-slate-800 mb-4">Notification Channels</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {NOTIF_CHANNELS.map((ch) => (
              <label key={ch.id} className="flex items-center gap-3 p-3 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50">
                <input type="checkbox" defaultChecked={ch.defaultChecked} className="w-4 h-4 accent-indigo-600" />
                <span className="text-sm text-slate-700">{ch.label}</span>
              </label>
            ))}
          </div>

          <div className="mt-4 space-y-3">
            <div>
              <label className="text-sm font-medium text-slate-600">Alert when price difference exceeds (%)</label>
              <input
                type="number"
                defaultValue={5}
                className="mt-1 w-40 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-600">Email address</label>
              <input
                type="email"
                defaultValue="admin@pricebot.io"
                className="mt-1 w-full max-w-sm border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
              />
            </div>
            <button className="px-4 py-2 bg-indigo-600 text-white text-sm rounded-lg hover:bg-indigo-700">
              Save Notification Settings
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
