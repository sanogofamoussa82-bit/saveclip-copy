#!/usr/bin/env python3
"""SaveClip copie — backend yt-dlp + bibliothèque Gutenberg (Gutendex)."""
import json, os, re, sys, tempfile, subprocess, urllib.request, urllib.parse, mimetypes, shutil
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "vendor"))
try:
    import yt_dlp
except ImportError:
    yt_dlp = None
FFMPEG=shutil.which("ffmpeg") or "ffmpeg"
try:
    import imageio_ffmpeg; FFMPEG=shutil.which("ffmpeg") or imageio_ffmpeg.get_ffmpeg_exe()
except Exception: pass
PUB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "public")
PLAT = [(r"tiktok\.com","tiktok"),(r"youtube\.com|youtu\.be","youtube"),(r"instagram\.com","instagram"),
        (r"(twitter\.com|x\.com)","x"),(r"facebook\.com|fb\.watch","facebook"),(r"threads\.","threads"),(r"pinterest\.|pin\.it","pinterest")]
def platform(url):
    for pat,name in PLAT:
        if re.search(pat,url or ""): return name
    return "youtube"
def ydl(opts=None):
    o={"quiet":True,"no_warnings":True,"noplaylist":True,"socket_timeout":30}
    if opts: o.update(opts)
    return yt_dlp.YoutubeDL(o)
def extract(url):
    with ydl() as y: return y.extract_info(url, download=False)
def qualities(info):
    hs=sorted({f.get("height") for f in info.get("formats",[]) if f.get("height") and f.get("vcodec") not in (None,"none")},reverse=True)
    qs=[h for h in hs if h<=1080][:5] or [720]
    return qs+["mp3"]
