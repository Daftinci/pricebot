import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import TopBar from '../components/TopBar';
import StatusBadge from '../components/StatusBadge';
import { useData } from '../lib/dataContext';
import { api } from '../lib/api';
import { formatRp } from '../lib/format';
import { buildBookmarklet, readCapturePayload, shopeeSearchUrl } from '../lib/bookmarklet';
import { Bookmark, CheckCircle, ExternalLink, MousePointerClick, Save } from 'lucide-react';

const NEW = 'new';
const parsePrice = (t) => {
  const d = (t || '').split(/-(?=Rp)/)[0].replace(/[^\d]/g, '');
  return d ? Number(d) : null;
};

function BookmarkletLink() {
  const ref = useRef(null);
  // React blocks javascript: URLs in JSX, so set the href directly on the element.
  useEffect(() => {
    ref.current?.setAttribute('href', buildBookmarklet());
  }, []);
  return (
    <a
      ref={ref}
      onClick={(e) => e.preventDefault()}
      draggable
      className="inline-flex items-center gap-2 px-4 py-2 bg-orange-500 text-white rounded-lg text-sm font-semibold shadow cursor-grab hover:bg-orange-600"
      title="Drag me to your bookmarks bar"
    >
      <Bookmark size={15} /> Send to PriceBot
    </a>
  );
}

