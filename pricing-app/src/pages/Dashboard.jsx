import { Link } from 'react-router-dom';
import { useData } from '../lib/dataContext';
import { averageTrend, buildAlerts, formatRp, formatRpShort, timeAgo } from '../lib/format';
import StatusBadge from '../components/StatusBadge';
import Avatar from '../components/Avatar';
import TopBar from '../components/TopBar';
import { TrendingDown, AlertTriangle, CheckCircle, Package, RefreshCw, Search } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';

function StatCard({ label, value, sub, icon: Icon, color }) {
  return (
    <div className="bg-white rounded-xl p-5 border border-slate-200 flex items-start gap-4">
      <div className={`w-11 h-11 rounded-lg flex items-center justify-center ${color}`}>
        <Icon size={20} className="text-white" />
      </div>
      <div>
        <p className="text-2xl font-bold text-slate-800">{value}</p>
        <p className="text-sm text-slate-500">{label}</p>
        {sub && <p className="text-xs text-slate-400 mt-0.5">{sub}</p>}
      </div>
    </div>
  );
}

function AlertItem({ alert }) {
  const colors = {
    danger: 'bg-red-50 border-red-200 text-red-700',
    success: 'bg-emerald-50 border-emerald-200 text-emerald-700',
    info: 'bg-blue-50 border-blue-200 text-blue-700',
  };
  const icons = {
    danger: <AlertTriangle size={15} />,
    success: <CheckCircle size={15} />,
    info: <RefreshCw size={15} />,
  };
  return (
    <div className={`flex items-start gap-3 p-3 rounded-lg border text-sm ${colors[alert.type]}`}>
      <span className="mt-0.5">{icons[alert.type]}</span>
      <div className="flex-1 min-w-0">
        <span className="font-medium">{alert.product}: </span>
        {alert.message}
      </div>
      <span className="text-xs opacity-70 shrink-0">{timeAgo(alert.time)}</span>
    </div>
  );
}

export default function Dashboard() {
  const { products } = useData();
  const chartData = averageTrend(products);
  const alerts = buildAlerts(products);
  const winCount = products.filter((p) => p.status === 'winning').length;
  const alertCount = products.filter((p) => p.status === 'alert').length;
  const listings = products.reduce((s, p) => s + p.listingsScraped, 0);
  const lastScrape = products.map((p) => p.lastUpdated).filter(Boolean).sort().at(-1);

  return (
    <div>
      <TopBar title="Dashboard" subtitle="Overview of your pricing performance" />
      <div className="p-6 space-y-6">
        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Total Products" value={products.length} sub="tracked" icon={Package} color="bg-indigo-500" />
          <StatCard label="Winning Prices" value={winCount} sub={`${winCount} products`} icon={TrendingDown} color="bg-emerald-500" />
          <StatCard label="Price Alerts" value={alertCount} sub="need attention" icon={AlertTriangle} color="bg-red-500" />
          <StatCard label="Listings Scraped" value={listings} sub={`last scrape ${timeAgo(lastScrape)}`} icon={Search} color="bg-amber-500" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Price Trend Chart */}
          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5">
            <h2 className="text-sm font-semibold text-slate-700 mb-4">Average Price Trend (30 days)</h2>
            {chartData.length === 0 && <p className="text-sm text-slate-400 py-20 text-center">No scrapes in the last 30 days. Click “Capture Prices” to collect data.</p>}
            {chartData.length > 0 && <ResponsiveContainer width="100%" height={220}>
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} domain={['auto', 'auto']} width={70} tickFormatter={formatRpShort} />
                <Tooltip formatter={(v) => formatRp(v)} />
                <Line type="monotone" dataKey="myAvg" stroke="#6366f1" strokeWidth={2} dot={false} name="My Price" />
                <Line type="monotone" dataKey="compAvg" stroke="#f43f5e" strokeWidth={2} dot={false} strokeDasharray="4 2" name="Competitor" />
              </LineChart>
            </ResponsiveContainer>}
            <div className="flex gap-5 mt-3 text-xs text-slate-500">
              <span className="flex items-center gap-1.5"><span className="w-5 border-t-2 border-indigo-500 inline-block" />My Avg Price</span>
              <span className="flex items-center gap-1.5"><span className="w-5 border-t-2 border-dashed border-rose-500 inline-block" />Lowest Shopee Avg</span>
            </div>
          </div>

          {/* Alerts */}
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h2 className="text-sm font-semibold text-slate-700 mb-3">Recent Alerts</h2>
            <div className="space-y-2">
              {alerts.length === 0 && <p className="text-sm text-slate-400">No alerts yet. Set your prices and scrape.</p>}
              {alerts.slice(0, 4).map((a) => (
                <AlertItem key={a.id} alert={a} />
              ))}
            </div>
          </div>
        </div>

        {/* Products Table */}
        <div className="bg-white rounded-xl border border-slate-200">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-700">Top Products Overview</h2>
            <Link to="/products" className="text-xs text-indigo-600 hover:underline">View all</Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-slate-500 bg-slate-50">
                <tr>
                  <th className="text-left px-5 py-3">Product</th>
                  <th className="text-right px-4 py-3">My Price</th>
                  <th className="text-right px-4 py-3">Lowest Shopee</th>
                  <th className="text-right px-4 py-3">Diff</th>
                  <th className="text-center px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p) => {
                  const lowest = p.lowestComp;
                  const diff = p.myPrice != null && lowest != null ? p.myPrice - lowest : null;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3 flex items-center gap-3">
                        <Avatar name={p.name} id={p.id} size="w-8 h-8" />
                        <div>
                          <div className="font-medium text-slate-800">{p.name}</div>
                          <div className="text-xs text-slate-400">{p.sku}</div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-medium">{formatRp(p.myPrice)}</td>
                      <td className="px-4 py-3 text-right text-slate-500">{formatRp(lowest)}</td>
                      <td className={`px-4 py-3 text-right font-medium ${diff == null ? 'text-slate-400' : diff > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                        {diff == null ? '—' : `${diff > 0 ? '+' : ''}${formatRp(diff)}`}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <StatusBadge status={p.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
