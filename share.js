"use strict";
// 参加者が自分で出欠を入れる「出欠フォーム」。データは Firebase (Firestore) に置く。
// 設定は config.js（window.NOMIKAI_FB = { projectId, apiKey }）。REST API を直接使うのでSDKは不要。
// 置き場所: forms/{formId}（会の情報） と forms/{formId}/answers/{answerId}（1人1件の回答）

const FB = window.NOMIKAI_FB || {};
const fbReady = () => !!(FB.projectId && FB.apiKey);
const fbBase = () => `https://firestore.googleapis.com/v1/projects/${FB.projectId}/databases/(default)/documents`;
async function fbGet(path) {
  const r = await fetch(`${fbBase()}/${path}?key=${FB.apiKey}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error("get " + r.status);
  return JSON.parse((await r.json()).fields.json.stringValue);
}
async function fbPut(path, obj) {
  const r = await fetch(`${fbBase()}/${path}?key=${FB.apiKey}`, {
    method: "PATCH", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fields: { json: { stringValue: JSON.stringify(obj) }, at: { timestampValue: new Date().toISOString() } } }),
  });
  if (!r.ok) throw new Error("put " + r.status);
}
async function fbList(path) {
  const out = []; let token = "";
  do {
    const r = await fetch(`${fbBase()}/${path}?key=${FB.apiKey}&pageSize=300${token ? "&pageToken=" + token : ""}`);
    if (!r.ok) throw new Error("list " + r.status);
    const j = await r.json();
    (j.documents || []).forEach((d) => out.push({ id: d.name.split("/").pop(), ...JSON.parse(d.fields.json.stringValue) }));
    token = j.nextPageToken;
  } while (token);
  return out;
}
function randId(n) {
  const c = "abcdefghijkmnpqrstuvwxyz23456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => c[b % c.length]).join("");
}
const formUrl = (ev) => location.origin + location.pathname + "#/r/" + ev.formId;

// ---------- 幹事側 ----------
function formPayload(ev) {
  const s1 = decidedShop(ev, 1);
  return {
    v: 1, title: ev.title,
    dates: ev.dates.slice().sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)),
    decidedDateId: ev.decidedDateId || "",
    when: eventDT(ev) && ev.decidedDateId ? eventDT(ev) : "",
    shop: s1 ? s1.name : "", shopUrl: s1 ? s1.url || "" : "",
  };
}
async function pushForm(ev) {
  if (!fbReady()) return;
  if (!ev.formId) { ev.formId = randId(16); save(); }
  await fbPut(`forms/${ev.formId}`, formPayload(ev));
}
function pushFormQuiet(ev) { if (ev && ev.formId && fbReady()) pushForm(ev).catch(() => toast("フォームの更新に失敗しました")); }

async function pullAnswers(ev) {
  const answers = await fbList(`forms/${ev.formId}/answers`);
  const before = JSON.stringify(ev.people);
  for (const a of answers) {
    const name = String(a.name || "").trim();
    if (!name) continue;
    let p = ev.people.find((x) => x.answerId === a.id) || ev.people.find((x) => !x.answerId && x.name.trim() === name);
    if (!p) { p = blankPerson(name); ev.people.push(p); }
    p.answerId = a.id; p.name = name;
    for (const [k, v] of Object.entries(a.avail || {})) if (ev.dates.some((d) => d.id === k)) p.avail[k] = v;
    if (a.a1) p.a1 = a.a1;
    else if (ev.decidedDateId && a.avail && a.avail[ev.decidedDateId]) p.a1 = { o: "yes", t: "maybe", x: "no" }[a.avail[ev.decidedDateId]] || p.a1;
    if (a.a2) p.a2 = a.a2;
    if (a.allergy !== undefined) p.allergy = a.allergy;
    p.smoker = !!a.smoker;
    p.comment = a.comment || "";
  }
  ev.formPulledAt = nowLocal(); ev.formCount = answers.length;
  save();
  return JSON.stringify(ev.people) !== before;
}

function shareCardHTML(ev) {
  if (!fbReady()) return `<div class="card"><h2>参加者に入力してもらう</h2><div class="hint">共有の設定（Firebase）がまだ済んでいないため使えません。</div></div>`;
  if (!ev.formId) return `<div class="card"><h2>参加者に入力してもらう</h2>
    <div class="hint">出欠フォームのリンクを作ってLINEやTeamsで送ると、参加者が自分で名前・都合のいい日・2次会・アレルギーなどを入力できます。回答はここに自動で入ります。</div>
    <button class="wide" data-act="makeForm">出欠フォームを作る</button></div>`;
  return `<div class="card"><h2>出欠フォーム</h2>
    <input readonly value="${esc(formUrl(ev))}" onclick="this.select()">
    <div class="btns"><button data-act="copyForm">リンクをコピー</button><a class="btn sub" href="#/e/${ev.id}/msg">案内文を送る</a></div>
    <div class="hint">回答 ${ev.formCount ?? 0}件${ev.formPulledAt ? `（${fmtDT(ev.formPulledAt)} 時点）` : ""}。この画面と日程タブを開くと自動で取り込みます。候補日やお店を変えるとフォームにも反映されます。</div>
    <button class="wide sub" data-act="syncForm">今すぐ取り込む</button></div>`;
}

Object.assign(ACTIONS, {
  makeForm: (ev) => {
    pushForm(ev).then(() => { toast("フォームを作りました"); render(); }).catch(() => toast("作れませんでした（通信か設定を確認）"));
    return false;
  },
  copyForm: (ev) => { copy(formUrl(ev)); return false; },
  syncForm: (ev) => {
    pushForm(ev).then(() => pullAnswers(ev)).then(() => { toast(`回答 ${ev.formCount}件を取り込みました`); keepScroll(render); })
      .catch(() => toast("取り込めませんでした"));
    return false;
  },
});
// 候補日・決定・お店が変わったらフォームにも反映
for (const k of ["addDate", "delDate", "decide", "undecide", "shopStatus"]) {
  const orig = ACTIONS[k];
  ACTIONS[k] = (ev, el) => { const r = orig(ev, el); if (r !== false) setTimeout(() => pushFormQuiet(ev), 0); return r; };
}
// 日程を決めたら、その日の○△×から1次会の出欠を入れる（未回答の人だけ）
const origDecide = ACTIONS.decide;
ACTIONS.decide = (ev, el) => {
  const r = origDecide(ev, el);
  ev.people.forEach((p) => { if (!p.a1) p.a1 = { o: "yes", t: "maybe", x: "no" }[p.avail[ev.decidedDateId]] || ""; });
  return r;
};
function keepScroll(fn) { const y = window.scrollY; fn(); window.scrollTo(0, y); }

// 参加者タブ・日程タブを開いたら回答を自動で取り込む
let lastPull = 0;
function autoPull() {
  const r = route();
  if (!r.ev || !["people", "date"].includes(r.tab) || !r.ev.formId || !fbReady()) return;
  if (Date.now() - lastPull < 20000) return;
  lastPull = Date.now();
  const ev = r.ev;
  pullAnswers(ev).then((changed) => {
    const now = route();
    if (now.ev === ev && ["people", "date"].includes(now.tab) && !document.activeElement?.matches("input,textarea,select")) keepScroll(render);
    else if (changed) toast("新しい回答を取り込みました");
  }).catch(() => {});
}

// ---------- 参加者側（#/r/フォームID） ----------
let F = { id: "", form: null, answers: [], err: "", loading: false, sent: false };
const ansKey = (id) => "nomikai-answer-" + id;
let mine = {};
function loadMine(id) {
  try { mine = JSON.parse(localStorage.getItem(ansKey(id))) || {}; } catch (e) { mine = {}; }
  mine.avail ||= {};
}
const saveMine = () => localStorage.setItem(ansKey(F.id), JSON.stringify(mine));

async function loadForm(id) {
  F = { id, form: null, answers: [], err: "", loading: true, sent: false };
  loadMine(id);
  try {
    if (!fbReady()) throw new Error("設定");
    F.form = await fbGet(`forms/${id}`);
    if (!F.form) F.err = "このフォームは見つかりませんでした。リンクを確認してください。";
    else F.answers = await fbList(`forms/${id}/answers`);
  } catch (e) { F.err = "読み込めませんでした。電波のよいところで開き直してください。"; }
  F.loading = false;
  render();
}

function viewForm(id) {
  if (F.id !== id) { loadForm(id); return `<header class="top"><h1>出欠の入力</h1></header><main><div class="empty">読み込み中…</div></main>`; }
  if (F.loading) return `<header class="top"><h1>出欠の入力</h1></header><main><div class="empty">読み込み中…</div></main>`;
  if (F.err) return `<header class="top"><h1>出欠の入力</h1></header><main><div class="card">${esc(F.err)}</div></main>`;
  const f = F.form;
  const decided = f.dates.find((d) => d.id === f.decidedDateId);
  const sym = { o: "○", t: "△", x: "×" };
  const att = (k, label) => `<div class="card"><h2>${label}</h2><div class="btns">${[["yes", "参加"], ["maybe", "未定"], ["no", "不参加"]].map(([v, n]) =>
    `<button class="${mine[k] === v ? "" : "sub"}" data-act="fAtt" data-k="${k}" data-v="${v}">${n}</button>`).join("")}</div></div>`;
  const others = F.answers.filter((a) => a.id !== mine.aid);
  const table = f.dates.length && !decided ? `<div class="scroll-x"><table class="avail"><tr><th></th>${f.dates.map((d) => `<th>${fmtDate(d.date)}<br><small>${esc(d.time)}</small></th>`).join("")}</tr>
    ${F.answers.map((a) => `<tr><td>${esc(a.name)}</td>${f.dates.map((d) => `<td>${sym[(a.avail || {})[d.id]] || "－"}</td>`).join("")}</tr>`).join("")}
    <tr><td>○の数</td>${f.dates.map((d) => `<td><b>${F.answers.filter((a) => (a.avail || {})[d.id] === "o").length}</b></td>`).join("")}</tr></table></div>`
    : `<dl class="kv">${F.answers.map((a) => `<dt>${esc(a.name)}</dt><dd>1次会 ${ATT[a.a1 || ""]}・2次会 ${ATT[a.a2 || ""]}</dd>`).join("")}</dl>`;
  return `<header class="top"><h1>出欠の入力</h1></header><main>
    <div class="card"><div class="big">${esc(f.title)}</div>
      ${decided || f.shop ? `<dl class="kv" style="margin-top:8px">${f.when ? `<dt>日時</dt><dd>${fmtDT(f.when)}</dd>` : ""}${f.shop ? `<dt>お店</dt><dd>${f.shopUrl ? `<a href="${esc(f.shopUrl)}" target="_blank" rel="noopener">${esc(f.shop)}</a>` : esc(f.shop)}</dd>` : ""}</dl>` : `<div class="hint">幹事から出欠の確認です。入力して「送信する」を押してください。</div>`}
    </div>
    <div class="card"><h2>あなたの名前</h2><input data-fbind="name" value="${esc(mine.name || "")}" placeholder="例：田中"></div>
    ${!decided && f.dates.length ? `<div class="card"><h2>都合のいい日</h2>${f.dates.map((d) => `<div class="row list-item"><b>${fmtDate(d.date)} ${esc(d.time)}</b>
      <div class="nf" style="display:flex;gap:6px">${["o", "t", "x"].map((v) => `<button class="mark ${mine.avail[d.id] === v ? v : ""}" data-act="fMark" data-did="${d.id}" data-v="${v}">${sym[v]}</button>`).join("")}</div></div>`).join("")}</div>` : ""}
    ${decided ? att("a1", "1次会") : ""}
    ${att("a2", "2次会")}
    <div class="card"><h2>そのほか（任意）</h2>
      <label class="f">アレルギー・苦手なもの</label><input data-fbind="allergy" value="${esc(mine.allergy || "")}" placeholder="例：えび、生もの">
      <div class="checks"><label><input type="checkbox" data-fbind="smoker" ${mine.smoker ? "checked" : ""}>たばこを吸う</label></div>
      <label class="f">幹事へのひとこと</label><input data-fbind="comment" value="${esc(mine.comment || "")}" placeholder="例：30分ほど遅れます">
    </div>
    <button class="wide" data-act="fSubmit" style="font-size:17px;padding:13px">${mine.aid ? "変更を送信する" : "送信する"}</button>
    ${F.sent ? `<div class="note" style="margin-top:10px">送信しました。あとから変更するときは、同じリンクを開いて送り直してください。</div>` : ""}
    <div class="hint">入力した内容は、幹事とこのリンクを知っている人が見られます。</div>
    <div class="card" style="margin-top:12px"><h2>みんなの回答（${F.answers.length}人）</h2>${F.answers.length ? table : `<div class="empty">まだ回答はありません</div>`}</div>
  </main>`;
}
document.addEventListener("input", (e) => {
  const k = e.target.dataset.fbind; if (!k) return;
  mine[k] = e.target.type === "checkbox" ? e.target.checked : e.target.value; saveMine();
});
document.addEventListener("change", (e) => {
  const k = e.target.dataset.fbind; if (!k || e.target.type !== "checkbox") return;
  mine[k] = e.target.checked; saveMine();
});
Object.assign(ACTIONS, {
  fMark: (ev, el) => { mine.avail[el.dataset.did] = el.dataset.v; saveMine(); keepScroll(render); return false; },
  fAtt: (ev, el) => { mine[el.dataset.k] = el.dataset.v; saveMine(); keepScroll(render); return false; },
  fSubmit: () => {
    if (!String(mine.name || "").trim()) { toast("名前を入れてください"); return false; }
    mine.aid ||= randId(12); saveMine();
    const body = { name: mine.name.trim(), avail: mine.avail, a1: mine.a1 || "", a2: mine.a2 || "", allergy: mine.allergy || "", smoker: !!mine.smoker, comment: mine.comment || "" };
    fbPut(`forms/${F.id}/answers/${mine.aid}`, body).then(async () => {
      F.sent = true;
      try { F.answers = await fbList(`forms/${F.id}/answers`); } catch (e) {}
      render(); toast("送信しました");
    }).catch(() => toast("送信できませんでした。もう一度お試しください"));
    return false;
  },
});

render();
