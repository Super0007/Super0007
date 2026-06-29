const DEPOSIT_ADDRESS = "0xa3396Eb44386F96f24562d8cF33100e49994F952";
const STORAGE_KEY = "supertrade_state_v1";
const state = loadState();
let currentMode = "Long";

function loadState() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) return JSON.parse(saved);
  return {
    currentUser: null,
    users: {},
    signals: {},
    settings: { maintenanceMessage: "Markets operating normally", telegramUrl: "https://t.me/supertrade_support" },
    market: seedMarket(),
  };
}

function saveState() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
function money(v) { return `$${Number(v || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; }
function todayKey() { return new Date().toISOString().slice(0, 10); }
function ukNow() {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date());
  return { hour: Number(parts.find(p => p.type === "hour").value), minute: Number(parts.find(p => p.type === "minute").value) };
}
function minutesNow() { const t = ukNow(); return t.hour * 60 + t.minute; }
function isTradingWindow() { const m = minutesNow(); return (m >= 540 && m <= 660) || (m >= 900 && m <= 1020); }
function sessionName() { return minutesNow() < 720 ? "morning" : "evening"; }
function activeSignal() { return state.signals[`${todayKey()}_${sessionName()}`]; }
function rateFor(amount) {
  if (amount >= 4999) return .05;
  if (amount >= 2500) return .045;
  if (amount >= 500) return .04;
  return .035;
}
function getUser() { return state.users[state.currentUser]; }
function toast(message) {
  const el = document.getElementById("toast");
  el.textContent = message;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2600);
}
function validHash(hash) { return /^0x[a-fA-F0-9]{12,}$/.test(hash.trim()); }

function createUser(username, email, refCode) {
  const isAdmin = username.toLowerCase() === "admin";
  const code = username.replace(/[^a-z0-9]/gi, "").toUpperCase().slice(0, 10) || `ST${Date.now()}`;
  const user = {
    id: username.toLowerCase(), username, email, code, isAdmin,
    main: isAdmin ? 100 : 0, trading: 0, withdrawable: isAdmin ? 100 : 0,
    firstTradeAt: null, lastWithdrawalDate: null, deposits: [], transfers: [], withdrawals: [], trades: [],
    uplines: resolveUplines(refCode), downlines: []
  };
  state.users[user.id] = user;
  user.uplines.forEach((id, idx) => {
    if (state.users[id]) state.users[id].downlines.push({ id: user.id, level: idx + 1 });
  });
  return user;
}

function resolveUplines(refCode) {
  if (!refCode) return [];
  const refUser = Object.values(state.users).find(u => u.code === refCode.trim().toUpperCase());
  if (!refUser) return [];
  return [refUser.id, ...refUser.uplines].slice(0, 3);
}

function isLocked(user) {
  if (!user.firstTradeAt) return false;
  return Date.now() - new Date(user.firstTradeAt).getTime() < 15 * 24 * 60 * 60 * 1000;
}

function addUplineRewards(user, amount, type, earning = 0) {
  const depositRates = [.05, .03, .01];
  const commissionRates = [.02, .01, .005];
  user.uplines.forEach((id, i) => {
    const up = state.users[id];
    if (!up) return;
    const bonus = type === "deposit" ? amount * depositRates[i] : earning * commissionRates[i];
    up.main += bonus;
    up.withdrawable += bonus;
  });
}

function render() {
  const user = getUser();
  document.body.classList.toggle("is-admin", Boolean(user?.isAdmin));
  document.getElementById("authPanel").style.display = user ? "none" : "grid";
  if (!user) return;
  document.getElementById("welcomeName").textContent = user.username;
  document.getElementById("mainBalance").textContent = money(user.main);
  document.getElementById("tradingBalance").textContent = money(user.trading);
  document.getElementById("withdrawableBalance").textContent = money(user.withdrawable);
  document.getElementById("tradeAvailable").textContent = money(user.trading);
  document.getElementById("openTrades").textContent = user.trades.filter(t => t.status === "Open").length;
  document.getElementById("closedTrades").textContent = user.trades.filter(t => t.status === "Closed").length;
  document.getElementById("totalTrades").textContent = user.trades.length;
  document.getElementById("activeTrades").textContent = user.trades.filter(t => t.status === "Open").length;
  document.getElementById("totalProfit").textContent = money(user.trades.reduce((s, t) => s + t.profit, 0));
  document.getElementById("lockCountdown").textContent = lockText(user);
  document.getElementById("tradeStatus").textContent = isTradingWindow() ? "Signal window open" : "Outside signal window";
  document.getElementById("nextSession").textContent = nextSessionText();
  document.getElementById("referralLink").value = `${location.origin}${location.pathname}?ref=${user.code}`;
  document.getElementById("profileSummary").textContent = `${user.username} · ${user.email} · Deposit wallet ${DEPOSIT_ADDRESS}`;
  renderHistory(user);
  renderDownlines(user);
  renderFaq();
}

function lockText(user) {
  if (!user.firstTradeAt) return "Not started";
  const end = new Date(new Date(user.firstTradeAt).getTime() + 15 * 24 * 60 * 60 * 1000);
  const remaining = end - Date.now();
  if (remaining <= 0) return "Unlocked";
  const days = Math.floor(remaining / 86400000);
  const hours = Math.floor((remaining % 86400000) / 3600000);
  return `${days}d ${hours}h`;
}

function nextSessionText() {
  const m = minutesNow();
  if (m < 540) return "Next trading countdown 09:00 UK";
  if (m <= 660) return "Current session closes 11:00 UK";
  if (m < 900) return "Next trading countdown 15:00 UK";
  if (m <= 1020) return "Current session closes 17:00 UK";
  return "Next trading countdown tomorrow 09:00 UK";
}

function renderHistory(user) {
  const box = document.getElementById("orderHistory");
  box.innerHTML = user.trades.length ? "" : `<div class="list-item"><span>No trades yet</span><strong>Waiting</strong></div>`;
  user.trades.slice().reverse().forEach(t => box.insertAdjacentHTML("beforeend", `<div class="list-item"><span>${t.date} · ${t.mode} · ${t.code}</span><strong>${money(t.profit)}</strong></div>`));
}
function renderDownlines(user) {
  const box = document.getElementById("downlineList");
  box.innerHTML = user.downlines.length ? "" : `<div class="list-item"><span>No downlines connected</span><strong>Referral locked</strong></div>`;
  user.downlines.forEach(d => box.insertAdjacentHTML("beforeend", `<div class="list-item"><span>${state.users[d.id]?.username || d.id}</span><strong>Level ${d.level}</strong></div>`));
}
function renderFaq() {
  const faqs = [
    ["Minimums", "Minimum deposit is $10, minimum trade amount is $20, and minimum withdrawal is $10."],
    ["Trading sessions", "Signals are used from 09:00-11:00 UK and 15:00-17:00 UK. Missed sessions do not earn."],
    ["First-time lock", "New first-time traders have capital and session earnings locked in the trading account for 15 days."],
    ["Wallets", "Main account holds deposits and bonuses. Trading account holds funds available for copy trades."],
    ["Withdrawals", "Withdrawable main account funds can be requested once daily from 08:00 to 21:00 UK. Requests over $1000 need admin review."]
  ];
  document.getElementById("faqList").innerHTML = faqs.map(f => `<div class="faq-item"><strong>${f[0]}</strong><span>${f[1]}</span></div>`).join("");
}

function seedMarket() {
  return ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT"].map((s, i) => ({ symbol: s, price: 420 + i * 937, change: (Math.random() * 2 - .8).toFixed(2) }));
}
function drawMarket() {
  const c = document.getElementById("marketCanvas"); if (!c) return;
  const ctx = c.getContext("2d"); const w = c.width; const h = c.height;
  ctx.clearRect(0, 0, w, h); ctx.strokeStyle = "rgba(255,250,240,.08)";
  for (let x = 0; x < w; x += 60) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  for (let y = 0; y < h; y += 45) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  let y = h * .55; ctx.strokeStyle = "#d6a84d"; ctx.lineWidth = 3; ctx.beginPath();
  for (let x = 0; x < w; x += 18) { y += (Math.random() - .48) * 18; y = Math.max(40, Math.min(h - 40, y)); x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
  ctx.stroke();
  document.getElementById("tickerTape").innerHTML = state.market.map(m => `<span>${m.symbol}</span> ${money(m.price + Math.random() * 5)} ${m.change}%`).join(" ");
}

document.addEventListener("click", e => {
  const nav = e.target.closest(".nav-link");
  if (nav) {
    document.querySelectorAll(".nav-link").forEach(b => b.classList.toggle("active", b.dataset.page === nav.dataset.page));
    document.querySelectorAll(".page").forEach(p => p.classList.toggle("active", p.id === nav.dataset.page));
    document.getElementById("pageTitle").textContent = nav.textContent;
  }
  const copy = e.target.closest("[data-copy]");
  if (copy) navigator.clipboard.writeText(copy.dataset.copy).then(() => toast("Wallet address copied"));
});

document.getElementById("togglePassword").onclick = () => {
  const input = document.getElementById("password");
  input.type = input.type === "password" ? "text" : "password";
};
document.getElementById("authForm").onsubmit = e => {
  e.preventDefault();
  const username = document.getElementById("username").value.trim();
  const email = document.getElementById("email").value.trim();
  const ref = document.getElementById("refCode").value.trim() || new URLSearchParams(location.search).get("ref");
  state.currentUser = username.toLowerCase();
  if (!state.users[state.currentUser]) createUser(username, email, ref);
  saveState(); render(); toast(`Welcome ${username}`);
};
document.getElementById("depositForm").onsubmit = e => {
  e.preventDefault(); const user = getUser(); const amount = Number(depositAmount.value); const hash = depositHash.value;
  if (amount < 10) return toast("Minimum deposit is $10");
  if (!validHash(hash)) return toast("Invalid or unmatched on-chain hash");
  const bonus = amount * .03; user.main += amount + bonus; user.withdrawable += bonus; user.deposits.push({ amount, hash, date: new Date().toISOString() });
  addUplineRewards(user, amount, "deposit"); saveState(); render(); toast("Recharge approved and bonus added");
};
document.getElementById("transferForm").onsubmit = e => {
  e.preventDefault(); const user = getUser(); const amount = Number(transferAmount.value);
  if (transferDirection.value === "mainToTrading") { if (amount > user.main) return toast("Amount exceeds main account"); user.main -= amount; user.trading += amount; }
  else { if (isLocked(user)) return toast("Trading account transfer is locked"); if (amount > user.trading) return toast("Amount exceeds trading account"); user.trading -= amount; user.main += amount; user.withdrawable += amount; }
  saveState(); render(); toast("Transfer completed");
};
document.getElementById("withdrawForm").onsubmit = e => {
  e.preventDefault(); const user = getUser(); const amount = Number(withdrawAmount.value); const m = minutesNow();
  if (amount < 10) return toast("Minimum withdrawal is $10");
  if (m < 480 || m > 1260) return toast("Withdrawals open from 08:00 to 21:00 UK");
  if (user.lastWithdrawalDate === todayKey()) return toast("Only one withdrawal is allowed per day");
  if (amount > user.withdrawable || amount > user.main) return toast("Amount exceeds withdrawable balance");
  user.withdrawable -= amount; user.main -= amount; user.lastWithdrawalDate = todayKey();
  user.withdrawals.push({ amount, address: withdrawAddress.value, status: amount > 1000 ? "Admin review" : "On-chain approved", date: new Date().toISOString() });
  saveState(); render(); toast(amount > 1000 ? "Withdrawal sent for admin approval" : "Withdrawal approved on chain");
};
document.querySelectorAll(".mode").forEach(b => b.onclick = () => { currentMode = b.dataset.mode; document.querySelectorAll(".mode").forEach(x => x.classList.toggle("active", x === b)); });
document.getElementById("maxTrade").onclick = () => { tradeAmount.value = getUser()?.trading || 0; };
document.getElementById("tradeForm").onsubmit = e => {
  e.preventDefault(); const user = getUser(); const amount = Number(tradeAmount.value); const sig = activeSignal();
  if (!isTradingWindow()) return toast("Trading code is only valid during signal times");
  if (!sig || signalCode.value.trim().toUpperCase() !== sig.code || currentMode !== sig.direction) return toast("Invalid code");
  if (amount < 20) return toast("Minimum trading amount is $20");
  if (amount > user.trading) return toast("Amount exceeds available trading balance");
  if (!user.firstTradeAt) user.firstTradeAt = new Date().toISOString();
  const profit = amount * rateFor(amount) / 2;
  user.trading += profit;
  if (!isLocked(user)) { user.main += profit; user.withdrawable += profit; }
  const trade = { date: new Date().toLocaleString(), amount, code: sig.code, mode: currentMode, status: "Closed", profit };
  user.trades.push(trade); addUplineRewards(user, amount, "commission", profit); saveState(); render(); toast("Trade matched and closed successfully");
};
document.getElementById("adminSignalForm").onsubmit = e => {
  e.preventDefault();
  const date = adminSignalDate.value || todayKey(); const session = adminSignalSession.value;
  const code = `ST-${session.slice(0, 3).toUpperCase()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  state.signals[`${date}_${session}`] = { code, direction: adminSignalDirection.value, date, session };
  generatedSignal.textContent = code; saveState(); toast("Signal assigned");
};
document.getElementById("copySignal").onclick = () => navigator.clipboard.writeText(generatedSignal.textContent).then(() => toast("Signal copied"));
document.getElementById("copyReferral").onclick = () => navigator.clipboard.writeText(referralLink.value).then(() => toast("Referral link copied"));
document.getElementById("adminConfigForm").onsubmit = e => { e.preventDefault(); state.settings.maintenanceMessage = maintenanceMessage.value; state.settings.telegramUrl = telegramUrl.value; saveState(); toast("Platform controls saved"); };
function signOut() { state.currentUser = null; saveState(); location.reload(); }
document.getElementById("signOutBtn").onclick = signOut;
document.getElementById("mineSignOut").onclick = signOut;

adminSignalDate.value = todayKey();
setInterval(() => {
  const t = ukNow(); document.getElementById("ukTime").textContent = `UK ${String(t.hour).padStart(2, "0")}:${String(t.minute).padStart(2, "0")}`;
  drawMarket(); render();
}, 2500);
render(); drawMarket();
