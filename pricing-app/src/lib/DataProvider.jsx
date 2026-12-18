import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';
import { DataContext } from './dataContext';

const IDLE_POLL_MS = 15000;
const BUSY_POLL_MS = 2000;

export default function DataProvider({ children }) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [scrape, setScrape] = useState({ state: 'idle', queued: [], log: [], recentRuns: [] });
  const lastRunId = useRef(undefined);
  const pollNow = useRef(() => {});
  const apiDown = useRef(false);

  const reload = useCallback(async () => {
    try {
      setProducts(await api.products());
      setError(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // Poll scraper status; reload products whenever a new scrape run is saved.
  useEffect(() => {
    let timer;
    let cancelled = false;
    async function poll() {
      clearTimeout(timer);
      let busy = false;
      try {
        const s = await api.scrapeStatus();
        if (cancelled) return;
        setScrape(s);
        busy = s.state !== 'idle' || s.queued.length > 0;
        const newest = s.recentRuns[0]?.id ?? null;
        if (apiDown.current || (lastRunId.current !== undefined && newest !== lastRunId.current)) reload();
        apiDown.current = false;
        lastRunId.current = newest;
      } catch (e) {
        apiDown.current = true;
        setError(e.message);
      }
      if (!cancelled) timer = setTimeout(poll, busy ? BUSY_POLL_MS : apiDown.current ? 3000 : IDLE_POLL_MS);
    }
    pollNow.current = poll;
    reload();
    poll();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [reload]);

  const startScrape = useCallback(async (productIds, pages = 2) => {
    const res = await api.scrape({ productIds, pages });
    setScrape((s) => ({ ...s, ...res.status }));
    setTimeout(() => pollNow.current(), 500);
    return res;
  }, []);

  const stopScrape = useCallback(async () => {
    const s = await api.stopScrape();
    setScrape((prev) => ({ ...prev, ...s }));
    setTimeout(() => pollNow.current(), 500);
  }, []);

  const busy = scrape.state !== 'idle' || scrape.queued.length > 0;

  return (
    <DataContext.Provider value={{ products, setProducts, loading, error, reload, scrape, busy, startScrape, stopScrape }}>
      {children}
    </DataContext.Provider>
  );
}
