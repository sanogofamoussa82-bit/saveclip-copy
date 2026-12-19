/* Orbite des logos (TikTok, Instagram, YouTube…) : chaque logo envoie à tour de rôle une
   « vidéo » vers le logo SaveClip ; la plateforme du lien collé s'illumine. */
(() => {
  const orbit = document.getElementById("orbit"), core = document.getElementById("core");
  if (!orbit) return;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const order = [...orbit.querySelectorAll(".sat")].map((s) => s.dataset.p);
  let n = 0, timer = null, visible = true;

  const send = (p) => {
    if (reduce || !visible || document.hidden) return;
    const tile = orbit.querySelector(`[data-p="${p}"] .tile`);
    const o = orbit.getBoundingClientRect(), t = tile.getBoundingClientRect(), c = core.getBoundingClientRect();
    const fly = document.createElement("div"); fly.className = "fly " + p; orbit.append(fly);
    const x0 = t.left - o.left + t.width / 2 - 17, y0 = t.top - o.top + t.height / 2 - 12;
    const x1 = c.left - o.left + c.width / 2 - 17, y1 = c.top - o.top + c.height / 2 - 12;
    // trajectoire courbe : un point de contrôle décalé vers l'extérieur
    const mx = (x0 + x1) / 2 + (y1 - y0) * 0.35, my = (y0 + y1) / 2 - (x1 - x0) * 0.35;
    const kf = [];
    for (let i = 0; i <= 12; i++) {
      const s = i / 12, u = 1 - s;
      const x = u * u * x0 + 2 * u * s * mx + s * s * x1, y = u * u * y0 + 2 * u * s * my + s * s * y1;
      kf.push({ transform: `translate(${x}px, ${y}px) scale(${1 - s * 0.55}) rotate(${s * -18}deg)`, opacity: s > 0.9 ? 0 : 1, offset: s });
    }
    tile.animate([{ transform: "scale(1)" }, { transform: "scale(.88)" }, { transform: "scale(1)" }], { duration: 380, easing: "cubic-bezier(.34,1.56,.64,1)", composite: "add" });
    const a = fly.animate(kf, { duration: 820, easing: "cubic-bezier(.45,0,.2,1)", fill: "forwards" });
    a.onfinish = () => {
      fly.remove();
      core.classList.remove("hit"); void core.offsetWidth; core.classList.add("hit");
    };
  };

  const loop = () => { send(order[n++ % order.length]); };
  const start = () => { if (!timer && !reduce) timer = setInterval(loop, 1700); };
  const stop = () => { clearInterval(timer); timer = null; };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? start() : stop(); }).observe(orbit);
  setTimeout(loop, 1400);

  // Plateforme du lien collé : elle s'illumine et envoie sa vidéo
  const form = document.getElementById("form");
  const sync = () => {
    let p = form.classList.contains("has-plat") ? form.dataset.p : "";
    if (p && !orbit.querySelector(`[data-p="${p}"]`)) p = "";  // plateforme hors de l'orbite
    if (p === (orbit.dataset.active || "")) return;
    orbit.querySelectorAll(".sat").forEach((s) => s.classList.toggle("on", s.dataset.p === p));
    if (p) { orbit.dataset.active = p; stop(); send(p); } else { delete orbit.dataset.active; start(); }
  };
  new MutationObserver(sync).observe(form, { attributes: true, attributeFilter: ["class", "data-p"] });
})();
