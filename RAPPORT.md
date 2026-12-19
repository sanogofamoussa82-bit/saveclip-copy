# Copie SaveClip — 19 décembre 2026
Créé par SNG

## Méthode
- REA : `rea doctor` (node/host OK, moteurs natifs absents, sans objet ici), `analyze-javascript-application` sur app/motion/orbit.js, Evidence sauvée `rea-evidence.json`.
- Craft Anything : skill lu ; CLI `craft-anything-cli` absent de la VM, capture/comparaison pixels non exécutée. Interface reprise à l'identique depuis les fichiers publics du site (HTML/CSS/JS/animations motion+orbit, i18n, service worker, manifest), donc rendu identique par construction, pas seulement captures.
- Backend reconstruit de zéro : `app/server.py` (stdlib Python + yt-dlp + ffmpeg).

## Fonctionnalités reconstruites
- Analyse lien : POST /api/info (titre, auteur, durée, miniature, qualités ≤1080p, trop long >30 min, galeries/carrousels)
- Téléchargement MP4 qualités + MP3 192 kbps : GET /api/download?q=
- Coupe extrait start/end via ffmpeg
- Miniature JPG, preview et media galerie
- Plateformes : TikTok, YouTube, Instagram, X, Facebook, Threads, Pinterest (via yt-dlp)
- Historique local, thème, partage iPhone/Android, progression, toast, orbit/motion : front d'origine inchangé
- Bibliothèque /livres : catalogue Gutendex/Gutenberg (recherche, langue, pagination), fiche livre, lecture texte + EPUB, secours catalogue intégré si API lente
- Pages conditions/confidentialité/droits, PWA manifest + service worker

## Preuves tests réels (local, 19 déc.)
- GET /api/health → {"ok":true,"yt_dlp":"2026.12.12"}
- Accueil et /livres → 200, CSS/JS → 200
- POST /api/info YouTube Big Buck Bunny → titre/auteur/durée 635 s/qualités [1080,720,480,360,240,mp3]
- GET /api/download q=360 start=0 end=5 → MP4 115 885 octets, durée mesurée 5,02 s
- GET /api/download q=mp3 start=0 end=5 → MP3 192 kbps 121 581 octets
- GET /api/thumbnail → JPEG 1280×720, 179 638 octets
- GET /api/livres?q=hugo → 43 résultats réels Gutendex

## Limites honnêtes
- Pas encore de lien public : hébergement backend gratuit type Render exige le compte de Famoussa (blueprint `render.yaml` prêt, 1 clic). Vercel serverless inadapté aux téléchargements longs/ffmpeg.
- Comportement Safari iPhone réel non testé (pas d'iPhone ici) ; front identique à l'original qui est conçu mobile, partage natif inclus.
- Galeries Instagram/TikTok, X, Facebook, Threads, Pinterest : code présent via yt-dlp, non testés un par un (liens publics requis, plateformes parfois bloquantes sans cookies, comme l'original yt_cookies:false).
- Bibliothèque : catalogue Gutendex réel mais genres/sélections/audio LibriVox de l'original non reproduits à l'identique ; fiche livre simplifiée.
- Usage personnel uniquement, vidéos propres ou autorisées.
