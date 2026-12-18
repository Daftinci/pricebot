/*
 * "Send to PriceBot" bookmarklet.
 *
 * Runs on a Shopee search page in the user's own browser (the user does the browsing; nothing is
 * automated on Shopee's side). It scrolls to load the lazy listings, reads them the same way
 * shopee-scraper/scraper.py does, and opens the PriceBot /capture page with the data in the URL
 * hash (the hash never leaves the browser and avoids Shopee's CSP / cross-origin limits).
 */

function sendToPriceBot(APP) {
  (async () => {
    if (!/(^|\.)shopee\.co\.id$/.test(location.hostname)) {
      alert('PriceBot: open a Shopee (shopee.co.id) search results page first.');
      return;
    }
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    let lastHeight = -1;
    for (let i = 0; i < 40; i++) {
      window.scrollBy(0, 800);
      await sleep(300);
      const h = document.documentElement.scrollHeight;
      if (window.scrollY + window.innerHeight >= h - 10) {
        if (h === lastHeight) break;
        lastHeight = h;
      }
    }
    window.scrollTo(0, 0);

    const linkSel = 'a[href*="-i."]';
    let cards = Array.from(document.querySelectorAll('li[data-sqe="item"]'));
    if (!cards.length) {
      cards = Array.from(new Set(Array.from(document.querySelectorAll(linkSel)).map((a) => a.closest('li') || a)));
    }
    const lines = (el) => (el.innerText || '').split('\n').map((s) => s.trim()).filter(Boolean);
    const items = [];
    const seen = new Set();
    for (const card of cards) {
      const a = card.matches && card.matches(linkSel) ? card : card.querySelector(linkSel);
      if (!a) continue;
      const url = a.href.split('?')[0];
      if (seen.has(url)) continue;
      const text = lines(card);

      let name = (a.getAttribute('aria-label') || '').replace(/^(View product|Lihat produk):\s*/i, '').trim();
      if (!name) {
        const img = card.querySelector('img[alt]:not([alt="flag-label"])');
        name = (img && img.alt.trim()) || text.find((s) => s.length > 15 && !/^Rp/i.test(s)) || '';
      }

      const priceDiv = card.querySelector('[class*="items-baseline"]');
      let price = priceDiv ? priceDiv.innerText.replace(/\s+/g, '') : '';
      if (!/\d/.test(price)) {
        const m = text.join(' ').match(/Rp\s?[\d.]+/);
        price = m ? m[0].replace(/\s/g, '') : '';
      }
      if (!price) continue;

      const discEl = card.querySelector('[aria-label^="-"]');
      const discount = discEl ? discEl.getAttribute('aria-label').trim() : (text.find((s) => /^-\d{1,2}%$/.test(s)) || null);
      const sold = text.find((s) => /terjual|sold/i.test(s)) || null;
      const locEl = card.querySelector('[aria-label^="location-"]');
      const location = locEl ? locEl.getAttribute('aria-label').replace('location-', '').trim() : null;
      const badgeImg = card.querySelector('img[alt="flag-label"]');
      let badge = null;
      if (badgeImg) {
        const src = badgeImg.getAttribute('src') || '';
        badge = src.includes('7c9110f78e069acbced7') ? 'Mall Ori' : src.includes('a425c915798471b33e5d') ? 'Star Seller' : null;
      }

      seen.add(url);
      items.push({ name, price, discount, sold, location, badge, url });
    }

    if (!items.length) {
      alert('PriceBot: no product listings found on this page.\nIf Shopee is showing a captcha, solve it, wait for the results, then click again.');
      return;
    }
    const params = new URLSearchParams(location.search);
    const payload = {
      v: 1,
      items,
      keyword: params.get('keyword') || '',
      page: Number(params.get('page') || 0) + 1,
      pageUrl: location.href.split('#')[0],
    };
    window.open(APP + '/capture#' + encodeURIComponent(JSON.stringify(payload)), 'pricebot-capture');
  })();
}

export function buildBookmarklet(appOrigin = window.location.origin) {
  const code = `(${sendToPriceBot.toString()})(${JSON.stringify(appOrigin)});`;
  return `javascript:${encodeURIComponent(code)}`;
}

export function readCapturePayload(hash = window.location.hash) {
  if (!hash || hash.length < 2) return null;
  try {
    const data = JSON.parse(decodeURIComponent(hash.slice(1)));
    if (data && data.v === 1 && Array.isArray(data.items)) return data;
  } catch {
    /* not a capture link */
  }
  return null;
}

export const shopeeSearchUrl = (keyword) => `https://shopee.co.id/search?keyword=${encodeURIComponent(keyword)}`;