function Instructions() {
  const { products } = useData();
  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <h3 className="font-semibold text-slate-800">1. Install the button (once)</h3>
        <p className="text-sm text-slate-600">
          Show your bookmarks bar (<kbd className="px-1 bg-slate-100 rounded">Ctrl</kbd>+<kbd className="px-1 bg-slate-100 rounded">Shift</kbd>+<kbd className="px-1 bg-slate-100 rounded">B</kbd>),
          then drag this button onto it:
        </p>
        <BookmarkletLink />
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
        <h3 className="font-semibold text-slate-800">2. Capture prices</h3>
        <ol className="text-sm text-slate-600 list-decimal pl-5 space-y-1">
          <li>Search for the product on Shopee in your normal Chrome (links below).</li>
          <li>When the results show, click <strong>Send to PriceBot</strong> in your bookmarks bar.</li>
          <li>It scrolls the page to load every listing, then opens a PriceBot tab. Check the product and click <strong>Save</strong>.</li>
          <li>For more results, go to page 2 on Shopee and click the button again. It adds to the same capture.</li>
        </ol>
        {products.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {products.map((p) => (
              <a
                key={p.id}
                href={shopeeSearchUrl(p.keyword)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-slate-200 rounded-lg text-slate-600 hover:bg-orange-50 hover:border-orange-300 hover:text-orange-700"
              >
                Search “{p.keyword}” <ExternalLink size={11} />
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function CaptureReview({ payload, onDone }) {
  const { products, reload } = useData();
  const keyword = payload.keyword.trim();
  const match = useMemo(() => {
    const k = keyword.toLowerCase();
    return products.find((p) => p.keyword.toLowerCase() === k) ?? products.find((p) => p.name.toLowerCase() === k);
  }, [products, keyword]);

  const [choice, setChoice] = useState(null); // null = follow the automatic match
  const target = choice ?? (match ? String(match.id) : NEW);
  const [newName, setNewName] = useState(keyword);
  const [newPrice, setNewPrice] = useState('');
  const [merge, setMerge] = useState(payload.page > 1);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState(null);

  const prices = payload.items.map((i) => parsePrice(i.price)).filter(Boolean).sort((a, b) => a - b);

  async function save() {
    setSaving(true);
    setErr(null);
    try {
      let pid = Number(target);
      if (target === NEW) {
        const created = await api.createProduct({
          name: newName.trim() || keyword || 'Untitled product',
          keyword: keyword || newName.trim(),
          myPrice: newPrice === '' ? null : Math.round(Number(newPrice)),
        });
        pid = created.id;
      }
      const res = await api.capture(pid, { items: payload.items, merge });
      await reload();
      onDone(res);
    } catch (e) {
      setErr(e.message);
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-orange-200 p-5 space-y-4">
        <div>
          <h3 className="font-semibold text-slate-800">
            {payload.items.length} listings captured{keyword && <> for “{keyword}”</>}
            {payload.page > 1 && <span className="text-slate-400 font-normal"> · page {payload.page}</span>}
          </h3>
          {prices.length > 0 && (
            <p className="text-sm text-slate-500">
              {formatRp(prices[0])} – {formatRp(prices.at(-1))} · median {formatRp(prices[Math.floor(prices.length / 2)])}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Save to product</span>
            <select
              value={target}
              onChange={(e) => setChoice(e.target.value)}
              className="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
            >
              {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              <option value={NEW}>+ New product…</option>
            </select>
          </label>
          {target === NEW && (
            <>
              <label className="block">
                <span className="text-xs font-medium text-slate-600">Product name</span>
                <input value={newName} onChange={(e) => setNewName(e.target.value)} className="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600">My price (Rp, optional)</span>
                <input type="number" min="0" step="1000" value={newPrice} onChange={(e) => setNewPrice(e.target.value)} className="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
              </label>
            </>
          )}
        </div>

        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={merge} onChange={(e) => setMerge(e.target.checked)} className="w-4 h-4 accent-indigo-600" />
          Add to this product's capture from the last 30 minutes (use for page 2, 3…)
        </label>

        {err && <p className="text-sm text-red-600">{err}</p>}
        <button
          onClick={save}
          disabled={saving}
          className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm hover:bg-indigo-700 disabled:opacity-60"
        >
          <Save size={14} /> {saving ? 'Saving...' : 'Save'}
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="text-xs text-slate-500 bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="text-left px-5 py-2">Listing</th>
              <th className="text-right px-4 py-2">Price</th>
              <th className="text-left px-4 py-2">Sold</th>
              <th className="text-left px-4 py-2">Location</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {payload.items.map((it, i) => (
              <tr key={i}>
                <td className="px-5 py-2 max-w-md truncate" title={it.name}>
                  {it.url ? <a href={it.url} target="_blank" rel="noreferrer" className="hover:text-indigo-600">{it.name}</a> : it.name}
                  {it.badge && <span className="ml-2 text-xs text-slate-400">{it.badge}</span>}
                </td>
                <td className="px-4 py-2 text-right whitespace-nowrap">{formatRp(parsePrice(it.price))}</td>
                <td className="px-4 py-2 text-slate-500 whitespace-nowrap">{it.sold ?? '—'}</td>
                <td className="px-4 py-2 text-slate-500 whitespace-nowrap">{it.location ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Saved({ result, onAgain }) {
  const p = result.product;
  return (
    <div className="bg-white rounded-xl border border-emerald-200 p-6 space-y-3">
      <div className="flex items-center gap-2 text-emerald-700 font-semibold">
        <CheckCircle size={18} />
        Saved {result.added} listing{result.added !== 1 ? 's' : ''} to {p.name}
        {result.merged && <span className="font-normal text-slate-500">({result.totalInRun} in this capture)</span>}
      </div>
      <div className="flex items-center gap-4 text-sm text-slate-600">
        <span>Lowest relevant listing: <strong>{formatRp(p.lowestComp)}</strong></span>
        <span>My price: <strong>{formatRp(p.myPrice)}</strong></span>
        <StatusBadge status={p.status} />
      </div>
      <div className="flex gap-2 pt-1">
        <Link to="/products" className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm hover:bg-indigo-700">View products</Link>
        <button onClick={() => window.close()} className="px-4 py-2 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50">
          Close tab & go back to Shopee
        </button>
        <button onClick={onAgain} className="px-4 py-2 text-sm text-slate-500 hover:text-slate-700">Capture instructions</button>
      </div>
    </div>
  );
}

export default function Capture() {
  const [payload, setPayload] = useState(() => readCapturePayload());
  const [result, setResult] = useState(null);

  useEffect(() => {
    // The bookmarklet reopens this named tab with a new hash for each capture.
    const onHash = () => {
      const p = readCapturePayload();
      if (p) { setPayload(p); setResult(null); }
    };
    window.addEventListener('hashchange', onHash);
    if (window.location.hash) history.replaceState(null, '', window.location.pathname);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  return (
    <div>
      <TopBar title="Capture Prices" subtitle="Send Shopee search results from your own browser" />
      <div className="p-6 space-y-5">
        {!payload && !result && (
          <div className="flex items-start gap-3 bg-orange-50 border border-orange-200 rounded-xl px-5 py-3 text-sm text-orange-800">
            <MousePointerClick size={18} className="mt-0.5 shrink-0" />
            <span>
              You browse Shopee yourself, so there are no captcha problems. PriceBot only reads the results page you're looking at,
              when you click the button.
            </span>
          </div>
        )}
        {result ? (
          <Saved result={result} onAgain={() => { setResult(null); setPayload(null); }} />
        ) : payload ? (
          <CaptureReview payload={payload} onDone={(r) => { setResult(r); setPayload(null); }} />
        ) : (
          <Instructions />
        )}
      </div>
    </div>
  );
}
