/* Studio GIF SaveClip */
(window.i18n ? window.i18n.ready : Promise.resolve()).then(() => {
  const T = window.T || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m)) : s));
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };
  const MAX = 15;
  const lang = (window.i18n && window.i18n.lang) || "fr";
  const dec = (n, d = 1) => n.toLocaleString(lang, { minimumFractionDigits: d, maximumFractionDigits: d });
  const fmt = (s) => `${Math.floor(s / 60)}:${(s % 60 < 10 ? "0" : "") + dec(s % 60)}`;
  const mb = (b) => (b >= 1048576 ? `${dec(b / 1048576)} ${T("Mo")}` : `${Math.max(1, Math.round(b / 1024))} Ko`);

  $("year").textContent = new Date().getFullYear();
  $("theme").addEventListener("click", () => {
    const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    root.dataset.theme = dark ? "light" : "dark"; store.set("theme", root.dataset.theme);
  });
  function toast(msg) {
    const t = $("toast"); t.textContent = msg; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 2800);
  }
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});

  /* ---------- État ---------- */
  const S = { token: "", dur: 0, w: 0, h: 0, start: 0, end: 4, size: "480", fps: "15", speed: "1", pos: "bas", boom: false, title: "" };
  let objURL = "", outURL = "", outBlob = null;
  const vid = $("vid");

  /* ---------- Onglets ---------- */
  function tab(which) {
    const link = which === "link";
    $("tab-link").setAttribute("aria-selected", link); $("tab-file").setAttribute("aria-selected", !link);
    $("pane-link").hidden = !link; $("pane-file").hidden = link;
  }
  $("tab-link").addEventListener("click", () => tab("link"));
  $("tab-file").addEventListener("click", () => tab("file"));
  // Lien passé dans l'adresse (?url=…) depuis la page vidéo
  const qp = new URLSearchParams(location.search).get("url");

  function showErr(id, msg) { const e = $(id); e.textContent = msg; e.hidden = !msg; }
  function loading(on, txt, pct) {
    $("load").hidden = !on;
    if (txt) $("load-txt").textContent = txt;
    $("load-bar").parentElement.classList.toggle("g-indef", pct == null);
    $("load-bar").style.width = pct == null ? "" : pct + "%";
  }
  async function errorOf(r) {
    const d = await r.json().catch(() => ({}));
    return T(d.error || d.detail || T("Erreur {n}", { n: r.status }));
  }

  /* ---------- Source : lien ---------- */
  $("link-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const url = $("gif-url").value.trim();
    if (!url) { $("gif-url").focus(); return; }
    showErr("src-err", ""); $("link-go").disabled = true; $("link-go").classList.add("busy");
    loading(true, T("Récupération de la vidéo…"));
    try {
      const r = await fetch("/api/gif/source/link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) });
      if (!r.ok) throw new Error(await errorOf(r));
      const d = await r.json();
      ready(d, d.preview);
    } catch (err) {
      showErr("src-err", err.message === "Failed to fetch" ? T("Connexion perdue. Réessaie.") : err.message);
    } finally {
      loading(false); $("link-go").disabled = false; $("link-go").classList.remove("busy");
    }
  });

  /* ---------- Source : fichier ---------- */
  function upload(file) {
    if (!file) return;
    if (!/^video\//.test(file.type) && !/\.(mp4|mov|m4v|webm|3gp|mkv|avi)$/i.test(file.name)) { showErr("src-err", T("Ce fichier n'est pas une vidéo lisible.")); return; }
    if (file.size > 150 * 1048576) { showErr("src-err", T("Vidéo trop lourde (150 Mo maximum).")); return; }
    showErr("src-err", "");
    if (objURL) URL.revokeObjectURL(objURL);
    objURL = URL.createObjectURL(file);
    loading(true, T("Envoi de la vidéo… {n} %", { n: 0 }), 0);
    const x = new XMLHttpRequest();
    x.open("POST", "/api/gif/source/upload");
    x.setRequestHeader("Content-Type", "application/octet-stream");
    x.upload.onprogress = (e) => { if (e.lengthComputable) { const p = Math.round(100 * e.loaded / e.total); loading(true, T("Envoi de la vidéo… {n} %", { n: p }), p); } };
    x.onload = () => {
      loading(false);
      let d = {}; try { d = JSON.parse(x.responseText); } catch {}
      if (x.status !== 200) { showErr("src-err", T(d.error || d.detail || T("Erreur {n}", { n: x.status }))); return; }
      d.title = file.name.replace(/\.[^.]+$/, "");
      ready(d, objURL);
    };
    x.onerror = () => { loading(false); showErr("src-err", T("Connexion perdue. Réessaie.")); };
    x.send(file);
  }
  $("file").addEventListener("change", (e) => upload(e.target.files[0]));
  const drop = $("drop");
  ["dragenter", "dragover"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach((t) => drop.addEventListener(t, () => drop.classList.remove("over")));
  drop.addEventListener("drop", (e) => { e.preventDefault(); upload(e.dataTransfer.files[0]); });

  /* ---------- Éditeur ---------- */
  function ready(d, src) {
    Object.assign(S, { token: d.token, dur: d.dur || 0, w: d.w, h: d.h, title: d.title || "" });
    S.start = 0; S.end = Math.min(S.dur || 4, 4);
    $("nopreview").hidden = true; vid.hidden = false;
    vid.src = src; vid.load();
    const max = String(S.dur || 60);
    ["in-start", "in-end"].forEach((id) => { $(id).max = max; });
    $("in-start").value = S.start; $("in-end").value = S.end;
    $("step-edit").hidden = false; $("step-out").hidden = true;
    paint();
    $("step-edit").scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    vid.play().catch(() => {});
  }
  vid.addEventListener("loadedmetadata", () => {
    if (!S.dur && isFinite(vid.duration)) {
      S.dur = vid.duration; ["in-start", "in-end"].forEach((id) => { $(id).max = S.dur; });
      S.end = Math.min(S.dur, 4); $("in-end").value = S.end; paint();
    }
  });
  vid.addEventListener("error", () => { vid.hidden = true; $("nopreview").hidden = false; });
  // Lecture en boucle sur le passage choisi
  vid.addEventListener("timeupdate", () => {
    if (vid.currentTime >= S.end - 0.03 || vid.currentTime < S.start - 0.3) { vid.currentTime = S.start; }
    head();
  });
  vid.addEventListener("click", () => { if (vid.paused) vid.play().catch(() => {}); else vid.pause(); });

  function pct(t) { return S.dur ? (100 * t / S.dur) : 0; }
  function head() { $("head").style.left = pct(vid.currentTime || 0) + "%"; }
  function paint() {
    $("sel").style.left = pct(S.start) + "%"; $("sel").style.width = pct(S.end - S.start) + "%";
    $("read").textContent = `${fmt(S.start)} → ${fmt(S.end)} · ${dec(S.end - S.start)} s`;
    vid.playbackRate = +S.speed;
    const cap = $("cap"), txt = $("text").value.trim();
    cap.textContent = txt; cap.hidden = !txt; cap.classList.toggle("haut", S.pos === "haut");
    estimate();
  }
  function setRange(which, v) {
    v = Math.max(0, Math.min(+v, S.dur || +v));
    if (which === "start") {
      S.start = Math.min(v, S.end - 0.5);
      if (S.end - S.start > MAX) S.end = S.start + MAX;
    } else {
      S.end = Math.max(v, S.start + 0.5);
      if (S.end - S.start > MAX) S.start = S.end - MAX;
    }
    S.start = Math.max(0, +S.start.toFixed(1)); S.end = +S.end.toFixed(1);
    $("in-start").value = S.start; $("in-end").value = S.end;
    paint();
  }
  $("in-start").addEventListener("input", (e) => { setRange("start", e.target.value); vid.currentTime = S.start; });
  $("in-end").addEventListener("input", (e) => { setRange("end", e.target.value); vid.currentTime = Math.max(S.start, S.end - 0.6); });
  $("set-start").addEventListener("click", () => { setRange("start", vid.currentTime); toast(T("Début : {t}", { t: fmt(S.start) })); });
  $("set-end").addEventListener("click", () => { setRange("end", vid.currentTime); vid.currentTime = S.start; toast(T("Fin : {t}", { t: fmt(S.end) })); });

  document.querySelectorAll(".g-seg").forEach((seg) => {
    seg.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      seg.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
      S[seg.dataset.k] = b.dataset.v; paint();
    });
  });
  $("boom").addEventListener("click", () => { S.boom = !S.boom; $("boom").setAttribute("aria-checked", S.boom); paint(); });
  $("text").addEventListener("input", paint);

  // Mêmes règles que le serveur : taille sur le plus grand côté, budget de pixels x images.
  // Poids d'après des essais sur de vraies vidéos : ~0,25 octet par pixel et par image.
  function plan() {
    const box = +S.size, k = Math.min(1, box / Math.max(S.w, S.h));
    let w = S.w * k, h = S.h * k, f = +S.fps;
    const secs = (S.end - S.start) / +S.speed * (S.boom ? 2 : 1), B = 35e6;
    if (secs * f > 300) f = Math.max(8, Math.floor(300 / secs));
    if (w * h * f * secs > B) f = Math.max(10, Math.min(f, Math.floor(B / (w * h * secs))));
    if (w * h * f * secs > B) { const r = Math.sqrt(B / (w * h * f * secs)); w *= r; h *= r; }
    const even = (x) => Math.max(2, Math.round(x / 2) * 2);
    return { w: even(w), h: even(h), f, secs };
  }
  function estimate() {
    if (!S.w) { $("est").textContent = ""; return; }
    const p = plan();
    $("est").textContent = T("{w} × {h} px · {f} img/s · environ {s}", { w: p.w, h: p.h, f: p.f, s: mb(p.w * p.h * p.f * p.secs * 0.25) });
  }

  /* ---------- Création ---------- */
  $("make").addEventListener("click", async () => {
    if (!S.token) return;
    showErr("make-err", ""); $("make").disabled = true; $("make").classList.add("busy"); $("work").hidden = false;
    const t0 = performance.now();
    try {
      const r = await fetch("/api/gif/render", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: S.token, start: S.start, end: S.end, size: S.size, fps: S.fps, speed: S.speed,
          boomerang: S.boom, text: $("text").value.trim(), pos: S.pos }),
      });
      if (!r.ok) throw new Error(await errorOf(r));
      outBlob = await r.blob();
      if (outURL) URL.revokeObjectURL(outURL);
      outURL = URL.createObjectURL(outBlob);
      const img = $("out");
      img.src = outURL;
      await img.decode().catch(() => {});
      $("out-meta").textContent = `${img.naturalWidth} × ${img.naturalHeight} px · ${mb(outBlob.size)} · ${T("prêt en {n} s", { n: dec((performance.now() - t0) / 1000) })}`;
      const name = (S.title || "saveclip").replace(/[^\w\- ]+/g, "").trim().slice(0, 50) || "saveclip";
      $("dl").href = outURL; $("dl").download = name + ".gif";
      $("step-out").hidden = false;
      $("step-out").scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    } catch (err) {
      showErr("make-err", err.message === "Failed to fetch" ? T("Connexion perdue. Réessaie.") : err.message);
    } finally {
      $("make").disabled = false; $("make").classList.remove("busy"); $("work").hidden = true;
    }
  });

  $("share").addEventListener("click", async () => {
    if (!outBlob) return;
    const file = new File([outBlob], $("dl").download || "saveclip.gif", { type: "image/gif" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === "AbortError") return; }
    }
    $("dl").click();
    toast(T("GIF enregistré dans tes téléchargements ✓"));
  });
  $("again").addEventListener("click", () => {
    $("step-edit").scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  });

  if (qp) { $("gif-url").value = qp; $("link-form").requestSubmit(); }
});
