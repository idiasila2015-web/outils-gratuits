# Outils gratuits Mondo Facto

Site statique (GitHub Pages) d'outils gratuits pour indépendants et petites entreprises, créé le 03/12/2026.
But : attirer des visiteurs depuis Google et les orienter vers la boutique Payhip (FactureX, modèles Excel).

En ligne : https://idiasila2015-web.github.io/outils-gratuits/ (dépôt public `idiasila2015-web/outils-gratuits`).

| Page | Outil |
|---|---|
| `index.html` | accueil, liste des outils |
| `facturx.html` | **FactureX en ligne** (gratuit) : formulaire → facture Factur-X (PDF/A-3b + XML CII EN 16931) fabriquée dans le navigateur ; une facture à la fois, ligne « créée gratuitement avec FactureX en ligne » en bas du PDF ; XML seul possible ; bloc « On crée vos factures pour vous » (service Payhip : Mise en route 29 € njPKY, Lot de 30 factures 15 € YC83G) et lien vers le tuto vidéo |
| `tva.html` | HT ↔ TTC (20 / 10 / 5,5 / 2,1 / 0 %), marge, taux de marge, taux de marque, prix pour un taux de marque visé |
| `siren.html` | clé de Luhn SIREN / SIRET (exception La Poste), numéro de TVA FR (clé = (12 + 3 × (SIREN mod 97)) mod 97), contrôle d'un n° de TVA |
| `mentions-facture.html` | mentions obligatoires selon le statut et le client, avec les 4 nouvelles mentions de la facture électronique |

- FactureX en ligne : `fx-moteur.js` (contrôles SIREN/TVA, calculs, XML CII, PDF A4 avec pdf-lib, PDF/A-3b : XMP + extension
  Factur-X, profil sRGB, /ID, `factur-x.xml` joint en AFRelationship Data) et `fx-formulaire.js` (saisie, contrôles en direct,
  vendeur gardé dans le navigateur si l'utilisateur coche la case). Portage de FactureX Express (Python).
  Bibliothèques copiées dans `lib/` (sources officielles npm : pdf-lib 1.17.1, @pdf-lib/fontkit 1.1.1, JSZip 3.10.1, SheetJS
  0.20.3) + polices DejaVu Sans + `srgb.icc` (LittleCMS). Aucun appel externe.
- Version payante **FactureX en ligne Pro** (19 €, https://payhip.com/b/x2pq1) : PAS dans ce dépôt public. Sources dans
  `FabriqueVideo\produitsacturx_web_pro\` (`fx-pro.js`, `pro.html`, `construire_pro.py` reprend le moteur d'ici ; donc
  après une modification du moteur, relancer `construire_pro.py` puis `tester_pro_web.py` et remettre le ZIP sur Payhip).
- Test : `..\FabriqueVideo\.venv\Scripts\python.exe tests	ester_facturx.py` (Edge + veraPDF 3b + Mustang ; facture 3 taux,
  appel répété, avoir, franchise 30 lignes, erreurs bloquantes, XML seul, téléphone 360 px). Résultats dans `tests\sortie\`
  (ignoré par git).
- Tout est calculé dans le navigateur : aucun cookie, aucune donnée envoyée, aucune bibliothèque externe.
- `commun.js` : en-tête, pied de page, encarts produits (liens Payhip dans `PRODUITS`).
- Mentions vérifiées le 03/12/2026 sur la fiche officielle F31808 (entreprendre.service-public.gouv.fr) ; taux de TVA :
  economie.gouv.fr. Ne pas donner de conseil fiscal personnalisé : toujours renvoyer aux sites officiels.
- Après une modification : mettre à jour `lastmod` dans `sitemap.xml`, tester (calculs, téléphone 360 px), puis pousser.

## Tutoriels (`tutos/`) — plan B indexation du 15/12/2026
- Pages **générées**, ne pas les modifier à la main : `..\FabriqueVideo\.venv\Scripts\python.exe ..\FabriqueVideo\outils\site_tutos.py publier`
  (source = modules de `FabriqueVideo\tutoriels`, liste `ORDRE` de `publier.py`). Le pilote le lance à chaque passage et pousse si ça change.
- Une page par tutoriel, canonical vers elle-même, lien vidéo / code GitHub / article du blog, « À lire aussi », JSON-LD ; `tutos/index.html` ;
  `sitemap.xml` réécrit (les URL hors `tutos/` sont conservées). Slugs figés dans `FabriqueVideo\data\site_tutos.json` : une URL ne change jamais.

- Le fichier `<clé>.txt` (32 caractères hexadécimaux) à la racine est la clé **IndexNow** (15/12/2026) : ne jamais le supprimer ni le renommer.

## Google Search Console

`google190784027b6a4b2d.html` prouve à Google que le site nous appartient (validé le 05/12/2026). **Ne pas le supprimer.** Le sitemap `sitemap.xml` est déclaré dans la Search Console et dans `robots.txt`.
