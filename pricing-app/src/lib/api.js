async function request(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`;
    try {
      const data = await res.json();
      if (data.detail) detail = typeof data.detail === 'string' ? data.detail : data.detail.map((d) => d.msg).join(', ');
    } catch { /* not JSON */ }
    throw new Error(detail);
  }
  return res.status === 204 ? null : res.json();
}

export const api = {
  products: () => request('/products'),
  createProduct: (body) => request('/products', { method: 'POST', body }),
  updateProduct: (id, body) => request(`/products/${id}`, { method: 'PATCH', body }),
  deleteProduct: (id) => request(`/products/${id}`, { method: 'DELETE' }),
  scrape: (body = {}) => request('/scrape', { method: 'POST', body }),
  scrapeStatus: () => request('/scrape/status'),
  capture: (id, body) => request(`/products/${id}/capture`, { method: 'POST', body }),
  stopScrape: () => request('/scrape/stop', { method: 'POST' }),
  schedule: () => request('/schedule'),
  updateSchedule: (body) => request('/schedule', { method: 'PATCH', body }),
};
