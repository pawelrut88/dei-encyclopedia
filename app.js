// DeI Encyclopedia website (2026-12-10). Data: data/*.json from tools/web_build.py (the in-game window's own pages,
// recorded by tools/web_build.lua). State in the URL hash: c campaign, p play-as faction, v view, k row key, f faction
// (skills and guides), u unit.
"use strict";
const $ = (id) => document.getElementById(id);
const cache = {};
// the build's stamp (tools/web_build.py writes it), so a browser never keeps old data after an update
const BUILD = "33d2ba1472";
async function get(path) {
  // the Lua export writes an empty list as {}: every empty object becomes [] (2026-12-10, user: clicking a mercenary
  // gave "x.limits.map is not a function"); an empty [] reads the same as an empty {} where a lookup was meant
  if (!(path in cache)) cache[path] = fetch(path + "?v=" + BUILD).then((r) => { if (!r.ok) throw new Error(path + ": " + r.status); return r.text(); })
    .then((t) => JSON.parse(t, (k, v) => (v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length === 0) ? [] : v));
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
  ["recruit", "Recruitment", "Who holds each region at the start; click a region for its units", null],
  ["resources", "Resources", "Each region's resource; lead comes with gold and silver, livestock with grain", "img/maps/paw_resmap_main_rome.png"],
  ["wonders", "Wonders", "Wonders, special capitals and special ports", "img/maps/paw_wonmap_main_rome.png"],
];
let camps = [];      // [{key, name, regions_ok}]
const VIEWS = [
  ["regions", "Regions"], ["areas", "Recruit areas"], ["factions", "Factions"], ["skills", "Skills"], ["buildings", "Buildings"], ["guides", "Guides"], ["maps", "Maps"],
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

// the check boxes (2026-12-10, user: "kan vi ha ckecklist för units som i ingame versionen"), as in the game's window:
// AoR, auxiliaries, mercenaries; S.ko = the unchecked ones ("a", "x", "m"). They filter the Recruit areas list, the
// groups on a region's card (by the group's gold heading, the window's own titles) and the gold regions of the map
const KINDS = [["a", "AoR"], ["x", "Aux"], ["m", "Mercs"]];
const KIND_OF_SUB = { "AoR": "a", "Auxiliary": "x", "Mercenaries": "m" };
const KIND_OF_HEAD = { "Areas of recruitment (AoR)": "a", "Auxiliaries": "x", "Mercenaries": "m" };
const koff = () => new Set((S.ko || "").split("").filter((k) => "axm".includes(k)));

// the Factions check boxes (2026-12-10, user: "kan vi få på map också och för reforms units och ships"), as the
// game's (check_items, fac_lines): Ships, then the faction's reforms (or "Land units" for a faction without reforms),
// five boxes at most; S.fo = the unchecked keys ("ships", "land", reform numbers), comma-separated
const fooff = () => new Set((S.fo || "").split(",").filter(Boolean));
function facItems(cd) {
  const rn = Array.isArray(cd.rn) ? cd.rn : [];
  const items = [["ships", "Ships"]];
  if (!rn.length) items.push(["land", "Land units"]);
  rn.forEach((name, i) => { if (items.length < 5) items.push([String(i + 1), name]); });
  return items;
}
// the game's shown(x): f = [levels, ship, AI-reform type, special reform]
function facShown(f, off, nr) {
  if (!f) return true;
  const [lv, nv, gt, sp] = f;
  if (nv === 1) return !off.has("ships");
  let any = false;
  if (nr === 0) any = !off.has("land"); else for (let n = 1; n <= nr; n++) if (!off.has(String(n))) any = true;
  if (!any) return false;
  if (nr === 0 || sp !== "" || gt !== "" || lv === "") return true;
  for (const ch of String(lv)) if (!off.has(ch)) return true;
  return false;
}
// a faction card's lines with the unchecked units left out, and the headings left without units (a group heading,
// then a kind heading indented 8, as fac_lines writes them)
function facFilter(cd, off) {
  const nr = Array.isArray(cd.rn) ? cd.rn.length : 0;
  const kept = cd.lines.filter((l) => !l.u || facShown(l.f, off, nr));
  const out = kept.filter((l, i) => {
    if (l.u) return true;
    const lvl = l.n ? 2 : 1;
    for (let j = i + 1; j < kept.length; j++) {
      if (kept[j].u) return true;
      if ((kept[j].n ? 2 : 1) <= lvl) return false;
    }
    return false;
  });
  return out.length ? out : [{ t: "None.", i: "d" }];   // as the game's card with nothing to show
}

// the skill tree (2026-12-12, user: "Kan vi göra både lists and trees? Både ingame och web"), laid out as the game's
// skill panel: tree nodes [{n name, ic icon, x column, y row, p parent (1-based, 0 none), r ranks, e effects, d}].
// Columns: each column a skill after another stands in gets a slot; a first skill without one sits over the middle
// of the skills after it (the general's 7 skills over their 14). S.sn = the clicked skill (1-based).
const TREE_W = 84, TREE_H = 118, TREE_GAP = 10, TREE_CH = 96;   // TREE_CH: a skill's height (style.css .tn)
function treeLayout(tree) {
  const childX = [...new Set(tree.filter((t) => t.p).map((t) => t.x))].sort((a, b) => a - b);
  const slot = new Map(childX.map((x, i) => [x, i]));
  const pos = tree.map((t) => slot.has(t.x) ? slot.get(t.x) : null);
  tree.forEach((t, i) => {
    if (pos[i] !== null) return;
    const kids = tree.map((c, j) => (c.p === i + 1 ? pos[j] : null)).filter((v) => v !== null);
    if (kids.length) pos[i] = kids.reduce((a, b) => a + b, 0) / kids.length;
  });
  // what is still without a place: its own slot after the others, in column order
  let next = childX.length;
  [...new Set(tree.filter((t, i) => pos[i] === null).map((t) => t.x))].sort((a, b) => a - b).forEach((x) => {
    tree.forEach((t, i) => { if (pos[i] === null && t.x === x) pos[i] = next; });
    next++;
  });
  const rowsY = [...new Set(tree.map((t) => t.y))].sort((a, b) => a - b);
  const row = new Map(rowsY.map((y, i) => [y, i]));
  const min = Math.min(...pos);
  // two skills in one place (DeI's Pontus navy: Wardens of Pontus and Masters of the Sea both at column 20, row 4): the
  // later one moves down to the first free row of its column, so both show
  const taken = new Set();
  return tree.map((t, i) => {
    const left = (pos[i] - min) * (TREE_W + TREE_GAP);
    let r = row.get(t.y);
    while (taken.has(left + "," + r)) r++;
    taken.add(left + "," + r);
    return { left, top: r * TREE_H };
  });
}
function ranksText(r) {
  if (!Array.isArray(r) || !r.length) return "";
  return "Rank " + r.join(" / ");
}
function treeHtml(cd) {
  const tree = cd.tree;
  const L = treeLayout(tree);
  const w = Math.max(...L.map((p) => p.left)) + TREE_W, h = Math.max(...L.map((p) => p.top)) + TREE_CH;
  const sel = Number(S.sn) >= 1 && Number(S.sn) <= tree.length ? Number(S.sn) : 0;
  // lines: from under the skill to over each skill after it, with a bend half-way
  const lines = tree.map((t, i) => {
    if (!t.p) return "";
    const a = L[t.p - 1], b = L[i];
    const x1 = a.left + TREE_W / 2, y1 = a.top + TREE_CH, x2 = b.left + TREE_W / 2, y2 = b.top;
    // another skill between them in the same column (the general's row-3 skills under a row-2 one): the line goes down
    // the gap beside that column, on the parent's side, and into the skill's icon from the side, so it doesn't look
    // like it comes from the skill above
    const between = L.some((p, j) => j !== i && j !== t.p - 1 && p.left === b.left && p.top > a.top && p.top < b.top);
    if (between) {
      const side = x1 < x2 ? -1 : 1;
      const gx = x2 + side * (TREE_W + TREE_GAP) / 2, iy = b.top + 24, my = y1 + (TREE_H - TREE_CH) / 2;
      return `<path d="M${x1} ${y1} V${my} H${gx} V${iy} H${x2 + side * 15}"/>`;
    }
    const my = y1 + (y2 - y1) / 2;
    return `<path d="M${x1} ${y1} V${my} H${x2} V${y2}"/>`;
  }).join("");
  const nodes = tree.map((t, i) => {
    const href = "#" + new URLSearchParams(Object.assign({}, S, { sn: String(i + 1) })).toString();
    const icon = t.ic ? `<img src="img/skills/${esc(t.ic)}.png" alt="">` : `<span class="noic"></span>`;
    const rk = Array.isArray(t.r) && t.r.length ? `<span class="tr">${esc(t.r.join(" / "))}</span>` : "";
    return `<a class="tn${sel === i + 1 ? " on" : ""}" href="${href}" style="left:${L[i].left}px;top:${L[i].top}px" ` +
      `title="${esc(plain(t.n))}">${icon}<span class="tt">${fmt(t.n)}</span>${rk}</a>`;
  }).join("");
  let detail = `<p class="d">Click a skill for its effects. Under each skill: the rank each level needs.</p>`;
  if (sel) {
    const t = tree[sel - 1];
    const par = t.p ? tree[t.p - 1].n : "";
    const sub = [par ? "After " + par : "", ranksText(t.r)].filter(Boolean).join(" - ");
    const fx = (Array.isArray(t.e) ? t.e : []).map(([x, g]) => `<div class="ln"><span class="tx ${g > 0 ? "g" : g < 0 ? "b" : "t"}">${fmt(x)}</span></div>`).join("");
    detail = `<div class="ln k"><span class="tx h">${fmt(t.n)}</span></div>` +
      (sub ? `<div class="ln"><span class="tx d">${fmt(sub)}</span></div>` : "") +
      (fx || (t.d ? `<div class="ln"><span class="tx d">${fmt(t.d)}</span></div>` : ""));
  }
  return `<h2>${fmt(cd.title)}</h2><div class="csub">${fmt(cd.sub)}</div>` +
    `<div class="tree-wrap"><div class="tree" style="width:${w}px;height:${h}px">` +
    `<svg class="tree-lines" width="${w}" height="${h}">${lines}</svg>${nodes}</div></div>` +
    `<div class="tree-detail">${detail}</div>` + (cd.note ? `<div class="note">${fmt(cd.note)}</div>` : "");
}

// the building browser (2026-12-12, user: "building browser next"): data/<camp>/buildings.json (tools/gen_enc_buildings.py)
// F faction -> {g its chains, v its variant keys (faction, subculture, culture), m military group}; C chain -> {n game
// label, lv levels, g list group}; B level -> {l level, c cost, t turns, fx effects [text, good 1 / bad -1, icon] in the game's order, ga garrison [group, count] (F.gu: group -> units), up upgrades, re resource, te
// technologies, cap, pg DeI growth [own, foreign], sp DeI supply [food, share, storage], un units}; N level -> {variant:
// [name, icon, short, 1 = disabled, description's number in X]}; X descriptions; TI technology -> icon; rk resource key; U unit -> [name, regional]; M group -> units. S.k = chain, S.sn = level key, S.st "t" = tree.
// a level's variant for the faction: its own, else its subculture's, else its culture's, else the one for all (the most
// specific one decides; a variant with disables (4th value 1) means the faction can't build the level). Name and icon:
// that variant's, else (no text in it) the next one's with a name
function bVar(BD, fac, b) {
  const n = BD.N[b] || {};
  return (BD.F[fac] || { v: [] }).v.concat([""]).filter((k) => n[k]).map((k) => n[k]);
}
function bName(BD, fac, b) {
  const vs = bVar(BD, fac, b);
  const named = vs.find((v) => v[0]) || Object.values(BD.N[b] || {}).find((v) => v[0]);
  if (vs.length) return [named ? named[0] : b, vs[0][1] || (named || [])[1] || "", vs[0][2] || (named || [])[2] || ""];
  return Object.values(BD.N[b] || {})[0] || [b, "", ""];
}
// a level the faction can build: the game shows no level without a variant for the faction (DeI: the Getae's, Sparta's,
// Athens' own levels in shared chains), nor one whose variant disables it
function bHas(BD, fac, b) {
  const vs = bVar(BD, fac, b);
  return vs.length > 0 && !vs[0][3];
}
const bLevels = (BD, fac, ch) => BD.C[ch].lv.filter((b) => bHas(BD, fac, b));
const bIcon = (ic, cls) => ic ? `<img class="${cls || "bic"}" loading="lazy" src="img/b/${esc(ic)}.png" alt="">` : `<span class="${cls || "bic"} noic"></span>`;
const pct = (v) => (v > 0 ? "+" : "") + (Math.round(v * 10000) / 100) + "%";
function bLevelHtml(BD, fac, b, units) {
  const x = BD.B[b], [name, ic, short] = bName(BD, fac, b);
  const ch = Object.keys(BD.C).find((c) => BD.C[c].lv.includes(b));
  const out = [`<div class="bl-head">${bIcon(ic, "bic big")}<div><h3>${fmt(name)}</h3>` +
    `<div class="d">Level ${x.l}${ch && BD.C[ch].n ? " - " + fmt(BD.C[ch].n) : ""}</div>${short ? `<p>${fmt(short)}</p>` : ""}</div></div>`];
  const line = (t, c) => `<div class="ln"><span class="tx ${c || "t"}">${t}</span></div>`;
  // a need with its icon (the game's technology picture, the Resources map's icon): img/t, img/r
  const need = (kind, i, t) => `<div class="ln">${i ? `<img class="need" loading="lazy" src="img/${kind}/${esc(i)}.png" alt="">` : ""}<span class="tx m">${t}</span></div>`;
  out.push(line(`Cost ${x.c.toLocaleString("en")}, ${x.t} turn${x.t === 1 ? "" : "s"} to build`));
  // as on the game's own building page: 40% of the cost, ruined 80% (133 levels read in game 2026-12-13)
  const part = (p) => Math.floor(x.c * p + 0.5).toLocaleString("en");
  if (x.c) out.push(line(`Repair cost ${part(0.4)}, if ruined ${part(0.8)}`));
  // the level's technology from the faction's own tree (F.t): the table lists one per culture's tree (up to 12); one
  // from another tree doesn't lock the level (checked in game 2026-12-12: Carthage's construction list showed the lock
  // on exactly the 3 levels with a technology from its own tree; barbarians build their level-2 city in the Grand
  // Campaign although its only listed technology is an Empire Divided one)
  if (x.te) {
    const tree = new Set((BD.F[fac] || {}).t || []);
    const own = new Map(x.te.filter((t) => tree.has(t)).map((t) => [BD.T[t], BD.TI[t]]));
    let k = 0;
    for (const [n, i] of own) out.push(need("t", i, (k++ ? "or the technology " : "Needs the technology ") + fmt(n)));
  }
  if (x.re) out.push(need("r", x.rk, "Needs the resource " + fmt(x.re) + " in the region"));
  if (x.cap) out.push(line("Only in the capital", "m"));
  if (x.up) {
    const ups = x.up.filter((u) => bHas(BD, fac, u));
    const own = ups.filter((u) => ch && BD.C[ch].lv.includes(u)), other = ups.filter((u) => !own.includes(u));
    const link = (u) => `<a href="#${new URLSearchParams(Object.assign({}, S, { sn: u, u: "" }))}">${fmt(bName(BD, fac, u)[0])}</a>`;
    if (own.length) out.push(line("Upgrades to " + own.map(link).join(", ")));
    for (const u of other) {
      const oc = Object.keys(BD.C).find((c) => BD.C[c].lv.includes(u));
      const href = "#" + new URLSearchParams(Object.assign({}, S, { k: oc || "", sn: u, u: "" }));
      const nm = fmt(bName(BD, fac, u)[0]);
      out.push(line(oc && BD.F[fac].g.includes(oc) ? `Upgrades to <a href="${href}">${nm}</a> (another building)` : `Upgrades to ${nm} (another building)`));
    }
  }
  out.push(`<h4>Effects</h4>`);
  out.push(x.fx.length ? x.fx.map(([t, g, i]) => `<div class="ln fx">${i ? `<img loading="lazy" src="img/e/${esc(i)}.png" alt="">` : "<i></i>"}` +
    `<span class="tx ${g > 0 ? "g" : g < 0 ? "b" : "t"}">${fmt(t)}</span></div>`).join("") : line("None.", "d"));
  // the garrison: n of every unit of a group the faction may have, as on the game's page (a big port: ships and marines)
  if (x.ga) {
    const gu = (BD.F[fac] || {}).gu || {}, sum = new Map();
    const nm = (u) => fmt((units && units[u] && units[u].name) || BD.U[u][0]);
    for (const [k, n] of x.ga) for (const u of gu[k] || []) sum.set(nm(u), (sum.get(nm(u)) || 0) + n);
    if (sum.size) out.push(`<h4>Garrison</h4>` + [...sum].map(([t, n]) => line(`${n} ${t}`)).join(""));
  }
  // DeI's scripts: population growth (population_modifiers.lua) and supply (supply_system_buildings.lua)
  if (x.pg) {
    const cls = ["Upper class", "Middle class", "Lower class", "Foreigners"];
    out.push(`<h4>Population growth a year (DeI)</h4><table class="det bpg"><tr><td></td><td class="v">Your religion</td>` +
      `<td class="v">Another religion</td></tr>` + cls.map((c, i) => `<tr><td>${c}</td><td class="v">${pct(x.pg[0][i])}</td>` +
      `<td class="v">${pct(x.pg[1][i])}</td></tr>`).join("") + `</table>` +
      line("Split over the turns of a year; \"religion\" is the region's main culture.", "d"));
  }
  if (x.sp) {
    const [food, share, store] = x.sp, s = [];
    if (food) s.push(line((food > 0 ? "+" : "") + food + " food a turn", food > 0 ? "g" : "b"));
    // supply_system_production.lua: the share is of the region's base food (fertility, season), and each supply building
    // in the region's slots replaces the share of the one before (population_supply.md B: "last one wins")
    if (share) s.push(line(pct(share) + " of the region's base food (fertility and season); a region with several supply buildings gets only the share of the last one in its building slots, even if that is none", "g"));
    if (store) s.push(line("+" + store + " storage", "g"));
    if (s.length) out.push(`<h4>Supply (DeI)</h4>` + s.join(""));
  }
  if (x.un) {
    const mg = new Set(BD.M[(BD.F[fac] || {}).m] || []);
    const us = x.un.filter((u) => mg.has(u));
    // names from the unit pages (data/units.json: the ships' too), else the building data's
    const uName = (u) => (units && units[u] && units[u].name) || BD.U[u][0];
    const byName = (a, b) => uName(a).localeCompare(uName(b));
    const core = us.filter((u) => !BD.U[u][1]).sort(byName), reg = us.filter((u) => BD.U[u][1]).sort(byName);
    if (core.length || reg.length) out.push(`<h4>Units</h4>` + line("Which of these you can recruit also depends on your reforms (see Factions).", "d"));
    for (const u of core) {
      const href = "#" + new URLSearchParams(Object.assign({}, S, { u }));
      const card = units && units[u] ? units[u].card : null;
      out.push(`<div class="ln"><a class="unit" href="${href}">${cardImg(card)}<span class="tx t">${fmt(uName(u))}</span></a></div>`);
    }
    if (reg.length) {
      const names = reg.map((u) => `<a href="#${new URLSearchParams(Object.assign({}, S, { u }))}">${fmt(uName(u))}</a>`);
      out.push(`<details class="breg"><summary>${reg.length} regional unit${reg.length === 1 ? "" : "s"}: only in regions with ` +
        `their resource${S.c === "main_rome" ? " (see Regions and Recruit areas)" : ""}</summary><div class="d">${names.join(", ")}</div></details>`);
    }
  }
  // the full description, as in the game's building details
  const tx = (bVar(BD, fac, b).find((v) => v[4]) || [])[4];
  if (tx) out.push(`<h4>Description</h4><p class="bdesc">${fmt(BD.X[tx - 1])}</p>`);
  return out.join("");
}
// a chain's levels as a tree through its upgrades: a level's column is the middle of the levels it upgrades to, its row
// its level number
const BT_W = 96, BT_H = 112, BT_GAP = 10, BT_CH = 86;
function bTreeHtml(BD, fac, ch, sel) {
  const lv = bLevels(BD, fac, ch), inC = new Set(lv);
  const kids = Object.fromEntries(lv.map((b) => [b, (BD.B[b].up || []).filter((u) => inC.has(u))]));
  const hasPar = new Set(lv.flatMap((b) => kids[b]));
  const col = {}, seen = new Set();
  let next = 0;
  const place = (b) => {
    seen.add(b);
    const ks = kids[b].filter((k) => !seen.has(k) && BD.B[k].l > BD.B[b].l);
    // a level several levels lead to belongs to the first of them; the others get columns of their own
    const cs = [];
    ks.forEach((k) => { if (!seen.has(k)) { place(k); cs.push(col[k]); } });
    col[b] = cs.length ? (Math.min(...cs) + Math.max(...cs)) / 2 : next++;
  };
  lv.filter((b) => !hasPar.has(b)).forEach((b) => { if (!seen.has(b)) place(b); });
  lv.forEach((b) => { if (!seen.has(b)) place(b); });
  // and it stands in the middle of them, if nothing comes after it and its row has room there
  lv.forEach((b) => {
    const ps = lv.filter((p) => kids[p].includes(b)).map((p) => col[p]);
    if (ps.length < 2 || kids[b].length) return;
    const mid = (Math.min(...ps) + Math.max(...ps)) / 2;
    if (lv.every((o) => o === b || BD.B[o].l !== BD.B[b].l || Math.abs(col[o] - mid) >= 1)) col[b] = mid;
  });
  const minL = Math.min(...lv.map((b) => BD.B[b].l));
  const taken = new Set();
  const pos = {};
  for (const b of lv) {
    let r = BD.B[b].l - minL;
    while (taken.has(col[b] + "," + r)) r++;
    taken.add(col[b] + "," + r);
    pos[b] = { left: col[b] * (BT_W + BT_GAP), top: r * BT_H };
  }
  const w = Math.max(...lv.map((b) => pos[b].left)) + BT_W, h = Math.max(...lv.map((b) => pos[b].top)) + BT_CH;
  let lines = "";
  for (const b of lv) for (const k of kids[b]) {
    const a = pos[b], c = pos[k];
    if (c.top <= a.top) continue;
    const x1 = a.left + BT_W / 2, y1 = a.top + 52, x2 = c.left + BT_W / 2, y2 = c.top;
    const my = y2 - (BT_H - BT_CH) / 2 - 4;
    lines += `<path d="M${x1} ${y1} V${my} H${x2} V${y2}"/>`;
  }
  const nodes = lv.map((b) => {
    const [n, ic] = bName(BD, fac, b);
    const href = "#" + new URLSearchParams(Object.assign({}, S, { sn: b, u: "" }));
    return `<a class="tn bn${sel === b ? " on" : ""}" href="${href}" style="left:${pos[b].left}px;top:${pos[b].top}px" title="${esc(plain(n))}">` +
      `${bIcon(ic)}<span class="tt">${fmt(n)}</span></a>`;
  }).join("");
  return `<div class="tree-wrap"><div class="tree" style="width:${w}px;height:${h}px">` +
    `<svg class="tree-lines" width="${w}" height="${h}">${lines}</svg>${nodes}</div></div>`;
}
async function buildingsCard(BD, fac, facName, ch) {
  if (!ch) return `<p class="d">Pick a building on the left.</p>`;
  const units = await get("data/units.json");
  const lv = bLevels(BD, fac, ch);
  const [n0] = bName(BD, fac, lv[0]);
  const head = `<h2>${fmt(n0)}</h2><div class="csub">${esc(BD.C[ch].g)}${BD.C[ch].n ? " - " + fmt(BD.C[ch].n) : ""} - ` +
    `${lv.length} level${lv.length === 1 ? "" : "s"}, as ${esc(facName)} builds it</div>`;
  if (S.st === "t") {
    const sel = lv.includes(S.sn) ? S.sn : null;
    return head + bTreeHtml(BD, fac, ch, sel) + `<div class="tree-detail">` +
      (sel ? bLevelHtml(BD, fac, sel, units) : `<p class="d">Click a level for what it costs and does.</p>`) + `</div>`;
  }
  return head + lv.map((b) => `<div class="blev${S.sn === b ? " on" : ""}" id="bl-${esc(b)}">${bLevelHtml(BD, fac, b, units)}</div>`).join("");
}

function cardHtml(cd, ctx) {
  if (!cd) return `<p class="d">Pick a row on the left.</p>`;
  if (cd.html) return `<h2>${fmt(cd.title)}</h2>` + cd.html;   // a picture card (Maps)
  let lines = cd.lines;
  if (ctx.fac) {
    lines = facFilter(cd, fooff());
  }
  if (ctx.kinds) {   // a region's card: leave out the groups of unchecked kinds (heading and its lines)
    const off = koff();
    let cur = null;
    lines = lines.filter((l) => {
      if (l.i === "h") cur = KIND_OF_HEAD[plain(l.t)] || null;
      return !(cur && off.has(cur));
    });
  }
  return `<h2>${fmt(cd.title)}</h2><div class="csub">${fmt(cd.sub)}</div>` +
    lines.map((l) => lineHtml(l, ctx)).join("") + (cd.note ? `<div class="note">${fmt(cd.note)}</div>` : "");
}

// the map (2026-12-10, user: "kan man göra web kartan för units också, AoR, Aux och Mercs"): the game's map picture
// with a dot per region (data/main_rome/map.json): green yours, red another faction's, grey abandoned (at the start, as
// the play-as faction); gold = what the open page points to, blue = mercenary pools; a dot opens its region
function mapHtml(M, P, gold, blue, sel, legend) {
  const held = Object.fromEntries(P.regions.map((r) => [r.key, r.sub]));
  let dots = "";
  for (const [k, [x, y]] of Object.entries(M.pts)) {
    const own = M.own[k];
    const cls = gold.has(k) ? "g" : (blue.has(k) ? "m" : (!own ? "n" : (own === S.p ? "y" : "o")));
    const r = (gold.has(k) || blue.has(k) || k === sel) ? 6 : 4.5;
    const href = "#" + new URLSearchParams({ c: S.c, p: S.p, v: "maps", k: "recruit", r: k, ko: S.ko || "" });
    dots += `<a href="${href}"><circle class="${cls}${k === sel ? " sel" : ""}" cx="${x}" cy="${y}" r="${r}">` +
      `<title>${esc(M.name[k] || k)} - ${esc(held[k] || "")}</title></circle></a>`;
  }
  const key = [["y", "Yours"], ["o", "Another faction's"], ["n", "Abandoned"]].concat(legend)
    .map(([c, t]) => `<span><svg width="12" height="12"><circle class="${c}" cx="6" cy="6" r="5"/></svg> ${esc(t)}</span>`).join("");
  return `<div class="mapw"><img src="img/maps/paw_recruit_map.png" alt=""><svg viewBox="0 0 870 712">${dots}</svg></div>` +
    `<div class="mkey">${key}</div>`;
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
  $("list").innerHTML = rows.filter((r) => !f || (plain(r.title) + " " + plain(r.sub) + " " + (r.s || "")).toLowerCase().includes(f))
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
  // play-as: the Grand Campaign's regions and areas as that faction sees them at the start; in every campaign the
  // faction of Skills and Guides (user 2026-12-10: "på GC kan vi välja vem vi ska spela som men inte på de andra")
  const playable = D.site.regions_ok ? D.site.play : facs.map((r) => r.key);
  if (!playable.includes(S.p)) S.p = playable.includes("rom_rome") ? "rom_rome" : (playable.find((k) => /rom(e|a)/.test(k)) || playable[0]);
  $("play").innerHTML = facs.filter((r) => playable.includes(r.key))
    .map((r) => `<option value="${esc(r.key)}">${esc(r.title)}</option>`).join("");
  $("play").value = S.p;
  const gc = D.site.regions_ok;
  const M = gc ? await get(`data/${S.c}/map.json`) : null;
  const P = gc ? await get(`data/${S.c}/play_${S.p}.json`) : null;
  const off = koff();
  // the check boxes: on Regions, Recruit areas and the Recruitment map
  const showKinds = gc && (S.v === "regions" || S.v === "areas" || (S.v === "maps" && (S.k || "recruit") === "recruit"));
  const boxes = (items, set, grp) => items.map(([k, t]) =>
    `<label><input type="checkbox" data-g="${grp}" data-k="${esc(k)}"${set.has(k) ? "" : " checked"}> ${esc(t)}</label>`).join("");
  $("kinds").style.display = showKinds ? "" : "none";
  if (showKinds) $("kinds").innerHTML = boxes(KINDS, off, "ko");
  const views = VIEWS.filter(([v]) => D.site.regions_ok || (v !== "regions" && v !== "areas" && v !== "maps"));
  if (!views.find(([v]) => v === S.v)) S.v = "guides";
  $("tabs").innerHTML = views.map(([v, name]) => `<a href="#${new URLSearchParams({ c: S.c, p: S.p || "", v, f: S.f || "", ko: S.ko || "", st: S.st || "" })}" class="${v === S.v ? "on" : ""}">${name}</a>`).join("");
  // the faction for skills and guides: the one opened under Factions, else the play-as faction, else the first
  const fac = (S.f && facs.find((r) => r.key === S.f)) ? S.f : (S.p && facs.find((r) => r.key === S.p) ? S.p : facs[0].key);
  const facName = (facs.find((r) => r.key === fac) || {}).title || fac;
  let rows = [], card = null, title = "", sub = "", recOf = null, BD = null;
  if (S.v === "regions" || S.v === "areas") {
    rows = S.v === "regions" ? P.regions : P.areas.filter((r) => !off.has(KIND_OF_SUB[r.sub]));
    title = S.v === "regions" ? "All regions" : "Recruit areas";
    sub = S.v === "regions" ? "What can I recruit here? Each region's units" : "AoR and auxiliary areas, mercenary pools";
    if (!S.k) S.k = S.v === "regions" ? (rows.find((r) => r.sub === "Yours") || rows[0]).key : rows[0].key;
    if (S.v === "areas" && !rows.find((r) => r.key === S.k)) S.k = rows.length ? rows[0].key : null;
    card = (S.v === "regions" ? P.rcards : P.acards)[S.k];
    recOf = (u) => P.units[u];
  } else if (S.v === "factions") {
    rows = facs; title = "Factions"; sub = "The playable factions' core units by reform";
    if (!S.k) S.k = fac;
    card = D.factions.cards[S.k];
    recOf = (u) => (D.factions.units[S.k] || {})[u];
    if (card && !S.u) { $("kinds").style.display = ""; $("kinds").innerHTML = boxes(facItems(card), fooff(), "fo"); }
  } else if (S.v === "skills") {
    const sk = D.skills[fac] || { rows: [], cards: {} };
    rows = sk.rows.map((r) => Object.assign({}, r, { key: r.kind }));
    title = "Skills and traditions"; sub = `Of ${facName}; another faction: pick it in Play as, or open it under Factions`;
    if (!S.k || !sk.cards[S.k]) S.k = rows.length ? rows[0].key : null;
    card = sk.cards[S.k];
    // List or Tree (S.st = "t"): the tree when the card has one (2026-12-12, user: both lists and trees)
    if (card && Array.isArray(card.tree) && card.tree.length) {
      const t = S.st === "t";
      $("kinds").style.display = "";
      $("kinds").innerHTML = `<label><input type="radio" name="st" data-g="st" data-k=""${t ? "" : " checked"}> List</label>` +
        `<label><input type="radio" name="st" data-g="st" data-k="t"${t ? " checked" : ""}> Tree</label>`;
    }
  } else if (S.v === "buildings") {
    BD = await get(`data/${S.c}/buildings.json`);
    const F = BD.F[fac];
    if (F) {
      const gi = (c) => BD.G.indexOf(BD.C[c].g);
      rows = F.g.filter((c) => bLevels(BD, fac, c).length).sort((a, b) => gi(a) - gi(b)).map((c) => {
        const lv = bLevels(BD, fac, c), names = [...new Set(lv.map((b) => plain(bName(BD, fac, b)[0])))];
        return { key: c, title: names[0], sub: BD.C[c].g, n: names,
          line2: esc(names.slice(1, 5).join(" / ") + (names.length > 5 ? " ..." : "")), s: names.join(" ") + " " + (BD.C[c].n || "") };
      });
    }
    // two chains with the same first name (the minor settlements' "Roman Hamlet" per resource, two "Consecrated
    // Ground"): the game's chain label, else what its key says (resource, minor settlement, region)
    const cnt = {};
    const same = {};
    rows.forEach((r) => { cnt[r.title] = (cnt[r.title] || 0) + 1; const i = r.title + "|" + plain(BD.C[r.key].n); same[i] = (same[i] || 0) + 1; });
    const hint = (c) => {
      const m = c.match(/minor_([a-z_]+)$/) || c.match(/quarter_([a-z]+)_chain$/);
      const h = m ? m[1] : (/_minor(_[A-Z]+)?$/.test(c) ? "minor settlement" : "");
      return h ? h.replace(/_/g, " ").replace(/^./, (x) => x.toUpperCase()) : "";
    };
    rows.forEach((r) => { if (cnt[r.title] > 1) { const n = plain(BD.C[r.key].n), k = hint(r.key);
      // the same label too (DeI's two "Persian Immigrants"): label and key hint
      const h = n ? (k && same[r.title + "|" + n] > 1 ? n + ", " + k : n) : k; if (h) r.title += " (" + h + ")"; } });
    title = "Buildings"; sub = `What ${facName} can build; another faction: pick it in Play as, or open it under Factions`;
    if (!S.k || !rows.find((r) => r.key === S.k)) S.k = rows.length ? rows[0].key : null;
    $("kinds").style.display = "";
    const t = S.st === "t";
    $("kinds").innerHTML = `<label><input type="radio" name="st" data-g="st" data-k=""${t ? "" : " checked"}> List</label>` +
      `<label><input type="radio" name="st" data-g="st" data-k="t"${t ? " checked" : ""}> Tree</label>`;
  } else if (S.v === "maps") {
    // the Grand Campaign's maps: Recruitment (2026-12-10, user: "stoppa karta under map inte under regions, areas of
    // recrutmen eller factions. När man trycker på kartan får man upp units till höger": the map left, the clicked
    // region's card or a unit's page right, the unit's regions then gold / blue), and the two guide pictures
    // (tools/gen_enc_mapdata.py, icons by ChatGPT), the same pictures as in game
    rows = MAPS.map(([key, t, line2]) => ({ key, title: t, line2 }));
    title = "Maps"; sub = "The Grand Campaign at the start";
    if (!S.k || !MAPS.find(([k]) => k === S.k)) S.k = MAPS[0][0];
    const m = MAPS.find(([k]) => k === S.k);
    if (S.k === "recruit") {
      recOf = (u) => P.units[u];
      const arr = (v) => (Array.isArray(v) ? v : []);
      const um = S.u && M.unit[S.u];
      let gold = new Set(), blue = new Set(), legend;
      if (S.u) {
        gold = new Set(arr(um && um.r)); blue = new Set(arr(um && um.m));
        legend = [gold.size ? ["g", "Recruited here (its buildings)"] : null, blue.size ? ["m", "Its mercenary pools"] : null].filter(Boolean);
      } else {
        // with a box unchecked: gold where you can recruit the checked kinds (as the game's Regions map)
        if (off.size) for (const [k, ks] of Object.entries(P.kinds || {})) if ([...ks].some((x) => !off.has(x))) gold.add(k);
        const on = KINDS.filter(([k]) => !off.has(k)).map(([, t]) => t).join(" or ");
        legend = off.size ? [["g", on ? "You can recruit " + on + " here" : "Nothing checked"]] : [];
      }
      if (S.r) legend.push(["sel", "The open region"]);
      const right = S.u ? await unitHtml(S.u, recOf(S.u))
        : (S.r && P.rcards[S.r] ? cardHtml(P.rcards[S.r], { units: true, kinds: true }) : `<p class="d">Click a region on the map for its units.</p>`);
      card = { title: m[1], html: `<p class="d">${esc(m[2])}</p><div class="mapsplit"><div>${mapHtml(M, P, gold, blue, S.r, legend)}</div>` +
        `<div class="mright">${right}</div></div>` };
      recOf = null;   // the unit page is drawn inside the card
    } else {
      card = { title: m[1], html: `<p class="d">${esc(m[2])}</p><a href="${m[3]}" target="_blank"><img class="map" src="${m[3]}" alt="${esc(m[1])}"></a>` };
    }
  } else {
    rows = D.guides.rows; title = "Guides"; sub = "DeI's systems in plain words";
    if (!S.k) S.k = "encyclopedia";
    card = D.guides.cards[S.k] || (D.guides.per_faction[S.k] || {})[fac];
  }
  drawList(title, sub, rows, S.k);
  if (S.u && recOf) {
    $("card").innerHTML = `<p class="loading">Loading...</p>`;
    $("card").innerHTML = await unitHtml(S.u, recOf(S.u));
  } else if (S.v === "buildings") {
    $("card").innerHTML = await buildingsCard(BD, fac, facName, S.k);
    const el = S.sn && S.st !== "t" && document.getElementById("bl-" + S.sn);
    if (el) el.scrollIntoView({ block: "nearest" });
  } else if (S.v === "skills" && S.st === "t" && card && Array.isArray(card.tree) && card.tree.length) {
    $("card").innerHTML = treeHtml(card);
  } else {
    $("card").innerHTML = cardHtml(card, { units: !!recOf, kinds: gc && S.v === "regions", fac: S.v === "factions" });
  }
  const on = $("list").querySelector("li.on");
  if (on && !S.u) on.scrollIntoView({ block: "nearest" });
}

async function main() {
  camps = await get("data/camps.json");
  $("camp").innerHTML = camps.map((c) => `<option value="${esc(c.key)}">${esc(c.name)}</option>`).join("");
  $("camp").onchange = () => go({ c: $("camp").value, p: "", k: "", u: "", f: "" });
  $("play").onchange = () => go({ p: $("play").value, k: "", u: "", f: "" });
  $("kinds").onchange = (e) => {
    const k = e.target.dataset.k;
    if (e.target.dataset.g === "st") { go({ st: k, sn: S.v === "buildings" ? S.sn : "" }); return; }
    if (e.target.dataset.g === "fo") {
      const off = fooff();
      if (e.target.checked) off.delete(k); else off.add(k);
      go({ fo: [...off].sort().join(",") });
      return;
    }
    const off = koff();
    if (e.target.checked) off.delete(k); else off.add(k);
    go({ ko: [...off].sort().join("") });
  };
  $("filter").oninput = () => drawList($("list-title").textContent, $("list-sub").innerHTML, lastList, S.k);
  $("list").onclick = (e) => {
    const li = e.target.closest("li");
    if (!li) return;
    const k = li.dataset.k;
    const change = { k, u: "", r: "", fo: "", sn: "" };
    if (S.v === "factions") change.f = k;   // skills and guides follow the faction opened here
    go(change);
  };
  window.onhashchange = render;
  render().catch(showError);
}
function showError(e) { $("card").innerHTML = `<p class="b">${esc(e.message || e)}</p>`; console.error(e); }
window.addEventListener("unhandledrejection", (e) => showError(e.reason));
main().catch(showError);
