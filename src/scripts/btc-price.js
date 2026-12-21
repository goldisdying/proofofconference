const COINBASE_WS = "wss://ws-feed.exchange.coinbase.com";
const KRAKEN_WS = "wss://ws.kraken.com/v2";
const COINBASE_SUBSCRIBE = {
  type: "subscribe",
  product_ids: ["BTC-USD"],
  channels: ["ticker"],
};
const KRAKEN_SUBSCRIBE = {
  method: "subscribe",
  params: {
    channel: "ticker",
    symbol: ["BTC/USD"],
  },
};

const THROTTLE_MS = 1000;
const FLASH_MS = 500;
const FALLBACK_POLL_MS = 60000;
const CONNECT_TIMEOUT_MS = 8000;
const STALE_MS = 45000;
const BACKOFF_MIN_MS = 1000;
const BACKOFF_MAX_MS = 30000;

const btcPill = document.getElementById("btc-price");
const btcPriceEl = btcPill?.querySelector("[data-btc-price]");
const btcChangeEl = btcPill?.querySelector("[data-btc-change]");

let lastBtcQuote = null;
let lastIntegerPrice = null;
let pendingQuote = null;
let lastPaintAt = 0;
let paintTimer = null;
let flashTimer = null;
let fallbackTimer = null;
let reconnectTimer = null;
let connectTimer = null;
let staleTimer = null;
let socket = null;
let socketGen = 0;
let feed = "coinbase";
let backoffMs = BACKOFF_MIN_MS;
let wsLive = false;
let started = false;

const formatBtcPrice = (value) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);

const formatBtcChange = (value) => {
  const rounded = Math.round(value * 10) / 10;
  const sign = rounded > 0 ? "+" : "";
  return `${sign}${rounded.toFixed(1)}%`;
};

const isValidPrice = (value) => Number.isFinite(value) && value > 0;
const isValidChange = (value) => Number.isFinite(value);

const clearTimer = (id) => {
  if (id != null) window.clearTimeout(id);
  return null;
};

const flashPrice = (direction) => {
  if (!btcPriceEl || !direction) return;
  btcPriceEl.classList.remove("is-uptick", "is-downtick");
  void btcPriceEl.offsetWidth;
  btcPriceEl.classList.add(direction === "up" ? "is-uptick" : "is-downtick");
  flashTimer = clearTimer(flashTimer);
  flashTimer = window.setTimeout(() => {
    btcPriceEl.classList.remove("is-uptick", "is-downtick");
    flashTimer = null;
  }, FLASH_MS);
};

const renderBtcQuote = (quote, { flash = false } = {}) => {
  const price = Number(quote?.priceUsd);
  if (!btcPill || !btcPriceEl || !isValidPrice(price)) return false;

  const integerPrice = Math.round(price);
  btcPriceEl.textContent = formatBtcPrice(price);

  const change = Number(quote?.change24hPct);
  if (btcChangeEl && isValidChange(change)) {
    btcChangeEl.hidden = false;
    btcChangeEl.textContent = formatBtcChange(change);
    btcChangeEl.classList.toggle("is-up", change > 0);
    btcChangeEl.classList.toggle("is-down", change < 0);
  } else if (btcChangeEl && lastBtcQuote && isValidChange(Number(lastBtcQuote.change24hPct))) {
    const kept = Number(lastBtcQuote.change24hPct);
    btcChangeEl.hidden = false;
    btcChangeEl.textContent = formatBtcChange(kept);
    btcChangeEl.classList.toggle("is-up", kept > 0);
    btcChangeEl.classList.toggle("is-down", kept < 0);
  } else if (btcChangeEl) {
    btcChangeEl.hidden = true;
    btcChangeEl.textContent = "";
    btcChangeEl.classList.remove("is-up", "is-down");
  }

  if (flash && lastIntegerPrice != null && integerPrice !== lastIntegerPrice) {
    flashPrice(integerPrice > lastIntegerPrice ? "up" : "down");
  }

  btcPill.hidden = false;
  lastIntegerPrice = integerPrice;
  lastBtcQuote = {
    priceUsd: price,
    change24hPct: isValidChange(change)
      ? change
      : lastBtcQuote?.change24hPct ?? null,
  };
  return true;
};

const paintPending = () => {
  paintTimer = null;
  if (!pendingQuote) return;
  const quote = pendingQuote;
  pendingQuote = null;
  lastPaintAt = Date.now();
  renderBtcQuote(quote, { flash: true });
};

const queueLiveQuote = (quote) => {
  pendingQuote = quote;
  const wait = Math.max(0, THROTTLE_MS - (Date.now() - lastPaintAt));
  if (wait === 0) {
    paintTimer = clearTimer(paintTimer);
    paintPending();
    return;
  }
  if (paintTimer == null) {
    paintTimer = window.setTimeout(paintPending, wait);
  }
};

