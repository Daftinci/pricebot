"""PriceBot API: stores Shopee scrape results in SQLite and serves them to pricing-app.

Run:  venv\\Scripts\\python.exe -m uvicorn api:app --port 8000
"""
import json
import os
import queue
import sqlite3
import statistics
import threading
import time
import traceback
from contextlib import asynccontextmanager, contextmanager
from datetime import datetime, timedelta
from typing import Optional

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

import scraper

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.environ.get("PRICEBOT_DB", os.path.join(BASE_DIR, "pricebot.db"))
LOGIN_TIMEOUT = 5 * 60          # seconds to wait for a manual Shopee login
RELEVANT_FLOOR = 0.7            # without bounds, ignore listings under 70% of the median price
ALERT_MARGIN = 0.05             # "alert" when my price is >5% above the lowest relevant listing
COMPETITORS_SHOWN = 10


# ================================================================ database

SCHEMA = """
CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    keyword TEXT NOT NULL,
    sku TEXT DEFAULT '',
    category TEXT DEFAULT 'Uncategorized',
    my_price INTEGER,
    min_valid_price INTEGER,
    max_valid_price INTEGER,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS scrape_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    started_at TEXT NOT NULL,
    finished_at TEXT,
    status TEXT NOT NULL,           -- running | done | failed
    item_count INTEGER DEFAULT 0,
    error TEXT
);
CREATE TABLE IF NOT EXISTS listings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id INTEGER NOT NULL REFERENCES scrape_runs(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    name TEXT, price INTEGER, price_text TEXT, discount TEXT,
    sold INTEGER, sold_text TEXT, location TEXT, badge TEXT, url TEXT
);
CREATE INDEX IF NOT EXISTS idx_listings_run ON listings(run_id);
CREATE INDEX IF NOT EXISTS idx_runs_product ON scrape_runs(product_id, started_at);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
"""

DEFAULT_SETTINGS = {
    "schedule_enabled": "false",
    "schedule_interval_minutes": "360",
    "schedule_pages": "2",
    "schedule_last_run": "",
}


def now_iso():
    return datetime.now().isoformat(timespec="seconds")


@contextmanager
def db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db():
    with db() as conn:
        conn.executescript(SCHEMA)
        cols = {r["name"] for r in conn.execute("PRAGMA table_info(scrape_runs)")}
        if "source" not in cols:  # scraper | capture | import
            conn.execute("ALTER TABLE scrape_runs ADD COLUMN source TEXT DEFAULT 'scraper'")
        for k, v in DEFAULT_SETTINGS.items():
            conn.execute("INSERT OR IGNORE INTO settings(key, value) VALUES (?, ?)", (k, v))


def get_settings(conn):
    return {r["key"]: r["value"] for r in conn.execute("SELECT key, value FROM settings")}


def set_setting(conn, key, value):
    conn.execute("INSERT OR REPLACE INTO settings(key, value) VALUES (?, ?)", (key, str(value)))


def insert_listings(conn, run_id, product_id, items):
    conn.executemany(
            "INSERT INTO listings(run_id, product_id, name, price, price_text, discount, sold, sold_text, "
            "location, badge, url) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            [
                (run_id, product_id, it.get("name"), scraper.parse_price(it.get("price")), it.get("price"),
                 it.get("discount"), scraper.parse_sold(it.get("sold")), it.get("sold"),
                 it.get("location"), it.get("badge"), it.get("url"))
                for it in items
            ],
        )


def store_run(product_id, items, started_at=None, status="done", error=None, finished_at=None, source="scraper"):
    with db() as conn:
        cur = conn.execute(
            "INSERT INTO scrape_runs(product_id, started_at, finished_at, status, item_count, error, source) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            (product_id, started_at or now_iso(), finished_at or now_iso(), status, len(items), error, source),
        )
        run_id = cur.lastrowid
        insert_listings(conn, run_id, product_id, items)
        return run_id


# ================================================================ shaping data for the app

def relevant(listings, lo, hi):
    """Listings that count as real competitors for this product."""
    priced = [l for l in listings if l["price"]]
    if lo is None and hi is None and priced:
        lo = RELEVANT_FLOOR * statistics.median(l["price"] for l in priced)
    return [l for l in priced if (lo is None or l["price"] >= lo) and (hi is None or l["price"] <= hi)]


