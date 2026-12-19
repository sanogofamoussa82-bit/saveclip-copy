#!/usr/bin/env python3
"""SaveClip copie — backend yt-dlp + bibliothèque Gutenberg (Gutendex). Audit 19 déc. 2026."""
import json, os, re, sys, tempfile, subprocess, urllib.request, urllib.parse, mimetypes, shutil, time, html, zipfile, io, unicodedata, uuid, glob
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "vendor"))
try:
    import yt_dlp
except ImportError:
    yt_dlp = None
FFMPEG = shutil.which("ffmpeg") or "ffmpeg"
try:
    import imageio_ffmpeg; FFMPEG = shutil.which("ffmpeg") or imageio_ffmpeg.get_ffmpeg_exe()
except Exception: pass
PUB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "public")
PLAT = [(r"tiktok\.com", "tiktok"), (r"youtube\.com|youtu\.be", "youtube"), (r"instagram\.com|instagr\.am", "instagram"),
        (r"(twitter\.com|x\.com)", "x"), (r"facebook\.com|fb\.watch|fb\.com", "facebook"), (r"threads\.(net|com)", "threads"),
        (r"pinterest\.|pin\.it", "pinterest")]
CACHE = {}
def cached(key, ttl, fn):
    now = time.time(); hit = CACHE.get(key)
    if hit and now - hit[0] < ttl: return hit[1]
    val = fn(); CACHE[key] = (now, val); return val
def platform(url):
    for pat, name in PLAT:
        if re.search(pat, url or ""): return name
    return None
def ydl(opts=None):
    o = {"quiet": True, "no_warnings": True, "noplaylist": True, "socket_timeout": 30}
    if opts: o.update(opts)
    return yt_dlp.YoutubeDL(o)
def extract(url):
    with ydl() as y: return y.extract_info(url, download=False)
def qualities(info):
    dims = [max(f.get("height") or 0, f.get("width") or 0) for f in info.get("formats", []) if f.get("vcodec") not in (None, "none")]
    top = max(dims) if dims else (info.get("height") or 720)
    tiers = [t for t in (1080, 720, 480, 360, 240) if t <= max(top, 240)]
    return (tiers or [360]) + ["mp3"]
