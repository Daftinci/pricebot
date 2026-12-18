import csv
import json
import os
import pickle
import random
import re
import sys
import threading
import time
from datetime import datetime
from urllib.parse import quote_plus

import undetected_chromedriver as uc
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC

SHOPEE_URL = "https://shopee.co.id"
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
COOKIES_FILE = os.path.join(BASE_DIR, "cookies.pkl")
# Persistent Chrome profile: same browser every run, so Shopee login/device trust survives between runs.
PROFILE_DIR = os.path.join(BASE_DIR, "chrome-profile")
HUMAN_TIMEOUT = 5 * 60  # seconds to wait for the user to log in or solve a captcha
DEFAULT_CHROME_VERSION = 159


class LoginTimeout(Exception):
    pass


class VerificationTimeout(Exception):
    pass


class Cancelled(Exception):
    pass


# Set by request_stop() (e.g. the app's Stop button); every delay checks it, so a run stops within seconds.
_STOP = threading.Event()


def request_stop():
    _STOP.set()


def reset_stop():
    _STOP.clear()


def _sleep(seconds):
    if _STOP.wait(seconds):
        raise Cancelled("Stopped by user.")


def _noop(_msg):
    pass


def human_delay(min_ms=800, max_ms=2000):
    _sleep(random.uniform(min_ms / 1000, max_ms / 1000))


# ---------------------------------------------------------------- parsing

def parse_price(text):
    """'Rp14.929.000' -> 14929000. For ranges ('Rp1.000-Rp2.000') takes the lower bound."""
    if not text:
        return None
    first = re.split(r"\s*-\s*(?=Rp)", text)[0]
    digits = re.sub(r"[^\d]", "", first)
    return int(digits) if digits else None


def parse_sold(text):
    """'39 Terjual' -> 39, '10RB+ Terjual' -> 10000, '1,2rb terjual' -> 1200, '2JT+ sold' -> 2000000."""
    if not text:
        return None
    m = re.search(r"([\d.,]+)\s*(rb|k|jt|m)?", text, re.IGNORECASE)
    if not m:
        return None
    num = m.group(1)
    suffix = (m.group(2) or "").lower()
    if suffix:
        num = float(num.replace(",", "."))
        mult = 1000 if suffix in ("rb", "k") else 1_000_000
        return int(num * mult)
    return int(re.sub(r"[^\d]", "", num) or 0)


# ---------------------------------------------------------------- browser helpers

def detect_chrome_version():
    """Major version of the installed Chrome, so chromedriver matches it."""
    env = os.environ.get("CHROME_VERSION")
    if env and env.isdigit():
        return int(env)
    if sys.platform == "win32":
        try:
            import winreg
            for root in (winreg.HKEY_CURRENT_USER, winreg.HKEY_LOCAL_MACHINE):
                try:
                    with winreg.OpenKey(root, r"Software\Google\Chrome\BLBeacon") as key:
                        version, _ = winreg.QueryValueEx(key, "version")
                        return int(version.split(".")[0])
                except OSError:
                    continue
        except Exception:
            pass
    return DEFAULT_CHROME_VERSION


def dismiss_popups(driver):
    try:
        close_selectors = [
            "button.shopee-popup__close-btn",
            "[class*='close-btn']",
            "[aria-label='Close']",
            "button[class*='close']",
        ]
        for selector in close_selectors:
            els = driver.find_elements(By.CSS_SELECTOR, selector)
            for el in els:
                if el.is_displayed():
                    el.click()
                    human_delay(400, 800)
                    break
    except Exception:
        pass


def scroll_to_load(driver, scrolls=5):
    for _ in range(scrolls):
        distance = random.randint(400, 800)
        driver.execute_script(f"window.scrollBy(0, {distance})")
        human_delay(600, 1200)