def product_status(my_price, lowest):
    if my_price is None or lowest is None:
        return "active"
    if my_price <= lowest:
        return "winning"
    if my_price > lowest * (1 + ALERT_MARGIN):
        return "alert"
    return "active"


def serialize_product(conn, p):
    lo, hi = p["min_valid_price"], p["max_valid_price"]
    runs = conn.execute(
        "SELECT * FROM scrape_runs WHERE product_id = ? AND status = 'done' ORDER BY started_at",
        (p["id"],),
    ).fetchall()

    # price history: lowest relevant price per day (last 30 days)
    by_day = {}
    cutoff = (datetime.now() - timedelta(days=30)).isoformat()
    for r in runs:
        if r["started_at"] < cutoff:
            continue
        rel = relevant(conn.execute("SELECT * FROM listings WHERE run_id = ?", (r["id"],)).fetchall(), lo, hi)
        if rel:
            prices = [l["price"] for l in rel]
            by_day[r["started_at"][:10]] = {"lowestComp": min(prices), "medianComp": int(statistics.median(prices))}
    history = [{"date": d, "myPrice": p["my_price"], **v} for d, v in sorted(by_day.items())]

    latest = runs[-1] if runs else None
    competitors, lowest, total_listings = [], None, 0
    if latest:
        all_l = conn.execute("SELECT * FROM listings WHERE run_id = ?", (latest["id"],)).fetchall()
        total_listings = len(all_l)
        rel = sorted(relevant(all_l, lo, hi), key=lambda l: l["price"])
        if rel:
            lowest = rel[0]["price"]
        competitors = [
            {
                "id": l["id"], "shop": "Shopee", "name": l["name"], "price": l["price"],
                "url": l["url"], "inStock": True, "badge": l["badge"], "sold": l["sold"],
                "soldText": l["sold_text"], "location": l["location"], "discount": l["discount"],
            }
            for l in rel[:COMPETITORS_SHOWN]
        ]

    return {
        "id": p["id"],
        "name": p["name"],
        "keyword": p["keyword"],
        "sku": p["sku"] or "",
        "category": p["category"] or "Uncategorized",
        "myPrice": p["my_price"],
        "minValidPrice": lo,
        "maxValidPrice": hi,
        "lowestComp": lowest,
        "status": product_status(p["my_price"], lowest),
        "lastUpdated": latest["finished_at"] if latest else None,
        "listingsScraped": total_listings,
        "competitors": competitors,
        "priceHistory": history,
    }


def get_product(conn, pid):
    p = conn.execute("SELECT * FROM products WHERE id = ?", (pid,)).fetchone()
    if not p:
        raise HTTPException(404, "Product not found")
    return p


# ================================================================ scrape worker (one Chrome at a time)

