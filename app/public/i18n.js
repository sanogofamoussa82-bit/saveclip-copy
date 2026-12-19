/* Traduction automatique : la page suit la langue du téléphone.
   Le français est la langue d'origine ; les autres langues sont dans /i18n/<code>.json,
   avec pour clés les textes français. Les nombres sont remplacés par {n}. */
(function () {
  var LANGS = {
    fr: "Français", en: "English", es: "Español", pt: "Português", ar: "العربية",
    zh: "中文", ru: "Русский",
  };
  // Langues d'Afrique de l'Ouest et centrale : les téléphones y sont surtout en français
  var NEAR_FR = /^(wo|bm|ff|ln|mos|dyu|ses|kg|sg|ewe|fon|yo|ha|ig|tw|ak|dje)$/;
  var root = document.documentElement, D = null, lang = "fr";
  var V = (document.currentScript && document.currentScript.src.split("v=")[1]) || "";

  function pick() {
    try { var s = JSON.parse(localStorage.getItem("lang")); if (s && LANGS[s]) return s; } catch (e) {}
    var list = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || "fr"]);
    for (var i = 0; i < list.length; i++) {
      var c = String(list[i] || "").toLowerCase().split(/[-_]/)[0];
      if (LANGS[c]) return c;
      if (NEAR_FR.test(c)) return "fr";
    }
    return "en";
  }

  var norm = function (s) { return String(s).replace(/\s+/g, " ").trim(); };
  var NUM = /\d[\d\u00a0\u202f ]*\d|\d/g;
  function look(s) {
    if (!D) return null;
    var k = norm(s);
    if (!k) return null;
    if (D[k] != null) return D[k];
    var nums = k.match(NUM);
    if (!nums) return null;
    var t = D[k.replace(NUM, "{n}")];
    if (t == null) return null;
    var i = 0;
    return t.replace(/\{n\}/g, function () { return nums[i++] || ""; });
  }
  function T(s, v) {
    var r = look(s);
    if (r == null) r = s;
    if (v) r = r.replace(/\{(\w+)\}/g, function (m, k) { return k in v ? v[k] : m; });
    return r;
  }

  var SKIP = { SCRIPT: 1, STYLE: 1, SVG: 1, svg: 1, TEMPLATE: 1, CODE: 1 };
  var ATTRS = ["placeholder", "aria-label", "title", "alt"];
  function walk(el) {
    var kids = el.childNodes;
    for (var i = 0; i < kids.length; i++) {
      var n = kids[i];
      if (n.nodeType === 3) {
        var t = look(n.nodeValue);
        if (t != null) {
          var m = n.nodeValue.match(/^(\s*)[\s\S]*?(\s*)$/);
          n.nodeValue = m[1] + t + m[2];
        }
        continue;
      }
      if (n.nodeType !== 1 || SKIP[n.tagName] || n.hasAttribute("data-no-i18n")) continue;
      for (var a = 0; a < ATTRS.length; a++) {
        var v = n.getAttribute(ATTRS[a]);
        if (v) { var tv = look(v); if (tv != null) n.setAttribute(ATTRS[a], tv); }
      }
      if (n.children.length) {
        var h = look(n.innerHTML);
        if (h != null) { n.innerHTML = h; continue; }
        walk(n);
      } else {
        var x = look(n.textContent);
        if (x != null) n.textContent = x;
      }
    }
  }
  function translate(scope) {
    if (!D) return;
    walk(scope || document.body);
    if (scope) return;
    var tt = look(document.title);
    if (tt != null) document.title = tt;
    else document.title = document.title.replace(/ · Livre gratuit · SaveClip$/, " · " + T("Livre gratuit") + " · SaveClip")
      .replace(/ · Lecture · SaveClip$/, " · " + T("Lecture") + " · SaveClip");
    var metas = document.querySelectorAll('meta[name="description"],meta[property^="og:"]');
    for (var i = 0; i < metas.length; i++) {
      var c = look(metas[i].getAttribute("content") || ""); if (c != null) metas[i].setAttribute("content", c);
    }
  }

  /* Sélecteur de langue (pied de page) */
  function picker() {
    var foot = document.querySelector(".foot");
    if (!foot || document.getElementById("lang")) return;
    var wrap = document.createElement("label");
    wrap.className = "lang-pick";
    wrap.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/></svg>';
    var sel = document.createElement("select");
    sel.id = "lang"; sel.setAttribute("aria-label", T("Langue"));
    for (var c in LANGS) {
      var o = document.createElement("option"); o.value = c; o.textContent = LANGS[c];
      if (c === lang) o.selected = true;
      sel.appendChild(o);
    }
    sel.addEventListener("change", function () {
      try { localStorage.setItem("lang", JSON.stringify(sel.value)); } catch (e) {}
      location.reload();
    });
    wrap.appendChild(sel);
    foot.appendChild(wrap);
  }

  lang = pick();
  root.lang = lang;
  root.dir = lang === "ar" ? "rtl" : "ltr";
  var domReady = new Promise(function (r) {
    if (document.readyState !== "loading") r(); else document.addEventListener("DOMContentLoaded", r);
  });
  var ready;
  if (lang === "fr") {
    ready = domReady.then(picker);
  } else {
    root.classList.add("i18n-wait");
    var dict = fetch("/i18n/" + lang + ".json?v=" + V).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { D = d; }).catch(function () {});
    var timeout = new Promise(function (r) { setTimeout(r, 2500); });
    ready = Promise.race([Promise.all([dict, domReady]), timeout.then(function () { return domReady; })])
      .then(function () { translate(); picker(); root.classList.remove("i18n-wait"); });
  }
  window.T = T;
  window.i18n = { lang: lang, ready: ready, translate: translate, langs: LANGS };
})();