def is_logged_in(driver) -> bool:
    selectors = [
        "[class*='navbar__username']",
        "[class*='stardust-avatar']",
        "[class*='user-info']",
        "[class*='account--']",
    ]
    for selector in selectors:
        try:
            els = driver.find_elements(By.CSS_SELECTOR, selector)
            for el in els:
                if el.is_displayed():
                    return True
        except Exception:
            pass
    return False


def is_blocked(driver) -> bool:
    """True when Shopee shows a captcha / traffic-verification page instead of content."""
    try:
        url = driver.current_url.lower()
        if "/verify/" in url or "captcha" in url:
            return True
        for selector in ("iframe[src*='captcha']", "[class*='captcha']", "[id*='captcha']"):
            for el in driver.find_elements(By.CSS_SELECTOR, selector):
                if el.is_displayed():
                    return True
    except Exception:
        pass
    return False


def wait_for_human_verification(driver, on_status, log, timeout=HUMAN_TIMEOUT, interactive=False):
    """If a captcha is showing, wait for the user to solve it in the browser window. Never solves it itself."""
    if not is_blocked(driver):
        return
    on_status("captcha")
    log("Shopee is showing a captcha/verification. Please solve it in the Chrome window.")
    if interactive:
        input("Solve the captcha in the browser, then press Enter... ")
    deadline = time.time() + timeout
    while time.time() < deadline:
        if not is_blocked(driver):
            log("Verification passed, continuing.")
            on_status("scraping")
            human_delay(2000, 3500)
            return
        _sleep(3)
    raise VerificationTimeout(f"Captcha was not solved within {timeout // 60} minutes.")


def save_cookies(driver):
    cookies = driver.get_cookies()
    with open(COOKIES_FILE, "wb") as f:
        pickle.dump(cookies, f)


def load_cookies(driver):
    if not os.path.exists(COOKIES_FILE):
        return False
    with open(COOKIES_FILE, "rb") as f:
        cookies = pickle.load(f)
    for cookie in cookies:
        try:
            driver.add_cookie(cookie)
        except Exception:
            pass
    return True


def manual_login(driver):
    """Interactive (terminal) login: the user presses Enter when done."""
    print("\n" + "=" * 65)
    print("  LOGIN REQUIRED")
    print("=" * 65)
    print("A browser window is open. Please log in to your Shopee account.")
    print("Once you are fully logged in, come back here and press Enter.")
    print("=" * 65)

    for attempt in range(2):
        input("\nPress Enter once you have logged in... ")
        if is_logged_in(driver):
            break
        if attempt == 0:
            print("  Could not confirm login. Please make sure you are logged in and try again.")
        else:
            print("  Warning: could not confirm login status, but continuing anyway.")

    save_cookies(driver)
    print(f"Session saved to {COOKIES_FILE} — you won't need to log in next time.")


def wait_for_login(driver, timeout, on_status):
    """Non-interactive login: poll the open browser until the user has logged in."""
    on_status("waiting_for_login")
    deadline = time.time() + timeout
    while time.time() < deadline:
        on_status("captcha" if is_blocked(driver) else "waiting_for_login")
        if is_logged_in(driver):
            save_cookies(driver)
            on_status("logged_in")
            return
        _sleep(3)
    raise LoginTimeout(f"Not logged in to Shopee within {timeout // 60} minutes.")


def load_or_login(driver, login_timeout=None, on_status=_noop):
    if load_cookies(driver):
        driver.refresh()
        human_delay(2000, 3500)
        if is_logged_in(driver):
            on_status("session_loaded")
            return
        on_status("session_expired")
        os.remove(COOKIES_FILE)

    if login_timeout is None:
        manual_login(driver)
    else:
        wait_for_login(driver, login_timeout, on_status)


