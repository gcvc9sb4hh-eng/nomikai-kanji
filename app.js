"use strict";
// 飲み会幹事 — データはこの端末の localStorage のみに保存

const KEY = "nomikai-kanji-v1";
const $app = document.getElementById("app");

const STEPS = [
  { key: "schedule", name: "日程調整", hint: "候補日を出して出欠を集め、日にちを決める", tab: "date" },
  { key: "shop", name: "お店探し", hint: "条件を決めて食べログで探し、候補を保存", tab: "shop" },
  { key: "reserve", name: "予約", hint: "食べログで予約し、予約番号を記録", tab: "shop" },
  { key: "invite", name: "案内の連絡", hint: "日時・お店・会費をLINEで案内", tab: "msg" },
  { key: "remind", name: "リマインド", hint: "キャンセル期限の前に人数確認、前日に再案内", tab: "msg" },
  { key: "first", name: "当日・1次会", hint: "集合・乾杯・会計", tab: "day" },
  { key: "second", name: "2次会", hint: "お店の確保と移動", tab: "shop" },
  { key: "collect", name: "集金・精算", hint: "会費を集め、立替を精算", tab: "fee" },
  { key: "thanks", name: "お礼・振り返り", hint: "お礼の連絡、次回へのメモ", tab: "msg" },
];
const TABS = [
  ["flow", "流れ・決定事項"], ["date", "日程"], ["people", "参加者"], ["shop", "お店・予約"],
  ["tips", "準備チェック"], ["fee", "会費・集金"], ["msg", "連絡文"], ["day", "当日"],
];
const RANKS = [
  ["boss", "上司", 1.5], ["senior", "先輩", 1.2], ["normal", "一般", 1.0], ["junior", "若手", 0.7], ["guest", "ゲスト", 0],
];
const TIPS = [
  { id: "smoke", g: "お店選び", t: "喫煙・禁煙", d: "喫煙する人がいるか確認（参加者タブで印を付けられます）。全席禁煙か、喫煙席・喫煙所があるかはお店のページか電話で確認。", ph: "例：全席禁煙・店の外に喫煙所", sum: "たばこ" },
  { id: "beer", g: "お店選び", t: "ビールの銘柄", d: "上司や取引先の好み、会社の関係で銘柄に気をつける場合も。飲み放題のプランで銘柄が変わることがあるので確認。", ph: "例：プレミアムモルツ（生）", sum: "ビール" },
  { id: "seat", g: "お店選び", t: "席の形", d: "個室か半個室か、座敷・掘りごたつ・テーブル。足の悪い人や年配の人がいれば掘りごたつかテーブルに。", ph: "例：掘りごたつの個室", sum: "席" },
  { id: "plan", g: "お店選び", t: "飲み放題の時間・ラストオーダー", d: "2時間か2.5時間か、ラストオーダーは何分前か、延長できるか。", ph: "例：2時間（LOは30分前）・延長1時間 +1,000円", sum: "飲み放題" },
  { id: "price", g: "お店選び", t: "料金の内訳", d: "税込か、サービス料・お通し代・席料が別か。会費の計算がずれる原因になりやすい。", ph: "例：税込・サービス料10%別" },
  { id: "access", g: "お店選び", t: "駅からの道", d: "駅から5分以内が理想。雨の日や遅れて来る人も迷わない場所に。", ph: "例：新橋駅 烏森口から徒歩3分", sum: "アクセス" },
  { id: "allergy", g: "予約のとき", t: "アレルギー・苦手をお店に伝える", d: "参加者タブのメモを予約時にお店へ。コースの料理を替えてもらえることも。" },
  { id: "pay", g: "予約のとき", t: "支払い方法・領収書", d: "カードやQR決済が使えるか、領収書の宛名、経費で落とすかどうか。", ph: "例：カード可・宛名は〇〇株式会社", sum: "支払い" },
  { id: "speech", g: "事前準備", t: "乾杯・締めのあいさつ役", d: "誰に頼むか決めて、本人に前もって伝えておく。", ph: "例：乾杯 部長／締め 課長", sum: "あいさつ" },
  { id: "seating", g: "事前準備", t: "席次", d: "入口から遠い奥の席（上座）に目上の人。幹事は注文や会計に動きやすい入口近くに。" },
  { id: "s2shops", g: "2次会", t: "2次会の候補を2〜3軒", d: "1次会のお店から歩いて5分以内で、予約なしでも入れそうなお店を複数押さえておく。「お店・予約」タブの④から探せます。" },
  { id: "s2call", g: "2次会", t: "2次会の空き確認", d: "1次会が終わる30分前に2次会の人数を数え、電話で空きを確認。" },
  { id: "s2budget", g: "2次会", t: "2次会の予算", d: "1人いくらまでか、上司のおごりか割り勘かを先に決めておく。", ph: "例：1人3,000円まで", sum: "2次会予算" },
  { id: "early", g: "当日", t: "15分前に着く", d: "お店に人数・コース・席を最終確認。遅れる人の連絡先も手元に。" },
  { id: "train", g: "当日", t: "終電・帰りの確認", d: "終電が早い人を把握して、2次会の時間を決める。", ph: "例：最終 23:40" },
  { id: "lost", g: "当日", t: "忘れ物の確認", d: "お開きのときに席と上着かけを見て回る。" },
];
const ATT = { "": "未回答", yes: "参加", maybe: "未定", no: "不参加" };

// ---------- データ ----------
let db = load();
function load() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && Array.isArray(d.events)) return d; } catch (e) {}
  return { events: [] };
}
function save() { localStorage.setItem(KEY, JSON.stringify(db)); }
const uid = () => Math.random().toString(36).slice(2, 9);

function newEvent(title, fromId) {
  const ev = {
    id: uid(), title: title || "飲み会", createdAt: new Date().toISOString(), finished: false,
    steps: {}, logs: [], dates: [], decidedDateId: "", people: [],
    search: { area: "", keyword: "居酒屋", date: "", time: "19:00", count: "", room: false, nomiho: false, charter: false, net: true },
    search2: { keyword: "バー" },
    tips: {},
    shops: [],
    resv: { shopId: "", datetime: "", count: "", course: "", price: "", number: "", phone: "", cancel: "", name: "", memo: "", done: false },
    resv2: { time: "", count: "", memo: "", done: false },
    weights: Object.fromEntries(RANKS.map((r) => [r[0], r[2]])),
    fee: { 1: { total: "", round: 100 }, 2: { total: "", round: 100 } },
    timeline: [],
  };
  const src = db.events.find((e) => e.id === fromId);
  if (src) {
    ev.people = src.people.map((p) => ({ ...blankPerson(p.name), rank: p.rank, allergy: p.allergy, smoker: !!p.smoker }));
    ev.search.area = src.search.area;
    ev.weights = { ...src.weights };
  }
  db.events.unshift(ev);
  save();
  return ev;
}
function blankPerson(name) {
  return { id: uid(), name, rank: "normal", a1: "", a2: "", avail: {}, allergy: "", smoker: false, paid1: false, paid2: false };
}
const findEv = (id) => db.events.find((e) => e.id === id);

