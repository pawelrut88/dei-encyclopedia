// DeI Encyclopedia website (2026-12-10). Data: data/*.json from tools/web_build.py (the in-game window's own pages,
// recorded by tools/web_build.lua). State in the URL hash: c campaign, p play-as faction, v view, k row key, f faction
// (skills and guides), u unit.
"use strict";
const $ = (id) => document.getElementById(id);
const cache = {};
// the build's stamp (tools/web_build.py writes it), so a browser never keeps old data after an update
const BUILD = "2d2ff0a2b3";
async function get(path) {
  if (!(path in cache)) cache[path] = fetch(path + "?v=" + BUILD).then((r) => { if (!r.ok) throw new Error(path + ": " + r.status); return r.json(); });
  return cache[path];
}
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// the game's text colours: [[rgba:r:g:b:a]]text[[/rgba]]
function fmt(s) {
  return esc(s)
    .replace(/\[\[rgba:(\d+):(\d+):(\d+):\d+\]\]/g, (_, r, g, b) => `<span style="color:rgb(${r},${g},${b})">`)
    .replace(/\[\[\/rgba\]\]/g, "</span>")
    .replace(/\[\[col:[^\]]*\]\]|\[\[\/col\]\]/g, "");
}
const plain = (s) => String(s ?? "").replace(/\[\[[^\]]*\]\]/g, "");

let S = {};          // state from the hash
const MAPS = [
  ["resources", "Resources", "Each region's resource; lead comes with gold and silver, livestock with grain", "img/maps/paw_resmap_main_rome.png"],
  ["wonders", "Wonders", "Wonders, special capitals and special ports", "img/maps/paw_wonmap_main_rome.png"],
];
let camps = [];      // [{key, name, regions_ok}]
const VIEWS = [
  ["regions", "Regions"], ["areas", "Recruit areas"], ["factions", "Factions"], ["skills", "Skills"], ["guides", "Guides"], ["maps", "Maps"],
];

function readHash() {
  const q = new URLSearchParams(location.hash.slice(1));
  return Object.fromEntries(q.entries());
}
function go(change, replace) {
  const n = Object.assign({}, S, change);
  for (const k of Object.keys(n)) if (n[k] == null || n[k] === "") delete n[k];
  const h = "#" + new URLSearchParams(n).toString();
  if (replace) history.replaceState(null, "", h); else location.hash = h;
  if (replace) render();
}

async function campData(c) {
  const [site, factions, skills, guides] = await Promise.all([
    get(`data/${c}/site.json`), get(`data/${c}/factions.json`), get(`data/${c}/skills.json`), get(`data/${c}/guides.json`)]);
  return { site, factions, skills, guides };
}

function cardImg(state, cls) {
  return state ? `<img class="${cls || "card"}" loading="lazy" src="img/cards/${esc(state.toLowerCase())}.png" alt="">` : "";
}

// one card line ({t, v, vi, i, u, c, ic, n, g, k})
function lineHtml(l, ctx) {
  const style = [];
  if (l.n) style.push(`margin-left:${l.n}px`);
  if (l.g) style.push(`margin-bottom:${l.g}px`);
  const cls = `ln ${l.k ? "k" : ""}`;
  const text = `<span class="tx ${l.i || "t"}">${fmt(l.t)}</span>`;
  const val = l.v ? `<span class="val ${l.vi || "t"}">${fmt(l.v)}</span>` : "";
  const icon = l.ic ? `<img class="icon" loading="lazy" src="img/skills/${esc(l.ic)}.png" alt="">` : "";
  if (l.u && ctx.units) {
    const href = "#" + new URLSearchParams(Object.assign({}, S, { u: l.u })).toString();
    return `<div class="${cls}" style="${style.join(";")}"><a class="unit" href="${href}">${cardImg(l.c)}${text}</a>${val}</div>`;
  }
  return `<div class="${cls}" style="${style.join(";")}">${cardImg(l.c)}${icon}${text}${val}</div>`;
}

function cardHtml(cd, ctx) {
  if (!cd) return `<p class="d">Pick a row on the left.</p>`;
  if (cd.html) return `<h2>${fmt(cd.title)}</h2>` + cd.html;   // a picture card (Maps)
  return `<h2>${fmt(cd.title)}</h2><div class="csub">${fmt(cd.sub)}</div>` +
    cd.lines.map((l) => lineHtml(l, ctx)).join("") + (cd.note ? `<div class="note">${fmt(cd.note)}</div>` : "");
}

