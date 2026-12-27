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
  const S = { fit: "entier", token: "", dur: 0, w: 0, h: 0, start: 0, end: 4, size: "480", fps: "15", speed: "1", pos: "bas", boom: false, title: "" };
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
      localFile = null; pendingUp = null;
      ready(d, d.preview);
    } catch (err) {
      showErr("src-err", err.message === "Failed to fetch" ? T("Connexion perdue. Réessaie.") : err.message);
    } finally {
      loading(false); $("link-go").disabled = false; $("link-go").classList.remove("busy");
    }
  });

  /* ---------- Source : fichier ---------- */
  let localFile = null, pendingUp = null;
  function pick(file) {
    if (!file) return;
    if (!/^video\//.test(file.type) && !/\.(mp4|mov|m4v|webm|3gp|mkv|avi)$/i.test(file.name)) { showErr("src-err", T("Ce fichier n'est pas une vidéo lisible.")); return; }
    if (!canLocal()) { upload(file); return; }
    showErr("src-err", "");
    if (objURL) URL.revokeObjectURL(objURL);
    objURL = URL.createObjectURL(file);
    localFile = file; pendingUp = null;
    ready({ token: "", dur: 0, w: 0, h: 0, title: file.name.replace(/\.[^.]+$/, "") }, objURL);
  }
  function upload(file, then) {
    if (!file) return;
    if (!/^video\//.test(file.type) && !/\.(mp4|mov|m4v|webm|3gp|mkv|avi)$/i.test(file.name)) { showErr("src-err", T("Ce fichier n'est pas une vidéo lisible.")); if (then) then(true); return; }
    if (file.size > 150 * 1048576) { showErr("src-err", T("Vidéo trop lourde (150 Mo maximum).")); if (then) then(true); return; }
    showErr("src-err", "");
    if (!then) { if (objURL) URL.revokeObjectURL(objURL); objURL = URL.createObjectURL(file); }
    loading(true, T("Envoi de la vidéo… {n} %", { n: 0 }), 0);
    const x = new XMLHttpRequest();
    x.open("POST", "/api/gif/source/upload");
    x.setRequestHeader("Content-Type", "application/octet-stream");
    x.upload.onprogress = (e) => { if (e.lengthComputable) { const p = Math.round(100 * e.loaded / e.total); loading(true, T("Envoi de la vidéo… {n} %", { n: p }), p); } };
    x.onload = () => {
      loading(false);
      let d = {}; try { d = JSON.parse(x.responseText); } catch {}
      if (x.status !== 200) { showErr("src-err", T(d.error || d.detail || T("Erreur {n}", { n: x.status }))); if (then) then(true); return; }
      d.title = file.name.replace(/\.[^.]+$/, "");
      if (then) { Object.assign(S, { token: d.token, w: S.w || d.w, h: S.h || d.h, dur: S.dur || d.dur }); then(); }
      else ready(d, objURL);
    };
    x.onerror = () => { loading(false); showErr(then ? "make-err" : "src-err", T("Connexion perdue. Réessaie.")); if (then) then(true); };
    x.send(file);
  }
  $("file").addEventListener("change", (e) => pick(e.target.files[0]));
  const drop = $("drop");
  ["dragenter", "dragover"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach((t) => drop.addEventListener(t, () => drop.classList.remove("over")));
  drop.addEventListener("drop", (e) => { e.preventDefault(); pick(e.dataTransfer.files[0]); });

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
    if (vid.videoWidth) { S.w = vid.videoWidth; S.h = vid.videoHeight; paint(); }
    else if (localFile) { unplayable(); return; }
    if (!S.dur && isFinite(vid.duration)) {
      S.dur = vid.duration; ["in-start", "in-end"].forEach((id) => { $(id).max = S.dur; });
      S.end = Math.min(S.dur, 4); $("in-end").value = S.end; paint();
    }
  });
  // Format que ce navigateur ne lit pas (erreur, ou son seul sans image) : on passe par le serveur
  vid.addEventListener("error", unplayable);
  function unplayable() {
    vid.hidden = true; $("nopreview").hidden = false;
    if (localFile && !S.token && !pendingUp) {
      pendingUp = new Promise((res) => upload(localFile, (err) => {
        if (!err) {
          ["in-start", "in-end"].forEach((id) => { $(id).max = String(S.dur || 60); });
          if (S.end > S.dur && S.dur) setRange("end", S.dur);
          paint();
        }
        res();
      }));
    }
  }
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
  function canLocal() {
    return typeof Worker !== "undefined" && !!document.createElement("canvas").getContext && !/[?&]serveur=1/.test(location.search);
  }
  function work(txt, p) {
    $("work-txt").textContent = txt;
    $("work-bar").parentElement.classList.toggle("g-indef", p == null);
    $("work-bar").style.width = p == null ? "" : Math.round(p) + "%";
  }
  const once = (el, ev) => new Promise((res, rej) => {
    const ok = () => { el.removeEventListener("error", ko); res(); };
    const ko = () => { el.removeEventListener(ev, ok); rej(new Error("video")); };
    el.addEventListener(ev, ok, { once: true }); el.addEventListener("error", ko, { once: true });
  });
  async function seek(v, t) { if (Math.abs(v.currentTime - t) < 0.001) return; v.currentTime = t; await once(v, "seeked"); }

  // Texte style mème, dessiné comme sur le serveur
  function caption(ctx, w, h) {
    const text = $("text").value.trim().replace(/\s+/g, " ").slice(0, 70);
    if (!text) return;
    const fam = getComputedStyle(document.body).fontFamily || "sans-serif";
    let fs = Math.max(14, Math.floor(Math.min(w, h * 1.2) / 11)), lines;
    const wrap = (max) => {
      const out = []; let cur = "";
      for (const word of text.split(" ")) {
        const t = cur ? cur + " " + word : word;
        if (cur && ctx.measureText(t).width > max) { out.push(cur); cur = word; } else cur = t;
      }
      if (cur) out.push(cur); return out;
    };
    for (;;) {
      ctx.font = `800 ${fs}px ${fam}`;
      lines = wrap(w * 0.92);
      if (lines.length <= 3 || fs <= 14) break;
      fs = Math.floor(fs * 0.88);
    }
    lines = lines.slice(0, 3);
    if (lines.length > 1) {                       // lignes équilibrées
      const total = ctx.measureText(text).width;
      for (let m = total / lines.length; m < w * 0.92; m += fs / 2) { const l = wrap(m); if (l.length === lines.length) { lines = l; break; } }
    }
    const step = Math.round(fs * 1.15), margin = Math.max(6, Math.floor(h / 18));
    const top = S.pos === "haut" ? margin : h - margin - step * lines.length;
    ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(3, fs / 4.5); ctx.strokeStyle = "#000"; ctx.fillStyle = "#fff";
    lines.forEach((l, i) => { const y = top + i * step + fs * 0.05; ctx.strokeText(l, w / 2, y); ctx.fillText(l, w / 2, y); });
  }

  async function openVideo() {
    const v = document.createElement("video");
    v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = vid.currentSrc || vid.src;
    await once(v, "loadeddata");
    return v;
  }
  const closeVideo = (v) => { v.pause(); v.removeAttribute("src"); v.load(); };
  // Appelle send() une fois par image voulue (n images espacées de stepT secondes à partir de start)
  async function capture(v, start, stepT, n, send, busy) {
    await seek(v, start);
    let k = 0;
    const end = start + stepT * n;
    if ("requestVideoFrameCallback" in v) {
      await new Promise((res, rej) => {
        let last = performance.now();
        const guard = setInterval(() => { if (performance.now() - last > 4000) { clearInterval(guard); rej(new Error("lecture bloquée")); } }, 1000);
        const tick = async (now, meta) => {
          last = performance.now();
          const mt = meta.mediaTime;
          let due = 0;
          while (k < n && start + k * stepT <= mt + 0.5 / 30) { due++; k++; }
          if (due) {
            const wait = busy();
            if (wait) v.pause();
            for (let i = 0; i < due; i++) await send();
            if (wait && k < n) v.play().catch(() => {});
          }
          if (k >= n || mt >= end) { clearInterval(guard); v.pause(); res(); return; }
          v.requestVideoFrameCallback(tick);
        };
        v.addEventListener("ended", () => { clearInterval(guard); res(); }, { once: true });
        v.requestVideoFrameCallback(tick);
        v.playbackRate = 1;
        v.play().catch((e) => { clearInterval(guard); rej(e); });
      });
      while (k < n) { await send(); k++; }      // fin de vidéo atteinte : on complète avec la dernière image
    } else {
      for (; k < n; k++) { await seek(v, Math.min(start + k * stepT, (v.duration || 1e9) - 0.01)); await send(); }
    }
  }
  const assetV = () => (document.querySelector('script[src*="gif.js"]').src.split("v=")[1] || "");

  async function makeLocal() {
    const p = plan(), sp = +S.speed;
    const stepT = sp / p.f, n = Math.max(2, Math.floor((S.end - S.start) / stepT + 1e-6));
    const v = await openVideo();
    const cv = document.createElement("canvas"); cv.width = p.w; cv.height = p.h;
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    const grab = () => { ctx.drawImage(v, 0, 0, p.w, p.h); caption(ctx, p.w, p.h); return ctx.getImageData(0, 0, p.w, p.h).data; };

    // 1. Palette calculée sur 5 images réparties dans l'extrait
    work(T("Analyse des couleurs…"), 2);
    const picks = 5, per = Math.ceil(p.w * p.h / 3), sample = new Uint8ClampedArray(picks * per * 4);
    for (let k = 0; k < picks; k++) {
      await seek(v, S.start + (S.end - S.start) * (k + 0.5) / picks);
      const d = grab();
      for (let i = 0, j = k * per * 4; i < d.length && j < (k + 1) * per * 4; i += 12, j += 4) {
        sample[j] = d[i]; sample[j + 1] = d[i + 1]; sample[j + 2] = d[i + 2]; sample[j + 3] = 255;
      }
    }
    const wk = new Worker("/gifworker.js?v=" + assetV());
    let inflight = 0, resume = null, fail = null, finish;
    const done = new Promise((res, rej) => { finish = res; fail = rej; });
    const ready = new Promise((res) => {
      wk.onmessage = (e) => {
        const m = e.data;
        if (m.type === "ready") res();
        else if (m.type === "ack") { inflight--; work(T("Création du GIF… {n} %", { n: Math.round(5 + 90 * m.n / n) }), 5 + 90 * m.n / n); if (resume && inflight < 3) { const r = resume; resume = null; r(); } }
        else if (m.type === "done") finish(m);
        else if (m.type === "error") fail(new Error(m.message));
      };
      wk.onerror = (e) => fail(new Error(e.message || "worker"));
    });
    wk.postMessage({ type: "init", w: p.w, h: p.h, delay: Math.round(1000 / p.f), boom: S.boom, sample: sample.buffer }, [sample.buffer]);
    await Promise.race([ready, done]);
    const send = async () => {
      const d = grab(); inflight++;
      wk.postMessage({ type: "frame", data: d.buffer }, [d.buffer]);
      if (inflight > 5) await new Promise((r) => { resume = r; });
    };

    // 2. Images : lecture de la vidéo
    await capture(v, S.start, stepT, n, send, () => inflight > 5);
    wk.postMessage({ type: "end" });
    const m = await done;
    wk.terminate(); closeVideo(v);
    return new Blob([m.bytes], { type: "image/gif" });
  }

  /* ---------- Sticker WhatsApp : WebP animé 512 x 512, moins de 500 Ko ---------- */
  const STK = 512, STK_MAX = 5;
  let stkURL = "", stkBlob = null;
  async function makeSticker() {
    const f = 10, sp = +S.speed;
    const outDur = Math.min((S.end - S.start) / sp, S.boom ? STK_MAX / 2 : STK_MAX);
    const stepT = sp / f, n = Math.max(2, Math.floor(outDur * f + 1e-6));
    const v = await openVideo();
    const vw = v.videoWidth, vh = v.videoHeight;
    const cv = document.createElement("canvas"); cv.width = cv.height = STK;
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    // Image entière (fond transparent autour) ou carré rempli ; coins arrondis dans les deux cas
    const fill = S.fit === "carre", pad = fill ? 0 : 10;
    const k = fill ? Math.max(STK / vw, STK / vh) : Math.min((STK - 2 * pad) / vw, (STK - 2 * pad) / vh);
    const dw = vw * k, dh = vh * k, dx = (STK - dw) / 2, dy = (STK - dh) / 2;
    const bx = Math.max(dx, 0), by = Math.max(dy, 0), bw = Math.min(dw, STK), bh = Math.min(dh, STK);
    const r = Math.min(bw, bh) * 0.09;
    const grab = () => {
      ctx.clearRect(0, 0, STK, STK);
      ctx.save();
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, r); else ctx.rect(bx, by, bw, bh);
      ctx.clip();
      ctx.drawImage(v, dx, dy, dw, dh);
      ctx.translate(bx, by); caption(ctx, bw, bh);
      ctx.restore();
      return ctx.getImageData(0, 0, STK, STK).data;
    };
    const wk = new Worker("/stickerworker.js?v=" + assetV(), { type: "module" });
    let fail, finish;
    const done = new Promise((res, rej) => { finish = res; fail = rej; });
    const ready = new Promise((res) => {
      wk.onmessage = (e) => {
        const m = e.data;
        if (m.type === "ready") res();
        else if (m.type === "progress") stkWork(T("Compression du sticker… {n} %", { n: Math.round(60 + 38 * m.n / m.of) }), 60 + 38 * m.n / m.of);
        else if (m.type === "done") finish(m);
        else if (m.type === "error") fail(new Error(m.message));
      };
      wk.onerror = (e) => fail(new Error(e.message || "worker"));
    });
    stkWork(T("Préparation…"), 3);
    wk.postMessage({ type: "init", w: STK, h: STK });
    await Promise.race([ready, done]);
    let got = 0;
    const send = async () => {
      const d = grab(); got++;
      stkWork(T("Lecture de la vidéo… {n} %", { n: Math.round(5 + 55 * got / n) }), 5 + 55 * got / n);
      wk.postMessage({ type: "frame", data: d.buffer }, [d.buffer]);
    };
    try {
      await capture(v, S.start, stepT, n, send, () => false);
      wk.postMessage({ type: "end", delay: Math.round(1000 / f), boom: S.boom });
      const m = await done;
      return { blob: new Blob([m.bytes], { type: "image/webp" }), ok: m.ok };
    } finally { wk.terminate(); closeVideo(v); }
  }
  function stkWork(txt, p) {
    $("stk-work").hidden = !txt;
    $("stk-txt").textContent = txt || "";
    $("stk-bar").style.width = (p || 0) + "%";
  }
  $("stk-make").addEventListener("click", async () => {
    showErr("stk-err", "");
    if (!canLocal() || vid.hidden || !S.w) { showErr("stk-err", T("Ce navigateur ne sait pas lire cette vidéo : le sticker n'est pas possible ici. Essaie avec Chrome ou une vidéo MP4.")); return; }
    $("stk-make").disabled = true; $("stk-make").classList.add("busy"); $("stk-out").hidden = true;
    const was = !vid.paused; vid.pause();
    try {
      const r = await makeSticker();
      stkBlob = r.blob;
      if (stkURL) URL.revokeObjectURL(stkURL);
      stkURL = URL.createObjectURL(stkBlob);
      $("stk-img").src = stkURL;
      $("stk-meta").textContent = `512 × 512 px · ${mb(stkBlob.size)}` + (r.ok ? "" : " · " + T("un peu lourd pour WhatsApp : raccourcis le passage"));
      const name = (S.title || "saveclip").replace(/[^\w\- ]+/g, "").trim().slice(0, 40) || "saveclip";
      $("stk-dl").href = stkURL; $("stk-dl").download = name + "-sticker.webp";
      $("stk-out").hidden = false;
    } catch (e) {
      console.warn(e);
      showErr("stk-err", T("Le sticker n'a pas pu être créé sur cet appareil. Réessaie avec un passage plus court."));
    } finally {
      stkWork("", 0); $("stk-make").disabled = false; $("stk-make").classList.remove("busy");
      if (was) vid.play().catch(() => {});
    }
  });
  $("stk-share").addEventListener("click", async () => {
    if (!stkBlob) return;
    const file = new File([stkBlob], $("stk-dl").download || "sticker.webp", { type: "image/webp" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === "AbortError") return; }
    }
    $("stk-dl").click();
    toast(T("Sticker enregistré dans tes téléchargements ✓"));
  });

  async function makeServer() {
    if (pendingUp) await pendingUp;
    if (!S.token) {
      if (!localFile) throw new Error(T("Connexion perdue. Réessaie."));
      await new Promise((res, rej) => upload(localFile, (err) => (err ? rej(new Error(T("Connexion perdue. Réessaie."))) : res())));
      $("work").hidden = false;
    }
    work(T("Création du GIF… quelques secondes"), null);
    const r = await fetch("/api/gif/render", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: S.token, start: S.start, end: S.end, size: S.size, fps: S.fps, speed: S.speed,
        boomerang: S.boom, text: $("text").value.trim(), pos: S.pos }),
    });
    if (!r.ok) throw new Error(await errorOf(r));
    return r.blob();
  }

  $("make").addEventListener("click", async () => {
    if (!S.token && !localFile) return;
    showErr("make-err", ""); $("make").disabled = true; $("make").classList.add("busy"); $("work").hidden = false;
    const t0 = performance.now();
    try {
      outBlob = null;
      if (canLocal() && S.w && !vid.hidden) {
        const was = !vid.paused; vid.pause();
        try { outBlob = await makeLocal(); } catch (e) { console.warn("GIF sur l'appareil impossible, passage au serveur", e); }
        if (was) vid.play().catch(() => {});
      }
      if (!outBlob) outBlob = await makeServer();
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
      $("make").disabled = false; $("make").classList.remove("busy"); $("work").hidden = true; work("", null);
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
