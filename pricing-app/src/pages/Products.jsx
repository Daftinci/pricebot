import { useState, useMemo } from 'react';
import TopBar from '../components/TopBar';
import StatusBadge from '../components/StatusBadge';
import Avatar from '../components/Avatar';
import { useData } from '../lib/dataContext';
import { api } from '../lib/api';
import { formatRp, formatRpShort, timeAgo } from '../lib/format';
import { shopeeSearchUrl } from '../lib/bookmarklet';
import { Link } from 'react-router-dom';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import {
  ChevronDown, ChevronUp, ExternalLink, Edit2, Check, X, SlidersHorizontal, Search,
  Plus, MousePointerClick, Trash2, Save,
} from 'lucide-react';

const toInt = (v) => (v === '' || v == null ? null : Math.round(Number(v)));

function PriceEditor({ value, onSave, onCancel }) {
  const [val, setVal] = useState(value ?? '');
  return (
    <div className="flex items-center gap-1">
      <span className="text-slate-400 text-xs">Rp</span>
      <input
        autoFocus
        type="number"
        step="1000"
        min="0"
        value={val}
        onChange={(e) => setVal(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') onSave(toInt(val)); if (e.key === 'Escape') onCancel(); }}
        className="w-32 border border-indigo-400 rounded px-2 py-0.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300"
      />
      <button onClick={() => onSave(toInt(val))} className="text-emerald-600 hover:text-emerald-700">
        <Check size={14} />
      </button>
      <button onClick={onCancel} className="text-red-400 hover:text-red-600">
        <X size={14} />
      </button>
    </div>
  );
}

function Field({ label, children, hint }) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-slate-600">{label}</span>
      {children}
      {hint && <span className="block text-xs text-slate-400 mt-0.5">{hint}</span>}
    </label>
  );
}

const inputCls = 'mt-1 w-full border border-slate-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white';

