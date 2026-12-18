import { Bell, MousePointerClick } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useData } from '../lib/dataContext';

export default function TopBar({ title, subtitle }) {
  const { products } = useData();
  const alertCount = products.filter((p) => p.status === 'alert').length;

  return (
    <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-6">
      <div>
        <h1 className="text-lg font-semibold text-slate-800">{title}</h1>
        {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
      </div>

      <div className="flex items-center gap-3">
        <Link
          to="/capture"
          className="flex items-center gap-2 px-3 py-2 text-sm bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors"
        >
          <MousePointerClick size={14} /> Capture Prices
        </Link>

        <Link to="/alerts" className="relative p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors">
          <Bell size={18} />
          {alertCount > 0 && <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full" />}
        </Link>
      </div>
    </header>
  );
}
