# SaveClip — mise à jour 27 déc. 2026 (code local, non déployé)

Référence : https://saveclip-nuip.onrender.com/ — nôtre : https://saveclip-copie.onrender.com/ (production inchangée, en attente d'accord push/déploiement).

## Nouveautés appliquées en local (~/workspace/saveclip-copy/app/)
- Accueil : mur de vidéos animé (wall.js, 60 cartes plateformes défilantes, badges MP4 ✓) remplaçant l'orbite, indicateur « Défiler », soulignement dessiné sous « vidéo. », compteur 1080p animé, trame de points suivant la souris, fondu du mur au scroll, section promo Studio GIF (tuiles GIF/Sticker/Boomerang).
- Studio GIF : sticker WhatsApp animé WebP (cadrage entier/carré, partage, aide iPhone), barre de progression détaillée.
- Bibliothèque : compteur 86 874 livres.
- Pages légales : nav complète + lien d'accessibilité.
- Version assets e2ab6815d7 partout (server.py inclus).

## Volontairement NON copié
- Scripts publicitaires tiers bellnewyork.org + clés pub de l'original : retirés, emplacements pub vides et masqués (.pub.wait) prêts pour nos propres pubs. Copier leurs clés enverrait les revenus à l'original et charge un script tiers non audité.
- Page /admin de l'original : non copiée (comme le 19 déc.).

## Tests (27 déc., local)
- Pages /, /gif, /livres, /wall.js, /style.css, /conditions.html, /api/health : 200.
- Mobile 390×844 : 0 débordement horizontal (accueil, GIF, livres), mur 60 cartes, hero prêt, soulignement visible. Erreurs console : uniquement polices Google bloquées par le proxy VM (ERR_TUNNEL), pas le code.
- TikTok réel (@autozoneml alphabet Mercedes) : /api/info OK, téléchargement MP4 H.264+AAC 576×1024, 123,3 s, 6,4 Mo, frame inspectée : aucun filigrane TikTok.
- JS : node --check OK sur tous les fichiers. Python : py_compile OK.

## Captures
audit-27dec/ours-mobile.png, ours-gif-mobile.png, ours-livres-mobile.png, tiktok-frame.png

## Reste
- Accord Famoussa pour pousser GitHub + redéployer Render, puis re-vérifier https://saveclip-copie.onrender.com/ en ligne.
- Correctif SSRF toujours non appliqué (accord séparé requis).