def slugify(t):
    t = unicodedata.normalize("NFKD", t or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")[:70] or "livre"
def author_name(a):
    n = (a or {}).get("name", "")
    if "," in n:
        last, first = [x.strip() for x in n.split(",", 1)]
        n = (first + " " + last).strip()
    return n

GENRES = [("romans","Romans",24086,"Fiction"),("aventure","Aventure",8902,"Adventure stories"),
 ("policier","Policier & mystère",1906,"Detective and mystery stories"),("sf","Science-fiction & fantastique",4728,"Science fiction"),
 ("historique","Romans historiques",5710,"Historical fiction"),("amour","Histoires d'amour",4348,"Love stories"),
 ("nouvelles","Nouvelles",7566,"Short stories"),("poesie","Poésie",5798,"Poetry"),("theatre","Théâtre",3260,"Drama"),
 ("jeunesse","Jeunesse",9717,"Children's stories"),("contes","Contes & légendes",4696,"Fairy tales"),
 ("humour","Humour",5095,"Humorous stories"),("histoire","Histoire",19316,"History"),
 ("biographies","Biographies & mémoires",7507,"Biography"),("philosophie","Philosophie",3867,"Philosophy"),
 ("voyages","Voyages",5307,"Voyages and travels"),("religion","Religion & spiritualité",5353,"Religion"),
 ("sciences","Sciences",3087,"Science"),("revues","Revues & journaux",1670,"Periodicals")]
GENRE_TOPIC = {g[0]: g[3] for g in GENRES}
AUTHORS = [("Victor Hugo",65),("Jules Verne",92),("Alexandre Dumas",91),("Émile Zola",72),("Guy de Maupassant",198),
 ("Honoré de Balzac",87),("Gustave Flaubert",26),("Stendhal",34),("Molière",21),("Voltaire",75),
 ("Charles Baudelaire",16),("Marcel Proust",34),("Gaston Leroux",31),("Maurice Leblanc",54),("Edmond Rostand",15),
 ("Jean Racine",15),("Pierre Corneille",24),("Jean de La Fontaine",11),("Jean-Jacques Rousseau",7),
 ("George Sand",126),("Alphonse Daudet",26),("Arthur Rimbaud",10),("Paul Verlaine",53),("Guillaume Apollinaire",14)]
LANGS = [("en","English",61608),("fr","Français",13130),("fi","Suomi",3694),("de","Deutsch",2412),("nl","Nederlands",1112),
 ("it","Italiano",1107),("es","Español",889),("hu","Magyar",654),("pt","Português",652),("zh","中文",406),
 ("sv","Svenska",254),("el","Ελληνικά",216),("da","Dansk",180),("la","Latina",150),("ru","Русский",120),
 ("ja","日本語",90),("pl","Polski",80),("no","Norsk",70),("ar","العربية",40),("he","עברית",35)]
COLLECTIONS = [("bac","Le programme du bac","Les œuvres étudiées au lycée, gratuites et complètes.",52),
 ("contes","Contes du monde","Perrault, Grimm, Andersen, les Mille et une nuits…",4696),
 ("anglais","Apprendre l'anglais","Des histoires simples en anglais pour progresser en lisant.",11381),
 ("aventure","Voyages extraordinaires","Jules Verne, Dumas, Stevenson : l'aventure à chaque page.",8986),
 ("poesie","Poésie","Hugo, Baudelaire, Rimbaud, Verlaine et les autres.",569)]
SEL_QUERY = {"bac": {"search": "Molière Voltaire Hugo"}, "contes": {"topic": "Fairy tales"},
             "anglais": {"languages": "en"}, "aventure": {"topic": "Adventure stories"}, "poesie": {"topic": "Poetry"}}
FALLBACK_BOOKS = [(17489,"Les Misérables Tome I : Fantine","Victor Hugo","1802-1885"),(4650,"Les Misérables","Victor Hugo","1802-1885"),
 (17989,"Le Comte de Monte-Cristo Tome I","Alexandre Dumas","1802-1870"),(19657,"Notre-Dame de Paris","Victor Hugo","1802-1885"),
 (140,"La Jungle","Upton Sinclair","1878-1968"),(1232,"Le Prince","Nicolas Machiavel","1469-1527"),
 (84,"Frankenstein","Mary Shelley","1797-1851"),(2701,"Moby Dick","Herman Melville","1819-1891"),
 (11,"Alice's Adventures in Wonderland","Lewis Carroll","1832-1898"),(1661,"The Adventures of Sherlock Holmes","Arthur Conan Doyle","1859-1930")]
def fallback_items():
    return [{"id": i, "t": t, "a": a, "y": y, "g": [], "l": "fr",
             "c": f"https://www.gutenberg.org/cache/epub/{i}/pg{i}.cover.medium.jpg",
             "u": f"/livres/{i}-{slugify(t)}"} for i, t, a, y in FALLBACK_BOOKS]

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send_json(self, obj, code=200):
        b = json.dumps(obj, ensure_ascii=False).encode(); self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8"); self.send_header("Content-Length", str(len(b))); self.end_headers()
        if self.command != "HEAD": self.wfile.write(b)
    def send_bytes(self, data, ctype, name=None, code=200):
        self.send_response(code); self.send_header("Content-Type", ctype)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        self.send_header("Content-Length", str(len(data)))
        if name: self.send_header("Content-Disposition", f"attachment; filename*=UTF-8''{urllib.parse.quote(name)}")
        self.end_headers()
        if self.command != "HEAD": self.wfile.write(data)
    def send_file(self, path, ctype=None, name=None):
        data = open(path, "rb").read()
        ctype = ctype or mimetypes.guess_type(path)[0] or "application/octet-stream"
        if name:
            return self.send_bytes(data, ctype, name)
        import hashlib
        etag = '"' + hashlib.md5(data).hexdigest() + '"'
        rng = self.headers.get("Range", "")
        m = re.match(r"bytes=(\d+)-(\d*)$", rng or "")
        if self.headers.get("If-None-Match") == etag:
            self.send_response(304); self.send_header("ETag", etag); self.end_headers(); return
        if m:
            a = int(m.group(1)); b = int(m.group(2)) if m.group(2) else len(data) - 1
            b = min(b, len(data) - 1)
            if a > b:
                self.send_response(416); self.send_header("Content-Range", f"bytes */{len(data)}"); self.end_headers(); return
            chunk = data[a:b + 1]
            self.send_response(206); self.send_header("Content-Type", ctype)
            self.send_header("Content-Range", f"bytes {a}-{b}/{len(data)}")
            self.send_header("Accept-Ranges", "bytes"); self.send_header("ETag", etag)
            self.send_header("Cache-Control", "public, max-age=3600")
            self.send_header("Content-Length", str(len(chunk))); self.end_headers()
            if self.command != "HEAD": self.wfile.write(chunk)
            return
        self.send_response(200); self.send_header("Content-Type", ctype)
        self.send_header("Accept-Ranges", "bytes"); self.send_header("ETag", etag)
        self.send_header("Cache-Control", "public, max-age=3600")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Length", str(len(data))); self.end_headers()
        if self.command != "HEAD": self.wfile.write(data)
    def do_HEAD(self): self.do_GET()
    def _405(self): self.send_json({"error": "Méthode non autorisée"}, 405)
    do_PUT = _405; do_DELETE = _405; do_OPTIONS = _405; do_PATCH = _405
    def do_GET(self):
        u = urllib.parse.urlparse(self.path); q = urllib.parse.parse_qs(u.query); p = urllib.parse.unquote(u.path)
        try:
            if p == "/api/health": return self.send_json({"ok": True, "yt_dlp": yt_dlp.version.__version__ if yt_dlp else None, "yt_cookies": False, "proxy": False})
            if p == "/api/config": return self.send_json({"contact": os.environ.get("CONTACT_EMAIL", "")})
            if p == "/robots.txt":
                host = self.headers.get("Host", "saveclip-copie.onrender.com")
                return self.send_bytes(f"User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin\nSitemap: https://{host}/sitemap.xml\n".encode(), "text/plain; charset=utf-8")
            if p == "/sitemap.xml":
                host = self.headers.get("Host", "saveclip-copie.onrender.com")
                urls = ["/", "/livres", "/conditions.html", "/confidentialite.html", "/droits.html"]
                body = '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + \
                       "".join(f"<url><loc>https://{host}{x}</loc></url>" for x in urls) + "</urlset>"
                return self.send_bytes(body.encode(), "application/xml")
            if p == "/api/download": return self.download(q)
            if p == "/api/thumbnail": return self.thumb(q)
            if p in ("/api/preview", "/api/media"): return self.media(q, p)
            if p == "/api/livres": return self.livres(q)
            if p == "/api/livres/accueil": return self.livres_accueil(q)
            m = re.match(r"^/api/livres/(\d+)/infos$", p)
            if m: return self.livres_infos(m.group(1))
            m = re.match(r"^/api/lecture/(\d+)$", p)
            if m: return self.lecture_api(m.group(1), q)
            m = re.match(r"^/livres/(\d+)/(lecture|epub|kindle|texte)$", p)
            if m: return self.book_action(m.group(1), m.group(2))
            m = re.match(r"^/livres/(\d+)(?:-.*)?$", p)
            if m: return self.book_page(m.group(1))
            m = re.match(r"^/api/gif/preview/([a-f0-9]+)$", p)
            if m: return self.gif_preview(m.group(1))
            if p == "/gif": p = "/gif.html"
            if p == "/livres": p = "/livres.html"
            if p == "/": p = "/index.html"
            fp = os.path.normpath(os.path.join(PUB, p.lstrip("/")))
            if fp.startswith(PUB) and os.path.isfile(fp): return self.send_file(fp)
            self.send_json({"error": "Introuvable"}, 404)
        except BrokenPipeError:
            pass
        except Exception as e:
            try: self.send_json({"error": str(e)[:300]}, 500)
            except Exception: pass
    def do_POST(self):
        u = urllib.parse.urlparse(self.path)
        if u.path == "/api/gif/source/link": return self.gif_source_link()
        if u.path == "/api/gif/source/upload": return self.gif_source_upload()
        if u.path == "/api/gif/render": return self.gif_render()
        if u.path != "/api/info": return self.send_json({"error": "Introuvable"}, 404)
        try:
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
            url = (body.get("url") or "").strip()
            if not url: return self.send_json({"error": "Lien manquant"}, 400)
            plat = platform(url)
            if not plat: return self.send_json({"error": "Colle un lien TikTok, YouTube, Instagram, Facebook, X, Threads ou Pinterest."}, 400)
            info = extract(url)
            entries = [e for e in (info.get("entries") or []) if e]
            gallery = None
            if len(entries) > 1:
                gallery = []
                for e in entries:
                    kind = "video" if (e.get("duration") or e.get("vcodec") not in (None, "none")) else "image"
                    if e.get("acodec") not in (None, "none") and e.get("vcodec") in (None, "none") and not e.get("thumbnail"): kind = "audio"
                    gallery.append({"type": kind, "thumb": bool(e.get("thumbnail")), "dur": e.get("duration")})
            dur = info.get("duration")
            image_only = bool(not gallery and not dur and not info.get("formats") and info.get("thumbnail"))
            self.send_json({"title": info.get("title") or "Vidéo", "author": info.get("uploader") or info.get("channel") or "",
                "duration": dur, "thumbnail": info.get("thumbnail"), "has_thumbnail": bool(info.get("thumbnail")),
                "platform": plat, "qualities": qualities(info) if not gallery else [],
                "too_long": bool(dur and dur > 1800), "gallery": gallery, "image_only": image_only})
        except Exception as e:
            msg = str(e).lower()
            if "sign in" in msg or "bot" in msg or "403" in msg:
                self.send_json({"error": "YouTube bloque ce serveur pour le moment. Réessaie plus tard, ou utilise TikTok/X."}, 400)
            else:
                self.send_json({"error": "Lecture impossible : vidéo privée, supprimée ou plateforme qui limite. Réessaie plus tard."}, 400)
    def download(self, q, url=None, qual=None):
        url = url or q.get("url", [""])[0]; qual = qual or q.get("q", ["720"])[0]
        if not url or not platform(url): return self.send_json({"error": "Lien invalide."}, 400)
        if qual != "mp3" and not str(qual).isdigit(): return self.send_json({"error": "Qualité invalide."}, 400)
        start = q.get("start", [None])[0]; end = q.get("end", [None])[0]
        try:
            start = float(start) if start is not None else None
            end = float(end) if end is not None else None
        except ValueError:
            return self.send_json({"error": "Temps de coupe invalides."}, 400)
        if (start is None) != (end is None) or (start is not None and (start < 0 or end - start < 1)):
            return self.send_json({"error": "Extrait invalide : fin au moins 1 seconde après le début."}, 400)
        try:
            with tempfile.TemporaryDirectory() as td:
                if qual == "mp3":
                    ext = "mp3"
                    opts = {"format": "bestaudio/best", "outtmpl": os.path.join(td, "out.%(ext)s"),
                            "postprocessors": [{"key": "FFmpegExtractAudio", "preferredcodec": "mp3", "preferredquality": "192"}], "postprocessor_args": {"extractaudio": ["-b:a", "192k"]}}
                else:
                    ext = "mp4"
                    opts = {"format": f"bestvideo[height<={qual}][ext=mp4]+bestaudio[ext=m4a]/best[height<={qual}][ext=mp4]/best[height<={qual}]/best",
                            "outtmpl": os.path.join(td, "out.%(ext)s"), "merge_output_format": "mp4"}
                with ydl(opts) as y:
                    info = y.extract_info(url, download=True)
                if info.get("duration") and info["duration"] > 1800 and start is None:
                    return self.send_json({"error": "Cette vidéo dépasse 30 minutes : elle est trop longue pour ce service."}, 400)
                files = [os.path.join(td, f) for f in os.listdir(td) if not f.endswith(".part")]
                if not files: raise Exception("Téléchargement impossible")
                src = max([f for f in files if f.endswith("." + ext)] or files, key=os.path.getsize)
                if ext == "mp4":
                    # H.264 lisible partout + qualité respectée sur le petit côté (vidéos verticales)
                    conv = os.path.join(td, "conv.mp4")
                    vf = f"scale='if(gt(iw,ih),-2,min({qual},iw))':'if(gt(iw,ih),min({qual},ih),-2)'"
                    cmd = [FFMPEG, "-y", "-v", "error"]
                    if start is not None: cmd += ["-ss", str(start), "-to", str(end)]
                    cmd += ["-i", src, "-vf", vf, "-c:v", "libx264", "-preset", "veryfast", "-c:a", "aac", "-movflags", "+faststart", conv]
                    subprocess.run(cmd, check=True, timeout=900)
                    src = conv
                elif start is not None:
                    cut = os.path.join(td, "cut." + ext)
                    cmd = [FFMPEG, "-y", "-v", "error", "-ss", str(start), "-to", str(end), "-i", src]
                    cmd += ["-c:a", "libmp3lame", "-b:a", "192k"] if ext == "mp3" else ["-c:v", "libx264", "-preset", "veryfast", "-c:a", "aac", "-movflags", "+faststart"]
                    subprocess.run(cmd + [cut], check=True, timeout=600)
                    src = cut
                title = re.sub(r"[^\w\- ]+", "", info.get("title") or "video")[:60].strip() or "video"
                self.send_file(src, "audio/mpeg" if ext == "mp3" else "video/mp4", f"{title}.{ext}")
        except Exception as e:
            print("download error:", repr(e), flush=True)
            self.send_json({"error": "Téléchargement impossible : vidéo privée, supprimée ou plateforme qui limite. Réessaie plus tard ou choisis une qualité plus basse."}, 400)
    def thumb(self, q):
        url = q.get("url", [""])[0]
        if not platform(url): return self.send_json({"error": "Lien invalide."}, 400)
        try:
            info = extract(url); t = info.get("thumbnail")
            if not t: return self.send_json({"error": "Miniature indisponible"}, 404)
            req = urllib.request.Request(t, headers={"User-Agent": "Mozilla/5.0"})
            data = urllib.request.urlopen(req, timeout=20).read()
            self.send_bytes(data, "image/jpeg", "miniature.jpg")
        except Exception:
            self.send_json({"error": "Miniature indisponible"}, 404)
    def media(self, q, p):
        url = q.get("url", [""])[0]
        if not platform(url): return self.send_json({"error": "Lien invalide."}, 400)
        try:
            info = extract(url); entries = [e for e in (info.get("entries") or []) if e]
            raw_i = q.get("i", ["0"])[0]
            if len(entries) <= 1:
                if p == "/api/preview":
                    return self.send_json({"error": "Pas d'aperçu."}, 404)
                return self.send_json({"error": "Cette publication ne contient pas plusieurs éléments."}, 404)
            if raw_i != "all" and (not raw_i.isdigit() or int(raw_i) >= len(entries)):
                return self.send_json({"error": "Élément introuvable."}, 404)
            if p == "/api/media" and raw_i == "all":
                buf = io.BytesIO()
                with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
                    for idx, e in enumerate(entries):
                        data, ext = self.entry_bytes(e, url)
                        if data: z.writestr(f"{idx+1:02d}.{ext}", data)
                if buf.tell() == 0: return self.send_json({"error": "Téléchargement impossible."}, 400)
                return self.send_bytes(buf.getvalue(), "application/zip", "carrousel.zip")
            i = int(raw_i) if raw_i.isdigit() else 0
            e = entries[min(i, len(entries) - 1)]
            if p == "/api/preview":
                t = e.get("thumbnail") or info.get("thumbnail")
                if not t: return self.send_json({"error": "Aperçu indisponible"}, 404)
                req = urllib.request.Request(t, headers={"User-Agent": "Mozilla/5.0"})
                return self.send_bytes(urllib.request.urlopen(req, timeout=20).read(), "image/jpeg")
            data, ext = self.entry_bytes(e, url)
            if not data: return self.send_json({"error": "Téléchargement impossible."}, 400)
            ctype = {"mp4": "video/mp4", "mp3": "audio/mpeg", "jpg": "image/jpeg"}.get(ext, "application/octet-stream")
            title = re.sub(r"[^\w\- ]+", "", info.get("title") or "media")[:60].strip() or "media"
            self.send_bytes(data, ctype, f"{title}.{ext}")
        except Exception as e:
            print("download error:", repr(e), flush=True)
            self.send_json({"error": "Téléchargement impossible."}, 400)
    def entry_bytes(self, e, parent_url):
        # Image directe (carrousel photo) : URL d'image sans formats vidéo
        direct = e.get("url") or ""
        if direct and re.search(r"\.(jpe?g|png|webp)(\?|$)", direct) and not e.get("duration"):
            req = urllib.request.Request(direct, headers={"User-Agent": "Mozilla/5.0"})
            return urllib.request.urlopen(req, timeout=30).read(), "jpg"
        url = e.get("webpage_url") or direct or parent_url
        with tempfile.TemporaryDirectory() as td:
            opts = {"format": "bestvideo[height<=1080][ext=mp4]+bestaudio[ext=m4a]/best[height<=1080]/best",
                    "outtmpl": os.path.join(td, "out.%(ext)s"), "merge_output_format": "mp4"}
            with ydl(opts) as y:
                y.extract_info(url, download=True)
            files = [os.path.join(td, f) for f in os.listdir(td) if not f.endswith(".part")]
            if not files: return None, "mp4"
            src = max(files, key=os.path.getsize)
            ext = src.rsplit(".", 1)[-1].lower()
            return open(src, "rb").read(), ("mp4" if ext not in ("mp3", "jpg", "jpeg", "png") else ext.replace("jpeg", "jpg"))

    # --- Studio GIF ---
    GIF_DIR = os.path.join(tempfile.gettempdir(), "saveclip-gif")
    def gif_probe(self, path):
        r = subprocess.run([FFMPEG, "-hide_banner", "-i", path], capture_output=True, text=True, timeout=60)
        err = r.stderr or ""
        dur = 0
        m = re.search(r"Duration: (\d+):(\d+):([\d.]+)", err)
        if m: dur = int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))
        m = re.search(r"Video:.*? (\d{2,5})x(\d{2,5})", err)
        w, h = (int(m.group(1)), int(m.group(2))) if m else (0, 0)
        return dur, w, h
    def gif_register(self, path, title=""):
        os.makedirs(self.GIF_DIR, exist_ok=True)
        # ménage : sources de plus d'une heure
        for f in glob.glob(os.path.join(self.GIF_DIR, "*")):
            try:
                if time.time() - os.path.getmtime(f) > 3600: os.remove(f)
            except OSError: pass
        token = uuid.uuid4().hex
        dest = os.path.join(self.GIF_DIR, token + ".mp4")
        shutil.copyfile(path, dest)
        dur, w, h = self.gif_probe(dest)
        if not dur or not w:
            os.remove(dest)
            return None
        return {"token": token, "dur": round(dur, 2), "w": w, "h": h, "title": title,
                "preview": f"/api/gif/preview/{token}"}
    def gif_source_link(self):
        try:
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
            url = (body.get("url") or "").strip()
            if not platform(url): return self.send_json({"error": "Colle un lien TikTok, YouTube, Instagram, Facebook, X, Threads ou Pinterest."}, 400)
            with tempfile.TemporaryDirectory() as td:
                opts = {"format": "bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/best[height<=720][ext=mp4]/best[height<=720]/best",
                        "outtmpl": os.path.join(td, "src.%(ext)s"), "merge_output_format": "mp4"}
                with ydl(opts) as y:
                    info = y.extract_info(url, download=True)
                if info.get("duration") and info["duration"] > 1800:
                    return self.send_json({"error": "Cette vidéo dépasse 30 minutes : elle est trop longue pour ce service."}, 400)
                files = [os.path.join(td, f) for f in os.listdir(td) if not f.endswith(".part")]
                if not files: raise Exception("vide")
                d = self.gif_register(max(files, key=os.path.getsize), info.get("title") or "")
            if not d: return self.send_json({"error": "Vidéo illisible."}, 400)
            self.send_json(d)
        except Exception:
            self.send_json({"error": "Récupération impossible : vidéo privée, supprimée ou plateforme qui limite. Réessaie plus tard."}, 400)
    def gif_source_upload(self):
        n = int(self.headers.get("Content-Length", 0))
        if n <= 0 or n > 150 * 1048576:
            return self.send_json({"error": "Vidéo trop lourde (150 Mo maximum)."}, 400)
        try:
            with tempfile.NamedTemporaryFile(suffix=".mp4", delete=False) as tf:
                left = n
                while left > 0:
                    chunk = self.rfile.read(min(1048576, left))
                    if not chunk: break
                    tf.write(chunk); left -= len(chunk)
                tmp = tf.name
            d = self.gif_register(tmp)
            os.remove(tmp)
            if not d: return self.send_json({"error": "Ce fichier n'est pas une vidéo lisible."}, 400)
            self.send_json(d)
        except Exception:
            self.send_json({"error": "Envoi impossible, réessaie."}, 400)
    def gif_preview(self, token):
        path = os.path.join(self.GIF_DIR, token + ".mp4")
        if not os.path.isfile(path): return self.send_json({"error": "Source expirée, recommence."}, 404)
        self.send_file(path, "video/mp4")
    def gif_render(self):
        try:
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
            token = re.sub(r"[^a-f0-9]", "", body.get("token", ""))
            src = os.path.join(self.GIF_DIR, token + ".mp4")
            if not token or not os.path.isfile(src):
                return self.send_json({"error": "Source expirée, recommence."}, 404)
            dur, sw, sh = self.gif_probe(src)
            start = max(0.0, float(body.get("start", 0))); end = min(dur, float(body.get("end", start + 4)))
            if end - start < 0.5: return self.send_json({"error": "Passage trop court."}, 400)
            if end - start > 15: end = start + 15
            size = int(body.get("size", 480)); fps = int(body.get("fps", 15)); speed = float(body.get("speed", 1))
            speed = speed if speed in (0.5, 1, 1.5, 2) else 1
            boom = bool(body.get("boomerang")); text = (body.get("text") or "").strip()[:80]
            pos = body.get("pos") if body.get("pos") in ("haut", "bas") else "bas"
            secs = (end - start) / speed * (2 if boom else 1); B = 35e6
            k = min(1, size / max(sw, sh)); w, h, f = sw * k, sh * k, fps
            if secs * f > 300: f = max(8, int(300 / secs))
            if w * h * f * secs > B: f = max(10, min(f, int(B / (w * h * secs))))
            if w * h * f * secs > B:
                r = (B / (w * h * f * secs)) ** 0.5; w *= r; h *= r
            even = lambda x: max(2, round(x / 2) * 2)
            w, h = even(w), even(h)
            vf = f"fps={f},scale={w}:{h}:flags=lanczos"
            if speed != 1: vf += f",setpts=PTS/{speed}"
            if text:
                font = next((x for x in ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"] if os.path.isfile(x)), None)
                if font:
                    safe = text.replace("\\", "").replace("'", "").replace(":", "\\:").replace("%", "%%")
                    y = "24" if pos == "haut" else "h-text_h-24"
                    vf += f",drawtext=fontfile={font}:text='{safe}':fontsize={max(18, w // 14)}:fontcolor=white:borderw=3:bordercolor=black:x=(w-text_w)/2:y={y}"
            with tempfile.TemporaryDirectory() as td:
                out = os.path.join(td, "out.gif")
                if boom:
                    fc = f"[0:v]{vf},split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1:a=0,split[x][y];[x]palettegen=max_colors=256[p];[y][p]paletteuse=dither=bayer"
                else:
                    fc = f"[0:v]{vf},split[x][y];[x]palettegen=max_colors=256[p];[y][p]paletteuse=dither=bayer"
                cmd = [FFMPEG, "-y", "-v", "error", "-ss", str(start), "-to", str(end), "-i", src,
                       "-filter_complex", fc, "-loop", "0", out]
                subprocess.run(cmd, check=True, timeout=300)
                data = open(out, "rb").read()
            self.send_bytes(data, "image/gif", "saveclip.gif")
        except Exception:
            self.send_json({"error": "Création du GIF impossible, réessaie avec un passage plus court."}, 400)
    # --- Livres via Gutendex, cache mémoire, secours intégré ---
    def gut(self, params):
        key = "gut:" + urllib.parse.urlencode(sorted(params.items()))
        def fetch():
            url = "https://gutendex.com/books/?" + urllib.parse.urlencode(params)
            req = urllib.request.Request(url, headers={"User-Agent": "SaveClipCopy/1.0"})
            return json.loads(urllib.request.urlopen(req, timeout=15).read())
        return cached(key, 3600, fetch)
    def book_item(self, b):
        a = b["authors"][0] if b.get("authors") else {}
        years = f"{a['birth_year']}-{a.get('death_year') or ''}" if a.get("birth_year") else ""
        subs = " ".join(b.get("subjects", [])).lower()
        gmap = [("romans","fiction"),("aventure","adventure"),("policier","detective"),("sf","science fiction"),
                ("historique","historical"),("amour","love"),("poesie","poetry"),("theatre","drama"),
                ("jeunesse","children"),("contes","fairy"),("histoire","history"),("philosophie","philosophy")]
        return {"id": b["id"], "t": b["title"], "a": author_name(a), "y": years,
                "g": [gid for gid, kw in gmap if kw in subs][:3],
                "l": (b.get("languages") or ["fr"])[0],
                "c": b.get("formats", {}).get("image/jpeg", ""), "u": f"/livres/{b['id']}-{slugify(b['title'])}"}
    def livres(self, q):
        try:
            par = min(60, max(6, int(q.get("par", ["24"])[0] or 24)))
            page = int(q.get("page", ["1"])[0] or 1)
        except ValueError:
            return self.send_json({"error": "Paramètres invalides."}, 422)
        if page < 1:
            return self.send_json({"total": 0, "page": page, "pages": 1, "items": []})
        if q.get("genre", [""])[0] and q["genre"][0] not in GENRE_TOPIC:
            return self.send_json({"total": 0, "page": 1, "pages": 1, "items": []})
        if q.get("selection", [""])[0] and q["selection"][0] not in SEL_QUERY:
            return self.send_json({"total": 0, "page": 1, "pages": 1, "items": []})
        if q.get("langue", [""])[0] and q["langue"][0] not in [l[0] for l in LANGS]:
            return self.send_json({"total": 0, "page": 1, "pages": 1, "items": []})
        params = {}
        if q.get("q", [""])[0]: params["search"] = q["q"][0]
        if q.get("auteur", [""])[0]: params["search"] = q["auteur"][0]
        if q.get("genre", [""])[0] in GENRE_TOPIC: params["topic"] = GENRE_TOPIC[q["genre"][0]]
        sel = q.get("selection", [""])[0]
        if sel in SEL_QUERY: params.update(SEL_QUERY[sel])
        langue = q.get("langue", [""])[0]
        if langue: params["languages"] = langue
        tri = q.get("tri", ["populaires"])[0]
        if tri == "recents": params["sort"] = "descending"
        # Gutendex pagine par 32 : on convertit vers par/page demandés
        start = (page - 1) * par; gut_page = start // 32 + 1; offset = start % 32
        try:
            d = self.gut({**params, "page": gut_page})
            results = list(d.get("results", []))
            if offset + par > len(results) and d.get("next"):
                d2 = self.gut({**params, "page": gut_page + 1})
                results += d2.get("results", [])
            items = [self.book_item(b) for b in results[offset:offset + par]]
            if tri == "titre": items.sort(key=lambda b: b["t"].lower())
            if tri == "auteur": items.sort(key=lambda b: (b["a"].lower(), b["t"].lower()))
            total = d.get("count", len(items))
            self.send_json({"total": total, "page": page, "pages": max(1, (total + par - 1) // par), "items": items})
        except Exception:
            items = fallback_items()
            qq = (q.get("q", [""])[0] or q.get("auteur", [""])[0]).lower()
            if qq: items = [b for b in items if qq in (b["t"] + " " + b["a"]).lower()]
            self.send_json({"total": len(items), "page": 1, "pages": 1, "items": items[:par]})
    def livres_accueil(self, q):
        lang = q.get("lang", ["fr"])[0] or "fr"
        if lang not in [l[0] for l in LANGS]: lang = "fr"
        try:
            d = self.gut({"languages": lang, "sort": "popular"})
            featured = [self.book_item(b) for b in d.get("results", [])[:24]]
            count_lang = d.get("count", 0)
            if len(featured) < 5: raise Exception("peu de résultats")
        except Exception:
            featured = fallback_items(); count_lang = dict((l[0], l[2]) for l in LANGS).get(lang, 0)
        covers = featured[:3]
        self.send_json({"count": 86819, "lang": lang, "count_lang": count_lang,
            "langs": [{"id": i, "label": n, "n": c} for i, n, c in LANGS],
            "genres": [{"id": i, "label": n, "n": c} for i, n, c, _ in GENRES],
            "featured": featured,
            "authors": [{"name": n, "key": n, "n": c} for n, c in AUTHORS],
            "collections": [{"k": k, "t": t, "d": dsc, "n": c, "covers": covers} for k, t, dsc, c in COLLECTIONS]})
    def gut_book(self, bid):
        d = self.gut({"ids": bid})
        return (d.get("results") or [None])[0]
    def livres_infos(self, bid):
        resume, audio = "", None
        try:
            b = self.gut_book(bid)
            if not b:
                return self.send_json({"error": "Livre introuvable."}, 404)
            sums = b.get("summaries") or []
            resume = sums[0] if sums else ""
            audio = self.librivox(b["title"], author_name(b["authors"][0]) if b.get("authors") else "")
        except Exception:
            pass
        self.send_json({"resume": resume, "audio": audio})
    def librivox(self, title, author):
        def fetch():
            short = re.split(r"[:\-–]", title)[0].strip()
            plain = unicodedata.normalize("NFKD", short).encode("ascii", "ignore").decode()
            books = []
            for cand in [short, plain, " ".join(plain.split()[:3]), " ".join(plain.split()[:2])]:
                if not cand: continue
                url = "https://librivox.org/api/feed/audiobooks/?format=json&limit=5&title=" + urllib.parse.quote(cand)
                req = urllib.request.Request(url, headers={"User-Agent": "SaveClipCopy/1.0"})
                d = json.loads(urllib.request.urlopen(req, timeout=20).read())
                books = d.get("books") or []
                if books: break
            if not books: return None
            last = author.split()[-1].lower() if author else ""
            pick = next((x for x in books if last and last in json.dumps(x.get("authors", [])).lower()), books[0])
            secs = pick.get("sections") or []
            parts = [{"t": s.get("title") or f"Partie {i+1}", "u": s.get("listen_url", ""), "d": str(s.get("playtime") or "")}
                     for i, s in enumerate(secs) if s.get("listen_url")]
            if not parts: return None
            return {"title": pick.get("title", title), "lang": pick.get("language", ""),
                    "url": pick.get("url_librivox", "https://librivox.org"), "time": pick.get("totaltime", ""), "parts": parts}
        try:
            return cached("lvx:" + title.lower(), 86400, fetch)
        except Exception:
            return None
    def page_shell(self, title, body, scripts=("livres.js",)):
        v = "ea0d850049"
        scr = "".join(f'<script src="/{s}?v={v}" defer></script>' for s in scripts)
        return f"""<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/icon-192.png">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600;700&family=Fraunces:opsz,wght@9..144,500;9..144,600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/style.css?v={v}"><script src="/i18n.js?v={v}"></script>
<script>document.documentElement.classList.add("js");try{{var t=JSON.parse(localStorage.getItem("theme"));if(t)document.documentElement.dataset.theme=t}}catch(e){{}}</script>
<title>{html.escape(title)}</title><meta property="og:image" content="/og.png"></head>
<body class="lib">
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><symbol id="i-logo" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="currentColor"/><path d="M16 7v13m0 0-5-5m5 5 5-5M9 25h14" stroke="var(--accent)" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></symbol></svg>
<header class="top"><a class="logo" href="/" aria-label="SaveClip, accueil"><svg width="28" height="28"><use href="#i-logo"/></svg>SaveClip</a>
<nav aria-label="Navigation principale"><a href="/">Vidéos</a><a href="/livres" aria-current="page">Bibliothèque</a></nav>
<button class="theme" id="theme" type="button" aria-label="Changer de thème"><svg class="sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg><svg class="moon" viewBox="0 0 24 24"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg></button></header>
<main class="lib-main">{body}</main>
<footer class="foot"><div class="f-brand"><a class="logo" href="/"><svg width="28" height="28"><use href="#i-logo"/></svg>SaveClip</a><p>Vidéos et livres gratuits, sans inscription.</p></div>
<nav aria-label="Liens"><a href="/">Vidéos</a><a href="/livres">Bibliothèque</a><a href="/conditions.html">Conditions d'utilisation</a><a href="/confidentialite.html">Confidentialité</a><a href="/droits.html">Droits d'auteur</a></nav>
<p class="copy">© <span id="year">2026</span> SaveClip · Livres issus du Projet Gutenberg, dans le domaine public.</p></footer>
<div id="toast" class="toast" role="status" aria-live="polite" hidden></div>{scr}</body></html>"""
    def book_page(self, bid):
        try:
            b = self.gut_book(bid)
        except Exception:
            b = None
        if not b:
            fb = next((x for x in fallback_items() if str(x["id"]) == bid), None)
            if not fb: return self.send_json({"error": "Livre introuvable"}, 404)
            it = fb; fm = {}
        else:
            it = self.book_item(b); fm = b.get("formats", {})
        esc = html.escape
        data_book = esc(json.dumps({"id": it["id"], "t": it["t"], "a": it["a"], "u": it["u"], "c": it["c"], "l": it["l"]}, ensure_ascii=False), quote=True)
        wa = urllib.parse.quote(f"📖 {it['t']} — {it['a']}, gratuit sur SaveClip : https://{self.headers.get('Host','saveclip-copie.onrender.com')}{it['u']}")
        try:
            rel = [self.book_item(x) for x in self.gut({"search": it["a"].split()[-1] if it["a"] else it["t"]}).get("results", []) if str(x["id"]) != bid][:12]
        except Exception:
            rel = [x for x in fallback_items() if str(x["id"]) != bid][:8]
        cards = "".join(f'<a class="bk" href="{r["u"]}"><span class="cover c{r["id"] % 8}" data-no-i18n><span class="cv-a">{esc(r["a"])}</span><span class="cv-t">{esc(r["t"])}</span><span class="shine"></span>' +
                        (f'<img class="cv-img" src="{esc(r["c"])}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onload="this.classList.add(\'on\')" onerror="this.remove()">' if r["c"] else "") +
                        f'</span><span class="bk-t" data-no-i18n lang="{esc(r["l"])}">{esc(r["t"])}</span><span class="bk-a">{esc(r["a"])}</span></a>' for r in rel)
        body = f"""<article class="book" data-id="{it['id']}" data-book="{data_book}">
<div class="book-cover"><span class="cover big c{it['id'] % 8}" data-no-i18n><span class="cv-a">{esc(it['a'])}</span><span class="cv-t">{esc(it['t'])}</span><span class="shine"></span>{f'<img class="cv-img" src="{esc(it["c"])}" alt="" decoding="async" referrerpolicy="no-referrer" onload="this.classList.add(\'on\')" onerror="this.remove()">' if it['c'] else ''}</span></div>
<div class="book-info"><p class="eyebrow"><span class="dot"></span>Livre gratuit · domaine public</p>
<h1 class="book-title" data-no-i18n lang="{esc(it['l'])}">{esc(it['t'])}</h1>
<p class="book-author"><a href="/livres?auteur={urllib.parse.quote(it['a'])}">{esc(it['a'])}</a> {esc(it['y'])}</p>
<div class="dl"><a class="go" href="/livres/{it['id']}/lecture" id="read-btn"><span>Lire en ligne</span></a>
<a class="btn2" href="/livres/{it['id']}/epub" data-fmt="epub">EPUB</a>
<a class="btn2" href="/livres/{it['id']}/kindle" data-fmt="kindle">Kindle</a>
<button class="btn2 fav" type="button" data-fav aria-pressed="false"><span>Ma liste</span></button>
<a class="btn2 wa" href="https://wa.me/?text={wa}" target="_blank" rel="noopener" data-wa>WhatsApp</a>
<button class="btn2 share" type="button" data-share>Partager</button></div>
<div class="about" id="about" hidden></div><div class="audio" id="audio" hidden></div>
<p class="src">Source : Projet Gutenberg, domaine public.</p></div></article>
<section class="shelf"><div class="shelf-h"><h2>Du même auteur et à découvrir</h2></div>
<div class="row-wrap"><div class="row">{cards}</div></div></section>
<p class="back-lib"><a class="btn2" href="/livres">← Bibliothèque</a></p>"""
        self.send_bytes(self.page_shell(f"{it['t']} · Livre gratuit · SaveClip", body).encode(), "text/html; charset=utf-8")
    def book_action(self, bid, action):
        try:
            b = self.gut_book(bid)
        except Exception:
            b = None
        if action in ("epub", "kindle", "texte"):
            fm = (b or {}).get("formats", {})
            if action == "texte":
                url = fm.get("text/plain; charset=utf-8") or fm.get("text/plain") or f"https://www.gutenberg.org/files/{bid}/{bid}-0.txt"
            else:
                url = fm.get("application/epub+zip") or f"https://www.gutenberg.org/ebooks/{bid}.epub3.images"
            self.send_response(302); self.send_header("Location", url); self.send_header("Content-Length", "0"); self.end_headers(); return
        it = self.book_item(b) if b else next((x for x in fallback_items() if str(x["id"]) == bid), None)
        if not it: return self.send_json({"error": "Livre introuvable"}, 404)
        esc = html.escape
        book_json = json.dumps({"id": it["id"], "t": it["t"], "a": it["a"], "u": it["u"], "c": it["c"], "l": it["l"]}, ensure_ascii=False).replace("</", "<\\/")
        body = f"""<script type="application/json" id="book">{book_json}</script>
<header class="rd-top" id="top"><a class="rd-ico" href="{it['u']}" id="back" aria-label="Retour à la fiche du livre">←</a>
<div class="rd-name"><b data-no-i18n>{esc(it['t'])}</b><small data-no-i18n>{esc(it['a'])}</small></div>
<button class="rd-ico" type="button" id="btn-toc" aria-label="Table des matières">☰</button>
<button class="rd-ico rd-aa" type="button" id="btn-set" aria-label="Réglages de lecture">Aa</button></header>
<main class="rd-view" id="view"><div class="rd-page" id="page"><article class="rd-text" id="text" lang="{esc(it['l'])}" data-no-i18n></article></div>
<button class="rd-zone prev" type="button" id="z-prev" aria-label="Page précédente"></button>
<button class="rd-zone mid" type="button" id="z-mid" aria-label="Afficher ou masquer les menus"></button>
<button class="rd-zone next" type="button" id="z-next" aria-label="Page suivante"></button>
<div class="rd-state" id="state"><p id="state-msg">Ouverture du livre…</p></div></main>
<footer class="rd-bot" id="bot"><div class="rd-bar" aria-hidden="true"><span id="bar"></span></div>
<div class="rd-pos"><span id="pos"></span><span id="left"></span></div></footer>
<div class="rd-scrim" id="scrim" hidden></div>
<section class="rd-sheet" id="sheet-set" role="dialog" aria-label="Réglages de lecture" hidden><div class="rd-grab"></div>
<div class="rd-row"><span>Taille</span><div class="rd-seg"><button type="button" data-size="-1" aria-label="Plus petit">A−</button><output id="size-v">100 %</output><button type="button" data-size="1" aria-label="Plus grand">A+</button></div></div>
<div class="rd-row"><span>Thème</span><div class="rd-themes"><button type="button" data-theme="jour" class="t-jour">Jour</button><button type="button" data-theme="sepia" class="t-sepia">Sépia</button><button type="button" data-theme="nuit" class="t-nuit">Nuit</button></div></div>
<div class="rd-row"><span>Police</span><div class="rd-seg"><button type="button" data-font="serif" class="f-serif">Serif</button><button type="button" data-font="sans" class="f-sans">Sans</button></div></div>
<div class="rd-row"><span>Interligne</span><div class="rd-seg"><button type="button" data-lh="1.45">Serré</button><button type="button" data-lh="1.65">Normal</button><button type="button" data-lh="1.9">Large</button></div></div>
<div class="rd-row" id="keep-row" hidden><button type="button" class="rd-keep" id="keep">Garder ce livre</button></div></section>
<section class="rd-sheet rd-toc" id="sheet-toc" role="dialog" aria-label="Table des matières" hidden><div class="rd-grab"></div>
<h2>Table des matières</h2><p class="rd-meta" id="toc-meta"></p><ol id="toc"></ol></section>
<div class="rd-toast" id="toast" role="status" aria-live="polite" hidden></div>"""
        v = "ea0d850049"
        page = f"""<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="manifest" href="/manifest.webmanifest">
<meta name="theme-color" content="#f7f3ea" id="tc"><link rel="stylesheet" href="/lecture.css?v={v}"><script src="/i18n.js?v={v}"></script>
<title>{esc(it['t'])} · {esc(it['a'])} · Lecture · SaveClip</title><meta name="robots" content="noindex"></head><body class="reader">{body}
<script src="/lecture.js?v={v}" defer></script></body></html>"""
        self.send_bytes(page.encode(), "text/html; charset=utf-8")
    def lecture_api(self, bid, q):
        try:
            sections, toc = cached("lecture:" + bid, 86400, lambda: self.build_lecture(bid))
        except Exception:
            return self.send_json({"error": "Impossible d'ouvrir ce livre pour le moment."}, 404)
        s = int(q.get("s", ["0"])[0] or 0) if q.get("s", ["0"])[0].isdigit() else 0
        s = max(0, min(s, len(sections) - 1))
        sizes = [sum(len(it.get("p") or it.get("h") or " ".join(it.get("v", []))) for it in sec) for sec in sections]
        self.send_json({"id": int(bid), "n": len(sections), "s": s, "items": sections[s],
                        "sizes": sizes, "chars": sum(sizes), "toc": toc})
    def build_lecture(self, bid):
        b = None
        try: b = self.gut_book(bid)
        except Exception: pass
        fm = (b or {}).get("formats", {})
        txt_url = fm.get("text/plain; charset=utf-8") or fm.get("text/plain") or f"https://www.gutenberg.org/files/{bid}/{bid}-0.txt"
        req = urllib.request.Request(txt_url, headers={"User-Agent": "SaveClipCopy/1.0"})
        raw = urllib.request.urlopen(req, timeout=60).read()
        text = raw.decode("utf-8", "replace")
        text = re.sub(r"\r\n?", "\n", text)
        m = re.search(r"\*\*\* START OF.*?\*\*\*", text, re.S)
        if m: text = text[m.end():]
        m = re.search(r"\*\*\* END OF", text)
        if m: text = text[:m.start()]
        items = []
        for para in re.split(r"\n\s*\n", text):
            lines = [ln.strip() for ln in para.strip().split("\n") if ln.strip()]
            if not lines: continue
            joined = " ".join(lines)
            if len(lines) == 1 and len(joined) <= 90 and (joined.isupper() or re.match(r"^(chapitre|chapter|livre|partie|part|book)\b", joined, re.I)):
                items.append({"h": joined})
            elif all(len(ln) < 70 for ln in lines) and len(lines) > 2 and sum(len(ln) for ln in lines) < 400:
                items.append({"v": lines})
            else:
                items.append({"p": joined})
        if not items: raise Exception("texte vide")
        sections, cur, size = [], [], 0
        for it in items:
            ln = len(it.get("p") or it.get("h") or " ".join(it.get("v", [])))
            if cur and size + ln > 26000:
                sections.append(cur); cur, size = [], 0
            cur.append(it); size += ln
        if cur: sections.append(cur)
        toc = []
        for si, sec in enumerate(sections):
            for it in sec:
                if it.get("h"): toc.append({"t": it["h"][:90], "s": si})
        return sections, toc[:300]

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 8000))
    print(f"SaveClip copie sur http://0.0.0.0:{port}")
    ThreadingHTTPServer(("0.0.0.0", port), H).serve_forever()