class ScrapeWorker:
    def __init__(self):
        self.jobs = queue.Queue()
        self.lock = threading.Lock()
        self.state = "idle"           # idle | starting | waiting_for_login | captcha | scraping
        self.current = None           # product name being scraped
        self.queued_ids = []
        self.last_error = None
        self.log = []
        threading.Thread(target=self._loop, daemon=True).start()

    def _log(self, msg):
        with self.lock:
            self.log.append(f"{datetime.now():%H:%M:%S}  {msg}")
            self.log = self.log[-200:]

    def _status(self, s):
        prev = self.state
        if s in ("waiting_for_login", "captcha", "scraping"):
            self.state = s
        if s == prev:
            return
        if s == "waiting_for_login":
            self._log("Not logged in — please log in to Shopee in the Chrome window that opened.")
        elif s == "session_expired":
            self._log("Saved Shopee session expired.")
        elif s == "logged_in":
            self._log("Login detected, session saved.")

    def enqueue(self, product_ids, pages):
        with self.lock:
            new = [pid for pid in product_ids if pid not in self.queued_ids]
            self.queued_ids.extend(new)
        if new:
            self.jobs.put((new, pages))
        return new

    def stop(self):
        """Cancel the running scrape and drop everything queued."""
        while True:
            try:
                self.jobs.get_nowait()
            except queue.Empty:
                break
        with self.lock:
            self.queued_ids = []
        if self.state != "idle":
            scraper.request_stop()
            self._log("Stopping…")

    def snapshot(self):
        with self.lock:
            return {
                "state": self.state,
                "current": self.current,
                "queued": list(self.queued_ids),
                "lastError": self.last_error,
                "log": list(self.log[-50:]),
            }

    def _loop(self):
        while True:
            ids, pages = self.jobs.get()
            scraper.reset_stop()
            with db() as conn:
                rows = conn.execute(
                    f"SELECT id, name, keyword FROM products WHERE id IN ({','.join('?' * len(ids))})", ids
                ).fetchall()
            products = {r["id"]: r for r in rows}
            order = [pid for pid in ids if pid in products]
            self.state, self.last_error = "starting", None
            done = set()
            try:
                keywords = [products[pid]["keyword"] for pid in order]
                started = now_iso()
                for i, (_, items) in enumerate(scraper.scrape_many(
                    keywords, max_pages=pages, login_timeout=LOGIN_TIMEOUT,
                    on_status=self._status, log=self._log,
                )):
                    pid = order[i]
                    self.current = products[pid]["name"]
                    store_run(pid, items, started_at=started)
                    self._log(f"Saved {len(items)} listings for '{products[pid]['name']}'.")
                    done.add(pid)
                    with self.lock:
                        self.queued_ids = [q for q in self.queued_ids if q != pid]
                    started = now_iso()
                    if i + 1 < len(order):
                        self.current = products[order[i + 1]]["name"]
            except scraper.Cancelled:
                self._log("Scrape stopped by user.")
            except Exception as e:
                self.last_error = str(e) or e.__class__.__name__
                self._log(f"Scrape failed: {self.last_error}")
                traceback.print_exc()
                for pid in order:
                    if pid not in done:
                        store_run(pid, [], status="failed", error=self.last_error)
            finally:
                with self.lock:
                    self.queued_ids = [q for q in self.queued_ids if q not in ids]
                self.state, self.current = "idle", None


worker = None


def scheduler_loop():
    while True:
        try:
            with db() as conn:
                s = get_settings(conn)
                if s["schedule_enabled"] == "true":
                    last = s["schedule_last_run"]
                    due = not last or datetime.now() - datetime.fromisoformat(last) >= timedelta(
                        minutes=int(s["schedule_interval_minutes"]))
                    if due:
                        ids = [r["id"] for r in conn.execute("SELECT id FROM products")]
                        if ids:
                            worker.enqueue(ids, int(s["schedule_pages"]))
                            worker._log(f"Scheduled scrape started for {len(ids)} product(s).")
                        set_setting(conn, "schedule_last_run", now_iso())
        except Exception:
            traceback.print_exc()
        time.sleep(30)


# ================================================================ API

@asynccontextmanager
async def lifespan(_app):
    global worker
    init_db()
    worker = ScrapeWorker()
    threading.Thread(target=scheduler_loop, daemon=True).start()
    yield


app = FastAPI(title="PriceBot API", lifespan=lifespan)


class ProductIn(BaseModel):
    name: str = Field(min_length=1)
    keyword: Optional[str] = None
    sku: str = ""
    category: str = "Uncategorized"
    myPrice: Optional[int] = Field(default=None, ge=0)
    minValidPrice: Optional[int] = Field(default=None, ge=0)
    maxValidPrice: Optional[int] = Field(default=None, ge=0)


class ProductPatch(BaseModel):
    name: Optional[str] = None
    keyword: Optional[str] = None
    sku: Optional[str] = None
    category: Optional[str] = None
    myPrice: Optional[int] = Field(default=None, ge=0)
    minValidPrice: Optional[int] = Field(default=None, ge=0)
    maxValidPrice: Optional[int] = Field(default=None, ge=0)


class ScrapeIn(BaseModel):
    pages: int = Field(default=2, ge=1, le=5)
    productIds: Optional[list[int]] = None


