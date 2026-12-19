# Audit SaveClip copie — 19 décembre 2026
Créé par SNG

Site : https://saveclip-copie.onrender.com/ · Original : https://saveclip-nuip.onrender.com/
Méthode : navigateur headless mobile 390 px (clics réels un par un), API curl, diff front, captures dans l'audit.

## Bugs trouvés et corrigés
1. **Bibliothèque plantée** : `/api/livres/accueil` renvoyait `items` au lieu de `featured`, genres/auteurs/collections vides → erreur JS visible, éventail/rayons/auteurs/sélections absents. Corrigé : featured 24, 19 genres, 24 auteurs, 5 sélections, 20 langues, 6 rayons.
2. **Langues mortes** : `/i18n/en.json` etc. en 404, le sélecteur rechargeait sans traduire, arabe en RTL sur texte français. Corrigé : dictionnaires en/es/pt/ar/zh/ru ajoutés, traduction vérifiée en navigateur.
3. **Fiche livre amputée** : page minimale, pas de favori/partage/résumé/audio. Corrigé : fiche complète (Lire, EPUB, Kindle, Ma liste, WhatsApp, Partager, résumé Gutenberg, livre audio LibriVox quand disponible, livres liés).
4. **Lecture en ligne absente** : `/livres/<id>/lecture`, `/api/lecture/<id>`, `lecture.js/css` manquants. Corrigé : lecteur paginé, sommaire, réglages taille/thème/police/interligne, reprise de position, garder hors connexion.
5. **Studio GIF absent** (nouveauté de l'original depuis la copie) : lien GIF, page `/gif`, backend source lien/fichier, éditeur, rendu. Corrigé et testé : upload, texte, boomerang, GIF 480×270 produit.
6. **Assets manquants** : `/og.png`, `/icon-512.png`, `/api/config`, `/robots.txt`, `/sitemap.xml` en 404. Corrigé.
7. **Galerie** : « Tout enregistrer » desktop ne donnait qu'un fichier au lieu d'un ZIP. Corrigé : ZIP réel, items image directs.
8. **Coupe MP4/MP3** : validation serveur ajoutée ; coupe ré-encodée propre (5,00 s mesurées MP4 et MP3).
9. **Recherche livres** : pagination `par=24` respectée, tri, sélection, genre, auteur ; cache Gutendex + secours intégré si l'API lente.
10. **Front resynchronisé** avec l'original du jour (app.js, style.css, index.html, livres.html, sw.js, pages légales).

## Vérifié un par un (navigateur mobile + API)
Thème clair/sombre, onglets plateformes, FAQ, coller/effacer, lien invalide, analyse YouTube (1080→240p + MP3), miniature JPG 1280×720, coupe 30 s et erreurs de temps, historique local, langue EN traduite, bibliothèque (recherche, genres, langues, auteurs, sélections, rayons), fiche livre, favori, lecteur (page suivante, réglages, sommaire 88 entrées sur Les Misérables), studio GIF (onglets, upload, estimation, rendu), erreurs API propres, aucun débordement horizontal mobile, zéro erreur JS après corrections.

## Son
Aucun bouton son d'interface sur le site (ni original ni copie) : le son = extraction MP3 + lecteur audio natif du livre audio (volume/mute du téléphone).

## Limites honnêtes
- Catalogue livres via Gutendex (cache + secours) : compteurs de genres/langues repris de l'original, résultats réels Gutenberg ; Gutendex parfois lent.
- Plateformes hors YouTube (TikTok/Instagram/X/Facebook/Threads/Pinterest) : code yt-dlp présent, non testées une par une faute de liens publics de test ; certaines bloquent les serveurs sans cookies, comme l'original.
- Partage natif Photos : dépend du téléphone, non testable en headless ; code identique à l'original.
- Render gratuit : premier chargement lent après sommeil.

## Prêt pour la suite
Renommage du site partout + emplacements pubs : à faire sur demande, rien changé pour l'instant.

## Complément audit API (même jour)
Corrigés aussi : qualités standard 1080/720/480/360/240, H.264 forcé et qualité respectée sur le petit côté, MP3 192 kbps forcé, preview/media stricts (404 hors galerie), HEAD, 405 JSON, Range/ETag/cache sur statiques, en-têtes nosniff/referrer, validations livres (page invalide 422, genre/sélection/langue inconnus = vide rapide, infos id inconnu 404), route /livres/<id>/texte, genres des livres depuis les sujets Gutenberg.
Non copié volontairement : /admin de l'original (page d'administration, pas une fonction publique).
