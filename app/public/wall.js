/* Mur de vidéos de l'accueil : des colonnes de vignettes (TikTok, YouTube…) défilent
   derrière la page ; de temps en temps l'une se télécharge (barre + « MP4 ✓ »).
   La plateforme du lien collé ressort, les autres s'effacent. */
(() => {
  const wall = document.getElementById("wall"), inner = document.getElementById("wall-in");
  if (!wall || !inner) return;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const PLATS = ["tiktok", "youtube", "instagram", "facebook", "x", "pinterest", "threads"];
  // Ambiances « vidéo » : coucher de soleil, mer, nuit en ville, forêt, studio, sable, néon…
  const SCENES = [
    ["#f6b48c", "#d4566b", "#3b1d4a"], ["#9fd8e8", "#3a7fb0", "#14284a"], ["#2b2d5c", "#7a3e8f", "#f08a5d"],
    ["#c9dfb3", "#5f8f5a", "#203a2b"], ["#f3e6d6", "#c8a27c", "#5a3d2b"], ["#ffd36e", "#f08a3c", "#7a2e2e"],
    ["#1d1f3a", "#3c3f8f", "#40c9c6"], ["#e9e4f5", "#a690d8", "#4b3c7a"], ["#ffe1e6", "#f08aa8", "#8a2f55"],
    ["#d7efe9", "#6cc3b3", "#1f5c63"], ["#2a2a2a", "#555", "#c9a96e"], ["#fbe8c8", "#e9a03b", "#3a4a6b"],
  ];
  const DUR = ["0:12", "0:15", "0:24", "0:31", "0:47", "1:02", "0:09", "0:58", "2:14", "0:19"];
  const rnd = (a) => a[(Math.random() * a.length) | 0];

  // Format réel de chaque plateforme : YouTube en paysage, Instagram en 4:5, le reste en vertical.
  const RATIO = { youtube: "16 / 10", instagram: "4 / 5", facebook: "4 / 5", pinterest: "2 / 3" };
  const QUAL = ["1080p", "720p", "1080p", "4K", "1080p", "MP3"];
  const hex = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
  const grey = (h) => {   // même lumière, sans couleur
    const [r, g, b] = hex(h.length === 4 ? "#" + h[1] + h[1] + h[2] + h[2] + h[3] + h[3] : h);
    const l = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
    const v = Math.round(172 + (l / 255) * 76);
    return `rgb(${v},${v - 2},${v - 6})`;
  };
  const scene = (s, i, f) => {
    const ang = 150 + ((i * 37) % 50), sx = 18 + ((i * 29) % 64), sy = 26 + ((i * 13) % 34);
    return `radial-gradient(ellipse 60% 40% at ${sx}% ${sy}%, ${f(s[0])} 0 12%, transparent 60%),` +
      `linear-gradient(${ang}deg, ${f(s[0])}, ${f(s[1])} 48%, ${f(s[2])})`;
  };

  const card = (i) => {
    const p = PLATS[i % PLATS.length], s = SCENES[(i * 5 + 3) % SCENES.length];
    const el = document.createElement("div");
    el.className = "vc"; el.dataset.p = p;
    el.style.aspectRatio = RATIO[p] || "9 / 16";
    el.style.setProperty("--g", scene(s, i, grey));
    el.style.setProperty("--c", scene(s, i, (x) => x));
    const q = QUAL[i % QUAL.length];
    el.innerHTML =
      `<div class="vc-g"></div><div class="vc-c"></div>` +
      `<span class="vc-p"><svg><use href="#i-${p}"/></svg></span>` +
      `<span class="vc-d">${rnd(DUR)}</span>` +
      `<div class="vc-b"><i></i><i></i></div>` +
      `<div class="vc-bar"><i></i></div>` +
      `<span class="vc-ok"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>${q === "MP3" ? "MP3" : "MP4 · " + q}</span>`;
    return el;
  };

  let built = 0;
  const build = () => {
    const w = innerWidth;
    const cw = w < 560 ? 112 : w < 1000 ? 140 : 168;
    const cols = Math.min(w < 560 ? 5 : 11, Math.ceil((w * 1.3) / (cw + 14)) + 1);
    if (cols === built) return;
    built = cols;
    inner.textContent = "";
    inner.style.setProperty("--cw", cw + "px");
    let k = 0;
    for (let c = 0; c < cols; c++) {
      const col = document.createElement("div");
      col.className = "col" + (c % 2 ? " down" : "");
      col.style.setProperty("--dur", (70 + ((c * 17) % 36)) + "s");
      col.style.setProperty("--off", -((c * 7) % 40) + "s");
      const set = [];
      for (let r = 0; r < 6; r++) { const n = card(k++ + c * 3); n.style.setProperty("--d", (Math.abs(c - cols / 2) * 70 + r * 45) + "ms"); set.push(n); }
      set.forEach((n) => col.append(n));
      set.forEach((n) => col.append(n.cloneNode(true)));   // double pour une boucle sans couture
      inner.append(col);
    }
  };
  build();
  let rt = 0;
  addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(build, 200); });
  if (!reduce) wall.classList.add("intro");
  requestAnimationFrame(() => requestAnimationFrame(() => wall.classList.add("on")));
  setTimeout(() => wall.classList.remove("intro"), 2600);
  if (reduce) return;

  /* Une vignette visible se télécharge de temps en temps */
  const pick = () => {
    if (document.hidden || wall.classList.contains("paused")) return;
    const vw = innerWidth, vh = wall.offsetHeight;
    const list = [...inner.querySelectorAll(".vc:not(.dl)")].filter((c) => {
      const r = c.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const inView = cx > 20 && cx < vw - 20 && cy > 60 && cy < vh - 60;
      const center = Math.abs(cx - vw / 2) < vw * 0.26 && Math.abs(cy - vh / 2) < vh * 0.28;  // pas sous le texte
      return inView && !center;
    });
    if (wall.dataset.active) {
      const own = list.filter((c) => c.dataset.p === wall.dataset.active);
      if (own.length) list.splice(0, list.length, ...own);
    }
    const c = rnd(list); if (!c) return;
    c.classList.add("dl");
    setTimeout(() => c.classList.remove("dl"), 4200);
  };
  let timer = setInterval(pick, 1500);
  setTimeout(pick, 900);

  /* Pause quand le mur n'est plus visible */
  new IntersectionObserver(([e]) => wall.classList.toggle("paused", !e.isIntersecting)).observe(wall);

  /* Léger mouvement avec la souris */
  if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
    let raf = 0, mx = 0, my = 0;
    addEventListener("pointermove", (e) => {
      mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        wall.style.setProperty("--mx", (mx * -26).toFixed(1) + "px");
        wall.style.setProperty("--my", (my * -18).toFixed(1) + "px");
      });
    }, { passive: true });
  }

  /* Loupe de couleur : les vidéos proches du curseur reprennent leurs couleurs */
  if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
    let px = -9999, py = -9999, last = 0, on = false;
    addEventListener("pointermove", (e) => { px = e.clientX; py = e.clientY; last = performance.now(); if (!on) { on = true; requestAnimationFrame(lens); } }, { passive: true });
    let t0 = 0;
    const lens = (now) => {
      if (now - t0 > 90) {
        t0 = now;
        const top = wall.getBoundingClientRect().top;
        for (const c of inner.querySelectorAll(".vc")) {
          const r = c.getBoundingClientRect();
          if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) { c.classList.remove("lit"); continue; }
          const d = Math.hypot(r.left + r.width / 2 - px, r.top + r.height / 2 - py);
          c.classList.toggle("lit", d < 190 && py > top);
        }
      }
      if (now - last < 1500 && !wall.classList.contains("paused")) requestAnimationFrame(lens);
      else { on = false; inner.querySelectorAll(".vc.lit").forEach((c) => c.classList.remove("lit")); }
    };
  }

  /* Plateforme du lien collé : ses vignettes ressortent */
  const form = document.getElementById("form");
  if (form) {
    const sync = () => {
      const p = form.classList.contains("has-plat") ? form.dataset.p : "";
      if (p) wall.dataset.active = p; else delete wall.dataset.active;
      if (p) { clearInterval(timer); timer = setInterval(pick, 900); pick(); }
      else { clearInterval(timer); timer = setInterval(pick, 1500); }
    };
    new MutationObserver(sync).observe(form, { attributes: true, attributeFilter: ["class", "data-p"] });
  }
})();