class ScheduleIn(BaseModel):
    enabled: Optional[bool] = None
    intervalMinutes: Optional[int] = Field(default=None, ge=15)
    pages: Optional[int] = Field(default=None, ge=1, le=5)


FIELD_MAP = {"name": "name", "keyword": "keyword", "sku": "sku", "category": "category",
             "myPrice": "my_price", "minValidPrice": "min_valid_price", "maxValidPrice": "max_valid_price"}


@app.get("/api/products")
def list_products():
    with db() as conn:
        return [serialize_product(conn, p) for p in conn.execute("SELECT * FROM products ORDER BY id")]


@app.post("/api/products", status_code=201)
def create_product(body: ProductIn):
    with db() as conn:
        cur = conn.execute(
            "INSERT INTO products(name, keyword, sku, category, my_price, min_valid_price, max_valid_price, created_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (body.name.strip(), (body.keyword or body.name).strip(), body.sku, body.category or "Uncategorized",
             body.myPrice, body.minValidPrice, body.maxValidPrice, now_iso()),
        )
        return serialize_product(conn, get_product(conn, cur.lastrowid))


@app.patch("/api/products/{pid}")
def update_product(pid: int, body: ProductPatch):
    changes = body.model_dump(exclude_unset=True)
    with db() as conn:
        get_product(conn, pid)
        for key, value in changes.items():
            if key in ("name", "keyword") and not (value or "").strip():
                raise HTTPException(422, f"{key} cannot be empty")
            conn.execute(f"UPDATE products SET {FIELD_MAP[key]} = ? WHERE id = ?", (value, pid))
        return serialize_product(conn, get_product(conn, pid))


@app.delete("/api/products/{pid}", status_code=204)
def delete_product(pid: int):
    with db() as conn:
        get_product(conn, pid)
        conn.execute("DELETE FROM products WHERE id = ?", (pid,))


@app.post("/api/scrape")
def start_scrape(body: ScrapeIn):
    with db() as conn:
        if body.productIds is None:
            ids = [r["id"] for r in conn.execute("SELECT id FROM products ORDER BY id")]
        else:
            ids = [r["id"] for r in conn.execute(
                f"SELECT id FROM products WHERE id IN ({','.join('?' * len(body.productIds))})", body.productIds
            )] if body.productIds else []
    if not ids:
        raise HTTPException(400, "No products to scrape. Add a product first.")
    queued = worker.enqueue(ids, body.pages)
    return {"queued": queued, "status": worker.snapshot()}


class CaptureItem(BaseModel):
    name: Optional[str] = None
    price: Optional[str] = None
    discount: Optional[str] = None
    sold: Optional[str] = None
    location: Optional[str] = None
    badge: Optional[str] = None
    url: Optional[str] = None


class CaptureIn(BaseModel):
    items: list[CaptureItem] = Field(min_length=1, max_length=1000)
    merge: bool = True


CAPTURE_MERGE_MINUTES = 30


def _listing_key(url, name):
    return (url or "").split("?")[0] or f"name:{name}"


@app.post("/api/products/{pid}/capture")
def capture(pid: int, body: CaptureIn):
    """Listings captured by the 'Send to PriceBot' bookmarklet from the user's own browser.

    With merge=True, a capture within 30 min of the previous capture for this product is added
    to it (e.g. page 1 then page 2 of the same search), skipping listings already saved.
    """
    items = [i.model_dump() for i in body.items if i.name or i.price]
    with db() as conn:
        get_product(conn, pid)
        last = conn.execute(
            "SELECT * FROM scrape_runs WHERE product_id = ? AND status = 'done' ORDER BY started_at DESC, id DESC LIMIT 1",
            (pid,),
        ).fetchone()
        cutoff = (datetime.now() - timedelta(minutes=CAPTURE_MERGE_MINUTES)).isoformat(timespec="seconds")
        if body.merge and last and last["source"] == "capture" and last["finished_at"] >= cutoff:
            seen = {_listing_key(r["url"], r["name"])
                    for r in conn.execute("SELECT url, name FROM listings WHERE run_id = ?", (last["id"],))}
            new = []
            for it in items:
                k = _listing_key(it["url"], it["name"])
                if k not in seen:
                    seen.add(k)
                    new.append(it)
            insert_listings(conn, last["id"], pid, new)
            conn.execute("UPDATE scrape_runs SET finished_at = ?, item_count = item_count + ? WHERE id = ?",
                         (now_iso(), len(new), last["id"]))
            run_id, added, merged = last["id"], len(new), True
        else:
            run_id, added, merged = None, len(items), False
    if run_id is None:
        run_id = store_run(pid, items, source="capture")
    with db() as conn:
        total = conn.execute("SELECT item_count FROM scrape_runs WHERE id = ?", (run_id,)).fetchone()[0]
        return {"runId": run_id, "added": added, "merged": merged, "totalInRun": total,
                "product": serialize_product(conn, get_product(conn, pid))}