// ---------- 小物 ----------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const W = ["日", "月", "火", "水", "木", "金", "土"];
function fmtDate(d) { // "2026-12-10"
  if (!d) return "";
  const t = new Date(d + "T00:00");
  return `${t.getMonth() + 1}/${t.getDate()}(${W[t.getDay()]})`;
}
function fmtDT(s) { // "2026-12-10T19:00"
  if (!s) return "";
  const [d, tm] = s.split("T");
  return fmtDate(d) + (tm ? " " + tm.slice(0, 5) : "");
}
const yen = (n) => (isFinite(n) ? Math.round(n).toLocaleString("ja-JP") + "円" : "-");
const num = (v) => { const n = Number(String(v ?? "").replace(/[,円\s]/g, "")); return isFinite(n) ? n : 0; };
function toast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg; t.classList.add("show");
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 1600);
}
function nowLocal() { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); }
function addMin(dt, m) {
  const d = new Date(dt); d.setMinutes(d.getMinutes() + m);
  return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast("コピーしました"); }
  catch (e) {
    const ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select();
    document.execCommand("copy"); ta.remove(); toast("コピーしました");
  }
}

// ---------- 派生データ ----------
const decidedDate = (ev) => ev.dates.find((d) => d.id === ev.decidedDateId);
const shopsOf = (ev, party) => ev.shops.filter((s) => (s.party || 1) === party);
const decidedShop = (ev, party) => shopsOf(ev, party).find((s) => s.status === "決定");
const attendees = (ev, party) => ev.people.filter((p) => p["a" + party] === "yes");
function eventDT(ev) {
  if (ev.resv.datetime) return ev.resv.datetime;
  const d = decidedDate(ev);
  return d ? `${d.date}T${d.time || "19:00"}` : "";
}
function feeCalc(ev, party) {
  const f = ev.fee[party];
  const people = attendees(ev, party);
  let total = num(f.total);
  if (!total && party === 1 && ev.resv.price) total = num(ev.resv.price) * people.length;
  const round = Number(f.round) || 1;
  const wsum = people.reduce((s, p) => s + (Number(ev.weights[p.rank]) || 0), 0);
  const unit = wsum ? total / wsum : 0;
  const rows = people.map((p) => {
    const w = Number(ev.weights[p.rank]) || 0;
    return { p, w, amount: w ? Math.ceil((unit * w) / round) * round : 0 };
  });
  const sum = rows.reduce((s, r) => s + r.amount, 0);
  const paid = rows.filter((r) => r.p["paid" + party]).reduce((s, r) => s + r.amount, 0);
  return { total, rows, sum, paid, diff: sum - total, autoTotal: !num(f.total) && total > 0 };
}
function stepAuto(ev, key) {
  switch (key) {
    case "schedule": { const d = decidedDate(ev); return d ? `決定：${fmtDate(d.date)} ${d.time || ""}` : `候補日 ${ev.dates.length}件`; }
    case "shop": { const s = decidedShop(ev, 1); return s ? `決定：${s.name}` : `候補 ${shopsOf(ev, 1).length}件`; }
    case "reserve": return ev.resv.done ? `予約済み${ev.resv.number ? "（No." + ev.resv.number + "）" : ""}` : "未予約";
    case "second": { const s = decidedShop(ev, 2); return s ? `${s.name}${ev.resv2.done ? "（予約済み）" : ""}` : `候補 ${shopsOf(ev, 2).length}件`; }
    case "collect": {
      const parts = [1, 2].map((n) => ({ n, c: feeCalc(ev, n) })).filter((x) => x.c.rows.length && x.c.total);
      if (!parts.length) return "会費未設定";
      const done = parts.reduce((s, x) => s + x.c.rows.filter((r) => r.p["paid" + x.n]).length, 0);
      const all = parts.reduce((s, x) => s + x.c.rows.length, 0);
      return `集金 ${done}/${all}人`;
    }
    case "first": { const n = attendees(ev, 1).length; return n ? `参加 ${n}人` : ""; }
    default: return "";
  }
}
const progress = (ev) => STEPS.filter((s) => ev.steps[s.key]?.done).length;

// ---------- 食べログ検索URL ----------
// 2026-12 にスマホ版で確認：/rstLst/ の sa（エリア）sk（キーワード）と Chk〜 の絞り込み、
// vac_net=1 のときだけ svd/svt/svps（日時・人数の空席）が効く。/rst/rstsearch/ はスマホだとトップに飛ばされる。
function tabelogUrl(s) {
  const p = new URLSearchParams();
  if (s.area) p.set("sa", s.area.trim());
  if (s.keyword) p.set("sk", s.keyword.trim());
  if (s.room) { p.set("ChkRoom", "1"); p.set("ChkSemiRoom", "1"); }
  if (s.nomiho) p.set("ChkNomihoudai", "1");
  if (s.charter) p.set("ChkCharter", "1");
  if (s.net && s.date) {
    p.set("svd", s.date.replace(/-/g, ""));
    if (s.time) p.set("svt", s.time.replace(":", ""));
    if (s.count) p.set("svps", s.count);
    p.set("vac_net", "1");
  }
  return "https://tabelog.com/rstLst/?" + p.toString();
}
function mapsUrl(s) {
  const q = [s.area, s.keyword, s.room && "個室"].filter(Boolean).join(" ");
  return "https://www.google.com/maps/search/" + encodeURIComponent(q);
}