def search_via_searchbar(driver, keyword: str) -> bool:
    search_selectors = [
        "input[class*='search-bar__input']",
        "input[placeholder*='Cari']",
        "input[placeholder*='Search']",
        "input[type='search']",
        "input[name='keyword']",
    ]
    for selector in search_selectors:
        try:
            els = driver.find_elements(By.CSS_SELECTOR, selector)
            for el in els:
                if el.is_displayed():
                    el.click()
                    human_delay(300, 600)
                    el.send_keys(Keys.CONTROL, "a")
                    el.send_keys(Keys.DELETE)
                    for char in keyword:
                        el.send_keys(char)
                        time.sleep(random.uniform(0.06, 0.16))
                    human_delay(400, 800)
                    el.send_keys(Keys.RETURN)
                    return True
        except Exception:
            pass
    return False


EXTRACT_JS = """
    const results = [];
    const cards = document.querySelectorAll('li[data-sqe="item"]');

    cards.forEach(card => {
        try {
            const productLink = card.querySelector('a[aria-label^="View product:"]');
            const name = productLink
                ? productLink.getAttribute('aria-label').replace('View product: ', '').trim()
                : null;
            const url = productLink ? productLink.href : null;

            const priceDiv = card.querySelector('[class*="items-baseline"]');
            const price = priceDiv ? priceDiv.innerText.replace(/\\s+/g, '').trim() : null;

            const discountEl = card.querySelector('[aria-label^="-"]');
            const discount = discountEl ? discountEl.getAttribute('aria-label').trim() : null;

            let sold = null;
            card.querySelectorAll('div').forEach(div => {
                if (!sold && div.childElementCount === 0) {
                    const t = div.innerText.trim();
                    if (t && (t.includes('sold') || t.includes('Terjual'))) sold = t;
                }
            });

            const locEl = card.querySelector('[aria-label^="location-"]');
            const location = locEl
                ? locEl.getAttribute('aria-label').replace('location-', '').trim()
                : null;

            const badgeImg = card.querySelector('img[alt="flag-label"]');
            let badge = null;
            if (badgeImg) {
                const src = badgeImg.getAttribute('src') || '';
                if (src.includes('7c9110f78e069acbced7')) badge = 'Mall Ori';
                else if (src.includes('a425c915798471b33e5d')) badge = 'Star Seller';
                else badge = 'Unknown';
            }

            if (name || price) results.push({ name, price, discount, sold, location, badge, url });
        } catch(e) {}
    });

    return results;
"""


def _scrape_results_pages(driver, keyword, max_pages, log, on_status=_noop, interactive=False):
    results = []
    for page_num in range(max_pages):
        if page_num > 0:
            search_url = f"{SHOPEE_URL}/search?keyword={quote_plus(keyword)}&page={page_num}"
            log(f"Scraping page {page_num + 1}: {search_url}")
            driver.get(search_url)
            human_delay(3000, 5000)
            dismiss_popups(driver)
        else:
            log("Scraping page 1 (search results)")

        wait_for_human_verification(driver, on_status, log, interactive=interactive)
        try:
            WebDriverWait(driver, 15).until(
                EC.presence_of_element_located((By.CSS_SELECTOR,
                    "[data-sqe='item'], .shopee-search-item-result__item, [class*='item-card']"
                ))
            )
        except Exception:
            log(f"No products found on page {page_num + 1}, stopping.")
            break

        scroll_to_load(driver, scrolls=6)
        items = driver.execute_script(EXTRACT_JS)

        if not items:
            log(f"Could not extract items on page {page_num + 1}.")
        else:
            log(f"Found {len(items)} products on page {page_num + 1}.")
            results.extend(items)

        if page_num < max_pages - 1:
            human_delay(3000, 5500)
    return results


def open_browser():
    options = uc.ChromeOptions()
    options.add_argument("--start-maximized")
    options.add_argument("--disable-infobars")
    options.add_argument("--lang=id-ID")
    os.makedirs(PROFILE_DIR, exist_ok=True)
    return uc.Chrome(options=options, user_data_dir=PROFILE_DIR, use_subprocess=True,
                     version_main=detect_chrome_version())


