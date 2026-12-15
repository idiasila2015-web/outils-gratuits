// En-tête, pied de page et encart boutique communs aux pages (aucun cookie, aucune donnée envoyée : tout se calcule ici).
const BOUTIQUE = "https://payhip.com/mondofacto";
const PRODUITS = {
  facturx_en_ligne: ["Créer une Factur-X en ligne — gratuit", "Remplissez un formulaire, obtenez une vraie facture électronique Factur-X (EN 16931), sans rien envoyer.", "facturx.html"],
  facturx_web: ["FactureX en ligne Pro — 19 €", "Toutes vos Factur-X d'un coup depuis Excel, avec logo, carnet de clients et numéros automatiques. Sans installation, sans Internet.", "https://payhip.com/b/x2pq1"],
  facturx_gratuit: ["FactureX Gratuit", "Transformez vos factures Excel, CSV ou PDF en factures électroniques Factur-X (1 société, gratuit).", "https://payhip.com/b/lAmnP"],
  facturx: ["FactureX Pro — 29 €", "Factures électroniques Factur-X et UBL depuis Excel, CSV, Sage 100 ou PDF, sans limite.", "https://payhip.com/b/nZuSV"],
  factures: ["Factures et devis Excel — 9 €", "Devis et factures propres en quelques secondes : TVA, remises et totaux automatiques.", "https://payhip.com/b/1XBCc"],
  pack: ["Pack Entreprise — 39 €", "5 modèles Excel (stock, factures, caisse, clients, budget) + FactureX Pro.", "https://payhip.com/b/ReNsx"],
};

function entete() {
  document.body.insertAdjacentHTML("afterbegin", `<header><nav>
    <a class="marque" href="./">Outils gratuits Mondo Facto</a>
    <a class="lien" href="facturx.html">Créer une Factur-X</a>
    <a class="lien" href="tva.html">TVA et marge</a>
    <a class="lien" href="siren.html">SIREN / TVA</a>
    <a class="lien" href="mentions-facture.html">Mentions facture</a>
    <a class="lien" href="tutos/">Tutoriels</a></nav></header>`);
}

function encart(cles) {
  const cartes = cles.map(k => {
    const [nom, desc, lien] = PRODUITS[k];
    return `<p><strong>${nom}</strong><br>${desc}<br><a class="bouton" href="${lien}"${lien.startsWith("http") ? ' rel="noopener"' : ""}>${lien.startsWith("http") ? "Voir" : "Essayer"}</a></p>`;
  }).join("");
  return `<div class="carte pub"><h2>Pour aller plus loin</h2>${cartes}
    <p><a class="bouton second" href="${BOUTIQUE}" rel="noopener">Toute la boutique</a></p></div>`;
}

function pied() {
  document.body.insertAdjacentHTML("beforeend", `<footer>
    Outils gratuits proposés par Mondo Facto. Tous les calculs se font dans votre navigateur : rien n'est enregistré ni envoyé.
    Informations générales, pas un conseil fiscal : en cas de doute, vérifiez sur
    <a href="https://www.service-public.fr/professionnels-entreprises" rel="noopener">service-public.fr</a> ou
    <a href="https://www.impots.gouv.fr/professionnel" rel="noopener">impots.gouv.fr</a>.
    Mondo Facto est indépendant et n'est pas affilié à l'administration.</footer>`);
}

const euros = n => isFinite(n) ? n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" }) : "—";
const pct = n => isFinite(n) ? n.toLocaleString("fr-FR", { maximumFractionDigits: 2 }) + " %" : "—";
const nombre = v => parseFloat(String(v).replace(/\s/g, "").replace(",", "."));