// ---------- ルーティング ----------
function route() {
  const h = location.hash.replace(/^#\/?/, "").split("/");
  if (h[0] === "e" && findEv(h[1])) return { ev: findEv(h[1]), tab: h[2] || "flow" };
  if (h[0] === "backup") return { page: "backup" };
  if (h[0] === "r" && h[1]) return { page: "form", id: h[1] };
  return { page: "home" };
}
window.addEventListener("hashchange", () => { render(); window.scrollTo(0, 0); });

function render() {
  const r = route();
  if (r.ev) $app.innerHTML = viewEvent(r.ev, r.tab);
  else if (r.page === "backup") $app.innerHTML = viewBackup();
  else if (r.page === "form") { $app.innerHTML = viewForm(r.id); return; }
  else $app.innerHTML = viewHome();
  const tabs = document.querySelector(".tabs");
  const head = document.querySelector("header.top");
  if (tabs && head) {
    tabs.style.top = head.offsetHeight + "px";
    const on = tabs.querySelector(".on"); if (on) on.scrollIntoView({ inline: "center", block: "nearest" });
  }
  autoPull();
}

// ---------- ホーム ----------
function viewHome() {
  const active = db.events.filter((e) => !e.finished);
  const done = db.events.filter((e) => e.finished);
  const soon = [];
  const now = Date.now();
  for (const e of active) {
    const dt = eventDT(e);
    if (e.resv.cancel && new Date(e.resv.cancel) > now) soon.push({ t: e.resv.cancel, txt: `${e.title}：キャンセル・人数変更の期限`, id: e.id });
    if (dt && new Date(dt) > now - 6 * 3600e3) soon.push({ t: dt, txt: `${e.title}：開催`, id: e.id });
  }
  soon.sort((a, b) => a.t.localeCompare(b.t));
  const card = (e) => {
    const dt = eventDT(e), s = decidedShop(e, 1);
    return `<div class="list-item"><a class="ev-card" href="#/e/${e.id}">
      <div class="t">${esc(e.title)}</div>
      <div class="m">${dt ? fmtDT(dt) : "日程未定"}${s ? "・" + esc(s.name) : ""}・参加 ${attendees(e, 1).length}人</div>
      <div class="bar"><i style="width:${(progress(e) / STEPS.length) * 100}%"></i></div></a></div>`;
  };
  return `<header class="top"><h1>🍻 飲み会幹事</h1><a class="btn small sub" href="#/backup">保存・移行</a></header>
  <main>
    ${soon.length ? `<div class="card"><h2>もうすぐ</h2>${soon.map((x) => `<div class="log"><span class="when">${fmtDT(x.t)}</span><a class="what" href="#/e/${x.id}">${esc(x.txt)}</a></div>`).join("")}</div>` : ""}
    <div class="card"><h2>新しい会をつくる</h2>
      <input id="newTitle" placeholder="例：12月 忘年会">
      ${db.events.length ? `<label class="f">参加者を前の会から引き継ぐ（任意）</label>
      <select id="newFrom"><option value="">引き継がない</option>${db.events.map((e) => `<option value="${e.id}">${esc(e.title)}（${e.people.length}人）</option>`).join("")}</select>` : ""}
      <button class="wide" data-act="create">つくる</button>
    </div>
    <div class="card"><h2>進行中の会</h2>${active.length ? active.map(card).join("") : `<div class="empty">まだありません</div>`}</div>
    ${done.length ? `<div class="card"><h2>過去の会</h2>${done.map(card).join("")}</div>` : ""}
  </main>`;
}

// ---------- 会の画面 ----------
function viewEvent(ev, tab) {
  const body = { flow: tabFlow, date: tabDate, people: tabPeople, shop: tabShop, tips: tabTips, fee: tabFee, msg: tabMsg, day: tabDay }[tab] || tabFlow;
  return `<header class="top"><button class="back" data-act="home">‹</button><h1>${esc(ev.title)}</h1></header>
  <nav class="tabs">${TABS.map(([k, n]) => `<a href="#/e/${ev.id}/${k}" class="${k === tab ? "on" : ""}">${n}</a>`).join("")}</nav>
  <main data-ev="${ev.id}">${body(ev)}</main>`;
}

function summaryHTML(ev) {
  const dt = eventDT(ev), s1 = decidedShop(ev, 1), s2 = decidedShop(ev, 2);
  const f1 = feeCalc(ev, 1), f2 = feeCalc(ev, 2);
  const allergies = ev.people.filter((p) => p.allergy && p.a1 !== "no");
  const row = (k, v) => (v ? `<dt>${k}</dt><dd>${v}</dd>` : "");
  const fees = (c) => (c.rows.length && c.total ? [...new Set(c.rows.map((r) => r.amount))].sort((a, b) => b - a).map(yen).join(" / ") : "");
  const html = [
    row("日時", dt ? fmtDT(dt) : ""),
    row("お店", s1 ? (s1.url ? `<a href="${esc(s1.url)}" target="_blank" rel="noopener">${esc(s1.name)}</a>` : esc(s1.name)) : ""),
    row("予約", ev.resv.done ? `済み${ev.resv.number ? "・No." + esc(ev.resv.number) : ""}${ev.resv.count ? "・" + esc(ev.resv.count) + "名" : ""}` : ""),
    row("コース", esc(ev.resv.course)),
    row("変更期限", ev.resv.cancel ? fmtDT(ev.resv.cancel) : ""),
    row("参加", ev.people.length ? `1次会 ${attendees(ev, 1).length}人 / 2次会 ${attendees(ev, 2).length}人` : ""),
    row("1次会 会費", fees(f1)),
    row("2次会", s2 ? esc(s2.name) + (ev.resv2.time ? "・" + esc(ev.resv2.time) : "") : ""),
    row("2次会 会費", fees(f2)),
    row("食事の注意", allergies.map((p) => `${esc(p.name)}：${esc(p.allergy)}`).join("<br>")),
    ...TIPS.filter((t) => t.sum && ev.tips?.[t.id]?.memo).map((t) => row(t.sum, esc(ev.tips[t.id].memo))),
  ].join("");
  return html ? `<dl class="kv">${html}</dl>` : `<div class="empty">まだ決まったことはありません</div>`;
}

function tabFlow(ev) {
  const steps = STEPS.map((s, i) => {
    const st = ev.steps[s.key] || {};
    const auto = stepAuto(ev, s.key);
    return `<div class="step ${st.done ? "done" : ""}">
      <div class="num">${st.done ? "✓" : i + 1}</div>
      <div class="body">
        <div class="name"><label style="display:flex;align-items:center;flex:1"><input type="checkbox" data-act="step" data-key="${s.key}" ${st.done ? "checked" : ""}>${s.name}</label>
          <a class="small" href="#/e/${ev.id}/${s.tab}">開く›</a></div>
        <div class="auto">${st.done && st.at ? `${fmtDT(st.at)} 完了・` : ""}${esc(auto || s.hint)}</div>
        <textarea placeholder="やったこと・メモ" data-bind="steps.${s.key}.memo">${esc(st.memo || "")}</textarea>
      </div></div>`;
  }).join("");
  const logs = ev.logs.slice().reverse();
  return `
  <div class="card"><h2>決定事項</h2>${summaryHTML(ev)}</div>
  <div class="card"><h2>流れ（${progress(ev)}/${STEPS.length}）</h2>
    <div class="hint">終わったらチェック。チェックした日時が記録されます。</div>${steps}</div>
  <div class="card"><h2>記録</h2>
    <div class="hint">決まったこと・やったことを書き残す（日時つき）</div>
    <div class="row"><select id="logKind" class="nf" style="width:6em"><option>決定</option><option>実施</option><option>メモ</option></select>
      <input id="logText" placeholder="例：会費は1次会5,000円で確定"></div>
    <button class="wide sub" data-act="addLog">記録する</button>
    <div style="margin-top:10px">${logs.length ? logs.map((l) => `<div class="log"><span class="when">${fmtDT(l.at)}</span><span class="what"><span class="pill ${l.kind === "決定" ? "main" : l.kind === "実施" ? "ok" : ""}">${esc(l.kind)}</span> ${esc(l.text)}</span><button class="danger small" data-act="delLog" data-id="${l.id}">×</button></div>`).join("") : ""}</div>
  </div>
  <div class="card"><h2>この会の設定</h2>
    <label class="f">会の名前</label><input data-bind="title" value="${esc(ev.title)}">
    <div class="btns"><button class="sub" data-act="finish">${ev.finished ? "進行中に戻す" : "終わった会にする"}</button>
    <button class="sub" data-act="dup">この会をコピー</button></div>
    <button class="danger wide" data-act="delEvent">この会を削除</button>
  </div>`;
}

function tabDate(ev) {
  const ds = ev.dates.slice().sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const head = ds.map((d) => `<th class="${d.id === ev.decidedDateId ? "decided" : ""}">${fmtDate(d.date)}<br><small>${esc(d.time)}</small></th>`).join("");
  const sym = { o: "○", t: "△", x: "×" };
  const rows = ev.people.map((p) => `<tr><td>${esc(p.name)}</td>${ds.map((d) => {
    const v = p.avail[d.id] || "";
    return `<td class="${d.id === ev.decidedDateId ? "decided" : ""}"><button class="mark ${v}" data-act="mark" data-pid="${p.id}" data-did="${d.id}">${sym[v] || "－"}</button></td>`;
  }).join("")}</tr>`).join("");
  const count = (d, v) => ev.people.filter((p) => p.avail[d.id] === v).length;
  const foot = `<tr><td>○ / △</td>${ds.map((d) => `<td class="${d.id === ev.decidedDateId ? "decided" : ""}"><b>${count(d, "o")}</b> / ${count(d, "t")}</td>`).join("")}</tr>
    <tr><td></td>${ds.map((d) => `<td class="${d.id === ev.decidedDateId ? "decided" : ""}">${d.id === ev.decidedDateId
      ? `<button class="small sub" data-act="undecide">取消</button>`
      : `<button class="small" data-act="decide" data-id="${d.id}">決定</button>`}<br><button class="danger small" data-act="delDate" data-id="${d.id}">削除</button></td>`).join("")}</tr>`;
  const dd = decidedDate(ev);
  return `
  ${dd ? `<div class="note">決定：<b>${fmtDate(dd.date)} ${esc(dd.time)}</b></div>` : ""}
  <div class="card"><h2>候補日を追加</h2>
    <div class="row"><input type="date" id="dDate"><input type="time" id="dTime" value="19:00" class="nf" style="width:7.5em"></div>
    <button class="wide" data-act="addDate">追加</button>
    <div class="hint">候補日がそろったら「連絡文」タブで日程調整の文面をLINEに送れます。</div>
  </div>
  <div class="card"><h2>出欠表</h2>
    ${!ds.length ? `<div class="empty">候補日を追加してください</div>` : !ev.people.length ? `<div class="empty">「参加者」タブで参加者を追加すると、ここで○△×を記録できます</div>` : `
    <div class="hint">マスをタップで ○ → △ → × → － と切り替わります</div>
    <div class="scroll-x"><table class="avail"><tr><th></th>${head}</tr>${rows}${foot}</table></div>`}
  </div>`;
}

function tabPeople(ev) {
  const n = (k, v) => ev.people.filter((p) => p[k] === v).length;
  const opts = (sel) => Object.entries(ATT).map(([k, v]) => `<option value="${k}" ${sel === k ? "selected" : ""}>${v}</option>`).join("");
  const list = ev.people.map((p) => `<div class="list-item">
    <div class="row"><input data-bind="people.#${p.id}.name" value="${esc(p.name)}">
      <select class="nf" style="width:5.5em" data-bind="people.#${p.id}.rank" data-rr>${RANKS.map((r) => `<option value="${r[0]}" ${p.rank === r[0] ? "selected" : ""}>${r[1]}</option>`).join("")}</select>
      <button class="danger nf" data-act="delPerson" data-id="${p.id}">×</button></div>
    <div class="grid2"><div><label class="f">1次会</label><select data-bind="people.#${p.id}.a1" data-rr>${opts(p.a1)}</select></div>
      <div><label class="f">2次会</label><select data-bind="people.#${p.id}.a2" data-rr>${opts(p.a2)}</select></div></div>
    <label class="f">アレルギー・苦手なもの</label><input data-bind="people.#${p.id}.allergy" value="${esc(p.allergy)}" placeholder="例：えび、生もの">
    <div class="checks"><label><input type="checkbox" data-bind="people.#${p.id}.smoker" ${p.smoker ? "checked" : ""}>たばこを吸う</label>${p.answerId ? `<span class="pill ok">本人が入力</span>` : ""}</div>
    ${p.comment ? `<div class="hint">ひとこと：${esc(p.comment)}</div>` : ""}
  </div>`).join("");
  return `
  ${shareCardHTML(ev)}
  <div class="card"><h2>人数</h2><dl class="kv">
    <dt>1次会</dt><dd>参加 <b>${n("a1", "yes")}</b>人・未定 ${n("a1", "maybe")}・不参加 ${n("a1", "no")}・未回答 ${n("a1", "")}</dd>
    <dt>2次会</dt><dd>参加 <b>${n("a2", "yes")}</b>人・未定 ${n("a2", "maybe")}・不参加 ${n("a2", "no")}・未回答 ${n("a2", "")}</dd></dl></div>
  <div class="card"><h2>参加者を追加</h2>
    <textarea id="pNames" placeholder="名前を入力（改行や「、」で区切ると複数まとめて追加）" style="min-height:44px"></textarea>
    <button class="wide" data-act="addPeople">追加</button></div>
  <div class="card"><h2>参加者（${ev.people.length}人）</h2>
    <div class="hint">右の区分は会費の傾斜に使います（「会費・集金」タブで倍率を変更できます）</div>
    ${list || `<div class="empty">まだいません</div>`}</div>`;
}

function shopList(ev, party) {
  const ss = shopsOf(ev, party);
  if (!ss.length) return `<div class="empty">候補はまだありません</div>`;
  return ss.map((s) => `<div class="list-item">
    <div class="row"><b style="flex:1">${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>` : esc(s.name)}</b>
      <span class="pill nf ${s.status === "決定" ? "ok" : s.status === "見送り" ? "ng" : ""}">${s.status}</span></div>
    ${s.memo ? `<div class="hint" style="white-space:pre-wrap">${esc(s.memo)}</div>` : ""}
    <div class="btns" style="margin-top:6px">${["候補", "決定", "見送り"].map((st) => `<button class="small ${s.status === st ? "" : "sub"}" data-act="shopStatus" data-id="${s.id}" data-st="${st}">${st}</button>`).join("")}
      <button class="danger small nf" data-act="delShop" data-id="${s.id}">削除</button></div></div>`).join("");
}
function shopAddForm(party) {
  return `<h3>候補を追加</h3>
    <input id="sName${party}" placeholder="お店の名前">
    <input id="sUrl${party}" placeholder="食べログのURL（共有ボタンでコピーして貼り付け）" style="margin-top:6px">
    <input id="sMemo${party}" placeholder="メモ（予算・個室・駅から何分 など）" style="margin-top:6px">
    <button class="wide sub" data-act="addShop" data-party="${party}">候補に保存</button>`;
}
function tabShop(ev) {
  const s = ev.search;
  const dd = decidedDate(ev);
  if (!s.date && dd) s.date = dd.date;
  if (!s.count && attendees(ev, 1).length) s.count = String(attendees(ev, 1).length);
  const shop1 = decidedShop(ev, 1);
  const r = ev.resv;
  return `
  <div class="note">食べログには外部から予約できる仕組み（公開API）がなく、自動で予約すると利用規約に反するおそれがあります。そのためこのアプリでは<b>条件を入れて食べログの検索を開く → 気になるお店を保存 → 予約は食べログで行う → 予約内容をここに記録</b>、という流れにしています。</div>
  <div class="card"><h2>① 条件を入れて探す</h2>
    <div class="grid2">
      <div><label class="f">エリア・駅</label><input data-bind="search.area" value="${esc(s.area)}" placeholder="例：新橋"></div>
      <div><label class="f">ジャンル・キーワード</label><input data-bind="search.keyword" value="${esc(s.keyword)}" placeholder="例：居酒屋 焼き鳥"></div>
      <div><label class="f">日付</label><input type="date" data-bind="search.date" value="${esc(s.date)}"></div>
      <div><label class="f">時間</label><input type="time" data-bind="search.time" value="${esc(s.time)}"></div>
      <div><label class="f">人数</label><input type="number" inputmode="numeric" data-bind="search.count" value="${esc(s.count)}"></div>
    </div>
    <div class="checks">
      <label><input type="checkbox" data-bind="search.net" ${s.net ? "checked" : ""}>ネット予約の空きあり</label>
      <label><input type="checkbox" data-bind="search.room" ${s.room ? "checked" : ""}>個室</label>
      <label><input type="checkbox" data-bind="search.nomiho" ${s.nomiho ? "checked" : ""}>飲み放題</label>
      <label><input type="checkbox" data-bind="search.charter" ${s.charter ? "checked" : ""}>貸切可</label>
    </div>
    <div class="btns"><button data-act="openTabelog">食べログで探す</button><button class="sub" data-act="openMaps">Googleマップ</button></div>
    <div class="hint">「ネット予約の空きあり」にすると、その日時・人数で空席のあるお店に絞られます。ジャンルは1つにすると見つかりやすいです。禁煙・喫煙は食べログで絞れないので、お店のページで確認してください（準備チェックにメモできます）。</div>
  </div>
  <div class="card"><h2>② 1次会の候補</h2>${shopList(ev, 1)}${shopAddForm(1)}</div>
  <div class="card"><h2>③ 予約の記録</h2>
    ${shop1 ? `<div class="hint">お店：<b>${esc(shop1.name)}</b>${shop1.url ? `　<a href="${esc(shop1.url)}" target="_blank" rel="noopener">食べログで予約する ›</a>` : ""}</div>` : `<div class="hint">候補のお店を「決定」にすると、ここに表示されます。</div>`}
    <div class="grid2">
      <div><label class="f">日時</label><input type="datetime-local" data-bind="resv.datetime" value="${esc(r.datetime || (dd ? `${dd.date}T${dd.time || "19:00"}` : ""))}"></div>
      <div><label class="f">人数</label><input type="number" inputmode="numeric" data-bind="resv.count" value="${esc(r.count)}"></div>
      <div><label class="f">予約番号</label><input data-bind="resv.number" value="${esc(r.number)}"></div>
      <div><label class="f">予約名義</label><input data-bind="resv.name" value="${esc(r.name)}"></div>
      <div><label class="f">コース・プラン</label><input data-bind="resv.course" value="${esc(r.course)}" placeholder="例：2h飲み放題付"></div>
      <div><label class="f">1人あたり金額</label><input inputmode="numeric" data-bind="resv.price" value="${esc(r.price)}" placeholder="例：5000"></div>
      <div><label class="f">お店の電話</label><input type="tel" data-bind="resv.phone" value="${esc(r.phone)}"></div>
      <div><label class="f">キャンセル・人数変更の期限</label><input type="datetime-local" data-bind="resv.cancel" value="${esc(r.cancel)}"></div>
    </div>
    <label class="f">メモ</label><textarea data-bind="resv.memo" placeholder="席の種類、ラストオーダー、支払方法など">${esc(r.memo)}</textarea>
    <div class="checks"><label><input type="checkbox" data-bind="resv.done" data-rr ${r.done ? "checked" : ""}>予約完了</label></div>
  </div>
  <div class="card"><h2>④ 2次会</h2>
    <div class="hint">1次会と同じエリアで、1次会の2時間後・2次会の参加人数で探します。</div>
    <div class="row"><input data-bind="search2.keyword" value="${esc((ev.search2 ||= { keyword: "バー" }).keyword)}" placeholder="例：バー、カラオケ、カフェ"><button class="nf" data-act="openTabelog2">食べログで探す</button></div>
    ${shopList(ev, 2)}${shopAddForm(2)}
    <h3>2次会の手配</h3>
    <div class="grid2">
      <div><label class="f">時間</label><input type="time" data-bind="resv2.time" value="${esc(ev.resv2.time)}"></div>
      <div><label class="f">人数</label><input type="number" inputmode="numeric" data-bind="resv2.count" value="${esc(ev.resv2.count)}"></div>
    </div>
    <label class="f">予約番号・メモ</label><input data-bind="resv2.memo" value="${esc(ev.resv2.memo)}">
    <div class="checks"><label><input type="checkbox" data-bind="resv2.done" ${ev.resv2.done ? "checked" : ""}>予約・席の確保済み</label></div>
  </div>`;
}

function tabTips(ev) {
  ev.tips ||= {};
  const done = TIPS.filter((t) => ev.tips[t.id]?.done).length;
  const smokers = ev.people.filter((p) => p.smoker && p.a1 !== "no");
  const groups = [...new Set(TIPS.map((t) => t.g))];
  return `<div class="note">幹事がつまずきやすいポイントです。確認したらチェック、決まったことは書いておくと「流れ・決定事項」にまとまります。（${done}/${TIPS.length}）</div>
  ${groups.map((g) => `<div class="card"><h2>${g}</h2>${TIPS.filter((t) => t.g === g).map((t) => {
    const v = ev.tips[t.id] || {};
    const extra = t.id === "smoke" && ev.people.length ? `<div class="hint"><b>たばこを吸う人：${smokers.length ? smokers.map((p) => esc(p.name)).join("、") : "いない"}</b></div>` : "";
    return `<div class="list-item">
      <label style="display:flex;align-items:center;font-weight:700"><input type="checkbox" data-bind="tips.${t.id}.done" ${v.done ? "checked" : ""}>${t.t}</label>
      <div class="hint">${t.d}</div>${extra}
      ${t.ph ? `<input data-bind="tips.${t.id}.memo" value="${esc(v.memo || "")}" placeholder="${esc(t.ph)}">` : ""}</div>`;
  }).join("")}</div>`).join("")}`;
}

function feeBlock(ev, party) {
  const c = feeCalc(ev, party);
  const f = ev.fee[party];
  return `<div class="card"><h2>${party}次会</h2>
    <div class="grid2">
      <div><label class="f">お店への支払い総額</label><input inputmode="numeric" data-bind="fee.${party}.total" value="${esc(f.total)}" placeholder="${c.autoTotal ? c.total : "例：60000"}"></div>
      <div><label class="f">端数の切り上げ</label><select data-bind="fee.${party}.round">${[1, 100, 500, 1000].map((v) => `<option value="${v}" ${Number(f.round) === v ? "selected" : ""}>${v === 1 ? "しない" : v + "円単位"}</option>`).join("")}</select></div>
    </div>
    ${c.autoTotal ? `<div class="hint">総額が空欄のため、予約の「1人あたり金額 × 参加人数」で計算しています。</div>` : ""}
    <div data-area="fee${party}">${feeResult(ev, party)}</div></div>`;
}
function feeResult(ev, party) {
  const c = feeCalc(ev, party);
  if (!c.rows.length) return `<div class="empty">「参加者」タブで${party}次会を「参加」にした人がここに出ます</div>`;
  const rankName = Object.fromEntries(RANKS.map((r) => [r[0], r[1]]));
  return `<table class="fee"><tr><th>名前</th><th>区分</th><th class="r">会費</th><th class="r">支払済</th></tr>
    ${c.rows.map((r) => `<tr><td>${esc(r.p.name)}</td><td>${rankName[r.p.rank]}</td><td class="r">${c.total ? yen(r.amount) : "-"}</td>
      <td class="r"><input type="checkbox" data-bind="people.#${r.p.id}.paid${party}" ${r.p["paid" + party] ? "checked" : ""}></td></tr>`).join("")}</table>
    ${c.total ? `<dl class="kv" style="margin-top:10px">
      <dt>集める合計</dt><dd>${yen(c.sum)}（${c.diff >= 0 ? "余り" : "不足"} ${yen(Math.abs(c.diff))}）</dd>
      <dt>集金済み</dt><dd>${yen(c.paid)} / ${yen(c.sum)}（${c.rows.filter((r) => r.p["paid" + party]).length}/${c.rows.length}人）</dd></dl>` : ""}`;
}
function tabFee(ev) {
  return `
  <div class="card"><h2>傾斜（倍率）</h2>
    <div class="hint">一般を1として、上司は多め・若手は少なめに。ゲストを0にすると無料になります。</div>
    <div class="grid2">${RANKS.map((r) => `<div><label class="f">${r[1]}</label><input type="number" step="0.1" inputmode="decimal" data-bind="weights.${r[0]}" value="${esc(ev.weights[r[0]])}"></div>`).join("")}</div>
  </div>
  ${feeBlock(ev, 1)}${feeBlock(ev, 2)}`;
}

// ---------- 連絡文 ----------
function messages(ev) {
  const dt = eventDT(ev), s1 = decidedShop(ev, 1), s2 = decidedShop(ev, 2);
  const f1 = feeCalc(ev, 1), f2 = feeCalc(ev, 2);
  const feeText = (c) => {
    if (!c.rows.length || !c.total) return "（会費は後日お知らせします）";
    const amounts = [...new Set(c.rows.map((r) => r.amount))];
    if (amounts.length === 1) return yen(amounts[0]);
    const rn = Object.fromEntries(RANKS.map((r) => [r[0], r[1]]));
    const byRank = {}; c.rows.forEach((r) => { byRank[rn[r.p.rank]] = r.amount; });
    return Object.entries(byRank).map(([k, v]) => `${k} ${yen(v)}`).join("／");
  };
  const dateList = ev.dates.slice().sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
    .map((d, i) => `${i + 1}. ${fmtDate(d.date)} ${d.time}〜`).join("\n");
  const shopLine = s1 ? `${s1.name}${s1.url ? "\n" + s1.url : ""}` : "（決まり次第お知らせします）";
  const unpaid = (c, n) => c.rows.filter((r) => !r.p["paid" + n] && r.amount).map((r) => `・${r.p.name}さん ${yen(r.amount)}`);
  const up = [...unpaid(f1, 1).map((x) => x + "（1次会）"), ...unpaid(f2, 2).map((x) => x + "（2次会）")];
  return [
    { t: "日程調整のお願い", body: `【${ev.title} 日程調整】\nお疲れさまです。${ev.title}の日程を決めたいので、ご都合を教えてください。\n\n${dateList || "（候補日を「日程」タブで追加してください）"}\n\n${ev.formId && typeof formUrl === "function" ? "こちらから入力をお願いします（名前と○△×、2次会の参加）\n" + formUrl(ev) : "○・△・× で返信をお願いします。"}\n〆切：${fmtDate(addMin(nowLocal(), 3 * 24 * 60).slice(0, 10))}まで` },
    { t: "開催のご案内", body: `【${ev.title} のご案内】\n日時：${dt ? fmtDT(dt) + "〜" : "未定"}\nお店：${shopLine}\n${ev.resv.course ? "内容：" + ev.resv.course + "\n" : ""}${ev.tips?.smoke?.memo ? "たばこ：" + ev.tips.smoke.memo + "\n" : ""}会費：${feeText(f1)}\n\n人数変更がある場合は${ev.resv.cancel ? fmtDT(ev.resv.cancel) + "まで" : "早めに"}に幹事までご連絡ください。` },
    { t: "前日のリマインド", body: `【明日は${ev.title}です】\n日時：${dt ? fmtDT(dt) + "〜" : ""}\nお店：${shopLine}\n${ev.resv.name ? "予約名：" + ev.resv.name + "\n" : ""}会費：${feeText(f1)}\n\n遅れる場合はご連絡ください。よろしくお願いします！` },
    { t: "2次会のご案内", body: `【2次会のご案内】\n${s2 ? "お店：" + s2.name + (s2.url ? "\n" + s2.url : "") : "お店：（決まり次第）"}\n${ev.resv2.time ? "時間：" + ev.resv2.time + "〜\n" : ""}会費：${feeText(f2)}\n参加できる方は返信ください！` },
    { t: "集金のお願い", body: `【${ev.title} 会費のお願い】\nお疲れさまでした！会費のお支払いがまだの方、よろしくお願いします。\n\n${up.length ? up.join("\n") : "（未払いの方はいません）"}\n\n現金かPayPayでお願いします。` },
    { t: "お礼", body: `${ev.title}、ご参加ありがとうございました！\nおかげさまで楽しい会になりました。\n${s1 ? s1.name + "、" : ""}また機会があればぜひ。今後ともよろしくお願いします。` },
  ];
}
function tabMsg(ev) {
  return `<div class="hint" style="margin:0 2px 10px">決まった内容から文面を自動で作ります。送る前に自由に書き換えてください。「Teams」はコピーしてからTeamsを開くので、チャットに貼り付けてください。</div>
  ${messages(ev).map((m, i) => `<div class="card"><h2>${m.t}</h2>
    <textarea id="msg${i}" style="min-height:150px">${esc(m.body)}</textarea>
    <div class="btns"><button data-act="copyMsg" data-i="${i}">コピー</button><button class="sub" data-act="lineMsg" data-i="${i}">LINE</button><button class="sub" data-act="teamsMsg" data-i="${i}">Teams</button>${navigator.share ? `<button class="sub" data-act="shareMsg" data-i="${i}">その他</button>` : ""}</div></div>`).join("")}`;
}

// ---------- 当日 ----------
function tabDay(ev) {
  const s1 = decidedShop(ev, 1), s2 = decidedShop(ev, 2), r = ev.resv;
  const items = ev.timeline.slice().sort((a, b) => a.at.localeCompare(b.at));
  return `
  <div class="card"><h2>当日カード</h2>
    <div class="big">${s1 ? esc(s1.name) : "お店未定"}</div>
    <dl class="kv" style="margin-top:8px">
      <dt>日時</dt><dd>${eventDT(ev) ? fmtDT(eventDT(ev)) : "-"}</dd>
      <dt>予約</dt><dd>${r.number ? "No." + esc(r.number) : "-"}${r.name ? "（" + esc(r.name) + "）" : ""}${r.count ? "・" + esc(r.count) + "名" : ""}</dd>
      <dt>参加</dt><dd>${attendees(ev, 1).length}人（2次会 ${attendees(ev, 2).length}人）</dd>
      ${r.course ? `<dt>コース</dt><dd>${esc(r.course)}</dd>` : ""}
      ${s2 ? `<dt>2次会</dt><dd>${esc(s2.name)}${ev.resv2.time ? " " + esc(ev.resv2.time) : ""}</dd>` : ""}
    </dl>
    <div class="btns">${r.phone ? `<a class="btn" href="tel:${esc(r.phone)}">お店に電話</a>` : ""}${s1 && s1.url ? `<a class="btn sub" href="${esc(s1.url)}" target="_blank" rel="noopener">お店のページ</a>` : ""}${s1 ? `<a class="btn sub" href="https://www.google.com/maps/search/${encodeURIComponent(s1.name)}" target="_blank" rel="noopener">地図</a>` : ""}</div>
  </div>
  <div class="card"><h2>タイムライン</h2>
    ${items.length ? items.map((t) => `<div class="tl ${t.done ? "done" : ""}">
      <input type="checkbox" data-act="tlDone" data-id="${t.id}" ${t.done ? "checked" : ""}>
      <span class="time">${fmtDT(t.at).replace(" ", "<br>")}</span><span class="txt">${esc(t.text)}</span>
      <button class="danger small" data-act="delTl" data-id="${t.id}">×</button></div>`).join("") : `<div class="empty">予定はまだありません</div>`}
    <h3>予定を追加</h3>
    <div class="row"><input type="datetime-local" id="tlAt" class="nf" style="width:13em" value="${esc(eventDT(ev) || "")}"><input id="tlText" placeholder="内容"></div>
    <button class="wide sub" data-act="addTl">追加</button>
    <button class="wide sub" data-act="tlTemplate">ひな形を入れる（開催日時から自動）</button>
  </div>`;
}

// ---------- バックアップ ----------
function viewBackup() {
  return `<header class="top"><button class="back" data-act="home">‹</button><h1>保存・移行</h1></header>
  <main><div class="card"><h2>データについて</h2>
    <div class="hint">データはこのスマホのブラウザの中だけに保存されています。機種変更のときや念のための控えに、下の書き出しを使ってください。</div>
    <button class="wide" data-act="export">データを書き出す（ファイル）</button>
    <button class="wide sub" data-act="exportCopy">データをコピー（テキスト）</button></div>
  <div class="card"><h2>読み込み</h2>
    <div class="hint">書き出したファイルを選ぶか、テキストを貼り付けます。今のデータは置き換わります。</div>
    <input type="file" id="impFile" accept=".json,application/json">
    <textarea id="impText" placeholder="ここに貼り付けても読み込めます" style="margin-top:8px"></textarea>
    <button class="wide sub" data-act="import">読み込む</button></div></main>`;
}

// ---------- 入力のバインド ----------
function resolve(obj, path, create) {
  const segs = path.split(".");
  let o = obj;
  for (let i = 0; i < segs.length - 1; i++) {
    const s = segs[i];
    let next = s.startsWith("#") ? o.find((x) => x.id === s.slice(1)) : o[s];
    if (next == null && create) { next = {}; o[s] = next; }
    if (next == null) return null;
    o = next;
  }
  return [o, segs[segs.length - 1]];
}
function curEv() { const m = document.querySelector("main[data-ev]"); return m && findEv(m.dataset.ev); }
function onBind(el) {
  const ev = curEv(); if (!ev) return;
  const ref = resolve(ev, el.dataset.bind, true); if (!ref) return;
  const [o, k] = ref;
  o[k] = el.type === "checkbox" ? el.checked : el.value;
  save();
  if (el.dataset.rr !== undefined) { render(); return; }
  document.querySelectorAll("[data-area]").forEach((a) => {
    const m = a.dataset.area.match(/^fee(\d)$/);
    if (m) a.innerHTML = feeResult(ev, Number(m[1]));
  });
}
document.addEventListener("input", (e) => { if (e.target.dataset.bind && e.target.type !== "checkbox" && e.target.tagName !== "SELECT") onBind(e.target); });
document.addEventListener("change", (e) => { if (e.target.dataset.bind && (e.target.type === "checkbox" || e.target.tagName === "SELECT")) onBind(e.target); });

// ---------- ボタン ----------
const val = (id) => (document.getElementById(id)?.value || "").trim();
const ACTIONS = {
  home: () => { location.hash = "#/"; },
  create: () => { const ev = newEvent(val("newTitle"), val("newFrom")); location.hash = `#/e/${ev.id}`; },
  step: (ev, el) => {
    const st = (ev.steps[el.dataset.key] ||= {});
    st.done = el.checked; st.at = el.checked ? nowLocal() : "";
    if (el.checked) ev.logs.push({ id: uid(), at: nowLocal(), kind: "実施", text: STEPS.find((s) => s.key === el.dataset.key).name + " 完了" });
  },
  addLog: (ev) => { const t = val("logText"); if (!t) return false; ev.logs.push({ id: uid(), at: nowLocal(), kind: val("logKind"), text: t }); },
  delLog: (ev, el) => { ev.logs = ev.logs.filter((l) => l.id !== el.dataset.id); },
  finish: (ev) => { ev.finished = !ev.finished; },
  dup: (ev) => { const n = newEvent(ev.title + "（コピー）", ev.id); location.hash = `#/e/${n.id}`; return false; },
  delEvent: (ev) => {
    if (!confirm(`「${ev.title}」を削除します。元に戻せません。よろしいですか？`)) return false;
    db.events = db.events.filter((e) => e.id !== ev.id); save(); location.hash = "#/"; return false;
  },
  addDate: (ev) => { const d = val("dDate"); if (!d) { toast("日付を選んでください"); return false; } ev.dates.push({ id: uid(), date: d, time: val("dTime") }); },
  delDate: (ev, el) => { ev.dates = ev.dates.filter((d) => d.id !== el.dataset.id); if (ev.decidedDateId === el.dataset.id) ev.decidedDateId = ""; },
  decide: (ev, el) => {
    ev.decidedDateId = el.dataset.id;
    const d = decidedDate(ev);
    ev.search.date = d.date; if (d.time) ev.search.time = d.time;
    ev.logs.push({ id: uid(), at: nowLocal(), kind: "決定", text: `日程：${fmtDate(d.date)} ${d.time}` });
  },
  undecide: (ev) => { ev.decidedDateId = ""; },
  mark: (ev, el) => {
    const p = ev.people.find((x) => x.id === el.dataset.pid);
    const order = ["", "o", "t", "x"];
    p.avail[el.dataset.did] = order[(order.indexOf(p.avail[el.dataset.did] || "") + 1) % 4];
  },
  addPeople: (ev) => {
    const names = val("pNames").split(/[\n、,，]+/).map((s) => s.trim()).filter(Boolean);
    if (!names.length) return false;
    names.forEach((n) => ev.people.push(blankPerson(n)));
    toast(`${names.length}人追加しました`);
  },
  delPerson: (ev, el) => {
    const p = ev.people.find((x) => x.id === el.dataset.id);
    if (!confirm(`${p.name}さんを削除しますか？`)) return false;
    ev.people = ev.people.filter((x) => x !== p);
  },
  openTabelog: (ev) => { window.open(tabelogUrl(ev.search), "_blank", "noopener"); return false; },
  openTabelog2: (ev) => {
    const dt = eventDT(ev);
    const t = dt ? addMin(dt, 120) : "";
    const n = attendees(ev, 2).length || num(ev.resv2.count) || "";
    window.open(tabelogUrl({ area: ev.search.area, keyword: ev.search2.keyword, date: t.slice(0, 10), time: t.slice(11, 16), count: String(n || ""), net: ev.search.net && !!t }), "_blank", "noopener");
    return false;
  },
  openMaps: (ev) => { window.open(mapsUrl(ev.search), "_blank", "noopener"); return false; },
  addShop: (ev, el) => {
    const n = el.dataset.party;
    let name = val("sName" + n); const url = val("sUrl" + n);
    if (!name && url) name = "（名前未入力）";
    if (!name) { toast("お店の名前を入れてください"); return false; }
    ev.shops.push({ id: uid(), party: Number(n), name, url, memo: val("sMemo" + n), status: "候補" });
  },
  shopStatus: (ev, el) => {
    const s = ev.shops.find((x) => x.id === el.dataset.id);
    if (el.dataset.st === "決定") {
      shopsOf(ev, s.party || 1).forEach((x) => { if (x.status === "決定") x.status = "候補"; });
      ev.logs.push({ id: uid(), at: nowLocal(), kind: "決定", text: `${s.party === 2 ? "2次会" : "お店"}：${s.name}` });
    }
    s.status = el.dataset.st;
  },
  delShop: (ev, el) => { ev.shops = ev.shops.filter((x) => x.id !== el.dataset.id); },
  copyMsg: (ev, el) => { copy(document.getElementById("msg" + el.dataset.i).value); return false; },
  teamsMsg: (ev, el) => {
    copy(document.getElementById("msg" + el.dataset.i).value);
    toast("コピーしました。Teamsのチャットに貼り付けてください");
    setTimeout(() => { location.href = "msteams://"; }, 600);
    return false;
  },
  shareMsg: (ev, el) => {
    navigator.share({ text: document.getElementById("msg" + el.dataset.i).value }).catch(() => {});
    return false;
  },
  lineMsg: (ev, el) => {
    const t = document.getElementById("msg" + el.dataset.i).value;
    location.href = "https://line.me/R/share?text=" + encodeURIComponent(t); return false;
  },
  addTl: (ev) => {
    const at = val("tlAt"), t = val("tlText");
    if (!at || !t) { toast("日時と内容を入れてください"); return false; }
    ev.timeline.push({ id: uid(), at, text: t, done: false });
  },
  tlDone: (ev, el) => { const t = ev.timeline.find((x) => x.id === el.dataset.id); t.done = el.checked; },
  delTl: (ev, el) => { ev.timeline = ev.timeline.filter((x) => x.id !== el.dataset.id); },
  tlTemplate: (ev) => {
    const dt = eventDT(ev);
    if (!dt) { toast("先に日程か予約日時を決めてください"); return false; }
    const add = (at, text) => { if (!ev.timeline.some((x) => x.text === text)) ev.timeline.push({ id: uid(), at, text, done: false }); };
    if (ev.resv.cancel) add(ev.resv.cancel, "キャンセル・人数変更の期限（お店に最終人数を連絡）");
    add(addMin(dt.slice(0, 10) + "T12:00", -24 * 60), "前日リマインドを送る");
    add(addMin(dt, -15), "集合・人数確認");
    add(dt, "乾杯（あいさつ：　）");
    add(addMin(dt, 90), "ラストオーダー確認・2次会の人数確認");
    add(addMin(dt, 110), "締めのあいさつ・会計");
    add(addMin(dt, 120), "2次会へ移動");
    toast("ひな形を入れました（不要なものは×で消せます）");
  },
  export: () => {
    const blob = new Blob([JSON.stringify(db, null, 1)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `nomikai-kanji-${nowLocal().slice(0, 10)}.json`; a.click();
    return false;
  },
  exportCopy: () => { copy(JSON.stringify(db)); return false; },
  import: async () => {
    let text = val("impText");
    const f = document.getElementById("impFile").files[0];
    if (f) text = await f.text();
    try {
      const d = JSON.parse(text);
      if (!d || !Array.isArray(d.events)) throw 0;
      if (!confirm(`${d.events.length}件の会を読み込みます。今のデータは置き換わります。よろしいですか？`)) return;
      db = d; save(); toast("読み込みました"); location.hash = "#/";
    } catch (e) { toast("読み込めませんでした"); }
    return false;
  },
};
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-act]");
  if (!el) return;
  const fn = ACTIONS[el.dataset.act];
  if (!fn) return;
  const ev = curEv();
  const res = fn(ev, el);
  if (res === false || res instanceof Promise) return;
  save();
  const y = window.scrollY; render(); window.scrollTo(0, y);
});

// 最初の描画は share.js の最後で行う
