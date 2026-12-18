const configs = {
  winning: { label: 'Winning', bg: 'bg-emerald-100', text: 'text-emerald-700' },
  alert: { label: 'Alert', bg: 'bg-red-100', text: 'text-red-700' },
  active: { label: 'Active', bg: 'bg-blue-100', text: 'text-blue-700' },
  paused: { label: 'Paused', bg: 'bg-slate-100', text: 'text-slate-600' },
};

export default function StatusBadge({ status }) {
  const cfg = configs[status] ?? configs.active;
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${cfg.bg} ${cfg.text}`}>
      {cfg.label}
    </span>
  );
}