class H(BaseHTTPRequestHandler):
    def log_message(self,*a): pass
    def send_json(self,obj,code=200):
        b=json.dumps(obj).encode(); self.send_response(code)
        self.send_header("Content-Type","application/json"); self.send_header("Content-Length",str(len(b))); self.end_headers(); self.wfile.write(b)
    def send_file(self,path,ctype=None,name=None):
        data=open(path,"rb").read(); self.send_response(200)
        self.send_header("Content-Type",ctype or mimetypes.guess_type(path)[0] or "application/octet-stream")
        self.send_header("Content-Length",str(len(data)))
        if name: self.send_header("Content-Disposition",f"attachment; filename*=UTF-8''{urllib.parse.quote(name)}")
        self.end_headers(); self.wfile.write(data)
    def do_GET(self):
        u=urllib.parse.urlparse(self.path); q=urllib.parse.parse_qs(u.query); p=u.path
        try:
            if p=="/api/health": return self.send_json({"ok":True,"yt_dlp":yt_dlp.version.__version__ if yt_dlp else None,"yt_cookies":False,"proxy":False})
            if p=="/api/download": return self.download(q)
            if p=="/api/thumbnail": return self.thumb(q)
            if p in ("/api/preview","/api/media"): return self.media(q,p)
            if p=="/api/livres": return self.livres(q)
            if p=="/api/livres/accueil": return self.livres_accueil(q)
            m=re.match(r"^/api/livres/(\d+)/infos$",p)
            if m: return self.send_json({})
            m=re.match(r"^/livres/(\d+)",p)
            if m: return self.book_page(m.group(1))
            if p=="/livres": p="/livres.html"
            if p=="/": p="/index.html"
            fp=os.path.normpath(os.path.join(PUB,p.lstrip("/")))
            if fp.startswith(PUB) and os.path.isfile(fp): return self.send_file(fp)
            self.send_json({"error":"Introuvable"},404)
        except Exception as e:
            self.send_json({"error":str(e)[:300]},500)
    def do_POST(self):
        u=urllib.parse.urlparse(self.path)
        if u.path=="/api/info":
            try:
                body=json.loads(self.rfile.read(int(self.headers.get("Content-Length",0))) or b"{}")
                url=body.get("url","").strip()
                if not url: return self.send_json({"error":"Lien manquant"},400)
                info=extract(url)
                entries=info.get("entries")
                gallery=None
                if entries:
                    gallery=[]
                    for e in entries:
                        if not e: continue
                        gallery.append({"type":"video" if e.get("duration") else "image","thumb":bool(e.get("thumbnail")),"dur":e.get("duration")})
                    if len(gallery)<=1: gallery=None
                dur=info.get("duration")
                self.send_json({"title":info.get("title") or "Vidéo","author":info.get("uploader") or info.get("channel") or "",
                    "duration":dur,"thumbnail":info.get("thumbnail"),"has_thumbnail":bool(info.get("thumbnail")),
                    "platform":platform(url),"qualities":qualities(info) if not gallery else [],
                    "too_long":bool(dur and dur>1800),"gallery":gallery,"image_only":False})
            except Exception as e:
                self.send_json({"error":"Lecture impossible : vidéo privée, supprimée ou plateforme qui limite. Réessaie plus tard."},400)
        else: self.send_json({"error":"Introuvable"},404)
    def download(self,q):
        url=q["url"][0]; qual=q.get("q",["720"])[0]
        start=q.get("start",[None])[0]; end=q.get("end",[None])[0]
        with tempfile.TemporaryDirectory() as td:
            if qual=="mp3":
                fmt="bestaudio/best"; ext="mp3"
                opts={"format":fmt,"outtmpl":os.path.join(td,"out.%(ext)s"),
                      "postprocessors":[{"key":"FFmpegExtractAudio","preferredcodec":"mp3","preferredquality":"192"}]}
            else:
                fmt=f"bestvideo[height<={qual}][ext=mp4]+bestaudio[ext=m4a]/best[height<={qual}][ext=mp4]/best[height<={qual}]/best"
                ext="mp4"; opts={"format":fmt,"outtmpl":os.path.join(td,"out.%(ext)s"),"merge_output_format":"mp4"}
            with ydl(opts) as y:
                info=y.extract_info(url,download=True)
            files=[os.path.join(td,f) for f in os.listdir(td)]
            if not files: raise Exception("Téléchargement impossible")
            src=max(files,key=os.path.getsize)
            if start is not None and end is not None:
                cut=os.path.join(td,"cut."+ext)
                cmd=[FFMPEG,"-y","-v","error","-ss",str(start),"-to",str(end),"-i",src,"-c","copy",cut]
                subprocess.run(cmd,check=True); src=cut
            title=re.sub(r"[^\w\- ]+","",info.get("title") or "video")[:60].strip() or "video"
            self.send_file(src,"audio/mpeg" if ext=="mp3" else "video/mp4",f"{title}.{ext}")
    def thumb(self,q):
        info=extract(q["url"][0]); t=info.get("thumbnail")
        if not t: return self.send_json({"error":"Miniature indisponible"},404)
        data=urllib.request.urlopen(t,timeout=20).read()
        self.send_response(200); self.send_header("Content-Type","image/jpeg")
        self.send_header("Content-Length",str(len(data)))
        self.send_header("Content-Disposition","attachment; filename*=UTF-8''miniature.jpg"); self.end_headers(); self.wfile.write(data)
    def media(self,q,p):
        info=extract(q["url"][0]); entries=[e for e in (info.get("entries") or [info]) if e]
        i=int(q.get("i",["0"])[0]) if q.get("i",["0"])[0]!="all" else 0
        e=entries[min(i,len(entries)-1)]
        if p=="/api/preview":
            t=e.get("thumbnail") or info.get("thumbnail")
            if not t: return self.send_json({"error":"Aperçu indisponible"},404)
            data=urllib.request.urlopen(t,timeout=20).read()
            self.send_response(200); self.send_header("Content-Type","image/jpeg"); self.send_header("Content-Length",str(len(data))); self.end_headers(); self.wfile.write(data); return
        # media: download that entry
        url=e.get("webpage_url") or e.get("url") or q["url"][0]
        q2=dict(q); q2["url"]=[url]; q2["q"]=["1080"]
        return self.download(q2)
    # --- Livres via Gutendex ---
    def gut(self,params):
        url="https://gutendex.com/books/?"+urllib.parse.urlencode(params)
        req=urllib.request.Request(url,headers={"User-Agent":"SaveClipCopy/1.0"})
        return json.loads(urllib.request.urlopen(req,timeout=30).read())
    def book_item(self,b):
        a=b["authors"][0] if b.get("authors") else {}
        years=""
        if a.get("birth_year"): years=f"{a['birth_year']}-{a.get('death_year') or ''}"
        slug=re.sub(r"[^a-z0-9]+","-",b["title"].lower()).strip("-")[:60]
        return {"id":b["id"],"t":b["title"],"a":a.get("name",""),"y":years,"g":[],
                "l":(b.get("languages") or ["fr"])[0],
                "c":b.get("formats",{}).get("image/jpeg",""),"u":f"/livres/{b['id']}-{slug}"}
    def livres(self,q):
        params={}
        if q.get("q",[""])[0]: params["search"]=q["q"][0]
        lang=q.get("langue",[""])[0] or q.get("lang",["fr"])[0]
        if lang: params["languages"]=lang
        if q.get("genre",[""])[0]: params["topic"]=q["genre"][0]
        if q.get("auteur",[""])[0]: params["search"]=q["auteur"][0]
        page=int(q.get("page",["1"])[0]); params["page"]=page
        try: d=self.gut(params)
        except Exception:
            items=[{"id":i,"t":t,"a":a,"y":y,"g":[],"l":"fr","c":f"https://www.gutenberg.org/cache/epub/{i}/pg{i}.cover.medium.jpg","u":f"/livres/{i}"}
                   for i,t,a,y in [(4650,"Les Misérables","Victor Hugo","1802-1885"),(17489,"Le Comte de Monte-Cristo","Alexandre Dumas","1802-1870"),(140,"La Jungle","Upton Sinclair",""),(1232,"Le Prince","Nicolas Machiavel",""),(84,"Frankenstein","Mary Shelley","1797-1851"),(2701,"Moby Dick","Herman Melville","1819-1891")]]
            qq=q.get("q",[""])[0].lower()
            if qq: items=[b for b in items if qq in (b["t"]+b["a"]).lower()]
            return self.send_json({"total":len(items),"page":1,"pages":1,"items":items})
        total=d.get("count",0); per=32
        self.send_json({"total":total,"page":page,"pages":max(1,(total+per-1)//per),
                        "items":[self.book_item(b) for b in d.get("results",[])]})
    def livres_accueil(self,q):
        lang=q.get("lang",["fr"])[0]
        d=self.gut({"languages":lang})
        self.send_json({"count":86819,"lang":lang,"count_lang":d.get("count",0),
            "langs":[{"id":l,"label":n,"n":0} for l,n in [("fr","Français"),("en","English"),("es","Español"),("de","Deutsch"),("it","Italiano"),("pt","Português")]],
            "genres":[],"authors":[],"collections":[],
            "items":[self.book_item(b) for b in d.get("results",[])[:16]]})
    def book_page(self,bid):
        d=self.gut({"ids":bid}); b=(d.get("results") or [None])[0]
        if not b: return self.send_json({"error":"Livre introuvable"},404)
        it=self.book_item(b); fm=b.get("formats",{})
        epub=fm.get("application/epub+zip",""); txt=fm.get("text/plain; charset=utf-8") or fm.get("text/plain","")
        html=f"""<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{it['t']} · SaveClip Livres</title><link rel="stylesheet" href="/style.css">
<body><main style="max-width:720px;margin:auto;padding:24px">
<p><a href="/livres">← Bibliothèque</a></p><h1>{it['t']}</h1><p>{it['a']} {it['y']}</p>
<img src="{it['c']}" alt="" style="max-width:240px;border-radius:12px">
<p>{('<a href="'+txt+'">Lire en ligne (texte)</a> · ') if txt else ''}{('<a href="'+epub+'">Télécharger EPUB</a>') if epub else ''}</p>
<p>Source : Projet Gutenberg, domaine public.</p></main></body></html>"""
        data=html.encode(); self.send_response(200); self.send_header("Content-Type","text/html; charset=utf-8")
        self.send_header("Content-Length",str(len(data))); self.end_headers(); self.wfile.write(data)
if __name__=="__main__":
    port=int(os.environ.get("PORT",8000))
    print(f"SaveClip copie sur http://0.0.0.0:{port}")
    ThreadingHTTPServer(("0.0.0.0",port),H).serve_forever()
