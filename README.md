# PriceBot

Competitor price tracking for Shopee Indonesia sellers. Track your products, collect Shopee listings, and see at a glance whether your price is winning.

The pricing app (`pricing-app/`, React + Vite) shows Shopee prices that the scraper (`shopee-scraper/`) collects.

```
pricing-app  --/api (Vite proxy)-->  shopee-scraper/api.py (FastAPI, port 8000)
                                       |-- scraper.py   (Chrome + Shopee)
                                       `-- pricebot.db  (SQLite: products, scrape runs, listings)
```

## Screenshots

**Dashboard**: your price against the lowest relevant Shopee listing, with alerts.
![Dashboard](docs/screenshots/dashboard.png)

**Products**: the cheapest Shopee listings for each product, with links, your price (edited inline), and status.
![Products](docs/screenshots/products.png)

**Capture Prices**: install the "Send to PriceBot" bookmark once...
![Capture setup](docs/screenshots/capture-setup.png)

...then click it on a Shopee search page to review and save the listings.
![Capture review](docs/screenshots/capture-review.png)

**Analytics** and the **Auto Scraper** (Selenium, with schedule, live log and Stop button).
![Analytics](docs/screenshots/analytics.png)
![Auto Scraper](docs/screenshots/auto-scraper.png)

## Tech

- **Frontend:** React 19, Vite, Tailwind CSS 4, Recharts, React Router
- **Backend:** Python, FastAPI, SQLite
- **Scraper:** Selenium + undetected-chromedriver, or the bookmark button in your own browser

## Run

First time:

```
cd shopee-scraper
python -m venv venv
venv\Scripts\pip install -r requirements.txt

cd ../pricing-app
npm install
```

Then double-click `start-pricebot.bat`, or run each in its own terminal:

```
cd shopee-scraper
venv\Scripts\python.exe -m uvicorn api:app --port 8000

cd pricing-app
npm run dev        # http://localhost:5173
```

## Use: capture prices (recommended)

Shopee blocks the automated browser with captchas, so prices are captured from your own Chrome:

1. Open **Capture Prices** in the app and drag the orange **Send to PriceBot** button onto your bookmarks bar (once).
2. Search for the product on shopee.co.id in your normal Chrome (each product has a ↗ Shopee link in the app).
3. On the results page, click **Send to PriceBot**. It scrolls the page to load all listings, then opens a PriceBot tab.
4. Check which product it goes to and click **Save**. For page 2, 3…, go to that page on Shopee and click the button again
   with "Add to this product's capture" ticked.

The cheapest *relevant* listing is compared with your price:
**Winning**: you're at or below it. **Active**: within 5%. **Alert**: more than 5% above.
Listings under 70% of the median price are ignored, unless you set your own
"Ignore below / above" bounds on the product (**Edit product & filters**).

## Auto Scraper (Selenium)

The **Auto Scraper** page still runs `scraper.py` through Chrome automation, on demand or on a schedule,
with a Stop button. Shopee usually answers it with captchas; the scraper then waits for you to solve them
in its Chrome window (it never solves them itself).

## Import an old scrape

```
venv\Scripts\python.exe api.py shopee_iPhone_16_<timestamp>.json --name "iPhone 16" --my-price 14500000
```

`scraper.py` still works on its own from the command line, as before.

## Not connected yet

Automation Rules, the Settings page and the alert notification channels still use placeholder data.
Only Shopee is scraped.
