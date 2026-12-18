const rp = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const rpShort = new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 });

export function formatRp(value) {
  return value == null ? '—' : rp.format(value);
}

/** Compact form for chart axes: "Rp14,9 jt" */
export function formatRpShort(value) {
  return value == null ? '' : `Rp${rpShort.format(value)}`;
}

export function timeAgo(iso, now = Date.now()) {
  if (!iso) return 'never';
  const diff = Math.max(0, now - new Date(iso).getTime());
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60}m ago`;
  return `${Math.floor(h / 24)}d ago`;
}


/** Alerts derived from current product status (same thresholds as the API). */
export function buildAlerts(products) {
  const order = { danger: 0, info: 1, success: 2 };
  return products
    .filter((p) => p.myPrice != null && p.lowestComp != null)
    .map((p) => {
      const pct = ((p.myPrice - p.lowestComp) / p.lowestComp) * 100;
      const cheapest = p.competitors[0];
      const base = { id: `${p.id}-${p.lastUpdated}`, productId: p.id, product: p.name, time: p.lastUpdated, url: cheapest?.url };
      if (p.status === 'alert') {
        return { ...base, type: 'danger', message: `Price is ${pct.toFixed(1)}% above the lowest Shopee listing (${formatRp(p.lowestComp)}).` };
      }
      if (p.status === 'winning') {
        return { ...base, type: 'success', message: `At or below the lowest Shopee listing (${formatRp(p.lowestComp)}).` };
      }
      return { ...base, type: 'info', message: `Within 5% of the lowest Shopee listing (${formatRp(p.lowestComp)}).` };
    })
    .sort((a, b) => order[a.type] - order[b.type]);
}

/** Average my price vs lowest competitor per day, across products that have data that day. */
export function averageTrend(products) {
  const days = {};
  for (const p of products) {
    for (const h of p.priceHistory) {
      const d = (days[h.date] ??= { my: [], comp: [] });
      if (h.myPrice != null) d.my.push(h.myPrice);
      if (h.lowestComp != null) d.comp.push(h.lowestComp);
    }
  }
  const avg = (a) => (a.length ? Math.round(a.reduce((s, v) => s + v, 0) / a.length) : null);
  return Object.entries(days)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, d]) => {
      const myAvg = avg(d.my);
      const compAvg = avg(d.comp);
      return { date: date.slice(5), myAvg, compAvg, gap: myAvg != null && compAvg != null ? myAvg - compAvg : null };
    });
}
