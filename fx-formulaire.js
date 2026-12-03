// FactureX en ligne — formulaire de saisie d'une facture (partagé par la page gratuite et la version Pro).
// Rien n'est envoyé : le profil vendeur est gardé dans ce navigateur (localStorage) si l'utilisateur le veut.
"use strict";

const FXF = (() => {
  const $ = (id, r = document) => r.querySelector("#" + id);
  const esc = s => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const memo = {
    lire(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    ecrire(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    oublier(k) { try { localStorage.removeItem(k); } catch (e) { /* rien */ } },
  };
  const UNITES = [["C62", "pièce"], ["HUR", "heure"], ["DAY", "jour"], ["MON", "mois"], ["LS", "forfait"], ["KGM", "kg"], ["MTR", "m"], ["MTK", "m²"], ["LTR", "litre"], ["KMT", "km"]];
  const TAUX = [["20", "20 %"], ["10", "10 %"], ["5.5", "5,5 %"], ["2.1", "2,1 %"], ["0", "0 %"]];
  const aujourdhui = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const dans30 = () => { const d = new Date(); d.setDate(d.getDate() + 30); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

  const champ = (id, lib, o = {}) => `<div${o.large ? ' class="large"' : ""}><label for="${id}">${lib}</label>` +
    (o.sel ? `<select id="${id}">${o.sel.map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}</select>`
      : `<input id="${id}" ${o.type ? `type="${o.type}"` : ""} ${o.ph ? `placeholder="${esc(o.ph)}"` : ""} ${o.im ? `inputmode="${o.im}"` : ""} autocomplete="off">`) +
    ("aide" in o ? `<small id="${id}_aide" class="aide">${o.aide}</small>` : "") + "</div>";

  function html(pro) {
    return `
<h2>1. Votre entreprise</h2>
<div class="carte">
  <div class="grille">
    ${champ("v_nom", "Raison sociale *", { ph: "Atelier Exemple SARL" })}
    ${champ("v_siren", "SIREN *", { ph: "9 chiffres", im: "numeric", aide: "" })}
    ${champ("v_tva", "N° de TVA intracommunautaire *", { ph: "FR + 11 caractères", aide: "" })}
    ${champ("v_adresse", "Adresse", { ph: "12 rue des Lilas" })}
    ${champ("v_cp", "Code postal", { im: "numeric" })}
    ${champ("v_ville", "Ville")}
    ${champ("v_email", "E-mail", { type: "email" })}
    ${champ("v_iban", "IBAN (pour être payé par virement)")}
  </div>
  <div class="grille" style="margin-top:10px">
    <label class="case"><input type="checkbox" id="v_franchise"> Franchise en base de TVA (micro-entreprise : « TVA non applicable, art. 293 B du CGI »)</label>
    <label class="case"><input type="checkbox" id="v_debits"> Option pour le paiement de la TVA d'après les débits</label>
  </div>
  <div style="margin-top:10px">${champ("v_mentions", "Autres mentions (forme juridique, capital, RCS…)", { ph: "SARL au capital de 5 000 € — RCS Lyon 123 456 789" })}</div>
  <label class="case" style="margin-top:10px"><input type="checkbox" id="v_garder"> Garder ces informations dans ce navigateur pour la prochaine fois (rien n'est envoyé)</label>
</div>

<h2>2. Votre client</h2>
<div class="carte">
  ${pro ? '<div id="pro_clients"></div>' : ""}
  <div class="grille">
    ${champ("a_nom", "Nom ou raison sociale *")}
    ${champ("a_siren", "SIREN (client français)", { im: "numeric", aide: "" })}
    ${champ("a_tva", "N° de TVA intracommunautaire", { aide: "" })}
    ${champ("a_adresse", "Adresse")}
    ${champ("a_cp", "Code postal")}
    ${champ("a_ville", "Ville")}
    ${champ("a_pays", "Pays (code à 2 lettres)", { ph: "FR" })}
    ${champ("a_email", "E-mail", { type: "email" })}
  </div>
</div>

<h2>3. La facture</h2>
<div class="carte">
  <div class="grille">
    ${champ("f_type", "Type", { sel: [["380", "Facture"], ["381", "Avoir"]] })}
    ${champ("f_numero", "Numéro *", { ph: "2027-001" })}
    ${champ("f_date", "Date *", { type: "date" })}
    ${champ("f_echeance", "Échéance (vide = paiement à réception)", { type: "date" })}
    ${champ("f_livraison", "Date de livraison / d'exécution", { type: "date" })}
    ${champ("f_nature", "Nature de l'opération *", { sel: [["services", "Prestation de services"], ["biens", "Livraison de biens"], ["mixte", "Mixte (biens et services)"]] })}
    ${champ("f_ref", "Référence du client (bon de commande…)")}
  </div>
  <div class="grille" id="bloc_avoir" hidden style="margin-top:10px">
    ${champ("f_origine", "N° de la facture d'origine")}
    ${champ("f_date_origine", "Date de la facture d'origine", { type: "date" })}
  </div>
</div>

<h2>4. Les lignes</h2>
<div class="carte">
  ${pro ? '<div id="pro_articles"></div>' : ""}
  <div class="tab-lignes"><table id="lignes"><thead><tr><th>Désignation</th><th>Qté</th><th>Unité</th><th>Prix unit. HT (€)</th><th>TVA</th><th class="n">Total HT</th><th></th></tr></thead><tbody></tbody></table></div>
  <button type="button" class="bouton second" id="ajout">+ Ajouter une ligne</button>
  <div class="resultat" style="margin-top:12px"><table id="totaux"></table></div>
</div>`;
  }

  function ligneHTML(l = {}) {
    return `<tr><td data-l="Désignation"><input class="l_des" value="${esc(l.designation)}" placeholder="Prestation, article…"></td>
<td data-l="Qté"><input class="l_qte" inputmode="decimal" value="${esc(l.qte ?? 1)}"></td>
<td data-l="Unité"><select class="l_unite">${UNITES.map(([v, t]) => `<option value="${v}"${(l.unite || "C62") === v ? " selected" : ""}>${t}</option>`).join("")}</select></td>
<td data-l="Prix unit. HT"><input class="l_pu" inputmode="decimal" value="${esc(l.pu ?? "")}"></td>
<td data-l="TVA"><select class="l_taux">${TAUX.map(([v, t]) => `<option value="${v}"${String(l.taux ?? "20") === v ? " selected" : ""}>${t}</option>`).join("")}</select></td>
<td class="n l_total" data-l="Total HT"></td><td><button type="button" class="suppr" title="Supprimer la ligne" aria-label="Supprimer la ligne">✕</button></td></tr>`;
  }

  const CHAMPS_V = ["nom", "siren", "tva", "adresse", "cp", "ville", "email", "iban", "mentions"];
  const CHAMPS_A = ["nom", "siren", "tva", "adresse", "cp", "ville", "pays", "email"];

  function monter(racine, opt = {}) {
    racine.innerHTML = html(opt.pro);
    const corps = $("lignes", racine).querySelector("tbody");
    const ajouter = l => { corps.insertAdjacentHTML("beforeend", ligneHTML(l)); maj(); };
    $("ajout", racine).onclick = () => ajouter({ taux: $("v_franchise").checked ? "0" : "20" });
    corps.addEventListener("click", e => { if (e.target.classList.contains("suppr")) { e.target.closest("tr").remove(); if (!corps.rows.length) ajouter(); maj(); } });
    racine.addEventListener("input", maj);
    racine.addEventListener("change", maj);
    $("f_date").value = aujourdhui();
    $("f_echeance").value = dans30();
    // profil vendeur gardé
    const v = memo.lire("fx_vendeur", null);
    if (v) { CHAMPS_V.forEach(k => { $("v_" + k).value = v[k] || ""; }); $("v_franchise").checked = !!v.franchise; $("v_debits").checked = !!v.debits; $("v_garder").checked = true; }
    $("v_garder").addEventListener("change", () => { if (!$("v_garder").checked) memo.oublier("fx_vendeur"); });
    ajouter({ designation: "", qte: 1, taux: v && v.franchise ? "0" : "20" });
    return { lire, ecrire, ajouter, vider: () => { corps.innerHTML = ""; }, maj, garderVendeur };
  }

  function garderVendeur() {
    if ($("v_garder") && $("v_garder").checked) memo.ecrire("fx_vendeur", lire().vendeur);
  }

  function lire() {
    const v = {}, a = {};
    CHAMPS_V.forEach(k => { v[k] = $("v_" + k).value.trim(); });
    v.franchise = $("v_franchise").checked; v.debits = $("v_debits").checked;
    CHAMPS_A.forEach(k => { a[k] = $("a_" + k).value.trim(); });
    a.pays = (a.pays || "FR").toUpperCase();
    const lignes = [...document.querySelectorAll("#lignes tbody tr")].map(tr => ({
      designation: tr.querySelector(".l_des").value, qte: tr.querySelector(".l_qte").value, unite: tr.querySelector(".l_unite").value,
      pu: tr.querySelector(".l_pu").value, taux: tr.querySelector(".l_taux").value }));
    const avoir = $("f_type").value === "381";
    return { type: $("f_type").value, numero: $("f_numero").value.trim(), date: $("f_date").value, echeance: $("f_echeance").value,
      date_livraison: $("f_livraison").value, nature_code: $("f_nature").value, ref_client: $("f_ref").value.trim(),
      origine: avoir ? $("f_origine").value.trim() : "", date_origine: avoir ? $("f_date_origine").value : "", vendeur: v, acheteur: a, lignes };
  }

  function ecrire(p) { // remplit une partie du formulaire (client, vendeur) : { acheteur: {...} } ou { vendeur: {...} }
    if (p.acheteur) CHAMPS_A.forEach(k => { $("a_" + k).value = p.acheteur[k] || ""; });
    if (p.vendeur) { CHAMPS_V.forEach(k => { $("v_" + k).value = p.vendeur[k] || ""; }); $("v_franchise").checked = !!p.vendeur.franchise; $("v_debits").checked = !!p.vendeur.debits; }
    maj();
  }

  function aide(id, ok, txt) {
    const el = $(id + "_aide"); if (!el) return;
    el.textContent = txt; el.className = "aide " + (ok === null ? "" : ok ? "bon" : "mauvais");
  }

  function maj() {
    const f = lire(), fr = f.vendeur.franchise;
    $("bloc_avoir").hidden = f.type !== "381";
    // contrôles en direct
    const s = f.vendeur.siren.replace(/\D/g, "");
    aide("v_siren", s ? FX.sirenValide(s) : null, s ? (FX.sirenValide(s) ? "SIREN valide" : "SIREN invalide (clé de contrôle)") : "");
    const t = f.vendeur.tva.replace(/[^0-9A-Za-z]/g, "").toUpperCase();
    if (t) aide("v_tva", FX.tvaValide(t), FX.tvaValide(t) ? "N° de TVA valide" : "N° de TVA invalide" + (FX.sirenValide(s) ? ` — attendu : ${FX.tvaDepuisSiren(s)}` : ""));
    else aide("v_tva", null, FX.sirenValide(s) ? `D'après votre SIREN : ${FX.tvaDepuisSiren(s)}` : "");
    const sa = f.acheteur.siren.replace(/\D/g, "");
    aide("a_siren", sa ? FX.sirenValide(sa) : null, sa ? (FX.sirenValide(sa) ? "SIREN valide" : "SIREN invalide") : "Devient obligatoire avec la réforme");
    const ta = f.acheteur.tva.replace(/[^0-9A-Za-z]/g, "").toUpperCase();
    aide("a_tva", ta && ta.startsWith("FR") ? FX.tvaValide(ta) : null, ta && ta.startsWith("FR") ? (FX.tvaValide(ta) ? "N° de TVA valide" : "N° de TVA invalide") : (FX.sirenValide(sa) ? `D'après le SIREN : ${FX.tvaDepuisSiren(sa)}` : ""));
    // lignes et totaux
    document.querySelectorAll("#lignes .l_taux").forEach(sel => { sel.disabled = fr; if (fr) sel.value = "0"; });
    let ht = 0; const bases = new Map();
    document.querySelectorAll("#lignes tbody tr").forEach(tr => {
      let tot = NaN;
      try { tot = FX.r2(FX.nb(tr.querySelector(".l_qte").value || 1) * FX.nb(tr.querySelector(".l_pu").value)); } catch (e) { /* saisie en cours */ }
      tr.querySelector(".l_total").textContent = isFinite(tot) ? FX.euros(tot) : "—";
      if (isFinite(tot)) { ht += tot; const k = fr ? 0 : +tr.querySelector(".l_taux").value; bases.set(k, (bases.get(k) || 0) + tot); }
    });
    let tva = 0, lignesTva = "";
    [...bases.entries()].sort((p, q) => p[0] - q[0]).forEach(([k, b]) => { const m = FX.r2(FX.r2(b) * k / 100); tva += m; if (!fr) lignesTva += `<tr><td>TVA ${String(k).replace(".", ",")} % sur ${FX.euros(b)}</td><td>${FX.euros(m)}</td></tr>`; });
    $("totaux").innerHTML = `<tr><td>Total HT</td><td>${FX.euros(ht)}</td></tr>${lignesTva}<tr><td><strong>${fr ? "Net à payer" : "Total TTC"}</strong></td><td>${FX.euros(FX.r2(ht + tva))}</td></tr>`;
  }

  function telecharger(octets, nom, type = "application/pdf") {
    const url = URL.createObjectURL(new Blob([octets], { type }));
    const a = document.createElement("a"); a.href = url; a.download = nom; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  return { monter, lire, ecrire, maj, telecharger, memo, esc, garderVendeur };
})();
