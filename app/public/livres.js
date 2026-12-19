/* Bibliothèque SaveClip : recherche, rayons et fiche livre */
(window.i18n ? window.i18n.ready : Promise.resolve()).then(() => {
  const T = window.T || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m)) : s));
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };
  const cn = navigator.connection || {};
  const slow = !!(cn.saveData || /(^|-)(2g|3g)$/.test(cn.effectiveType || ""));
  const cv = (u) => (slow && u ? u.replace(".cover.medium.jpg", ".cover.small.jpg") : u);
  const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const LANG = window.i18n ? window.i18n.lang : "fr";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
  // Lance les animations d'entrée une fois les polices prêtes (pas de saut de texte)
  (document.fonts ? Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 500))]) : Promise.resolve())
    .then(() => requestAnimationFrame(() => root.classList.add("lib-ready")));
  const nf = new Intl.NumberFormat(LANG);

  function toast(msg) {
    const t = $("toast"); if (!t) return;
    t.textContent = msg; t.hidden = false; clearTimeout(toast.t);
    toast.t = setTimeout(() => { t.hidden = true; }, 2600);
  }

  // Thème clair / sombre (même réglage que la page vidéos)
  $("theme")?.addEventListener("click", () => {
    const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    root.dataset.theme = dark ? "light" : "dark"; store.set("theme", root.dataset.theme);
  });
  const y = $("year"); if (y) y.textContent = new Date().getFullYear();

  function card(b, k = 0) {
    return `<a class="bk" href="${b.u}" style="--k:${k}"><span class="cover c${b.id % 8}" data-no-i18n>` +
      `<span class="cv-a">${esc(b.a)}</span><span class="cv-t">${esc(b.t)}</span>` +
      `<span class="shine"></span>` +
      (b.c ? `<img class="cv-img" src="${esc(cv(b.c))}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onload="this.classList.add('on')" onerror="this.remove()">` : "") +
      `</span>` +
      `<span class="bk-t" data-no-i18n lang="${esc(b.l || "fr")}">${esc(b.t)}</span><span class="bk-a">${esc(b.a)}</span></a>`;
  }
  const skeleton = (n) => Array.from({ length: n }, () =>
    `<span class="bk sk" aria-hidden="true"><span class="cover"></span><span class="bk-t">…</span><span class="bk-a">…</span></span>`).join("");

  async function getJSON(url) {
    for (let i = 0; i < 4; i++) {
      const r = await fetch(url);
      if (r.status === 503 && i < 3) { await new Promise((ok) => setTimeout(ok, 4000)); continue; }
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(T(d.error || "Erreur " + r.status));
      return d;
    }
  }

  /* ---------- Fiche livre : partage et suivi des téléchargements ---------- */
  document.querySelector("[data-share]")?.addEventListener("click", async () => {
    const data = { title: document.title, url: location.href };
    try {
      if (navigator.share) await navigator.share(data);
      else { await navigator.clipboard.writeText(location.href); toast(T("Lien copié")); }
    } catch {}
  });
  document.querySelectorAll(".dl [data-fmt]").forEach((a) => a.addEventListener("click", () => {
    toast(T(a.dataset.fmt === "epub" ? "Téléchargement de l'EPUB…" : "Téléchargement…"));
  }));

  /* ---------- Ma liste et lectures en cours (gardées sur le téléphone) ---------- */
  const favs = () => store.get("rd-fav") || [];
  const isFav = (id) => favs().some((x) => x.id === id);
  function toggleFav(b) {
    const list = favs().filter((x) => x.id !== b.id);
    const on = list.length === favs().length;
    if (on) list.unshift({ id: b.id, t: b.t, a: b.a, c: b.c, u: b.u, l: b.l, ts: Date.now() });
    store.set("rd-fav", list.slice(0, 200));
    return on;
  }
  const bookEl = document.querySelector("[data-book]");
  if (bookEl) {
    const b = JSON.parse(bookEl.dataset.book);
    const prog = store.get("rd:" + b.id);
    const rb = $("read-btn");
    if (rb && prog && prog.pct > 0) rb.querySelector("span").textContent = prog.pct >= 99 ? T("Relire") : T("Reprendre ({n} %)", { n: prog.pct });
    const fb = document.querySelector("[data-fav]");
    const paint = () => { const on = isFav(b.id); fb.setAttribute("aria-pressed", on); fb.querySelector("span").textContent = on ? T("Dans ma liste") : T("Ma liste"); };
    if (fb) {
      paint();
      fb.addEventListener("click", () => { const on = toggleFav(b); paint(); fb.classList.remove("pop"); void fb.offsetWidth; fb.classList.add("pop"); toast(T(on ? "Ajouté à ta liste" : "Retiré de ta liste")); });
    }
    /* Résumé + livre audio, chargés après la page */
    const showInfos = (d) => {
      const ab = $("about");
      if (ab && d.resume) {
        ab.innerHTML = `<h2>${esc(T("Résumé"))} <small>${esc(T("en anglais, Projet Gutenberg"))}</small></h2><p class="clamp" lang="en">${esc(d.resume)}</p><button type="button">${esc(T("Lire la suite"))}</button>`;
        const p = ab.querySelector("p"), btn = ab.querySelector("button");
        ab.hidden = false;
        if (p.scrollHeight <= p.clientHeight + 2) btn.remove();
        else btn.addEventListener("click", () => { p.classList.remove("clamp"); btn.remove(); });
      }
      const au = $("audio"), a = d.audio;
      if (au && a && a.parts && a.parts.length) {
        const opts = a.parts.map((x, i) => `<option value="${i}">${esc(x.t)}${x.d ? " · " + esc(x.d) : ""}</option>`).join("");
        au.innerHTML = `<h2><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1v-6h3zM3 19a2 2 0 0 0 2 2h1v-6H3z"/></svg>${esc(T("Livre audio"))} <small>${esc(a.lang || "")}${a.time ? " · " + esc(a.time) : ""}</small></h2>`
          + (a.parts.length > 1 ? `<select aria-label="${esc(T("Chapitre"))}">${opts}</select>` : "")
          + `<audio controls preload="none" src="${esc(a.parts[0].u)}"></audio>`
          + `<p class="credit">${esc(T("Lu par des bénévoles de"))} <a href="${esc(a.url)}" target="_blank" rel="noopener">LibriVox</a></p>`;
        const pl = au.querySelector("audio"), sel = au.querySelector("select");
        if (sel) sel.addEventListener("change", () => { pl.src = a.parts[+sel.value].u; pl.play().catch(() => {}); });
        pl.addEventListener("ended", () => { if (sel && +sel.value < a.parts.length - 1) { sel.value = +sel.value + 1; sel.dispatchEvent(new Event("change")); } });
        au.hidden = false;
      }
    };
    fetch(`/api/livres/${b.id}/infos`).then((r) => r.ok ? r.json() : null).then((d) => { if (d) showInfos(d); }).catch(() => {});
  }

  /* ---------- Fiche livre : la couverture suit la souris ---------- */
  const big = document.querySelector(".book-cover .cover.big");
  if (big && finePointer && !reduce) {
    const zone = document.querySelector(".book") || big;
    zone.addEventListener("pointermove", (e) => {
      const r = big.getBoundingClientRect();
      const x = (e.clientX - (r.left + r.width / 2)) / innerWidth, yy = (e.clientY - (r.top + r.height / 2)) / innerHeight;
      big.style.setProperty("--ry", `${-10 + x * 26}deg`); big.style.setProperty("--rx", `${2 - yy * 14}deg`);
    });
    zone.addEventListener("pointerleave", () => { big.style.removeProperty("--ry"); big.style.removeProperty("--rx"); });
  }

  /* ---------- Apparitions au défilement ---------- */
  const io = "IntersectionObserver" in window && !reduce ? new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
  }), { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }) : null;
  const reveal = (el) => { if (!el) return; if (io) { el.classList.add("rv"); io.observe(el); } else el.classList.add("in"); };
  document.querySelectorAll(".shelf").forEach(reveal);

  /* ---------- Rangées : flèches gauche / droite ---------- */
  const ARROW = (d) => `<svg viewBox="0 0 24 24"><path d="${d}"/></svg>`;
  function arrows(wrap) {
    const row = wrap.querySelector(".row"); if (!row || wrap.querySelector(".row-btn")) return;
    const prev = document.createElement("button"), next = document.createElement("button");
    prev.className = "row-btn prev"; next.className = "row-btn next"; prev.type = next.type = "button";
    prev.setAttribute("aria-label", T("Précédent")); next.setAttribute("aria-label", T("Suivant"));
    prev.innerHTML = ARROW("M15 5l-7 7 7 7"); next.innerHTML = ARROW("M9 5l7 7-7 7");
    const upd = () => {
      prev.classList.toggle("can", row.scrollLeft > 8);
      next.classList.toggle("can", row.scrollLeft + row.clientWidth < row.scrollWidth - 8);
    };
    const step = () => Math.max(row.clientWidth * 0.8, 200);
    prev.onclick = () => row.scrollBy({ left: -step() }); next.onclick = () => row.scrollBy({ left: step() });
    row.addEventListener("scroll", upd, { passive: true }); addEventListener("resize", upd);
    wrap.append(prev, next); upd(); setTimeout(upd, 600);
  }
  document.querySelectorAll(".row-wrap").forEach(arrows);

  /* ---------- Catalogue ---------- */
  const grid = $("grid");
  if (!grid) return;

  const state = { q: "", genre: "", auteur: "", langue: "", sel: "", tri: "populaires", page: 1, pages: 1 };
  const params = new URLSearchParams(location.search);
  state.q = params.get("q") || ""; state.genre = params.get("genre") || "";
  state.auteur = params.get("auteur") || ""; state.tri = params.get("tri") || "populaires";
  state.langue = params.get("langue") || ""; state.sel = params.get("selection") || "";
  $("q").value = state.q; $("sort").value = state.tri;
  let genres = [], authors = [], langs = [], colls = [], seq = 0;

  const filtering = () => !!(state.q || state.genre || state.auteur || state.langue || state.sel);

  function syncURL() {
    const p = new URLSearchParams();
    if (state.q) p.set("q", state.q);
    if (state.genre) p.set("genre", state.genre);
    if (state.auteur) p.set("auteur", state.auteur);
    if (state.langue) p.set("langue", state.langue);
    if (state.sel) p.set("selection", state.sel);
    if (state.tri !== "populaires") p.set("tri", state.tri);
    history.replaceState(null, "", "/livres" + (p.toString() ? "?" + p : ""));
  }

  function renderGenres() {
    $("genres").innerHTML = `<button class="chip" type="button" role="listitem" data-g="" aria-pressed="${!state.genre}">${T("Tous")}</button>` +
      genres.map((g) => `<button class="chip" type="button" role="listitem" data-g="${g.id}" aria-pressed="${state.genre === g.id}">${esc(T(g.label))} <small>${nf.format(g.n)}</small></button>`).join("");
  }
  $("genres").addEventListener("click", (e) => {
    const b = e.target.closest("[data-g]"); if (!b) return;
    state.genre = b.dataset.g; renderGenres(); run(true);
    const on = $("genres").querySelector('[aria-pressed="true"]');
    on?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  });

  // Langues des livres : la langue du visiteur en tête
  function renderLangs() {
    const box = $("langs");
    if (!box || langs.length < 2) return;
    const list = [...langs].sort((a, b) => (b.id === LANG) - (a.id === LANG) || b.n - a.n);
    box.innerHTML = `<button class="chip" type="button" role="listitem" data-l="" aria-pressed="${!state.langue}">${T("Toutes les langues")}</button>` +
      list.map((l) => `<button class="chip" type="button" role="listitem" data-l="${l.id}" lang="${l.id}" aria-pressed="${state.langue === l.id}">${esc(l.label)} <small>${nf.format(l.n)}</small></button>`).join("");
    box.hidden = false;
  }
  $("langs")?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-l]"); if (!b) return;
    state.langue = b.dataset.l; renderLangs(); run(true);
  });

  function title() {
    const parts = [];
    if (state.sel) parts.push(T(colls.find((c) => c.k === state.sel)?.t || state.sel));
    if (state.langue) parts.push(langs.find((l) => l.id === state.langue)?.label || state.langue);
    if (state.auteur) parts.push((authors.find((a) => a.key === state.auteur)?.name) || state.auteur.split(",").reverse().join(" ").trim());
    if (state.genre) parts.push(T(genres.find((g) => g.id === state.genre)?.label || state.genre));
    if (state.q) parts.push(`« ${state.q} »`);
    return parts.length ? parts.join(" · ") : T("Tout le catalogue");
  }

  async function run(reset) {
    const my = ++seq;
    if (reset) { state.page = 1; grid.innerHTML = skeleton(12); }
    $("home").hidden = filtering();
    document.body.classList.toggle("searching", filtering());
    $("res-title").textContent = title();
    syncURL();
    const qs = new URLSearchParams({ q: state.q, genre: state.genre, auteur: state.auteur, langue: state.langue, selection: state.sel, lang: LANG, tri: state.tri, page: state.page, par: 24 });
    $("more").hidden = true; $("empty").hidden = true;
    try {
      const d = await getJSON("/api/livres?" + qs);
      if (my !== seq) return;
      state.pages = d.pages;
      const html = d.items.map((b, i) => card(b, i)).join("");
      if (reset) grid.innerHTML = html; else grid.insertAdjacentHTML("beforeend", html);
      $("res-count").innerHTML = (d.fixed ? `<span class="fixed">${esc(T("Résultats pour « {q} »", { q: d.fixed }))}</span> · ` : "") +
        T(d.total > 1 ? "{n} livres" : "{n} livre", { n: nf.format(d.total) }) +
        (filtering() ? ` <button type="button" id="reset">${T("Tout effacer")}</button>` : "");
      $("empty").hidden = d.total > 0;
      $("more").hidden = state.page >= state.pages;
      if (reset) suggest(d);
    } catch (err) {
      if (my !== seq) return;
      grid.innerHTML = ""; $("res-count").textContent = err.message;
    }
  }

  $("res-count").addEventListener("click", (e) => {
    if (e.target.id !== "reset") return;
    state.q = state.genre = state.auteur = state.langue = state.sel = ""; $("q").value = ""; $("q-clear").hidden = true;
    renderGenres(); renderLangs(); run(true);
  });
  $("more").addEventListener("click", () => { state.page++; run(false); });
  $("sort").addEventListener("change", (e) => { state.tri = e.target.value; run(true); });

  /* ---------- Suggestions sous le champ : les livres apparaissent pendant qu'on tape ---------- */
  const sg = $("suggest"), qi = $("q");
  let sgIdx = -1;
  function closeSuggest() { sg.hidden = true; qi.setAttribute("aria-expanded", "false"); sgIdx = -1; }
  function showResults() {
    closeSuggest(); qi.blur();
    $("results").scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
  }
  function suggest(d) {
    if (!state.q || document.activeElement !== qi) { closeSuggest(); return; }
    const items = d.items.slice(0, 6);
    sg.innerHTML = (items.length ? items.map((b, i) =>
      `<a class="sg" role="option" id="sg-${i}" href="${b.u}" style="--k:${i}">` +
      `<span class="sg-c cover c${b.id % 8}" data-no-i18n>` +
      (b.c ? `<img class="cv-img" src="${esc(cv(b.c))}" alt="" decoding="async" referrerpolicy="no-referrer" onload="this.classList.add('on')" onerror="this.remove()">` : "") +
      `</span><span class="sg-t"><b data-no-i18n lang="${esc(b.l || "fr")}">${esc(b.t)}</b><small>${esc(b.a)}</small></span></a>`).join("")
      : `<p class="sg-empty">${T("Aucun livre ne correspond. Essaie un autre mot, ou le nom de l'auteur seul.")}</p>`) +
      (d.total > items.length ? `<button type="button" class="sg-all">${T(d.total > 1 ? "Voir les {n} résultats" : "Voir le résultat", { n: nf.format(d.total) })}</button>` : "");
    sg.hidden = false; qi.setAttribute("aria-expanded", "true"); sgIdx = -1;
  }
  sg.addEventListener("click", (e) => { if (e.target.closest(".sg-all")) showResults(); });
  sg.addEventListener("pointerdown", (e) => e.preventDefault());       // garde le clavier ouvert pendant le toucher
  qi.addEventListener("keydown", (e) => {
    const opts = [...sg.querySelectorAll(".sg")];
    if (e.key === "Escape") { closeSuggest(); return; }
    if (sg.hidden || !opts.length || !["ArrowDown", "ArrowUp"].includes(e.key)) {
      if (e.key === "Enter" && sgIdx >= 0 && opts[sgIdx]) { e.preventDefault(); location.href = opts[sgIdx].href; }
      return;
    }
    e.preventDefault();
    sgIdx = (sgIdx + (e.key === "ArrowDown" ? 1 : -1) + opts.length) % opts.length;
    opts.forEach((o, i) => o.setAttribute("aria-selected", i === sgIdx));
    qi.setAttribute("aria-activedescendant", "sg-" + sgIdx);
  });
  qi.addEventListener("blur", () => setTimeout(closeSuggest, 150));
  qi.addEventListener("focus", () => {
    // Sur téléphone : le champ remonte en haut de l'écran pour laisser la place aux suggestions au-dessus du clavier
    if (innerWidth < 720) setTimeout(() => $("search").scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" }), 280);
  });

  let deb;
  $("q").addEventListener("input", (e) => {
    $("q-clear").hidden = !e.target.value;
    if (!e.target.value.trim()) closeSuggest();
    clearTimeout(deb);
    deb = setTimeout(() => { state.q = e.target.value.trim(); run(true); }, 260);
  });
  $("search").addEventListener("submit", (e) => {
    e.preventDefault(); clearTimeout(deb); state.q = $("q").value.trim(); run(true); showResults();
  });
  $("q-clear").addEventListener("click", () => { $("q").value = ""; $("q-clear").hidden = true; state.q = ""; $("q").focus(); run(true); });
  $("q-clear").hidden = !state.q;

  $("authors").addEventListener("click", (e) => {
    const a = e.target.closest("[data-a]"); if (!a) return;
    e.preventDefault(); state.auteur = a.dataset.a; state.q = ""; $("q").value = "";
    run(true); $("results").scrollIntoView({ behavior: "smooth" });
  });

  // Compteur animé du titre
  function countUp(el, to) {
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) { if (el) el.textContent = nf.format(to); return; }
    const t0 = performance.now(), dur = 1100;
    const step = (t) => { const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      el.textContent = nf.format(Math.round(to * e)); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  /* ---------- L'éventail de livres du haut de page ---------- */
  function fillFan(list) {
    const fan = $("fan"); if (!fan) return;
    const slots = fan.querySelectorAll(".fan-b");
    const order = [3, 1, 0, 2, 4];             // le plus lu au centre
    const picks = list.slice(0, 5);
    if (picks.length < 5) { $("stage").hidden = true; return; }
    picks.forEach((b, i) => {
      const s = slots[order[i]]; s.style.setProperty("--i", order[i]);
      s.innerHTML = `<a href="${b.u}" tabindex="-1"><span class="cover c${b.id % 8}" data-no-i18n><span class="cv-a">${esc(b.a)}</span>` +
        `<span class="cv-t">${esc(b.t)}</span>` +
        (b.c ? `<img class="cv-img" src="${esc(cv(b.c))}" alt="" decoding="async" referrerpolicy="no-referrer" onload="this.classList.add('on')" onerror="this.remove()">` : "") +
        `</span></a>`;
    });
    requestAnimationFrame(() => requestAnimationFrame(() => fan.classList.add("on")));
    if (finePointer && !reduce) {
      const stage = $("stage");
      document.querySelector(".lib-hero").addEventListener("pointermove", (e) => {
        const r = stage.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5, yy = (e.clientY - r.top) / r.height - 0.5;
        fan.style.transform = `rotateY(${x * 14}deg) rotateX(${-yy * 10}deg)`;
      });
      document.querySelector(".lib-hero").addEventListener("pointerleave", () => { fan.style.transform = ""; });
    }
  }

  /* ---------- Rayons par genre (chargés quand on s'en approche) ---------- */
  const SHELF_GENRES = ["contes", "aventure", "policier", "sf", "poesie", "jeunesse", "amour", "theatre", "histoire", "philosophie"];
  function buildShelves() {
    const box = $("shelves"); if (!box) return;
    const list = SHELF_GENRES.map((id) => genres.find((g) => g.id === id)).filter((g) => g && g.n >= 6).slice(0, 6);
    box.innerHTML = list.map((g) =>
      `<section class="shelf" data-shelf="${g.id}"><div class="shelf-h"><h2>${esc(T(g.label))}</h2>` +
      `<button type="button" class="see-all" data-g="${g.id}">${T("Tout voir")} <small>${nf.format(g.n)}</small></button></div>` +
      `<div class="row-wrap"><div class="row">${skeleton(6)}</div></div></section>`).join("");
    const load = (sec) => getJSON("/api/livres?" + new URLSearchParams({ genre: sec.dataset.shelf, lang: LANG, par: 16 }))
      .then((d) => { const row = sec.querySelector(".row"); row.innerHTML = d.items.map((b, i) => card(b, i)).join(""); arrows(sec.querySelector(".row-wrap")); })
      .catch(() => sec.remove());
    const lazy = "IntersectionObserver" in window ? new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { lazy.unobserve(e.target); load(e.target); }
    }), { rootMargin: "500px 0px" }) : null;
    box.querySelectorAll(".shelf").forEach((sec) => { reveal(sec); lazy ? lazy.observe(sec) : load(sec); });
    box.addEventListener("click", (e) => {
      const b = e.target.closest(".see-all"); if (!b) return;
      state.genre = b.dataset.g; renderGenres(); run(true);
      $("results").scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
    });
  }

  /* ---------- Chiffres ---------- */
  const stats = document.querySelector(".stats");
  function fillStats(d) {
    if (!stats) return;
    const nb = stats.querySelector("[data-count]"), nl = $("st-langs");
    if (nl) nl.textContent = nf.format((d.langs || []).length || 1);
    const go = () => { countUp(nb, d.count); };
    if (io) { stats.classList.add("rv"); new IntersectionObserver((es, o) => es.forEach((e) => {
      if (e.isIntersecting) { stats.classList.add("in"); go(); o.disconnect(); } }), { threshold: 0.3 }).observe(stats); }
    else { stats.classList.add("in"); if (nb) nb.textContent = nf.format(d.count); }
  }

  /* ---------- Rayons personnels : Continuer ma lecture, Ma liste ---------- */
  function personal() {
    const mine = [
      ["mine-read", T("Continuer ma lecture"), (store.get("rd-recent") || []).filter((x) => x.pct < 99).slice(0, 12), true],
      ["mine-fav", T("Ma liste"), favs().slice(0, 30), false],
    ];
    mine.forEach(([id, title, list, progress]) => {
      let sec = $(id);
      if (!list.length) { sec?.remove(); return; }
      if (!sec) {
        sec = document.createElement("section"); sec.className = "shelf mine"; sec.id = id;
        $("home").prepend(sec);
      }
      sec.innerHTML = `<div class="shelf-h"><h2>${esc(title)}</h2></div><div class="row-wrap"><div class="row">` +
        list.map((b, i) => card(b, i)
          .replace(`href="${b.u}"`, `href="${progress ? `/livres/${b.id}/lecture` : b.u}"`)
          .replace("</span></a>", progress ? `</span><span class="bk-p" aria-label="${b.pct} %"><i style="width:${b.pct}%"></i></span></a>` : "</span></a>")).join("") +
        `</div></div>`;
      arrows(sec.querySelector(".row-wrap"));
    });
    if ($("mine-fav") && $("mine-read")) $("mine-read").after($("mine-fav"));
  }
  personal();

  /* ---------- Appli installable ---------- */
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  (function install() {
    const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
    if (standalone || store.get("install-no")) return;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);
    let deferred = null;
    const show = (html) => {
      const el = document.createElement("div");
      el.className = "install"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", T("Installer l'appli"));
      el.innerHTML = `<img src="/icon-192.png" alt="" width="40" height="40"><div><b>${esc(T("Installe l'appli SaveClip"))}</b><span>${html}</span></div>` +
        (deferred ? `<button type="button" class="go-sm" data-i="yes">${esc(T("Installer"))}</button>` : "") +
        `<button type="button" class="x" data-i="no" aria-label="${esc(T("Fermer"))}">×</button>`;
      document.body.appendChild(el);
      requestAnimationFrame(() => el.classList.add("on"));
      el.addEventListener("click", async (e) => {
        const b = e.target.closest("[data-i]"); if (!b) return;
        if (b.dataset.i === "yes" && deferred) { deferred.prompt(); await deferred.userChoice.catch(() => {}); }
        store.set("install-no", 1); el.classList.remove("on"); setTimeout(() => el.remove(), 400);
      });
    };
    const later = (fn) => setTimeout(fn, 12000);
    if (ios) later(() => show(esc(T("Touche Partager puis « Sur l'écran d'accueil » : tes livres s'ouvrent même sans connexion."))));
    else addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; later(() => show(esc(T("Tes livres s'ouvrent en un geste, même sans connexion.")))); }, { once: true });
  })();

  /* ---------- Sélections thématiques ---------- */
  function renderColls() {
    const box = $("colls");
    if (!box || !colls.length) return;
    box.innerHTML = colls.map((c, i) =>
      `<a class="coll c${i % 8}" style="--k:${i}" href="/livres?selection=${c.k}" data-sel="${c.k}">` +
      `<span class="coll-covers" aria-hidden="true">${c.covers.map((b, j) => `<span class="cover c${b.id % 8}" style="--j:${j}" data-no-i18n>${b.c ? `<img class="cv-img" src="${esc(cv(b.c))}" alt="" loading="lazy" onload="this.classList.add('on')" onerror="this.remove()">` : ""}<span class="cv-t">${esc(b.t)}</span></span>`).join("")}</span>` +
      `<span class="coll-txt"><b>${esc(T(c.t))}</b><span>${esc(T(c.d))}</span><small>${esc(T(c.n > 1 ? "{n} livres" : "{n} livre", { n: nf.format(c.n) }))}</small></span></a>`).join("");
    box.closest("section").hidden = false;
    if (state.sel) $("res-title").textContent = title();
  }
  $("colls")?.addEventListener("click", (e) => {
    const a = e.target.closest("[data-sel]"); if (!a) return;
    e.preventDefault(); state.sel = a.dataset.sel; state.q = ""; $("q").value = "";
    run(true); $("results").scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  });

  $("featured").innerHTML = skeleton(8);
  getJSON("/api/livres/accueil?lang=" + encodeURIComponent(LANG)).then((d) => {
    genres = d.genres; authors = d.authors; langs = d.langs || []; colls = d.collections || [];
    renderColls();
    countUp($("count"), d.count);
    renderGenres(); renderLangs();
    fillFan(d.featured); fillStats(d); buildShelves();
    $("featured").innerHTML = d.featured.map((b, i) => card(b, i)).join("");
    $("featured").removeAttribute("aria-busy");
    arrows($("featured").parentElement);
    $("authors").innerHTML = d.authors.map((a, i) =>
      `<a class="author c${(a.name.length + i) % 8}" style="--k:${i}" href="/livres?auteur=${encodeURIComponent(a.key)}" data-a="${esc(a.key)}">` +
      `<span class="mono" aria-hidden="true">${esc(a.name.split(" ").filter(Boolean).map((w) => w[0]).slice(-2).join("").toUpperCase())}</span>${esc(a.name)} <small>${a.n}</small></a>`).join("");
    if (state.auteur) $("res-title").textContent = title();
  }).catch((err) => { $("featured").innerHTML = `<p class="empty-res">${esc(err.message)}</p>`; });

  run(true);
});
