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
  const go = () => requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add("ready")));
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

  /* Ligne des étapes liée au défilement */
  const how = document.querySelector(".how"), line = document.querySelector(".how-line i");
  let ticking = false;
  const onScroll = () => {
    ticking = false;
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