function ProductForm({ initial, onSubmit, onCancel, submitLabel }) {
  const [form, setForm] = useState({
    name: initial?.name ?? '',
    keyword: initial?.keyword ?? '',
    sku: initial?.sku ?? '',
    category: initial?.category ?? '',
    myPrice: initial?.myPrice ?? '',
    minValidPrice: initial?.minValidPrice ?? '',
    maxValidPrice: initial?.maxValidPrice ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setErr(null);
    try {
      await onSubmit({
        name: form.name.trim(),
        keyword: form.keyword.trim() || form.name.trim(),
        sku: form.sku.trim(),
        category: form.category.trim() || 'Uncategorized',
        myPrice: toInt(form.myPrice),
        minValidPrice: toInt(form.minValidPrice),
        maxValidPrice: toInt(form.maxValidPrice),
      });
    } catch (e2) {
      setErr(e2.message);
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Field label="Product name *">
          <input required value={form.name} onChange={set('name')} className={inputCls} placeholder="iPhone 16 128GB" />
        </Field>
        <Field label="Shopee search keyword" hint="Defaults to the product name">
          <input value={form.keyword} onChange={set('keyword')} className={inputCls} placeholder="iPhone 16 128GB garansi resmi" />
        </Field>
        <Field label="My price (Rp)">
          <input type="number" min="0" step="1000" value={form.myPrice} onChange={set('myPrice')} className={inputCls} />
        </Field>
        <Field label="SKU">
          <input value={form.sku} onChange={set('sku')} className={inputCls} />
        </Field>
        <Field label="Category">
          <input value={form.category} onChange={set('category')} className={inputCls} placeholder="Electronics" />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Ignore below (Rp)">
            <input type="number" min="0" step="1000" value={form.minValidPrice} onChange={set('minValidPrice')} className={inputCls} />
          </Field>
          <Field label="Ignore above (Rp)">
            <input type="number" min="0" step="1000" value={form.maxValidPrice} onChange={set('maxValidPrice')} className={inputCls} />
          </Field>
        </div>
      </div>
      <p className="text-xs text-slate-400">
        Listings outside the ignore bounds (accessories, scams, Pro/Plus models) don't count as competitors.
        With no bounds set, listings under 70% of the median price are ignored.
      </p>
      {err && <p className="text-sm text-red-600">{err}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm hover:bg-indigo-700 disabled:opacity-60">
          <Save size={14} /> {saving ? 'Saving...' : submitLabel}
        </button>
        <button type="button" onClick={onCancel} className="px-4 py-2 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50">
          Cancel
        </button>
      </div>
    </form>
  );
}

function ProductRow({ product, onSaved, onDeleted }) {
  const { scrape } = useData();
  const [expanded, setExpanded] = useState(false);
  const [editingPrice, setEditingPrice] = useState(false);
  const [editingSettings, setEditingSettings] = useState(false);
  const [err, setErr] = useState(null);

  const lowest = product.lowestComp;
  const diff = product.myPrice != null && lowest != null ? product.myPrice - lowest : null;
  const diffPct = diff != null ? ((diff / lowest) * 100).toFixed(1) : null;
  const queued = scrape.queued.includes(product.id);
  const scrapingThis = queued && scrape.current === product.name;

  async function save(body) {
    const updated = await api.updateProduct(product.id, body);
    onSaved(updated);
  }

  async function savePrice(v) {
    setErr(null);
    try { await save({ myPrice: v }); setEditingPrice(false); } catch (e) { setErr(e.message); }
  }

  async function remove() {
    if (!window.confirm(`Delete "${product.name}" and all its scraped history?`)) return;
    try { await api.deleteProduct(product.id); onDeleted(product.id); } catch (e) { setErr(e.message); }
  }

  return (
    <>
      <tr className="hover:bg-slate-50 border-b border-slate-100">
        <td className="px-5 py-3">
          <div className="flex items-center gap-3">
            <Avatar name={product.name} id={product.id} />
            <div>
              <div className="font-medium text-slate-800">{product.name}</div>
              <div className="text-xs text-slate-400">
                {[product.sku, product.category].filter(Boolean).join(' · ')}
                {product.keyword !== product.name && <> · “{product.keyword}”</>}
              </div>
              {err && <div className="text-xs text-red-600">{err}</div>}
            </div>
          </div>
        </td>
        <td className="px-4 py-3">
          {editingPrice ? (
            <PriceEditor value={product.myPrice} onSave={savePrice} onCancel={() => setEditingPrice(false)} />
          ) : (
            <div className="flex items-center gap-2">
              <span className={`font-semibold ${product.myPrice == null ? 'text-slate-400' : 'text-slate-800'}`}>
                {product.myPrice == null ? 'Set price' : formatRp(product.myPrice)}
              </span>
              <button onClick={() => setEditingPrice(true)} className="text-slate-400 hover:text-indigo-600" title="Edit price">
                <Edit2 size={13} />
              </button>
            </div>
          )}
        </td>
        <td className="px-4 py-3 text-slate-600">{lowest == null ? <span className="text-slate-400">No data</span> : formatRp(lowest)}</td>
        <td className={`px-4 py-3 font-medium ${diff == null ? 'text-slate-400' : diff > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
          {diff == null ? '—' : <>{diff > 0 ? '+' : ''}{formatRp(diff)} ({diff > 0 ? '+' : ''}{diffPct}%)</>}
        </td>
        <td className="px-4 py-3">
          <StatusBadge status={product.status} />
        </td>
        <td className="px-4 py-3 text-xs text-slate-400" title={product.lastUpdated ?? ''}>
          {scrapingThis ? <span className="text-indigo-600">Scraping…</span> : queued ? 'Queued' : timeAgo(product.lastUpdated)}
        </td>
        <td className="px-4 py-3">
          <div className="flex items-center gap-1">
            <a
              href={shopeeSearchUrl(product.keyword)}
              target="_blank"
              rel="noreferrer"
              title="Search on Shopee, then click “Send to PriceBot”"
              className="p-1 hover:bg-orange-100 rounded text-slate-500 hover:text-orange-700"
            >
              <ExternalLink size={15} />
            </a>
            <button onClick={() => setExpanded(!expanded)} className="p-1 hover:bg-slate-200 rounded text-slate-500">
              {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
          </div>
        </td>
      </tr>
      {expanded && (
        <tr className="bg-slate-50 border-b border-slate-200">
          <td colSpan={7} className="px-6 py-4 space-y-4">
            {editingSettings ? (
              <ProductForm
                initial={product}
                submitLabel="Save changes"
                onCancel={() => setEditingSettings(false)}
                onSubmit={async (body) => { await save(body); setEditingSettings(false); }}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h4 className="text-xs font-semibold text-slate-500 uppercase mb-2">
                    Cheapest Shopee listings
                    {product.listingsScraped > 0 && (
                      <span className="normal-case font-normal text-slate-400">
                        {' '}· {product.competitors.length} of {product.listingsScraped} scraped
                      </span>
                    )}
                  </h4>
                  {product.competitors.length === 0 ? (
                    <p className="text-sm text-slate-400">No listings yet. Open the product on Shopee (↗ icon) and click “Send to PriceBot”.</p>
                  ) : (
                    <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                      {product.competitors.map((c) => (
                        <div key={c.id} className="flex items-center justify-between gap-3 bg-white rounded-lg px-3 py-2 border border-slate-200 text-sm">
                          <div className="min-w-0">
                            <div className="text-slate-700 truncate" title={c.name}>{c.name}</div>
                            <div className="text-xs text-slate-400">
                              {[c.badge !== 'Unknown' && c.badge, c.location, c.soldText, c.discount].filter(Boolean).join(' · ')}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className={product.myPrice != null && c.price < product.myPrice ? 'text-red-600 font-semibold' : 'text-slate-600'}>
                              {formatRp(c.price)}
                            </span>
                            {c.url && (
                              <a href={c.url} target="_blank" rel="noreferrer" className="text-slate-400 hover:text-indigo-600">
                                <ExternalLink size={13} />
                              </a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-slate-500 uppercase mb-2">Price History (30 days)</h4>
                  {product.priceHistory.length === 0 ? (
                    <p className="text-sm text-slate-400">No scrapes in the last 30 days.</p>
                  ) : (
                    <ResponsiveContainer width="100%" height={150}>
                      <LineChart data={product.priceHistory}>
                        <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={(v) => v.slice(5)} />
                        <YAxis tick={{ fontSize: 10 }} domain={['auto', 'auto']} width={60} tickFormatter={formatRpShort} />
                        <Tooltip formatter={(v) => formatRp(v)} />
                        <Line type="monotone" dataKey="myPrice" stroke="#6366f1" strokeWidth={2} dot={false} name="My Price" />
                        <Line type="monotone" dataKey="lowestComp" stroke="#f43f5e" strokeWidth={2} dot strokeDasharray="4 2" name="Lowest Shopee" />
                        <Line type="monotone" dataKey="medianComp" stroke="#94a3b8" strokeWidth={1.5} dot={false} name="Median Shopee" />
                      </LineChart>
                    </ResponsiveContainer>
                  )}
                  <div className="flex gap-2 mt-4">
                    <button onClick={() => setEditingSettings(true)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-slate-200 bg-white rounded-lg text-slate-600 hover:bg-slate-100">
                      <Edit2 size={12} /> Edit product & filters
                    </button>
                    <button onClick={remove} className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-red-200 bg-white rounded-lg text-red-600 hover:bg-red-50">
                      <Trash2 size={12} /> Delete
                    </button>
                  </div>
                </div>
              </div>
            )}
          </td>
        </tr>
      )}
    </>
  );
}

const STATUSES = ['all', 'winning', 'alert', 'active'];

function PriceRangeFilter({ min, max, valueMin, valueMax, onChange }) {
  const span = max - min || 1;
  const step = Math.max(1, Math.round(span / 200));
  const pct = (v) => (((v - min) / span) * 100).toFixed(1);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide flex items-center gap-1.5">
          <SlidersHorizontal size={13} /> Price Range (My Price)
        </span>
        <button onClick={() => onChange(min, max)} className="text-xs text-indigo-500 hover:text-indigo-700">
          Reset
        </button>
      </div>

      <div className="relative h-5 flex items-center">
        <div className="absolute w-full h-1.5 bg-slate-200 rounded-full" />
        <div
          className="absolute h-1.5 bg-indigo-500 rounded-full"
          style={{ left: `${pct(valueMin)}%`, right: `${100 - pct(valueMax)}%` }}
        />
        <input
          type="range" min={min} max={max} step={step} value={valueMin}
          onChange={(e) => onChange(Math.min(Number(e.target.value), valueMax), valueMax)}
          className="absolute w-full appearance-none bg-transparent cursor-pointer"
          style={{ zIndex: valueMin > max - step * 5 ? 5 : 3 }}
        />
        <input
          type="range" min={min} max={max} step={step} value={valueMax}
          onChange={(e) => onChange(valueMin, Math.max(Number(e.target.value), valueMin))}
          className="absolute w-full appearance-none bg-transparent cursor-pointer"
          style={{ zIndex: 4 }}
        />
      </div>

      <p className="text-xs text-slate-400">
        Showing products priced <strong>{formatRp(valueMin)}</strong> – <strong>{formatRp(valueMax)}</strong>
      </p>
    </div>
  );
}

export default function Products() {
  const { products, setProducts, loading } = useData();
  const [category, setCategory] = useState('All');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [range, setRange] = useState(null); // null = no price filter
  const [showPriceFilter, setShowPriceFilter] = useState(false);
  const [adding, setAdding] = useState(false);

  const categories = useMemo(() => ['All', ...new Set(products.map((p) => p.category))], [products]);
  const priced = products.filter((p) => p.myPrice != null).map((p) => p.myPrice);
  const priceMin = priced.length ? Math.min(...priced) : 0;
  const priceMax = priced.length ? Math.max(...priced) : 0;
  const [lo, hi] = range ?? [priceMin, priceMax];

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return products.filter(
      (p) =>
        (category === 'All' || p.category === category) &&
        (status === 'all' || p.status === status) &&
        (q === '' || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || p.keyword.toLowerCase().includes(q)) &&
        (!range || (p.myPrice != null && p.myPrice >= lo && p.myPrice <= hi))
    );
  }, [products, category, status, search, range, lo, hi]);

  const replace = (updated) => setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  const removeLocal = (id) => setProducts((prev) => prev.filter((p) => p.id !== id));

  async function create(body) {
    const created = await api.createProduct(body);
    setProducts((prev) => [...prev, created]);
    setAdding(false);
  }

  return (
    <div>
      <TopBar title="Products" subtitle={`${products.length} product${products.length !== 1 ? 's' : ''} tracked on Shopee`} />
      <div className="p-6 space-y-4">
        <div className="flex gap-3">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, SKU or keyword..."
              className="w-full pl-9 pr-4 py-2.5 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
            />
            {search && (
              <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                <X size={14} />
              </button>
            )}
          </div>
          <Link
            to="/capture"
            className="flex items-center gap-2 px-4 py-2 text-sm border border-indigo-200 text-indigo-700 bg-white rounded-xl hover:bg-indigo-50"
          >
            <MousePointerClick size={14} /> Capture prices
          </Link>
          <button
            onClick={() => setAdding(true)}
            className="flex items-center gap-2 px-4 py-2 text-sm bg-indigo-600 text-white rounded-xl hover:bg-indigo-700"
          >
            <Plus size={15} /> Add product
          </button>
        </div>
        {adding && (
          <div className="bg-white border border-indigo-200 rounded-xl p-5">
            <h3 className="font-semibold text-slate-800 mb-3">Track a new product</h3>
            <ProductForm submitLabel="Add product" onSubmit={create} onCancel={() => setAdding(false)} />
          </div>
        )}

        <div className="flex flex-wrap gap-3 items-center">
          <div className="flex gap-1 bg-slate-100 rounded-lg p-1">
            {categories.map((c) => (
              <button
                key={c}
                onClick={() => setCategory(c)}
                className={`px-3 py-1.5 rounded-md text-sm transition-colors ${
                  category === c ? 'bg-white shadow text-slate-800 font-medium' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
          <div className="flex gap-1 bg-slate-100 rounded-lg p-1">
            {STATUSES.map((s) => (
              <button
                key={s}
                onClick={() => setStatus(s)}
                className={`px-3 py-1.5 rounded-md text-sm capitalize transition-colors ${
                  status === s ? 'bg-white shadow text-slate-800 font-medium' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          {priceMax > priceMin && (
            <button
              onClick={() => setShowPriceFilter(!showPriceFilter)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm border transition-colors ${
                range ? 'border-indigo-400 bg-indigo-50 text-indigo-700 font-medium' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <SlidersHorizontal size={14} />
              Price Range
              {range && (
                <span className="ml-1 px-1.5 py-0.5 bg-indigo-600 text-white text-xs rounded-full">
                  {formatRpShort(lo)}–{formatRpShort(hi)}
                </span>
              )}
            </button>
          )}

          <span className="text-sm text-slate-400 ml-auto">{filtered.length} result{filtered.length !== 1 ? 's' : ''}</span>
        </div>

        {showPriceFilter && priceMax > priceMin && (
          <PriceRangeFilter
            min={priceMin}
            max={priceMax}
            valueMin={lo}
            valueMax={hi}
            onChange={(a, b) => setRange(a === priceMin && b === priceMax ? null : [a, b])}
          />
        )}

        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="text-xs text-slate-500 bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="text-left px-5 py-3">Product</th>
                <th className="text-left px-4 py-3">My Price</th>
                <th className="text-left px-4 py-3">Lowest Shopee</th>
                <th className="text-left px-4 py-3">Difference</th>
                <th className="text-left px-4 py-3">Status</th>
                <th className="text-left px-4 py-3">Updated</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <ProductRow key={p.id} product={p} onSaved={replace} onDeleted={removeLocal} />
              ))}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-slate-400">
                    {products.length === 0 ? 'No products yet. Click “Add product” to start tracking one.' : 'No products match these filters.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
