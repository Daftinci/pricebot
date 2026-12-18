import { useData } from '../lib/dataContext';
import { averageTrend, formatRp, formatRpShort } from '../lib/format';
import TopBar from '../components/TopBar';
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip,
  ResponsiveContainer, CartesianGrid, Legend, PieChart, Pie, Cell,
} from 'recharts';

const COLORS = ['#6366f1', '#f59e0b', '#10b981', '#f43f5e', '#8b5cf6', '#06b6d4'];

function SectionTitle({ children }) {
  return <h2 className="text-sm font-semibold text-slate-700 mb-4">{children}</h2>;
}

export default function Analytics() {
  const { products } = useData();
  const compared = products.filter((p) => p.myPrice != null && p.lowestComp != null);
  const winRateData = compared.map((p) => ({
    name: p.name.split(' ').slice(0, 3).join(' '),
    myPrice: p.myPrice,
    lowestComp: p.lowestComp,
    gap: p.myPrice - p.lowestComp,
  }));
  const categoryMap = {};
  products.forEach((p) => { categoryMap[p.category] = (categoryMap[p.category] || 0) + 1; });
  const pieData = Object.entries(categoryMap).map(([name, value]) => ({ name, value }));
  const trendData = averageTrend(products);
  const listings = products.reduce((s, p) => s + p.listingsScraped, 0);

  const winning = products.filter((p) => p.status === 'winning').length;
  const alertCount = products.filter((p) => p.status === 'alert').length;
  const avgGap = winRateData.length ? Math.round(winRateData.reduce((s, d) => s + d.gap, 0) / winRateData.length) : null;

  return (
    <div>
      <TopBar title="Analytics" subtitle="Pricing performance insights" />
      <div className="p-6 space-y-6">
        {/* KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: 'Winning Products', value: winning, color: 'text-emerald-600' },
            { label: 'Products w/ Alert', value: alertCount, color: 'text-red-600' },
            { label: 'Avg Price Gap', value: formatRp(avgGap), color: avgGap > 0 ? 'text-red-500' : 'text-emerald-500' },
            { label: 'Listings Scraped', value: listings, color: 'text-indigo-600' },
          ].map((k) => (
            <div key={k.label} className="bg-white rounded-xl border border-slate-200 p-4">
              <p className={`text-2xl font-bold ${k.color}`}>{k.value}</p>
              <p className="text-sm text-slate-500 mt-0.5">{k.label}</p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Price gap by product */}
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <SectionTitle>My Price vs Lowest Shopee Listing</SectionTitle>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={winRateData} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} domain={['auto', 'auto']} width={60} tickFormatter={formatRpShort} />
                <Tooltip formatter={(v) => formatRp(v)} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="myPrice" fill="#6366f1" name="My Price" radius={[4,4,0,0]} />
                <Bar dataKey="lowestComp" fill="#f43f5e" name="Lowest Shopee" radius={[4,4,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Price gap trend */}
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <SectionTitle>Avg Price Gap Trend (30 days)</SectionTitle>
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} width={60} tickFormatter={formatRpShort} />
                <Tooltip formatter={(v) => formatRp(v)} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="gap" stroke="#f59e0b" strokeWidth={2} dot name="Price Gap" />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Category pie */}
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <SectionTitle>Products by Category</SectionTitle>
            <div className="flex items-center gap-6">
              <ResponsiveContainer width={160} height={160}>
                <PieChart>
                  <Pie data={pieData} cx="50%" cy="50%" innerRadius={45} outerRadius={70} dataKey="value" paddingAngle={3}>
                    {pieData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-2">
                {pieData.map((d, i) => (
                  <div key={d.name} className="flex items-center gap-2 text-sm">
                    <span className="w-3 h-3 rounded-sm" style={{ background: COLORS[i % COLORS.length] }} />
                    <span className="text-slate-600">{d.name}</span>
                    <span className="font-semibold text-slate-800 ml-auto pl-4">{d.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* My price vs comp trend */}
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <SectionTitle>Avg Price Movement (30 days)</SectionTitle>
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} domain={['auto', 'auto']} width={60} tickFormatter={formatRpShort} />
                <Tooltip formatter={(v) => formatRp(v)} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="myAvg" stroke="#6366f1" strokeWidth={2} dot={false} name="My Avg" />
                <Line type="monotone" dataKey="compAvg" stroke="#f43f5e" strokeWidth={2} dot={false} strokeDasharray="4 2" name="Comp Avg" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