const refreshBtcPrice = async () => {
  try {
    const response = await fetch("/api/btc-price", { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("BTC price unavailable");
    const quote = await response.json();
    if (wsLive) return;
    if (!renderBtcQuote(quote) && lastBtcQuote) renderBtcQuote(lastBtcQuote);
  } catch {
    if (!lastBtcQuote && btcPill && !wsLive) btcPill.hidden = true;
  }
};

const stopFallbackPoll = () => {
  if (fallbackTimer == null) return;
  window.clearInterval(fallbackTimer);
  fallbackTimer = null;
};

const startFallbackPoll = () => {
  if (fallbackTimer != null || document.hidden) return;
  refreshBtcPrice();
  fallbackTimer = window.setInterval(refreshBtcPrice, FALLBACK_POLL_MS);
};

const markSocketLive = () => {
  wsLive = true;
  backoffMs = BACKOFF_MIN_MS;
  stopFallbackPoll();
  staleTimer = clearTimer(staleTimer);
  staleTimer = window.setTimeout(() => {
    staleTimer = null;
    dropSocket();
  }, STALE_MS);
};

const closeSocket = () => {
  socketGen += 1;
  connectTimer = clearTimer(connectTimer);
  staleTimer = clearTimer(staleTimer);
  wsLive = false;
  if (!socket) return;
  const current = socket;
  socket = null;
  current.onopen = null;
  current.onmessage = null;
  current.onerror = null;
  current.onclose = null;
  try {
    current.close();
  } catch {
    // Ignore close errors from already-dead sockets.
  }
};

const scheduleReconnect = (nextFeed) => {
  if (document.hidden || reconnectTimer != null) return;
  const delay = nextFeed === "kraken" && feed === "coinbase" ? 0 : backoffMs;
  if (delay > 0) {
    backoffMs = Math.min(BACKOFF_MAX_MS, backoffMs * 2);
  }
  feed = nextFeed;
  reconnectTimer = window.setTimeout(() => {
    reconnectTimer = null;
    connectSocket(feed);
  }, delay);
};

const dropSocket = () => {
  const failedFeed = feed;
  closeSocket();
  startFallbackPoll();
  if (document.hidden) return;
  if (failedFeed === "coinbase") scheduleReconnect("kraken");
  else scheduleReconnect("coinbase");
};

const handleCoinbaseMessage = (payload) => {
  if (payload?.type === "error") {
    dropSocket();
    return;
  }
  if (payload?.type !== "ticker" || payload?.product_id !== "BTC-USD") return;
  const priceUsd = Number(payload.price);
  if (!isValidPrice(priceUsd)) return;
  const open = Number(payload.open_24h);
  const change24hPct = isValidPrice(open) ? ((priceUsd - open) / open) * 100 : lastBtcQuote?.change24hPct ?? null;
  markSocketLive();
  queueLiveQuote({ priceUsd, change24hPct });
};

const handleKrakenMessage = (payload) => {
  if (payload?.method === "subscribe" && payload?.success === false) {
    dropSocket();
    return;
  }
  if (payload?.channel !== "ticker" || !Array.isArray(payload?.data)) return;
  const tick = payload.data.find((row) => row?.symbol === "BTC/USD") || payload.data[0];
  const priceUsd = Number(tick?.last);
  if (!isValidPrice(priceUsd)) return;
  const change24hPct = isValidChange(Number(tick?.change_pct))
    ? Number(tick.change_pct)
    : lastBtcQuote?.change24hPct ?? null;
  markSocketLive();
  queueLiveQuote({ priceUsd, change24hPct });
};

const connectSocket = (nextFeed) => {
  if (document.hidden || typeof WebSocket === "undefined") {
    startFallbackPoll();
    return;
  }

  closeSocket();
  feed = nextFeed;
  const gen = socketGen;
  const url = nextFeed === "kraken" ? KRAKEN_WS : COINBASE_WS;

  let next;
  try {
    next = new WebSocket(url);
  } catch {
    dropSocket();
    return;
  }

  socket = next;
  connectTimer = window.setTimeout(() => {
    if (gen !== socketGen) return;
    connectTimer = null;
    dropSocket();
  }, CONNECT_TIMEOUT_MS);

  next.addEventListener("open", () => {
    if (gen !== socketGen) return;
    connectTimer = clearTimer(connectTimer);
    try {
      next.send(JSON.stringify(nextFeed === "kraken" ? KRAKEN_SUBSCRIBE : COINBASE_SUBSCRIBE));
    } catch {
      dropSocket();
      return;
    }
    staleTimer = clearTimer(staleTimer);
    staleTimer = window.setTimeout(() => {
      if (gen !== socketGen) return;
      staleTimer = null;
      dropSocket();
    }, CONNECT_TIMEOUT_MS);
  });

  next.addEventListener("message", (event) => {
    if (gen !== socketGen) return;
    let payload;
    try {
      payload = JSON.parse(String(event.data));
    } catch {
      return;
    }
    if (nextFeed === "kraken") handleKrakenMessage(payload);
    else handleCoinbaseMessage(payload);
  });

  next.addEventListener("error", () => {
    if (gen !== socketGen) return;
    dropSocket();
  });

  next.addEventListener("close", () => {
    if (gen !== socketGen) return;
    dropSocket();
  });
};

const stopTicker = () => {
  started = false;
  reconnectTimer = clearTimer(reconnectTimer);
  paintTimer = clearTimer(paintTimer);
  pendingQuote = null;
  stopFallbackPoll();
  closeSocket();
};

const startTicker = () => {
  if (started || document.hidden) return;
  started = true;
  feed = "coinbase";
  backoffMs = BACKOFF_MIN_MS;
  refreshBtcPrice();
  connectSocket("coinbase");
};

document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopTicker();
  else startTicker();
});

if (!document.hidden) startTicker();
