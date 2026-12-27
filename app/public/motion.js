/* Animations de SaveClip : entrée du titre, apparitions au défilement,
   texte brouillé, ligne de progression, onglets, FAQ et bouton magnétique.
   Tout est désactivé si l'utilisateur préfère réduire les animations. */
(window.i18n ? window.i18n.ready : Promise.resolve()).then(() => {
  const root = document.documentElement;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Titre : découpe en mots pour une montée mot par mot */
  let k = 0;
  document.querySelectorAll(".split .line").forEach((line) => {
    const words = line.textContent.trim().split(" ");
    line.setAttribute("aria-label", line.textContent.trim());
    line.textContent = "";
    words.forEach((w, i) => {
      const outer = document.createElement("span"); outer.className = "w"; outer.setAttribute("aria-hidden", "true");
      const inner = document.createElement("span"); inner.textContent = w; inner.style.setProperty("--k", k++);
      outer.append(inner); line.append(outer);
      if (i < words.length - 1) line.append(" ");
    });
  });
  /* Trait dessiné sous le dernier mot de la 2e ligne (« vidéo. ») */
  const hl = document.querySelector(".split .hl");
  const uline = () => {
    if (!hl) return;
    const last = hl.querySelector(".w:last-of-type");
    if (!last) return;
    let svg = hl.querySelector(".uline");
    if (!svg) {
      svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "uline"); svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("viewBox", "0 0 100 10"); svg.setAttribute("preserveAspectRatio", "none");
      svg.innerHTML = '<path pathLength="1" d="M2 7 C 22 3, 46 2.5, 64 4.5 S 90 7.5, 98 3.5"/>';
      hl.append(svg);
    }
    const w = last.getBoundingClientRect().width, x = last.offsetLeft;
    svg.style.left = x + "px"; svg.style.width = w * 0.96 + "px";
  };
  uline(); addEventListener("resize", uline);
  const go = () => requestAnimationFrame(() => requestAnimationFrame(() => { uline(); root.classList.add("ready"); }));
  (document.fonts ? Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 600))]) : Promise.resolve()).then(go);

  if (reduce) { document.querySelectorAll(".rv").forEach((e) => e.classList.add("in")); return; }

  /* Texte brouillé qui se stabilise */
  const CH = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789";
  const scramble = (el) => {
    const final = el.dataset.text; let f = 0; const total = 18;
    const tick = () => {
      el.textContent = final.split("").map((c, i) =>
        c === " " || c === "." || i < (f / total) * final.length ? c : CH[(Math.random() * CH.length) | 0]).join("");
      if (++f <= total) requestAnimationFrame(() => setTimeout(tick, 28)); else el.textContent = final;
    };
    tick();
  };

  /* Apparitions au défilement */
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.add("in"); io.unobserve(e.target);
    const s = e.target.querySelector(".scr"); if (s) setTimeout(() => scramble(s), 120 + (+getComputedStyle(e.target).getPropertyValue("--d") || 0) * 90);
  }), { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
  document.querySelectorAll(".rv").forEach((e) => io.observe(e));

  /* Chiffres qui comptent (1080p) */
  const count = (el) => {
    const to = +el.dataset.to, suf = el.dataset.suf || "", t0 = performance.now(), d = 1300;
    const step = (now) => {
      const p = Math.min(1, (now - t0) / d), e = 1 - Math.pow(1 - p, 4);
      el.textContent = Math.round(to * e) + suf;
      if (p < 1) requestAnimationFrame(step);
    };
    el.textContent = "0" + suf; requestAnimationFrame(step);
  };
  const io2 = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return; io2.unobserve(e.target); setTimeout(() => count(e.target), 150);
  }), { threshold: 0.6 });
  document.querySelectorAll(".cnt").forEach((e) => io2.observe(e));

  /* Trame de points : suit la souris dans le hero */
  const hero = document.querySelector(".hero");
  if (hero && matchMedia("(hover: hover) and (pointer: fine)").matches) {
    let raf = 0, px = 0, py = 0;
    hero.addEventListener("pointermove", (e) => {
      px = e.clientX; py = e.clientY;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0; const r = hero.getBoundingClientRect();
        hero.style.setProperty("--mx", (px - r.left) + "px"); hero.style.setProperty("--my", (py - r.top + 24) + "px");
      });
    });
    hero.addEventListener("pointerleave", () => { hero.style.removeProperty("--mx"); hero.style.removeProperty("--my"); });
  }

  /* Le visuel s'efface doucement quand on descend */
  const wallEl = document.getElementById("wall"), heroText = document.querySelector(".hero-text");
  const fade = () => {
    if (!wallEl || !root.classList.contains("ready")) return;
    const y = Math.min(1, Math.max(0, scrollY / (innerHeight * 0.9)));
    wallEl.style.setProperty("--sy", (y * 120).toFixed(1) + "px");
    wallEl.style.opacity = y ? String(1 - y * 0.85) : "";
    if (heroText) heroText.style.transform = y ? `translateY(${y * -30}px)` : "";
  };

  /* Ligne des étapes liée au défilement */
  const how = document.querySelector(".how"), line = document.querySelector(".how-line i");
  let ticking = false;
  const onScroll = () => {
    ticking = false; fade();
    if (!how || !line) return;
    const r = how.getBoundingClientRect(), vh = innerHeight;
    const p = Math.min(1, Math.max(0, (vh * 0.85 - r.top) / (r.height * 0.7)));
    line.style.setProperty("--p", p.toFixed(3));
  };
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();

  /* Indicateur d'onglet qui glisse */
  const tabs = document.querySelector(".tabs"), ind = document.querySelector(".tab-ind");
  const place = () => {
    const sel = tabs && tabs.querySelector('[aria-selected="true"]'); if (!sel) return;
    ind.style.width = sel.offsetWidth + "px"; ind.style.transform = `translateX(${sel.offsetLeft}px)`;
  };
  if (tabs) {
    new MutationObserver(place).observe(tabs, { attributes: true, subtree: true, attributeFilter: ["aria-selected"] });
    addEventListener("resize", place); place();
    document.fonts && document.fonts.ready.then(place);
  }

  /* FAQ : ouverture et fermeture en douceur */
  document.querySelectorAll(".faq details").forEach((d) => {
    const sum = d.querySelector("summary"), body = d.querySelector("p");
    let anim = null;
    sum.addEventListener("click", (e) => {
      e.preventDefault();
      if (anim) anim.cancel();
      if (d.open) {
        anim = body.animate([{ height: body.offsetHeight + "px", opacity: 1 }, { height: "0px", opacity: 0 }], { duration: 280, easing: "cubic-bezier(.16,1,.3,1)" });
        anim.onfinish = () => { d.open = false; anim = null; };
      } else {
        d.open = true;
        const h = body.offsetHeight;
        anim = body.animate([{ height: "0px", opacity: 0 }, { height: h + "px", opacity: 1 }], { duration: 380, easing: "cubic-bezier(.16,1,.3,1)" });
        anim.onfinish = () => (anim = null);
      }
    });
  });

  /* Bouton magnétique (souris uniquement) */
  if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
    document.querySelectorAll(".mag").forEach((b) => {
      const label = b.querySelector("span");
      b.addEventListener("pointermove", (e) => {
        const r = b.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2;
        b.style.transform = `translate(${x * 0.18}px, ${y * 0.3}px)`;
        if (label) label.style.transform = `translate(${x * 0.08}px, ${y * 0.12}px)`;
      });
      b.addEventListener("pointerleave", () => { b.style.transform = ""; if (label) label.style.transform = ""; });
    });
  }
});