@app.post("/api/scrape/stop")
def stop_scrape():
    worker.stop()
    return worker.snapshot()


@app.get("/api/scrape/status")
def scrape_status():
    with db() as conn:
        runs = conn.execute(
            "SELECT r.*, p.name AS product_name FROM scrape_runs r JOIN products p ON p.id = r.product_id "
            "ORDER BY r.id DESC LIMIT 20"
        ).fetchall()
    return {**worker.snapshot(), "recentRuns": [dict(r) for r in runs]}


@app.get("/api/schedule")
def get_schedule():
    with db() as conn:
        s = get_settings(conn)
        count = conn.execute("SELECT COUNT(*) FROM products").fetchone()[0]
    last = s["schedule_last_run"] or None
    nxt = None
    if s["schedule_enabled"] == "true":
        nxt = (datetime.fromisoformat(last) + timedelta(minutes=int(s["schedule_interval_minutes"]))).isoformat(
            timespec="seconds") if last else now_iso()
    return {
        "shop": "Shopee",
        "enabled": s["schedule_enabled"] == "true",
        "intervalMinutes": int(s["schedule_interval_minutes"]),
        "pages": int(s["schedule_pages"]),
        "lastRun": last,
        "nextRun": nxt,
        "productsTracked": count,
    }


@app.patch("/api/schedule")
def update_schedule(body: ScheduleIn):
    with db() as conn:
        if body.enabled is not None:
            set_setting(conn, "schedule_enabled", "true" if body.enabled else "false")
            if body.enabled:
                # first scheduled run happens one interval from now, not immediately
                set_setting(conn, "schedule_last_run", now_iso())
        if body.intervalMinutes is not None:
            set_setting(conn, "schedule_interval_minutes", body.intervalMinutes)
        if body.pages is not None:
            set_setting(conn, "schedule_pages", body.pages)
    return get_schedule()


# ================================================================ CLI: import an earlier scrape

def import_json(path, name, keyword=None, my_price=None):
    """Seed the database from a JSON file written by scraper.py."""
    init_db()
    with open(path, encoding="utf-8") as f:
        items = json.load(f)
    stamp = os.path.basename(path).rsplit("_", 2)[-2:]
    try:
        started = datetime.strptime("_".join(stamp).split(".")[0], "%Y%m%d_%H%M%S").isoformat()
    except ValueError:
        started = now_iso()
    with db() as conn:
        row = conn.execute("SELECT id FROM products WHERE name = ?", (name,)).fetchone()
        if row:
            pid = row["id"]
        else:
            pid = conn.execute(
                "INSERT INTO products(name, keyword, category, my_price, created_at) VALUES (?, ?, ?, ?, ?)",
                (name, keyword or name, "Electronics", my_price, now_iso()),
            ).lastrowid
    store_run(pid, items, started_at=started, finished_at=started, source="import")
    print(f"Imported {len(items)} listings into product #{pid} '{name}'.")


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser(description="Import a scraper.py JSON file into the PriceBot database")
    ap.add_argument("json_file")
    ap.add_argument("--name", required=True, help="product name in the app")
    ap.add_argument("--keyword", help="Shopee search keyword (default: name)")
    ap.add_argument("--my-price", type=int, help="your selling price in Rupiah")
    a = ap.parse_args()
    import_json(a.json_file, a.name, a.keyword, a.my_price)