async function unitHtml(u, rec) {
  const units = await get("data/units.json");
  const x = units[u];
  if (!x) return `<p class="d">No data for ${esc(u)}.</p>`;
  const det = x.details.map((r) => `<tr><td>${esc(r[0])}</td><td class="v">${esc(r[1])}</td><td>${r[2] != null ?
    `<div class="bar"><i style="width:${Math.round(r[2] * 100)}%"></i></div>` : ""}</td></tr>`).join("");
  const ab = x.abilities.map((a) => `<div class="ab">${a[0] ? `<img src="img/ab/${esc(a[0].toLowerCase())}.png" alt="" onerror="this.style.visibility='hidden'">` : ""}<span>${fmt(a[1])}</span></div>`).join("");
  const recl = (rec ? rec.rec : []).slice();
  const lim = x.limits.map((t) => ({ t, i: "t" }));
  recl.splice(Math.min(1, recl.length), 0, ...lim);
  const recHtml = recl.map((l) => `<p class="${l.i || "t"}">${fmt(l.t)}</p>`).join("");
  const desc = [];
  if (x.history) desc.push(`<p>${fmt(x.history)}</p>`);
  for (const d of x.descs) desc.push(`<p><span class="h">${fmt(d[0])}:</span> ${fmt(d[1])}</p>`);
  const back = "#" + new URLSearchParams(Object.assign({}, S, { u: "" })).toString().replace(/(^|&)u=(&|$)/, "$1");
  return `<a class="back" href="${back}"><button>Back</button></a>
    <div class="up-head">${cardImg((rec && rec.card) || x.card, "card")}<div><h2>${esc(x.name)}</h2>
    <div class="d">${esc(x.head)}</div><p>${fmt(x.short || "")}</p></div></div>
    <div class="up-cols">
      <div><h3>Details</h3><table class="det">${det}</table></div>
      ${x.strengths.length ? `<div><h3>Strengths &amp; Weaknesses</h3>${x.strengths.map((s) => `<div>${fmt(s)}</div>`).join("")}</div>` : ""}
      ${x.abilities.length ? `<div><h3>Abilities</h3>${ab}</div>` : ""}
      ${recHtml ? `<div class="rec"><h3>Recruitment</h3>${recHtml}</div>` : ""}
    </div>
    ${desc.length ? `<div class="up-desc"><h3>Description</h3>${desc.join("")}</div>` : ""}`;
}

let lastList = [];
function drawList(title, sub, rows, selKey) {
  $("list-title").innerHTML = esc(title);
  $("list-sub").innerHTML = fmt(sub || "");
  lastList = rows;
  const f = $("filter").value.trim().toLowerCase();
  $("list").innerHTML = rows.filter((r) => !f || (plain(r.title) + " " + plain(r.sub)).toLowerCase().includes(f))
    .map((r) => `<li data-k="${esc(r.key)}" class="${r.key === selKey ? "on" : ""}"><div class="r1"><span class="title">${esc(r.title)}</span>` +
      `<span class="sub">${esc(r.sub || "")}</span></div><div class="l2">${fmt(r.line2 || "")}</div></li>`).join("");
}

