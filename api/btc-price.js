import { json, runNodeHandler } from "./_form-utils.js";

const CACHE_CONTROL = "public, s-maxage=60, stale-while-revalidate=120";
const FETCH_TIMEOUT_MS = 4500;
const USER_AGENT = "ProofOfConference/2.0 (+https://www.proofofconference.com)";

let lastGood = null;

export async function GET() {
  try {
    const quote = await loadQuote();
    if (quote) {
      lastGood = quote;
      return priceResponse(quote);
    }
    if (lastGood) return priceResponse(lastGood);
    return priceResponse(emptyQuote());
  } catch {
    if (lastGood) return priceResponse(lastGood);
    return priceResponse(emptyQuote());
  }
}

export default async function handler(req, res) {
  if (typeof Request !== "undefined" && req instanceof Request) {
    if (req.method === "GET" || req.method === "HEAD") return GET();
    return methodNotAllowed();
  }
  const method = String(req.method || "GET").toUpperCase();
  await runNodeHandler(req, res, method === "GET" || method === "HEAD" ? GET : methodNotAllowed);
}

function methodNotAllowed() {
  return json(405, { ok: false, error: "Use GET to read the Bitcoin price." }, { Allow: "GET, HEAD" });
}

function priceResponse(body) {
  return json(200, body, { "Cache-Control": CACHE_CONTROL });
}

function emptyQuote() {
  return {
    priceUsd: null,
    change24hPct: null,
    updatedAt: new Date().toISOString(),
  };
}

async function loadQuote() {
  const sources = [fromKraken, fromCoinbase, fromCoinGecko, fromMempool];
  for (const source of sources) {
    try {
      const quote = await source();
      if (isValidPrice(quote?.priceUsd)) {
        return {
          priceUsd: roundPrice(quote.priceUsd),
          change24hPct: isValidChange(quote.change24hPct) ? roundChange(quote.change24hPct) : null,
          updatedAt: new Date().toISOString(),
        };
      }
    } catch {
      // Try the next public source.
    }
  }
  return null;
}

async function fromKraken() {
  const [ticker, ohlc] = await Promise.all([
    fetchJson("https://api.kraken.com/0/public/Ticker?pair=XBTUSD"),
    fetchJson("https://api.kraken.com/0/public/OHLC?pair=XBTUSD&interval=60").catch(() => null),
  ]);

  if (Array.isArray(ticker?.error) && ticker.error.length) {
    throw new Error("Kraken ticker error");
  }

  const pair = firstPair(ticker?.result);
  const priceUsd = Number(pair?.c?.[0]);
  if (!isValidPrice(priceUsd)) throw new Error("Kraken price missing");

  return {
    priceUsd,
    change24hPct: changeFromKrakenOhlc(ohlc, priceUsd),
  };
}

async function fromCoinbase() {
  const stats = await fetchJson("https://api.exchange.coinbase.com/products/BTC-USD/stats");
  const priceUsd = Number(stats?.last);
  const open = Number(stats?.open);
  if (!isValidPrice(priceUsd)) throw new Error("Coinbase price missing");
  return {
    priceUsd,
    change24hPct: isValidPrice(open) ? ((priceUsd - open) / open) * 100 : null,
  };
}

async function fromCoinGecko() {
  const data = await fetchJson(
    "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd&include_24hr_change=true",
  );
  const priceUsd = Number(data?.bitcoin?.usd);
  const change24hPct = Number(data?.bitcoin?.usd_24h_change);
  if (!isValidPrice(priceUsd)) throw new Error("CoinGecko price missing");
  return {
    priceUsd,
    change24hPct: isValidChange(change24hPct) ? change24hPct : null,
  };
}

async function fromMempool() {
  const data = await fetchJson("https://mempool.space/api/v1/prices");
  const priceUsd = Number(data?.USD);
  if (!isValidPrice(priceUsd)) throw new Error("Mempool price missing");
  return { priceUsd, change24hPct: null };
}

function changeFromKrakenOhlc(ohlc, priceUsd) {
  if (!ohlc || (Array.isArray(ohlc.error) && ohlc.error.length)) return null;
  const candles = firstPair(ohlc.result);
  if (!Array.isArray(candles) || candles.length < 2) return null;

  const target = Math.floor(Date.now() / 1000) - 24 * 60 * 60;
  let chosen = candles[0];
  for (const candle of candles) {
    if (!Array.isArray(candle)) continue;
    if (Number(candle[0]) <= target) chosen = candle;
    else break;
  }

  const then = Number(chosen?.[1] ?? chosen?.[4]);
  if (!isValidPrice(then)) return null;
  return ((priceUsd - then) / then) * 100;
}

function firstPair(result) {
  if (!result || typeof result !== "object") return null;
  const key = Object.keys(result).find((name) => name !== "last");
  return key ? result[key] : null;
}

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": USER_AGENT,
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Upstream ${response.status}`);
  }
  return response.json();
}

function isValidPrice(value) {
  return Number.isFinite(value) && value > 0;
}

function isValidChange(value) {
  return Number.isFinite(value);
}

function roundPrice(value) {
  return Math.round(value * 100) / 100;
}

function roundChange(value) {
  return Math.round(value * 100) / 100;
}