def scrape_many(keywords, max_pages=2, login_timeout=None, on_status=_noop, log=print):
    """Scrape several keywords in one browser session. Yields (keyword, items)."""
    driver = open_browser()
    try:
        log("Opening Shopee Indonesia...")
        driver.get(SHOPEE_URL)
        human_delay(2000, 3500)
        dismiss_popups(driver)
        interactive = login_timeout is None
        wait_for_human_verification(driver, on_status, log, interactive=interactive)
        load_or_login(driver, login_timeout=login_timeout, on_status=on_status)
        wait_for_human_verification(driver, on_status, log, interactive=interactive)

        for i, keyword in enumerate(keywords):
            on_status("scraping")
            log(f"Searching for: '{keyword}'...")
            if not search_via_searchbar(driver, keyword):
                log("Search bar not found, navigating directly...")
                driver.get(f"{SHOPEE_URL}/search?keyword={quote_plus(keyword)}")
            human_delay(3000, 5000)
            dismiss_popups(driver)
            yield keyword, _scrape_results_pages(driver, keyword, max_pages, log, on_status, interactive)
            if i < len(keywords) - 1:
                driver.get(SHOPEE_URL)
                human_delay(2500, 4500)
                dismiss_popups(driver)
    finally:
        driver.quit()


def scrape_shopee(keyword: str, max_pages: int = 2, login_timeout=None, on_status=_noop, log=print) -> list:
    for _, items in scrape_many([keyword], max_pages, login_timeout, on_status, log):
        return items
    return []


def save_results(results: list, keyword: str):
    if not results:
        print("\nNo results to save.")
        return

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    safe_keyword = re.sub(r"[^\w\s-]", "", keyword).replace(" ", "_")

    csv_file = os.path.join(BASE_DIR, f"shopee_{safe_keyword}_{timestamp}.csv")
    with open(csv_file, "w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(f, fieldnames=["name", "price", "discount", "sold", "location", "badge", "url"])
        writer.writeheader()
        writer.writerows(results)

    json_file = os.path.join(BASE_DIR, f"shopee_{safe_keyword}_{timestamp}.json")
    with open(json_file, "w", encoding="utf-8") as f:
        json.dump(results, f, ensure_ascii=False, indent=2)

    print(f"\nSaved {len(results)} results to:")
    print(f"  CSV  -> {csv_file}")
    print(f"  JSON -> {json_file}")


def print_preview(results: list, limit=10):
    print(f"\n{'='*88}")
    print(f"{'PRODUCT NAME':<35} {'PRICE':<12} {'DISC':<6} {'SOLD':<12} {'LOCATION':<16} {'BADGE'}")
    print(f"{'='*88}")
    for item in results[:limit]:
        name     = (item.get("name")     or "N/A")[:33]
        price    = (item.get("price")    or "N/A")[:11]
        discount = (item.get("discount") or "")[:5]
        sold     = (item.get("sold")     or "N/A")[:11]
        location = (item.get("location") or "N/A")[:15]
        badge    = (item.get("badge")    or "-")[:11]
        print(f"{name:<35} {price:<12} {discount:<6} {sold:<12} {location:<16} {badge}")
    if len(results) > limit:
        print(f"  ... and {len(results) - limit} more items")
    print(f"{'='*88}")


def main():
    print("=" * 65)
    print("  Shopee Indonesia Price Scraper")
    print("=" * 65)

    keyword = input("\nEnter product to search: ").strip()
    if not keyword:
        print("No keyword provided. Exiting.")
        sys.exit(1)

    try:
        pages_input = input("How many pages to scrape? (default: 2, max: 5): ").strip()
        max_pages = int(pages_input) if pages_input else 2
        max_pages = max(1, min(max_pages, 5))
    except ValueError:
        max_pages = 2

    print(f"\nSearching for: '{keyword}' across {max_pages} page(s)...")

    results = scrape_shopee(keyword, max_pages=max_pages)

    if results:
        print_preview(results)
        save_results(results, keyword)
    else:
        print("\nNo products were scraped.")
        print("Tips:")
        print("  - Delete cookies.pkl and log in again")
        print("  - Reduce number of pages")


if __name__ == "__main__":
    main()