async function render() {
  S = readHash();
  const camp = camps.find((c) => c.key === S.c) || camps[0];
  S.c = camp.key;
  $("camp").value = camp.key;
  const D = await campData(camp.key);
  const facs = D.site.factions;
  // play-as: the Grand Campaign's regions and areas as that faction sees them at the start
  $("play-l").style.display = D.site.regions_ok ? "" : "none";
  if (D.site.regions_ok) {
    if (!D.site.play.includes(S.p)) S.p = D.site.play.includes("rom_rome") ? "rom_rome" : D.site.play[0];
    $("play").innerHTML = facs.filter((r) => D.site.play.includes(r.key))
      .map((r) => `<option value="${esc(r.key)}">${esc(r.title)}</option>`).join("");
    $("play").value = S.p;
  }
  const views = VIEWS.filter(([v]) => D.site.regions_ok || (v !== "regions" && v !== "areas" && v !== "maps"));
  if (!views.find(([v]) => v === S.v)) S.v = "guides";
  $("tabs").innerHTML = views.map(([v, name]) => `<a href="#${new URLSearchParams({ c: S.c, p: S.p || "", v, f: S.f || "" })}" class="${v === S.v ? "on" : ""}">${name}</a>`).join("");
  // the faction for skills and guides: the one opened under Factions, else the play-as faction, else the first
  const fac = (S.f && facs.find((r) => r.key === S.f)) ? S.f : (S.p && facs.find((r) => r.key === S.p) ? S.p : facs[0].key);
  const facName = (facs.find((r) => r.key === fac) || {}).title || fac;
  let rows = [], card = null, title = "", sub = "", recOf = null;
  if (S.v === "regions" || S.v === "areas") {
    const P = await get(`data/${S.c}/play_${S.p}.json`);
    rows = S.v === "regions" ? P.regions : P.areas;
    title = S.v === "regions" ? "All regions" : "Recruit areas";
    sub = S.v === "regions" ? "What can I recruit here? Each region's units" : "AoR and auxiliary areas, mercenary pools";
    if (!S.k) S.k = S.v === "regions" ? (rows.find((r) => r.sub === "Yours") || rows[0]).key : rows[0].key;
    card = (S.v === "regions" ? P.rcards : P.acards)[S.k];
    recOf = (u) => P.units[u];
  } else if (S.v === "factions") {
    rows = facs; title = "Factions"; sub = "The playable factions' core units by reform";
    if (!S.k) S.k = fac;
    card = D.factions.cards[S.k];
    recOf = (u) => (D.factions.units[S.k] || {})[u];
  } else if (S.v === "skills") {
    const sk = D.skills[fac] || { rows: [], cards: {} };
    rows = sk.rows.map((r) => Object.assign({}, r, { key: r.kind }));
    title = "Skills and traditions"; sub = `Of ${facName}; another faction: open it under Factions`;
    if (!S.k || !sk.cards[S.k]) S.k = rows.length ? rows[0].key : null;
    card = sk.cards[S.k];
  } else if (S.v === "maps") {
    // the Grand Campaign's two guide maps (tools/gen_enc_mapdata.py, icons by ChatGPT), the same pictures as in game
    rows = MAPS.map(([key, t, line2]) => ({ key, title: t, line2 }));
    title = "Maps"; sub = "The Grand Campaign at the start";
    if (!S.k || !MAPS.find(([k]) => k === S.k)) S.k = MAPS[0][0];
    const m = MAPS.find(([k]) => k === S.k);
    card = { title: m[1], html: `<p class="d">${esc(m[2])}</p><a href="${m[3]}" target="_blank"><img class="map" src="${m[3]}" alt="${esc(m[1])}"></a>` };
  } else {
    rows = D.guides.rows; title = "Guides"; sub = "DeI's systems in plain words";
    if (!S.k) S.k = "encyclopedia";
    card = D.guides.cards[S.k] || (D.guides.per_faction[S.k] || {})[fac];
  }
  drawList(title, sub, rows, S.k);
  if (S.u && recOf) {
    $("card").innerHTML = `<p class="loading">Loading...</p>`;
    $("card").innerHTML = await unitHtml(S.u, recOf(S.u));
  } else {
    $("card").innerHTML = cardHtml(card, { units: !!recOf });
  }
  const on = $("list").querySelector("li.on");
  if (on && !S.u) on.scrollIntoView({ block: "nearest" });
}

async function main() {
  camps = await get("data/camps.json");
  $("camp").innerHTML = camps.map((c) => `<option value="${esc(c.key)}">${esc(c.name)}</option>`).join("");
  $("camp").onchange = () => go({ c: $("camp").value, p: "", k: "", u: "", f: "" });
  $("play").onchange = () => go({ p: $("play").value, k: "", u: "" });
  $("filter").oninput = () => drawList($("list-title").textContent, $("list-sub").innerHTML, lastList, S.k);
  $("list").onclick = (e) => {
    const li = e.target.closest("li");
    if (!li) return;
    const k = li.dataset.k;
    const change = { k, u: "" };
    if (S.v === "factions") change.f = k;   // skills and guides follow the faction opened here
    go(change);
  };
  window.onhashchange = render;
  render().catch(showError);
}
function showError(e) { $("card").innerHTML = `<p class="b">${esc(e.message || e)}</p>`; console.error(e); }
window.addEventListener("unhandledrejection", (e) => showError(e.reason));
main().catch(showError);
