# Outils gratuits Mondo Facto

Site statique (GitHub Pages) d'outils gratuits pour indépendants et petites entreprises, créé le 03/12/2026.
But : attirer des visiteurs depuis Google et les orienter vers la boutique Payhip (FactureX, modèles Excel).

En ligne : https://idiasila2015-web.github.io/outils-gratuits/ (dépôt public `idiasila2015-web/outils-gratuits`).

| Page | Outil |
|---|---|
| `index.html` | accueil, liste des outils |
| `tva.html` | HT ↔ TTC (20 / 10 / 5,5 / 2,1 / 0 %), marge, taux de marge, taux de marque, prix pour un taux de marque visé |
| `siren.html` | clé de Luhn SIREN / SIRET (exception La Poste), numéro de TVA FR (clé = (12 + 3 × (SIREN mod 97)) mod 97), contrôle d'un n° de TVA |
| `mentions-facture.html` | mentions obligatoires selon le statut et le client, avec les 4 nouvelles mentions de la facture électronique |

- Tout est calculé dans le navigateur : aucun cookie, aucune donnée envoyée, aucune bibliothèque externe.
- `commun.js` : en-tête, pied de page, encarts produits (liens Payhip dans `PRODUITS`).
- Mentions vérifiées le 03/12/2026 sur la fiche officielle F31808 (entreprendre.service-public.gouv.fr) ; taux de TVA :
  economie.gouv.fr. Ne pas donner de conseil fiscal personnalisé : toujours renvoyer aux sites officiels.
- Après une modification : mettre à jour `lastmod` dans `sitemap.xml`, tester (calculs, téléphone 360 px), puis pousser.
