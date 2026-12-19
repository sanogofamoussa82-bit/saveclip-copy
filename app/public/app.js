(window.i18n ? window.i18n.ready : Promise.resolve()).then(() => {
  const T = window.T || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m)) : s));
  const $ = (id) => document.getElementById(id);
  const form = $("form"), input = $("url"), go = $("go"), msg = $("msg"), result = $("result");
  const LABEL = { youtube: "YouTube", tiktok: "TikTok", x: "X", instagram: "Instagram", facebook: "Facebook",
                  threads: "Threads", pinterest: "Pinterest" };
  const HOSTS = {
    youtube: /(^|\.)(youtube\.com|youtu\.be)$/, tiktok: /(^|\.)tiktok\.com$/, x: /(^|\.)(x\.com|twitter\.com)$/,
    instagram: /(^|\.)(instagram\.com|instagr\.am)$/, facebook: /(^|\.)(facebook\.com|fb\.watch|fb\.com)$/,
    threads: /(^|\.)threads\.(net|com)$/,
    pinterest: /(^|\.)(pinterest\.(com|fr|ca|co\.uk)|pin\.it)$/,
  };
  const SUPPORTED = T("TikTok, YouTube, Instagram, Facebook, X, Threads ou Pinterest");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };
  $("year").textContent = new Date().getFullYear();

  /* Thème */
  const root = document.documentElement;
  const savedTheme = store.get("theme", null);
  if (savedTheme) root.dataset.theme = savedTheme;
  $("theme").addEventListener("click", (e) => {
    const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    const apply = () => { root.dataset.theme = dark ? "light" : "dark"; store.set("theme", root.dataset.theme); };
    if (!document.startViewTransition || reduce) return apply();
    // Le nouveau thème s'étend en cercle depuis le bouton
    const r = e.currentTarget.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    root.style.setProperty("--tx", x + "px"); root.style.setProperty("--ty", y + "px");
    root.style.setProperty("--tr", Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + "px");
    document.startViewTransition(apply);
  });

  /* État du service */
  fetch("/api/health").then((r) => r.ok || Promise.reject()).catch(() => {
    document.querySelector(".eyebrow .dot").classList.add("off");
    $("status-text").textContent = T("Service momentanément indisponible");
  });

  /* Toast */
  let toastTimer;
  const toast = (text) => {
    const t = $("toast"); t.textContent = text; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 3200);
  };

  /* Helpers */
  const platformOf = (v) => {
    try { const h = new URL(v.trim()).hostname.toLowerCase(); return Object.keys(HOSTS).find((k) => HOSTS[k].test(h)) || null; }
    catch { return null; }
  };
  // Extrait le premier lien d'un texte partagé (« Regarde ça https://vm.tiktok.com/... »)
  const extractUrl = (t) => (String(t || "").match(/https?:\/\/[^\s"'<>]+/) || [""])[0];
  const say = (text, err) => { msg.textContent = text || ""; msg.classList.toggle("err", !!err); };
  const fmt = (s) => {
    s = Math.round(s || 0); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, "0");
    return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`;
  };
  const mb = (n) => (n / 1048576).toFixed(n > 104857600 ? 0 : 1) + " " + T("Mo");
  let lastPlat = null;
  const highlight = () => {
    const p = platformOf(input.value);
    document.querySelectorAll(".plats li").forEach((li) => li.classList.toggle("on", li.dataset.p === p));
    $("clear").hidden = !input.value;
    form.classList.toggle("has-plat", !!p);
    if (p) { form.dataset.p = p; $("field-plat").firstElementChild.setAttribute("href", "#i-" + p); }
    if (p && p !== lastPlat && !reduce) { form.classList.remove("sweep"); void form.offsetWidth; form.classList.add("sweep"); }
    lastPlat = p;
  };
  input.addEventListener("input", highlight);
  input.addEventListener("paste", () => setTimeout(() => {
    const u = extractUrl(input.value); if (u && u !== input.value) input.value = u;
    highlight(); if (platformOf(input.value)) form.requestSubmit();
  }));
  $("clear").addEventListener("click", () => { input.value = ""; highlight(); say(""); input.focus(); });

  const pasteBtn = $("paste");
  if (!navigator.clipboard?.readText) pasteBtn.hidden = true;
  pasteBtn.addEventListener("click", async () => {
    try {
      input.value = extractUrl(await navigator.clipboard.readText()) || "";
      highlight();
      if (platformOf(input.value)) form.requestSubmit(); else say(T("Le presse-papiers ne contient pas de lien {s}.", { s: SUPPORTED }), true);
    } catch { input.focus(); say(T("Appui long dans le champ puis « Coller ».")); }
  });

  /* Exemples de liens qui s'écrivent dans le champ vide */
  if (!reduce) {
    const examples = ["https://www.tiktok.com/@…/video/…", "https://www.instagram.com/reel/…", "https://youtu.be/…", "https://fb.watch/…", "https://x.com/…/status/…"];
    const base = input.placeholder; let ei = 0, ci = 0, del = false, pause = 0;
    setInterval(() => {
      if (document.activeElement === input || input.value) { input.placeholder = base; ci = 0; del = false; return; }
      if (pause) { pause--; return; }
      const ex = examples[ei];
      ci += del ? -2 : 1;
      if (ci >= ex.length) { ci = ex.length; del = true; pause = 22; }
      if (ci <= 0) { ci = 0; del = false; ei = (ei + 1) % examples.length; pause = 4; }
      input.placeholder = ci ? ex.slice(0, ci) : base;
    }, 55);
  }

  /* Onglets du guide */
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const selectTab = (tab) => tabs.forEach((t) => {
    const on = t === tab; t.setAttribute("aria-selected", on); t.tabIndex = on ? 0 : -1;
    $(t.getAttribute("aria-controls")).hidden = !on;
  });
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => selectTab(t));
    t.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (d) { const n = tabs[(i + d + tabs.length) % tabs.length]; selectTab(n); n.focus(); }
    });
  });

  /* Historique (reste dans le navigateur) */
  const renderHistory = () => {
    const seen = new Set();
    const items = store.get("history", []).filter((x) => !seen.has(x.url) && seen.add(x.url));
    $("history").hidden = !items.length;
    const ul = $("h-list"); ul.innerHTML = "";
    items.forEach((it) => {
      const li = document.createElement("li"), b = document.createElement("button");
      b.type = "button"; b.title = it.title;
      const img = document.createElement("img"); img.alt = ""; img.loading = "lazy"; img.referrerPolicy = "no-referrer"; if (it.thumbnail) img.src = it.thumbnail;
      const txt = document.createElement("span"); txt.className = "txt";
      const t = document.createElement("span"); t.className = "t"; t.textContent = it.title;
      const s = document.createElement("span"); s.className = "s"; s.textContent = `${LABEL[it.platform] || ""} · ${it.q === "mp3" ? "MP3" : it.q === "gallery" ? T("Photos") : it.q + "p"}`;
      txt.append(t, s); b.append(img, txt);
      b.addEventListener("click", () => { input.value = it.url; highlight(); form.requestSubmit(); scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" }); });
      li.append(b); ul.append(li);
    });
  };
  const remember = (entry) => {
    // Une seule ligne par vidéo : on garde la dernière qualité choisie
    const items = store.get("history", []).filter((x) => x.url !== entry.url);
    items.unshift(entry); store.set("history", items.slice(0, 6)); renderHistory();
  };
  $("h-clear").addEventListener("click", () => { store.set("history", []); renderHistory(); });
  renderHistory();

  /* Analyse */
  let current = "", info = null, busy = false;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy) return;
    const url = extractUrl(input.value) || input.value.trim();
    if (!platformOf(url)) {
      say(T("Colle un lien {s}.", { s: SUPPORTED }), true);
      form.classList.remove("shake"); void form.offsetWidth; form.classList.add("shake");
      input.focus(); return;
    }
    input.value = url; current = url; busy = true;
    go.disabled = true; go.classList.add("busy"); go.querySelector("span").textContent = T("Analyse");
    say(T("Lecture de la vidéo…"));
    result.classList.remove("reveal"); result.classList.add("loading"); result.hidden = false;
    try {
      const r = await fetch("/api/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(T(d.error || "Erreur inconnue, réessaie."));
      info = d; show(d); say("");
    } catch (err) {
      result.hidden = true; result.classList.remove("loading");
      say(err.message === "Failed to fetch" ? T("Connexion perdue. Vérifie ton internet.") : err.message, true);
    } finally {
      busy = false; go.disabled = false; go.classList.remove("busy"); go.querySelector("span").textContent = T("Télécharger");
    }
  });

  function show(d) {
    const img = $("r-img"), first = d.gallery ? d.gallery.findIndex((x) => x.thumb) : -1;
    img.src = first >= 0 ? `/api/preview?url=${encodeURIComponent(current)}&i=${first}` : d.thumbnail || ""; img.alt = d.title;
    $("r-dur").textContent = d.duration ? fmt(d.duration) : ""; $("r-dur").hidden = !d.duration;
    $("r-plat").textContent = LABEL[d.platform] || "";
    $("r-title").textContent = d.title;
    $("r-author").textContent = d.author;
    $("progress").hidden = true;
    result.classList.remove("loading", "reveal");
    const vid = $("r-video"), aud = $("r-audio"); vid.innerHTML = ""; aud.innerHTML = "";
    $("r-choices").hidden = !!d.too_long || !!d.gallery;
    result.classList.toggle("is-gallery", !!d.gallery);
    renderGallery(d);
    const imgOnly = !!d.image_only;
    ["r-video", "r-audio"].forEach((id) => { $(id).hidden = imgOnly; $(id).previousElementSibling.hidden = imgOnly; });
    $("r-thumb").innerHTML = T(imgOnly ? "Image HD <small>JPG</small>" : "Miniature <small>JPG</small>");
    $("r-thumb").classList.toggle("best", imgOnly);
    $("r-note").textContent = T(d.too_long
      ? "Cette vidéo dépasse 30 minutes : elle est trop longue pour ce service."
      : d.gallery ? "Touche un élément pour l'enregistrer seul, ou enregistre tout d'un coup."
      : d.image_only ? "Cette épingle est une photo, pas une vidéo : tu peux la télécharger en pleine qualité."
      : "Astuce : 720p suffit pour WhatsApp et se télécharge plus vite.");
    $("save").hidden = true; pending = null;
    $("trim").open = false; tStart.value = ""; tEnd.value = ""; tEnd.placeholder = d.duration ? fmt(Math.min(d.duration, 30)) : "0:30";
    $("trim").hidden = !d.duration || !!d.image_only; checkTrim();
    const th = $("r-thumb"); th.parentElement.hidden = !d.has_thumbnail;
    th.href = `/api/thumbnail?url=${encodeURIComponent(current)}`;
    $("r-gif").href = `/gif?url=${encodeURIComponent(current)}`;
    $("r-gif").parentElement.hidden = $("r-gif-l").hidden = imgOnly || !!d.too_long || !d.duration;
    if (!d.too_long) d.qualities.forEach((q, i) => {
      const a = document.createElement("a");
      a.className = "opt" + (i === 0 ? " best" : "");
      a.href = `/api/download?url=${encodeURIComponent(current)}&q=${q}`;
      a.innerHTML = q === "mp3" ? T("MP3 <small>son 192 kbps</small>") : `${q}p${i === 0 ? " <small>" + T("meilleure") + "</small>" : ""}`;
      a.style.setProperty("--o", i);
      a.addEventListener("click", (e) => start(e, a, q));
      (q === "mp3" ? aud : vid).appendChild(a);
    });
    result.hidden = false;
    void result.offsetWidth; result.classList.add("reveal");
    result.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" });
  }

  /* Carrousels (Instagram) et diaporamas (TikTok) */
  const ICON_DL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 20h14"/></svg>';
  const KIND = { image: "Photo", video: "Vidéo", audio: "Son" };
  function renderGallery(d) {
    const box = $("r-gallery"), ul = $("g-list"); ul.innerHTML = "";
    box.hidden = !d.gallery;
    if (!d.gallery) return;
    const n = d.gallery.length, photos = d.gallery.filter((x) => x.type === "image").length;
    $("g-count").textContent = photos === n ? T("{n} photos", { n }) : T("{n} éléments", { n });
    d.gallery.forEach((it, i) => {
      const li = document.createElement("li"), b = document.createElement("button");
      b.type = "button"; b.className = "g-item" + (it.type === "audio" ? " audio" : "");
      b.style.setProperty("--o", i);
      const label = T(KIND[it.type]) + " " + (i + 1);
      b.setAttribute("aria-label", T("Enregistrer : {x}", { x: label }));
      if (it.type === "audio") {
        b.innerHTML = '<svg class="g-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>';
      } else if (it.thumb) {
        const img = document.createElement("img"); img.alt = ""; img.loading = "lazy"; img.decoding = "async";
        img.onload = () => img.classList.add("ok");
        img.src = `/api/preview?url=${encodeURIComponent(current)}&i=${i}`;
        b.append(img);
      }
      const tag = document.createElement("span"); tag.className = "g-tag";
      tag.textContent = T(KIND[it.type]) + (it.dur ? " " + fmt(it.dur) : "");
      const num = document.createElement("span"); num.className = "g-num"; num.textContent = i + 1;
      const dl = document.createElement("span"); dl.className = "g-dl"; dl.innerHTML = ICON_DL;
      b.append(tag, num, dl);
      b.addEventListener("click", () => grab([i], b));
      li.append(b); ul.append(li);
    });
  }
  const itemName = (r, i) => fileName(r, `${String(i + 1).padStart(2, "0")}.${{ image: "jpg", video: "mp4", audio: "mp3" }[info.gallery[i].type]}`);
  async function fetchItem(i) {
    const r = await fetch(`/api/media?url=${encodeURIComponent(current)}&i=${i}`);
    if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(T(d.error || "Téléchargement impossible.")); }
    const blob = await r.blob();
    return new File([blob], itemName(r, i), { type: blob.type || "application/octet-stream" });
  }
  // Un ou plusieurs éléments : menu de partage sur téléphone (Photos, WhatsApp…), sinon fichiers/ZIP
  async function grab(list, btn) {
    if (busy || !info || !info.gallery) return;
    busy = true; $("save").hidden = true; pending = null; say("");
    const all = list.length > 1, ul = $("g-list"), allBtn = $("g-all");
    ul.setAttribute("aria-disabled", "true"); allBtn.setAttribute("aria-disabled", "true");
    if (btn) btn.setAttribute("aria-busy", "true");
    const bar = document.querySelector(".bar"), fill = $("bar"), pText = $("p-text");
    $("progress").hidden = false; $("progress").classList.remove("done"); fill.style.width = "0";
    bar.classList.toggle("indet", !all);
    try {
      const shareOk = touch && navigator.canShare;
      let files = [];
      if (all && !shareOk) {
        // Ordinateur : un seul fichier ZIP
        pText.textContent = T("Préparation du ZIP, ne ferme pas la page…"); bar.classList.add("indet");
        const r = await fetch(`/api/media?url=${encodeURIComponent(current)}&i=all`);
        if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(T(d.error || "Téléchargement impossible.")); }
        const blob = await r.blob();
        saveFile(blob, fileName(r, "carrousel.zip"));
        toast(T("Fichier enregistré dans tes téléchargements ✓"));
        fill.style.width = "100%"; pText.textContent = T("Terminé · {s}", { s: mb(blob.size) });
      } else {
        for (let k = 0; k < list.length; k++) {
          if (all) pText.textContent = T("Récupération {a} sur {b}…", { a: k + 1, b: list.length });
          else pText.textContent = T("Préparation du fichier…");
          files.push(await fetchItem(list[k]));
          if (all) fill.style.width = ((k + 1) / list.length) * 100 + "%";
        }
        const size = files.reduce((t, f) => t + f.size, 0);
        if (shareOk && navigator.canShare({ files })) {
          pending = { name: info.title, files };
          $("share").querySelector("span").textContent = all
            ? T("Enregistrer les {n} fichiers / Partager", { n: files.length })
            : T(files[0].type.startsWith("video") ? "Enregistrer dans Photos / Partager" : files[0].type.startsWith("image") ? "Enregistrer l'image / Partager" : "Enregistrer / Partager");
          $("save").hidden = false;
          pText.textContent = T("Prêt · {s}", { s: mb(size) });
        } else {
          files.forEach((f) => saveFile(f, f.name));
          toast(T("Fichier enregistré dans tes téléchargements ✓"));
          pText.textContent = T("Terminé · {s}", { s: mb(size) });
        }
        fill.style.width = "100%";
      }
      $("progress").classList.add("done");
      (all ? [...ul.querySelectorAll(".g-item")] : [btn]).forEach((b) => b && b.classList.add("done"));
      remember({ url: current, q: "gallery", title: info.title, thumbnail: $("r-img").src, platform: info.platform });
    } catch (err) {
      $("progress").hidden = true;
      say(err.message === "Failed to fetch" ? T("Connexion perdue. Réessaie.") : err.message, true);
    } finally {
      busy = false; bar.classList.remove("indet");
      ul.removeAttribute("aria-disabled"); allBtn.removeAttribute("aria-disabled");
      if (btn) btn.removeAttribute("aria-busy");
    }
  }
  $("g-all").addEventListener("click", () => info && info.gallery && grab(info.gallery.map((_, i) => i), null));

  /* Couper un extrait */
  const tStart = $("t-start"), tEnd = $("t-end"), tHint = $("t-hint");
  const HINT = tHint.textContent;
  const parseT = (v) => {
    v = (v || "").trim().replace(/[hm,]/g, ":").replace(/s$/, "");
    if (!v) return null;
    if (!/^\d+(:\d{1,2}){0,2}(\.\d+)?$/.test(v)) return NaN;
    return v.split(":").reduce((t, n) => t * 60 + parseFloat(n), 0);
  };
  function trimRange() {
    if (!$("trim").open || !info) return null;
    const a = parseT(tStart.value), b = parseT(tEnd.value), dur = info.duration || Infinity;
    if (a === null && b === null) return null;
    if (Number.isNaN(a) || Number.isNaN(b)) return { err: T("Écris les temps comme 0:12 ou 1:05.") };
    const s0 = a ?? 0, e0 = b ?? dur;
    if (s0 >= dur) return { err: T("Le début dépasse la durée de la vidéo ({d}).", { d: fmt(dur) }) };
    if (e0 - s0 < 1) return { err: T("La fin doit être au moins 1 seconde après le début.") };
    return { start: s0, end: Math.min(e0, dur) };
  }
  function checkTrim() {
    const r = trimRange();
    tHint.classList.toggle("bad", !!(r && r.err));
    tHint.textContent = !r ? HINT : r.err || T("Extrait de {d} : de {a} à {b}.", { d: fmt(Math.round(r.end - r.start)), a: fmt(Math.floor(r.start)), b: fmt(Math.round(r.end)) });
    $("trim").classList.toggle("on", !!(r && !r.err));
  }
  [tStart, tEnd].forEach((el) => el.addEventListener("input", checkTrim));
  $("trim").addEventListener("toggle", checkTrim);
  $("t-30").addEventListener("click", () => {
    const s0 = parseT(tStart.value); const st = Number.isFinite(s0) ? s0 : 0;
    if (!tStart.value) tStart.value = "0:00";
    tEnd.value = fmt(Math.min(st + 30, info && info.duration ? info.duration : st + 30)); checkTrim();
  });

  /* Enregistrer : menu de partage (iPhone/Android) ou fichier classique */
  const touch = matchMedia("(pointer: coarse)").matches;
  let pending = null;
  function saveFile(blob, name) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob); link.download = name;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }
  function deliver(blob, name, what) {
    let file = null;
    try { file = new File([blob], name, { type: blob.type || "application/octet-stream" }); } catch {}
    const canShare = touch && file && navigator.canShare && navigator.canShare({ files: [file] });
    if (!canShare) { saveFile(blob, name); toast(T(`${what} enregistrée dans tes téléchargements ✓`)); return false; }
    pending = { blob, name, files: [file] };
    $("share").querySelector("span").textContent = T(what === "Image" ? "Enregistrer l'image / Partager" : "Enregistrer dans Photos / Partager");
    $("save").hidden = false;
    return true;
  }
  $("share").addEventListener("click", async () => {
    if (!pending) return;
    try { await navigator.share({ files: pending.files, title: pending.name }); toast(T("C'est fait ✓")); }
    catch (err) { if (err && err.name !== "AbortError") { saveAll(); } }
  });
  const saveAll = () => {
    if (!pending) return;
    if (pending.blob) saveFile(pending.blob, pending.name); else pending.files.forEach((f) => saveFile(f, f.name));
    toast(T("Fichier enregistré dans tes téléchargements ✓"));
  };
  $("savefile").addEventListener("click", saveAll);

  /* Miniature */
  $("r-thumb").addEventListener("click", async (e) => {
    e.preventDefault();
    if (busy) return;
    busy = true; $("save").hidden = true; pending = null; $("progress").hidden = true;
    const a = e.currentTarget; a.setAttribute("aria-disabled", "true"); say(T("Récupération de la miniature…"));
    try {
      const r = await fetch(a.href);
      if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(T(d.error || "Miniature indisponible.")); }
      const blob = await r.blob();
      const name = fileName(r, "miniature.jpg");
      say(""); deliver(blob, name, "Image");
      if (!$("save").hidden) { $("progress").hidden = false; $("progress").classList.add("done"); $("bar").style.width = "100%"; $("p-text").textContent = T("Miniature prête · {s}", { s: mb(blob.size) }); }
    } catch (err) { say(err.message === "Failed to fetch" ? T("Connexion perdue. Réessaie.") : err.message, true); }
    finally { busy = false; a.removeAttribute("aria-disabled"); }
  });
  function fileName(r, def) {
    const cd = r.headers.get("content-disposition") || "";
    const m = cd.match(/filename\*=UTF-8''([^;]+)/i) || cd.match(/filename="?([^";]+)"?/i);
    return m ? decodeURIComponent(m[1]) : def;
  }

  /* Téléchargement avec progression */
  async function start(e, a, q) {
    e.preventDefault();
    if (busy) return;
    const tr = trimRange();
    if (tr && tr.err) { $("trim").open = true; checkTrim(); tStart.focus(); return; }
    busy = true; $("save").hidden = true; pending = null;
    const href = a.href + (tr ? `&start=${tr.start.toFixed(2)}&end=${tr.end.toFixed(2)}` : "");
    const opts = [...document.querySelectorAll(".opt")];
    opts.forEach((o) => o.setAttribute("aria-disabled", "true"));
    const bar = document.querySelector(".bar"), fill = $("bar"), pText = $("p-text");
    $("progress").hidden = false; $("progress").classList.remove("done"); bar.classList.add("indet"); fill.style.width = "0";
    pText.textContent = T((q === "mp3" ? "Extraction du son" : "Préparation de la vidéo") + (tr ? " et découpe de l'extrait" : "") + ", ne ferme pas la page…");
    say("");
    try {
      const r = await fetch(href);
      if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(T(d.error || "Téléchargement impossible.")); }
      const total = +r.headers.get("content-length") || 0;
      let blob;
      if (r.body && total) {
        bar.classList.remove("indet");
        const reader = r.body.getReader(), chunks = []; let got = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value); got += value.length;
          fill.style.width = Math.min(100, (got / total) * 100) + "%";
          pText.textContent = T("Téléchargement… {a} / {b}", { a: mb(got), b: mb(total) });
        }
        blob = new Blob(chunks, { type: r.headers.get("content-type") || "application/octet-stream" });
      } else {
        pText.textContent = T("Téléchargement…");
        blob = await r.blob();
      }
      const name = fileName(r, q === "mp3" ? "audio.mp3" : "video.mp4");
      if (blob.type.startsWith("application/json")) throw new Error(T("Téléchargement impossible."));
      const shared = deliver(blob, name, q === "mp3" ? "Musique" : "Vidéo");
      fill.style.width = "100%";
      pText.textContent = T(shared ? "Prêt · {s}" : "Terminé · {s}", { s: mb(blob.size) });
      $("progress").classList.add("done"); a.classList.remove("burst"); void a.offsetWidth; a.classList.add("burst");
      if (info) remember({ url: current, q, title: info.title, thumbnail: info.thumbnail, platform: info.platform });
    } catch (err) {
      $("progress").hidden = true;
      say(err.message === "Failed to fetch" ? T("Connexion perdue. Réessaie.") : err.message, true);
    } finally {
      busy = false; bar.classList.remove("indet");
      opts.forEach((o) => o.removeAttribute("aria-disabled"));
    }
  }

  /* Lien reçu par partage (Android) ou dans l'adresse : ?url=… ou ?text=… */
  const params = new URLSearchParams(location.search);
  const shared = extractUrl(params.get("url") || params.get("text") || "");
  if (shared) {
    input.value = shared; highlight();
    history.replaceState(null, "", "/");
    if (platformOf(shared)) form.requestSubmit();
  }
});

if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
