/* Lecteur SaveClip : pagination en colonnes, sections chargées à la demande,
   position et réglages enregistrés sur le téléphone (aucun compte). */
(window.i18n ? window.i18n.ready : Promise.resolve()).then(() => {
  const T = window.T || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m)) : s));
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;
  const book = JSON.parse($("book").textContent);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const nf = new Intl.NumberFormat(window.i18n ? window.i18n.lang : "fr");
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };
  const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const text = $("text"), pageEl = $("page"), state = $("state");
  const prefs = Object.assign({ size: 100, theme: "", font: "serif", lh: 1.65 }, store.get("rd-prefs") || {});
  const saved = store.get("rd:" + book.id) || {};
  let n = 1, s = 0, sizes = [1], chars = 1, toc = [], page = 0, pages = 1, step = 1, busy = false, ended = false;
  const cache = new Map();

  /* ---------- Réglages ---------- */
  function applyPrefs() {
    const base = innerWidth < 600 ? 18 : 20;
    root.style.setProperty("--fs", `${(base * prefs.size) / 100}px`);
    root.style.setProperty("--lh", prefs.lh);
    if (prefs.theme) root.dataset.rd = prefs.theme; else delete root.dataset.rd;
    root.dataset.font = prefs.font;
    $("size-v").textContent = `${prefs.size} %`;
    document.querySelectorAll("[data-theme]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.theme === (prefs.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "nuit" : "jour"))));
    document.querySelectorAll("[data-font]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.font === prefs.font));
    document.querySelectorAll("[data-lh]").forEach((b) => b.setAttribute("aria-pressed", +b.dataset.lh === +prefs.lh));
    $("tc").content = getComputedStyle(document.body).backgroundColor || "#f7f3ea";
    store.set("rd-prefs", prefs);
  }
  $("sheet-set").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.size) prefs.size = Math.max(70, Math.min(180, prefs.size + 10 * +b.dataset.size));
    if (b.dataset.theme) prefs.theme = b.dataset.theme;
    if (b.dataset.font) prefs.font = b.dataset.font;
    if (b.dataset.lh) prefs.lh = +b.dataset.lh;
    const f = frac(); applyPrefs(); layout(f);
  });

  /* ---------- Mise en page ---------- */
  function render(items) {
    text.innerHTML = items.map((it, i) => {
      if (it.h) return `<h3 data-i="${i}">${esc(it.h)}</h3>`;
      if (it.v) return `<div class="v">${it.v.map((l) => `<span>${esc(l)}</span>`).join("")}</div>`;
      if (it.sep) return `<p class="sep">* * *</p>`;
      return `<p>${esc(it.p)}</p>`;
    }).join("") + (s === n - 1 ? endHTML() : "");
  }
  function endHTML() {
    return `<div class="end"><b>${esc(T("Fin"))}</b><span>${esc(T("Tu as terminé « {t} ».", { t: book.t }))}</span><br>` +
      `<a href="/livres">${esc(T("Trouver un autre livre"))}</a></div>`;
  }
  function layout(f) {
    const cs = getComputedStyle(pageEl);
    const W = pageEl.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const gap = innerWidth >= 900 ? 72 : 48;
    const cols = W >= 860 ? 2 : 1;
    const colW = cols === 2 ? (W - gap) / 2 : W;
    text.style.width = `${W}px`;
    text.style.columnWidth = `${colW}px`;
    text.style.columnGap = `${gap}px`;
    step = W + gap;
    pages = Math.max(1, Math.round((text.scrollWidth + gap) / step));
    go(f == null ? page : Math.round(f * pages), true);
  }
  const frac = () => (pages > 1 ? page / pages : 0);

  function go(p, jump) {
    page = Math.max(0, Math.min(p, pages - 1));
    text.classList.toggle("jump", !!jump || reduce);
    text.style.transform = `translateX(${-page * step}px)`;
    ended = s === n - 1 && page === pages - 1;
    status();
  }

  /* ---------- Position, temps restant, sauvegarde ---------- */
  function status() {
    const before = sizes.slice(0, s).reduce((a, b) => a + b, 0);
    const pos = (before + (pages > 1 ? page / (pages - 1) : 1) * sizes[s]) / chars;
    const pct = Math.min(100, Math.max(0, Math.round(pos * 100)));
    const perPage = sizes[s] / pages;
    const total = Math.max(1, Math.round(chars / perPage));
    const cur = Math.min(total, Math.round(pos * (total - 1)) + 1);
    $("bar").style.width = pct + "%";
    $("pos").textContent = T("Page {a} sur {b}", { a: nf.format(cur), b: nf.format(total) });
    const mins = Math.round(((1 - pos) * chars) / 1100);       // ≈ 1 100 signes par minute
    $("left").textContent = ended ? T("Terminé") : mins < 1 ? T("Moins d'une minute") :
      mins < 60 ? T("{n} min restantes", { n: mins }) : T("{h} h {m} min restantes", { h: Math.floor(mins / 60), m: mins % 60 });
    save(pct);
  }
  let saveT;
  function save(pct) {
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      store.set("rd:" + book.id, { s, f: frac(), pct, ts: Date.now() });
      const list = (store.get("rd-recent") || []).filter((x) => x.id !== book.id);
      list.unshift({ id: book.id, t: book.t, a: book.a, c: book.c, u: book.u, l: book.l, pct, ts: Date.now() });
      store.set("rd-recent", list.slice(0, 12));
    }, 250);
  }

  /* ---------- Sections ---------- */
  async function fetchSection(i) {
    if (cache.has(i)) return cache.get(i);
    const p = fetch(`/api/lecture/${book.id}?s=${i}`).then(async (r) => {
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(T(d.error || d.detail || "Impossible d'ouvrir ce livre pour le moment."));
      return d;
    });
    cache.set(i, p);
    p.catch(() => cache.delete(i));
    return p;
  }
  async function open(i, where) {
    if (busy) return; busy = true;
    try {
      const d = await fetchSection(i);
      n = d.n; s = d.s; sizes = d.sizes; chars = d.chars;
      if (d.toc) toc = d.toc;
      text.classList.add("fade", "jump");
      render(d.items);
      await new Promise((r) => requestAnimationFrame(r));
      if (typeof where === "number") layout(where);
      else if (where === "end") { layout(0); go(pages - 1, true); }
      else if (where && where.h != null) { layout(0); const h = text.querySelector(`h3[data-i="${where.h}"]`); go(h ? pageOf(h) : 0, true); }
      else layout(0);
      requestAnimationFrame(() => text.classList.remove("fade"));
      state.classList.add("off"); setTimeout(() => (state.hidden = true), 400);
      if (s + 1 < n) fetchSection(s + 1).catch(() => {});      // la suite est prête avant d'arriver
    } catch (err) {
      fail(err.message);
    } finally { busy = false; }
  }
  function pageOf(el) {
    const x = el.getBoundingClientRect().left - text.getBoundingClientRect().left;
    return Math.floor((x + 4) / step);
  }
  function fail(msg) {
    state.hidden = false; state.classList.remove("off"); state.classList.add("err");
    $("state-msg").innerHTML = `${esc(msg)}<br><br><a href="/livres/${book.id}/epub">${esc(T("Télécharger en EPUB"))}</a> · <a href="${esc(book.u)}">${esc(T("Retour"))}</a>`;
  }

  function next() {
    if (page < pages - 1) go(page + 1);
    else if (s < n - 1) open(s + 1, 0);
  }
  function prev() {
    if (page > 0) go(page - 1);
    else if (s > 0) open(s - 1, "end");
  }

  /* ---------- Commandes : toucher, glisser, clavier ---------- */
  $("z-next").addEventListener("click", next);
  $("z-prev").addEventListener("click", prev);
  $("z-mid").addEventListener("click", () => document.body.classList.toggle("calm"));
  let sx = null, sy = 0;
  $("view").addEventListener("pointerdown", (e) => { sx = e.clientX; sy = e.clientY; });
  $("view").addEventListener("pointerup", (e) => {
    if (sx == null) return;
    const dx = e.clientX - sx, dy = e.clientY - sy; sx = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) { e.preventDefault(); (dx < 0 ? next : prev)(); swiped = Date.now(); }
  });
  let swiped = 0;
  ["z-next", "z-prev", "z-mid"].forEach((id) => $(id).addEventListener("click", (e) => { if (Date.now() - swiped < 400) e.stopImmediatePropagation(); }, true));
  addEventListener("keydown", (e) => {
    if (!$("sheet-set").hidden || !$("sheet-toc").hidden) { if (e.key === "Escape") closeSheets(); return; }
    if (["ArrowRight", "PageDown", " "].includes(e.key)) { e.preventDefault(); next(); }
    if (["ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); prev(); }
  });
  let rt;
  addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { const f = frac(); applyPrefs(); layout(f); }, 120); });

  /* ---------- Feuilles : réglages et table des matières ---------- */
  function openSheet(id) {
    closeSheets(); $("scrim").hidden = false; $(id).hidden = false;
    $(id).querySelector("button")?.focus({ preventScroll: true });
  }
  function closeSheets() { $("scrim").hidden = true; $("sheet-set").hidden = true; $("sheet-toc").hidden = true; }
  $("scrim").addEventListener("click", closeSheets);
  $("btn-set").addEventListener("click", () => openSheet("sheet-set"));
  $("btn-toc").addEventListener("click", () => {
    const hours = Math.round(chars / 1100 / 6) / 10;
    $("toc-meta").textContent = T("≈ {n} h de lecture", { n: nf.format(hours) });
    $("toc").innerHTML = toc.length ? toc.map((h, i) =>
      `<li class="${h.s === s ? "cur" : ""}"><button type="button" data-k="${i}" data-no-i18n>${esc(h.t)}</button></li>`).join("")
      : `<li><button type="button" data-k="-1">${esc(T("Début du livre"))}</button></li>`;
    openSheet("sheet-toc");
  });
  $("toc").addEventListener("click", (e) => {
    const b = e.target.closest("[data-k]"); if (!b) return;
    closeSheets();
    const k = +b.dataset.k;
    if (k < 0) { open(0, 0); return; }
    const h = toc[k];
    // Position du titre dans sa section : on compte les titres qui le précèdent dans la même section
    const idx = toc.slice(0, k).filter((x) => x.s === h.s).length;
    fetchSection(h.s).then((d) => {
      let c = -1, at = 0;
      d.items.forEach((it, i) => { if (it.h && ++c === idx) at = i; });
      busy = false; open(h.s, { h: at });
    });
  });

  /* ---------- Départ : on reprend là où on s'était arrêté ---------- */
  applyPrefs();
  const go0 = () => open(Math.max(0, saved.s || 0), saved.f || 0).then(() => {
    if (saved.pct > 1) toast(T("Reprise à {n} %", { n: saved.pct }));
  });
  (document.fonts ? Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1200))]) : Promise.resolve()).then(go0);
  /* ---------- Garder le livre pour le lire sans connexion ---------- */
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
    const kb = $("keep"), kept = () => (store.get("rd-kept") || []).includes(book.id);
    const paintKeep = () => { kb.setAttribute("aria-pressed", kept()); kb.textContent = kept() ? T("Disponible hors connexion") : T("Garder ce livre"); };
    $("keep-row").hidden = false; paintKeep();
    kb.addEventListener("click", async () => {
      if (kept() || !n) return;
      const reg = await navigator.serviceWorker.ready;
      kb.disabled = true; kb.textContent = T("Téléchargement… {n} %", { n: 0 });
      reg.active.postMessage({ type: "keep-book", id: book.id, n, page: location.pathname });
    });
    navigator.serviceWorker.addEventListener("message", (e) => {
      const m = e.data || {};
      if (m.id !== book.id) return;
      if (m.type === "keep-progress") kb.textContent = T("Téléchargement… {n} %", { n: Math.round(100 * m.done / m.n) });
      if (m.type === "keep-done") {
        kb.disabled = false;
        if (m.ok) { store.set("rd-kept", [book.id, ...(store.get("rd-kept") || []).filter((x) => x !== book.id)].slice(0, 50)); toast(T("Livre gardé : tu peux le lire sans connexion")); }
        else toast(T("Connexion coupée, réessaie plus tard"));
        paintKeep();
      }
    });
  }

  function toast(msg) {
    const t = $("toast"); t.textContent = msg; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 2200);
  }
});
