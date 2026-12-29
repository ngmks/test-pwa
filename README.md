# Démo PWA

Application web installable qui teste, sur un vrai iPhone, les ressources accessibles à une PWA : GPS, capteurs, caméra, micro, notifications, Face ID, stockage, 3D, etc.

Site statique, sans dépendance ni étape de construction.

1. Activer GitHub Pages : Settings, Pages, « Deploy from a branch », branche `main`, dossier `/ (root)`.
2. Ouvrir l'adresse dans Safari, puis Partager et « Sur l'écran d'accueil ».
3. Lancer les démos depuis l'icône, puis copier le contenu de l'onglet Rapport.

- `app.js` : navigation, verdicts et rapport
- `demos.js` : une fonction `demo(...)` par ressource, et la liste de compatibilité (données MDN 8.1.14, 17 décembre 2026)
- `sw.js` : fonctionnement hors ligne et réception push. Ajouter tout nouveau fichier à `FILES`.
