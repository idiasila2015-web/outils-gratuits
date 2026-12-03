// FactureX en ligne — moteur Factur-X (Mondo Facto, 03/12/2026).
// Tout se fait dans le navigateur : contrôles, calculs, XML CII profil EN 16931, PDF/A-3b avec le XML joint.
// Portage fidèle de FactureX Express (Python), dont les sorties passent Mustang (EN 16931 + règles FR) et veraPDF.
// Bibliothèques (copies locales, sources officielles npm) : pdf-lib 1.17.1, @pdf-lib/fontkit 1.1.1. Police DejaVu Sans (libre).
"use strict";

const FX = (() => {
  const VERSION = "1.0";
  const UNITES = { "pièce": "C62", "piece": "C62", "unité": "C62", "unite": "C62", "u": "C62", "": "C62", "heure": "HUR", "h": "HUR",
    "jour": "DAY", "j": "DAY", "mois": "MON", "kg": "KGM", "g": "GRM", "tonne": "TNE", "m": "MTR", "m2": "MTK", "m²": "MTK",
    "m3": "MTQ", "litre": "LTR", "l": "LTR", "forfait": "LS", "lot": "LS", "km": "KMT" };
  const NOM_UNITE = { C62: "pièce", HUR: "heure", DAY: "jour", MON: "mois", KGM: "kg", GRM: "g", TNE: "t", MTR: "m", MTK: "m²",
    MTQ: "m³", LTR: "l", LS: "forfait", KMT: "km" };
  const NATURES = { biens: "Livraison de biens", services: "Prestation de services", mixte: "Opération mixte (biens et services)" };
  const MOTIF_FRANCHISE = "TVA non applicable, art. 293 B du CGI";
  const PAIEMENT_RECEPTION = "Paiement à réception de la facture";
  const DEFAUTS = { penalites: "Pénalités de retard : trois fois le taux d'intérêt légal",
    indemnite: "Indemnité forfaitaire pour frais de recouvrement en cas de retard de paiement : 40 €",
    escompte: "Pas d'escompte pour paiement anticipé" };

  // ── nombres (arrondi commercial au centime, comme Decimal ROUND_HALF_UP) ──
  const nb = v => {
    if (v === null || v === undefined || v === "") return 0;
    if (typeof v === "number") return v;
    const n = Number(String(v).replace(/[\s  ]/g, "").replace(",", "."));
    if (!isFinite(n)) throw new Error(`nombre illisible : « ${v} »`);
    return n;
  };
  const r2 = x => { const s = x < 0 ? -1 : 1; return s * Math.round(Number(Math.abs(x).toFixed(6) + "e2")) / 100; };
  const f2 = x => r2(x).toFixed(2);
  const f4 = x => Number(x).toFixed(4);
  const euros = x => r2(x).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/[  ]/g, " ") + " €";
  const chiffres = s => String(s || "").replace(/[^0-9A-Za-z]/g, "").toUpperCase();
  const x = s => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const nfr = n => String(Number(n)).replace(".", ",");

  // ── dates (chaîne AAAA-MM-JJ) ──
  function date(v) {
    if (v === null || v === undefined || v === "") return "";
    if (v instanceof Date) return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}`;
    const s = String(v).trim();
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/);
    if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    throw new Error(`date illisible : « ${s} »`);
  }
  const d102 = s => s.replace(/-/g, "");
  const dfr = s => s ? s.split("-").reverse().join("/") : "";

  // ── SIREN / TVA (clé de Luhn, exception La Poste ; clé TVA FR) ──
  function sirenValide(s) {
    s = chiffres(s);
    if (!/^\d{9}$/.test(s)) return false;
    if (s === "356000000") return true; // La Poste
    let t = 0;
    for (let i = 0; i < 9; i++) { let c = +s[8 - i]; if (i % 2) { c *= 2; if (c > 9) c -= 9; } t += c; }
    return t % 10 === 0;
  }
  function tvaValide(s) {
    s = chiffres(s);
    const m = s.match(/^FR([0-9A-Z]{2})(\d{9})$/);
    if (!m || !sirenValide(m[2])) return false;
    if (!/^\d{2}$/.test(m[1])) return true; // anciennes clés alphanumériques : non vérifiables ici
    return +m[1] === (12 + 3 * (Number(BigInt(m[2]) % 97n))) % 97;
  }
  // n° de TVA : FR vérifié par sa clé ; autre pays : préfixe pays (règle BR-CO-09, Grèce = EL) puis 2 à 13 caractères
  const PREFIXES_UE = "AT BE BG CY CZ DE DK EE EL ES FI HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK XI CH GB NO".split(" ");
  const tvaForme = s => { s = chiffres(s); return s.startsWith("FR") ? tvaValide(s) : PREFIXES_UE.includes(s.slice(0, 2)) && /^[A-Z]{2}[0-9A-Z]{2,13}$/.test(s); };
  const tvaDepuisSiren =s => { s = chiffres(s); return sirenValide(s) ? "FR" + String((12 + 3 * (Number(BigInt(s) % 97n))) % 97).padStart(2, "0") + s : ""; };

  // ── normalisation d'une facture saisie ──
  function normaliser(f) {
    const v = f.vendeur || {}, a = f.acheteur || {};
    const out = {
      numero: String(f.numero || "").trim(), type: String(f.type || "380"),
      date: date(f.date), echeance: date(f.echeance), date_livraison: date(f.date_livraison),
      nature_code: String(f.nature_code || "").toLowerCase(), ref_client: String(f.ref_client || "").trim(),
      origine: String(f.origine || "").trim(), date_origine: date(f.date_origine),
      vendeur: { ...v, pays: (v.pays || "FR").toUpperCase(), franchise: !!v.franchise, debits: !!v.debits },
      acheteur: { ...a, pays: (a.pays || "FR").toUpperCase() },
      lignes: (f.lignes || []).filter(l => String(l.designation || "").trim() || nb(l.pu) || nb(l.qte)).map(l => ({
        designation: String(l.designation || "").trim(), ref: String(l.ref || "").trim(),
        qte: nb(l.qte === undefined || l.qte === "" ? 1 : l.qte), pu: nb(l.pu),
        taux: v.franchise ? 0 : nb(l.taux),
        unite: UNITES[String(l.unite || "").toLowerCase()] || String(l.unite || "C62").toUpperCase() })),
    };
    out.nature = NATURES[out.nature_code] || f.nature || "";
    return out;
  }

  function controler(f) {
    const pb = [], v = f.vendeur, a = f.acheteur;
    if (!f.numero) pb.push("numéro de facture vide");
    if (!f.date) pb.push("date de facture vide");
    if (!v.nom) pb.push("raison sociale du vendeur vide");
    if (!sirenValide(v.siren)) pb.push(`SIREN du vendeur invalide (${v.siren || "vide"})`);
    if (v.tva && !tvaForme(v.tva)) pb.push(`n° de TVA du vendeur invalide (${v.tva})`);
    if (!v.franchise && !chiffres(v.tva)) pb.push("n° de TVA intracommunautaire du vendeur vide");
    if (v.franchise && !chiffres(v.tva)) pb.push("franchise de TVA : indiquez quand même votre n° de TVA intracommunautaire (gratuit, à demander à votre service des impôts) ; la norme EN 16931 l'exige (règle BR-E-02)");
    if (!a.nom) pb.push("nom du client vide");
    if (a.pays === "FR" && a.siren && !sirenValide(a.siren)) pb.push(`SIREN du client invalide (${a.siren})`);
    if (a.tva && !tvaForme(a.tva)) pb.push(`n° de TVA du client invalide (${a.tva})`);
    if (a.pays && !/^[A-Z]{2}$/.test(a.pays)) pb.push(`pays du client : code à 2 lettres attendu (FR, BE, DE…), pas « ${a.pays} »`);
    if (!f.lignes.length) pb.push("aucune ligne");
    f.lignes.forEach((l, i) => {
      if (!l.designation) pb.push(`ligne ${i + 1} : désignation vide`);
      if (l.qte <= 0) pb.push(`ligne ${i + 1} : quantité nulle ou négative (pour un remboursement, faites un avoir)`);
      if (l.pu < 0) pb.push(`ligne ${i + 1} : prix négatif (pour un remboursement, faites un avoir)`);
      if (![0, 2.1, 5.5, 10, 20, 8.5, 13, 0.9, 1.05, 1.75].includes(l.taux)) pb.push(`ligne ${i + 1} : taux de TVA inhabituel (${nfr(l.taux)} %)`);
    });
    if (f.echeance && f.date && f.echeance < f.date) pb.push("échéance antérieure à la date de facture");
    return pb;
  }

  function avertissements(f) {
    const out = [];
    if (f.acheteur.pays === "FR" && !f.acheteur.siren) out.push("SIREN du client absent : il devient une mention obligatoire avec la réforme");
    if (!f.nature) out.push("nature de l'opération absente (biens / services / mixte) : mention obligatoire avec la réforme");
    if (f.type === "381" && !f.origine) out.push("avoir sans n° de la facture d'origine : à indiquer avec la réforme");
    return out;
  }

  function calculer(f) {
    if (!f.date_livraison) f.date_livraison = f.date;
    f.lignes.forEach(l => { l.total = r2(l.qte * l.pu); });
    const bases = new Map();
    f.lignes.forEach(l => bases.set(l.taux, r2((bases.get(l.taux) || 0) + l.total)));
    f.tva = [...bases.entries()].sort((p, q) => p[0] - q[0]).map(([t, b]) => [t, r2(b), r2(b * t / 100)]);
    f.total_ht = r2(f.tva.reduce((s, t) => s + t[1], 0));
    f.total_tva = r2(f.tva.reduce((s, t) => s + t[2], 0));
    f.total_ttc = r2(f.total_ht + f.total_tva);
    return f;
  }

  // ── XML CII (Factur-X, profil EN 16931) ──
  const xd = s => `<udt:DateTimeString format="102">${d102(s)}</udt:DateTimeString>`;
  const categorie = (f, t) => f.vendeur.franchise ? "E" : (t > 0 ? "S" : "Z");

  function partie(balise, p) {
    const o = [`<ram:${balise}>`, `<ram:Name>${x(p.nom)}</ram:Name>`];
    if (p.siren) o.push(`<ram:SpecifiedLegalOrganization><ram:ID schemeID="0002">${chiffres(p.siren)}</ram:ID></ram:SpecifiedLegalOrganization>`);
    o.push("<ram:PostalTradeAddress>");
    if (p.cp) o.push(`<ram:PostcodeCode>${x(p.cp)}</ram:PostcodeCode>`);
    if (p.adresse) o.push(`<ram:LineOne>${x(p.adresse)}</ram:LineOne>`);
    if (p.ville) o.push(`<ram:CityName>${x(p.ville)}</ram:CityName>`);
    o.push(`<ram:CountryID>${x(p.pays || "FR")}</ram:CountryID></ram:PostalTradeAddress>`);
    if (p.siren && (p.pays || "FR") === "FR")
      o.push(`<ram:URIUniversalCommunication><ram:URIID schemeID="0225">${chiffres(p.siren)}</ram:URIID></ram:URIUniversalCommunication>`);
    else if (p.email)
      o.push(`<ram:URIUniversalCommunication><ram:URIID schemeID="EM">${x(p.email)}</ram:URIID></ram:URIUniversalCommunication>`);
    if (p.tva) o.push(`<ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">${chiffres(p.tva)}</ram:ID></ram:SpecifiedTaxRegistration>`);
    o.push(`</ram:${balise}>`);
    return o.join("");
  }

  function xmlCII(f) {
    const v = f.vendeur;
    const lignes = f.lignes.map((l, i) =>
      "<ram:IncludedSupplyChainTradeLineItem>" +
      `<ram:AssociatedDocumentLineDocument><ram:LineID>${i + 1}</ram:LineID></ram:AssociatedDocumentLineDocument>` +
      `<ram:SpecifiedTradeProduct>${l.ref ? `<ram:SellerAssignedID>${x(l.ref)}</ram:SellerAssignedID>` : ""}<ram:Name>${x(l.designation)}</ram:Name></ram:SpecifiedTradeProduct>` +
      `<ram:SpecifiedLineTradeAgreement><ram:NetPriceProductTradePrice><ram:ChargeAmount>${f4(l.pu)}</ram:ChargeAmount></ram:NetPriceProductTradePrice></ram:SpecifiedLineTradeAgreement>` +
      `<ram:SpecifiedLineTradeDelivery><ram:BilledQuantity unitCode="${x(l.unite)}">${f4(l.qte)}</ram:BilledQuantity></ram:SpecifiedLineTradeDelivery>` +
      `<ram:SpecifiedLineTradeSettlement><ram:ApplicableTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>${categorie(f, l.taux)}</ram:CategoryCode>` +
      `<ram:RateApplicablePercent>${f2(l.taux)}</ram:RateApplicablePercent></ram:ApplicableTradeTax><ram:SpecifiedTradeSettlementLineMonetarySummation>` +
      `<ram:LineTotalAmount>${f2(l.total)}</ram:LineTotalAmount></ram:SpecifiedTradeSettlementLineMonetarySummation></ram:SpecifiedLineTradeSettlement>` +
      "</ram:IncludedSupplyChainTradeLineItem>").join("");
    const notes = [f.nature ? `Nature de l'opération : ${f.nature}` : "",
      v.debits && !v.franchise ? "Option pour le paiement de la TVA d'après les débits" : "", v.mentions || ""];
    let notesXml = notes.filter(Boolean).map(n => `<ram:IncludedNote><ram:Content>${x(n)}</ram:Content></ram:IncludedNote>`).join("");
    for (const [code, cle] of [["PMD", "penalites"], ["PMT", "indemnite"], ["AAB", "escompte"]])
      notesXml += `<ram:IncludedNote><ram:Content>${x(v[cle] || DEFAUTS[cle])}</ram:Content><ram:SubjectCode>${code}</ram:SubjectCode></ram:IncludedNote>`;
    const taxes = f.tva.map(([t, base, montant]) => {
      const cat = categorie(f, t);
      const motif = cat === "E" ? `<ram:ExemptionReason>${MOTIF_FRANCHISE}</ram:ExemptionReason>` : "";
      const exig = cat !== "S" ? "" : (v.debits || f.nature_code === "biens" ? "<ram:DueDateTypeCode>5</ram:DueDateTypeCode>" : "<ram:DueDateTypeCode>72</ram:DueDateTypeCode>");
      return `<ram:ApplicableTradeTax><ram:CalculatedAmount>${f2(montant)}</ram:CalculatedAmount><ram:TypeCode>VAT</ram:TypeCode>${motif}` +
        `<ram:BasisAmount>${f2(base)}</ram:BasisAmount><ram:CategoryCode>${cat}</ram:CategoryCode>${exig}<ram:RateApplicablePercent>${f2(t)}</ram:RateApplicablePercent></ram:ApplicableTradeTax>`;
    }).join("");
    const paiement = v.iban ? `<ram:SpecifiedTradeSettlementPaymentMeans><ram:TypeCode>58</ram:TypeCode><ram:PayeePartyCreditorFinancialAccount><ram:IBANID>${chiffres(v.iban)}</ram:IBANID></ram:PayeePartyCreditorFinancialAccount></ram:SpecifiedTradeSettlementPaymentMeans>` : "";
    const echeance = f.echeance
      ? `<ram:SpecifiedTradePaymentTerms><ram:DueDateDateTime>${xd(f.echeance)}</ram:DueDateDateTime></ram:SpecifiedTradePaymentTerms>`
      : `<ram:SpecifiedTradePaymentTerms><ram:Description>${PAIEMENT_RECEPTION}</ram:Description></ram:SpecifiedTradePaymentTerms>`;
    const livraison = f.date_livraison ? `<ram:ActualDeliverySupplyChainEvent><ram:OccurrenceDateTime>${xd(f.date_livraison)}</ram:OccurrenceDateTime></ram:ActualDeliverySupplyChainEvent>` : "";
    const refAch = f.ref_client ? `<ram:BuyerReference>${x(f.ref_client)}</ram:BuyerReference>` : "";
    const origine = f.origine ? `<ram:InvoiceReferencedDocument><ram:IssuerAssignedID>${x(f.origine)}</ram:IssuerAssignedID>` +
      (f.date_origine ? `<ram:FormattedIssueDateTime><qdt:DateTimeString format="102">${d102(f.date_origine)}</qdt:DateTimeString></ram:FormattedIssueDateTime>` : "") +
      "</ram:InvoiceReferencedDocument>" : "";
    return '<?xml version="1.0" encoding="UTF-8"?>' +
      '<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" ' +
      'xmlns:qdt="urn:un:unece:uncefact:data:standard:QualifiedDataType:100" ' +
      'xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" ' +
      'xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">' +
      "<rsm:ExchangedDocumentContext><ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>urn:cen.eu:en16931:2017</ram:ID>" +
      "</ram:GuidelineSpecifiedDocumentContextParameter></rsm:ExchangedDocumentContext>" +
      `<rsm:ExchangedDocument><ram:ID>${x(f.numero)}</ram:ID><ram:TypeCode>${f.type}</ram:TypeCode>` +
      `<ram:IssueDateTime>${xd(f.date)}</ram:IssueDateTime>${notesXml}</rsm:ExchangedDocument>` +
      "<rsm:SupplyChainTradeTransaction>" + lignes +
      `<ram:ApplicableHeaderTradeAgreement>${refAch}${partie("SellerTradeParty", v)}${partie("BuyerTradeParty", f.acheteur)}</ram:ApplicableHeaderTradeAgreement>` +
      `<ram:ApplicableHeaderTradeDelivery>${livraison}</ram:ApplicableHeaderTradeDelivery>` +
      "<ram:ApplicableHeaderTradeSettlement><ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>" +
      `${paiement}${taxes}${echeance}<ram:SpecifiedTradeSettlementHeaderMonetarySummation>` +
      `<ram:LineTotalAmount>${f2(f.total_ht)}</ram:LineTotalAmount><ram:TaxBasisTotalAmount>${f2(f.total_ht)}</ram:TaxBasisTotalAmount>` +
      `<ram:TaxTotalAmount currencyID="EUR">${f2(f.total_tva)}</ram:TaxTotalAmount>` +
      `<ram:GrandTotalAmount>${f2(f.total_ttc)}</ram:GrandTotalAmount><ram:DuePayableAmount>${f2(f.total_ttc)}</ram:DuePayableAmount>` +
      "</ram:SpecifiedTradeSettlementHeaderMonetarySummation>" + origine + "</ram:ApplicableHeaderTradeSettlement>" +
      "</rsm:SupplyChainTradeTransaction></rsm:CrossIndustryInvoice>";
  }

  // ── ressources (polices, profil couleur) chargées une seule fois ──
  let ressources = null;
  async function charger(base = "lib/") {
    if (!ressources && typeof FX_RES !== "undefined") { // version Pro hors ligne : ressources intégrées en base64 (file:// interdit fetch)
      const b64 = s => Uint8Array.from(atob(s), ch => ch.charCodeAt(0));
      ressources = { normal: b64(FX_RES.normal), gras: b64(FX_RES.gras), icc: b64(FX_RES.icc) };
    }
    if (!ressources) {
      const lire = async n => new Uint8Array(await (await fetch(base + n)).arrayBuffer());
      const [normal, gras, icc] = await Promise.all([lire("DejaVuSans.ttf"), lire("DejaVuSans-Bold.ttf"), lire("srgb.icc")]);
      ressources = { normal, gras, icc };
    }
    return ressources;
  }

  // ── PDF lisible (A4 portrait) ──
  const PLURIEL = { C62: "pièces", HUR: "heures", DAY: "jours", LS: "forfaits", LTR: "l" };
  const unite = l => (l.qte > 1 && PLURIEL[l.unite]) || NOM_UNITE[l.unite] || "";
  const BLEU = [0.043, 0.31, 0.424], GRIS = [0.33, 0.33, 0.33], TRAIT = [0.85, 0.88, 0.91];

  async function pdfLisible(f, opt) {
    const { PDFDocument, rgb } = PDFLib;
    const res = await charger(opt.base);
    const doc = await PDFDocument.create();
    doc.registerFontkit(fontkit);
    const P = await doc.embedFont(res.normal, { subset: true }), G = await doc.embedFont(res.gras, { subset: true });
    const W = 595.28, H = 841.89, M = 42;
    const c = a => rgb(a[0], a[1], a[2]);
    let page = doc.addPage([W, H]), y = H - M;
    const v = f.vendeur, a = f.acheteur, fr = v.franchise;
    const texte = (t, X, Y, o = {}) => page.drawText(String(t), { x: X, y: Y, size: o.t || 9.5, font: o.g ? G : P, color: c(o.c || [0.11, 0.15, 0.2]) });
    const larg = (t, o = {}) => (o.g ? G : P).widthOfTextAtSize(String(t), o.t || 9.5);
    const droite = (t, Xd, Y, o) => texte(t, Xd - larg(t, o), Y, o);
    function couper(t, max, o = {}) {
      const mots = String(t).split(/\s+/), out = []; let cour = "";
      for (const m of mots) {
        const essai = cour ? cour + " " + m : m;
        if (larg(essai, o) <= max) { cour = essai; continue; }
        if (cour) out.push(cour);
        cour = m;
        while (larg(cour, o) > max) { let k = cour.length; while (k > 1 && larg(cour.slice(0, k), o) > max) k--; out.push(cour.slice(0, k)); cour = cour.slice(k); }
      }
      if (cour) out.push(cour);
      return out.length ? out : [""];
    }
    const adr = p => [p.adresse, `${p.cp || ""} ${p.ville || ""}`.trim(), (p.pays || "FR") === "FR" ? "" : p.pays].filter(Boolean);

    // logo (Pro) puis titre
    let yG = y;
    if (opt.logo) {
      try {
        const img = opt.logo.type === "png" ? await doc.embedPng(opt.logo.octets) : await doc.embedJpg(opt.logo.octets);
        const k = Math.min(160 / img.width, 55 / img.height, 1);
        page.drawImage(img, { x: M, y: yG - img.height * k, width: img.width * k, height: img.height * k });
        yG -= img.height * k + 10;
      } catch (e) { /* logo illisible : ignoré */ }
    }
    texte(f.type === "381" ? "AVOIR" : "FACTURE", M, yG - 20, { t: 22, g: true, c: BLEU });
    yG -= 38;
    const infos = [["N°", f.numero], ["Date", dfr(f.date)]];
    if (f.echeance) infos.push(["Échéance", dfr(f.echeance)]);
    if (f.date_livraison) infos.push(["Livraison / exécution", dfr(f.date_livraison)]);
    if (f.ref_client) infos.push(["Votre référence", f.ref_client]);
    for (const [k, val] of infos) { texte(k + " :", M, yG, { g: true }); texte(val, M + 132, yG); yG -= 13; }

    // vendeur (boîte à droite)
    const BX = W - M - 235, BW = 235;
    function boite(Y, titre, lignes) {
      const hauteur = 16 + lignes.length * 12;
      page.drawRectangle({ x: BX, y: Y - hauteur, width: BW, height: hauteur, borderColor: c(TRAIT), borderWidth: 1 });
      let yy = Y - 13;
      if (titre) { texte(titre, BX + 8, yy, { g: true }); yy -= 12; }
      for (const l of lignes) { for (const m of couper(l, BW - 16)) { texte(m, BX + 8, yy); yy -= 12; } }
      return Y - hauteur;
    }
    const lv = [...adr(v), `SIREN ${chiffres(v.siren)}`];
    if (v.tva && !fr) lv.push(`TVA ${chiffres(v.tva)}`);
    if (v.email) lv.push(v.email);
    let yD = boite(y, v.nom, lv);
    const la = [...adr(a)];
    if (a.siren) la.push(`SIREN ${chiffres(a.siren)}`);
    if (a.tva) la.push(`TVA ${chiffres(a.tva)}`);
    yD = boite(yD - 12, "Client : " + a.nom, la);
    y = Math.min(yG, yD) - 20;

    // tableau des lignes
    const cols = [{ t: "Désignation", x: M }, { t: "Quantité", d: M + 300 }, { t: "Prix unit. HT", d: M + 375 }, { t: "TVA", d: M + 425 }, { t: "Total HT", d: W - M }];
    function entete() {
      page.drawRectangle({ x: M, y: y - 6, width: W - 2 * M, height: 18, color: c(BLEU) });
      for (const k of cols) k.d ? droite(k.t, k.d - 4, y, { g: true, c: [1, 1, 1], t: 9 }) : texte(k.t, k.x + 4, y, { g: true, c: [1, 1, 1], t: 9 });
      y -= 20;
    }
    function nouvellePage() { page = doc.addPage([W, H]); y = H - M; entete(); }
    entete();
    for (const l of f.lignes) {
      const morceaux = couper(l.designation + (l.ref ? ` (réf. ${l.ref})` : ""), 220);
      const h = morceaux.length * 12 + 4;
      if (y - h < 150) nouvellePage();
      morceaux.forEach((m, i) => texte(m, M + 4, y - i * 12));
      droite(`${nfr(l.qte)} ${unite(l)}`.trim(), M + 296, y);
      droite(euros(l.pu), M + 371, y);
      droite(fr ? "—" : nfr(l.taux) + " %", M + 421, y);
      droite(euros(l.total), W - M - 4, y);
      y -= h;
      page.drawLine({ start: { x: M, y: y + 8 }, end: { x: W - M, y: y + 8 }, thickness: 0.6, color: c(TRAIT) });
    }

    // totaux
    const tot = [["Total HT", euros(f.total_ht)]];
    if (!fr) for (const [t, b, m] of f.tva) tot.push([`TVA ${nfr(t)} % sur ${euros(b)}`, euros(m)]);
    if (y - (tot.length + 1) * 15 - 120 < M) { page = doc.addPage([W, H]); y = H - M; }
    y -= 8;
    const TX = W - M - 240;
    for (const [k, val] of tot) { texte(k, TX, y); droite(val, W - M - 4, y); y -= 15; }
    page.drawLine({ start: { x: TX, y: y + 11 }, end: { x: W - M, y: y + 11 }, thickness: 1.5, color: c(BLEU) });
    texte(fr ? "Net à payer" : "Total TTC", TX, y - 4, { g: true, t: 12 });
    droite(euros(f.total_ttc), W - M - 4, y - 4, { g: true, t: 12 });
    y -= 34;

    // mentions
    const mentions = [f.nature ? `Nature de l'opération : ${f.nature}` : "",
      v.debits && !fr ? "Option pour le paiement de la TVA d'après les débits" : "",
      fr ? MOTIF_FRANCHISE : "",
      f.origine ? `Avoir sur la facture n° ${f.origine}` + (f.date_origine ? ` du ${dfr(f.date_origine)}` : "") : "",
      f.echeance ? "" : PAIEMENT_RECEPTION,
      v.penalites || DEFAUTS.penalites, v.indemnite || DEFAUTS.indemnite, v.escompte || DEFAUTS.escompte, v.mentions || "",
      v.iban ? `Paiement par virement : IBAN ${v.iban}` : "",
      "Facture électronique au format Factur-X (EN 16931) : les données structurées sont jointes à ce PDF.",
      opt.mention || ""].filter(Boolean);
    for (const m of mentions) for (const l of couper(m, W - 2 * M, { t: 8 })) {
      if (y < M) { page = doc.addPage([W, H]); y = H - M; }
      texte(l, M, y, { t: 8, c: GRIS }); y -= 10.5;
    }
    // numéro de page
    const pages = doc.getPages();
    if (pages.length > 1) pages.forEach((p, i) => {
      const t = `Page ${i + 1} / ${pages.length}`;
      p.drawText(t, { x: W - M - P.widthOfTextAtSize(t, 8), y: 22, size: 8, font: P, color: c(GRIS) });
    });
    return doc;
  }

  // ── PDF/A-3b + XML Factur-X joint ──
  const isoXmp = d => d.toISOString().replace(/\.\d{3}Z$/, "Z");
  function xmp(titre, auteur, sujet, quand) {
    const e = s => x(s);
    return `<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/"><pdfaid:part>3</pdfaid:part><pdfaid:conformance>B</pdfaid:conformance></rdf:Description>
<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:format>application/pdf</dc:format>
<dc:title><rdf:Alt><rdf:li xml:lang="x-default">${e(titre)}</rdf:li></rdf:Alt></dc:title>
<dc:creator><rdf:Seq><rdf:li>${e(auteur)}</rdf:li></rdf:Seq></dc:creator>
<dc:description><rdf:Alt><rdf:li xml:lang="x-default">${e(sujet)}</rdf:li></rdf:Alt></dc:description></rdf:Description>
<rdf:Description rdf:about="" xmlns:pdf="http://ns.adobe.com/pdf/1.3/"><pdf:Producer>FactureX en ligne ${VERSION} (pdf-lib)</pdf:Producer><pdf:Keywords>Factur-X, facture électronique</pdf:Keywords></rdf:Description>
<rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/"><xmp:CreatorTool>FactureX en ligne — Mondo Facto</xmp:CreatorTool><xmp:CreateDate>${isoXmp(quand)}</xmp:CreateDate><xmp:ModifyDate>${isoXmp(quand)}</xmp:ModifyDate><xmp:MetadataDate>${isoXmp(quand)}</xmp:MetadataDate></rdf:Description>
<rdf:Description rdf:about="" xmlns:pdfaExtension="http://www.aiim.org/pdfa/ns/extension/" xmlns:pdfaSchema="http://www.aiim.org/pdfa/ns/schema#" xmlns:pdfaProperty="http://www.aiim.org/pdfa/ns/property#">
<pdfaExtension:schemas><rdf:Bag><rdf:li rdf:parseType="Resource">
<pdfaSchema:schema>Factur-X PDFA Extension Schema</pdfaSchema:schema><pdfaSchema:namespaceURI>urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#</pdfaSchema:namespaceURI><pdfaSchema:prefix>fx</pdfaSchema:prefix>
<pdfaSchema:property><rdf:Seq>
<rdf:li rdf:parseType="Resource"><pdfaProperty:name>DocumentFileName</pdfaProperty:name><pdfaProperty:valueType>Text</pdfaProperty:valueType><pdfaProperty:category>external</pdfaProperty:category><pdfaProperty:description>name of the embedded XML invoice file</pdfaProperty:description></rdf:li>
<rdf:li rdf:parseType="Resource"><pdfaProperty:name>DocumentType</pdfaProperty:name><pdfaProperty:valueType>Text</pdfaProperty:valueType><pdfaProperty:category>external</pdfaProperty:category><pdfaProperty:description>INVOICE</pdfaProperty:description></rdf:li>
<rdf:li rdf:parseType="Resource"><pdfaProperty:name>Version</pdfaProperty:name><pdfaProperty:valueType>Text</pdfaProperty:valueType><pdfaProperty:category>external</pdfaProperty:category><pdfaProperty:description>The actual version of the Factur-X XML schema</pdfaProperty:description></rdf:li>
<rdf:li rdf:parseType="Resource"><pdfaProperty:name>ConformanceLevel</pdfaProperty:name><pdfaProperty:valueType>Text</pdfaProperty:valueType><pdfaProperty:category>external</pdfaProperty:category><pdfaProperty:description>The conformance level of the embedded Factur-X data</pdfaProperty:description></rdf:li>
</rdf:Seq></pdfaSchema:property></rdf:li></rdf:Bag></pdfaExtension:schemas></rdf:Description>
<rdf:Description rdf:about="" xmlns:fx="urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#"><fx:DocumentType>INVOICE</fx:DocumentType><fx:DocumentFileName>factur-x.xml</fx:DocumentFileName><fx:Version>1.0</fx:Version><fx:ConformanceLevel>EN 16931</fx:ConformanceLevel></rdf:Description>
</rdf:RDF></x:xmpmeta>
<?xpacket end="w"?>`;
  }

  async function facturx(f, opt = {}) {
    const { PDFName, PDFHexString, PDFString, AFRelationship } = PDFLib;
    const doc = await pdfLisible(f, opt);
    const res = await charger(opt.base);
    const xml = new TextEncoder().encode(xmlCII(f));
    const quand = opt.quand || new Date();
    quand.setMilliseconds(0);
    const titre = (f.type === "381" ? "Avoir " : "Facture ") + f.numero, auteur = f.vendeur.nom, sujet = `${titre} — ${f.acheteur.nom}`;
    doc.setTitle(titre, { showInWindowTitleBar: true }); doc.setAuthor(auteur); doc.setSubject(sujet);
    doc.setKeywords(["Factur-X, facture électronique"]); doc.setProducer(`FactureX en ligne ${VERSION} (pdf-lib)`);
    doc.setCreator("FactureX en ligne — Mondo Facto"); doc.setCreationDate(quand); doc.setModificationDate(quand);
    doc.setLanguage("fr-FR");
    await doc.attach(xml, "factur-x.xml", { mimeType: "text/xml", description: "Factur-X Invoice", creationDate: quand,
      modificationDate: quand, afRelationship: AFRelationship.Data });
    const ctx = doc.context;
    // métadonnées XMP (non compressées, comme l'exige PDF/A)
    const meta = ctx.stream(new TextEncoder().encode(xmp(titre, auteur, sujet, quand)), { Type: "Metadata", Subtype: "XML" });
    doc.catalog.set(PDFName.of("Metadata"), ctx.register(meta));
    // profil couleur sRGB (OutputIntent)
    const icc = ctx.flateStream(res.icc, { N: 3 });
    const intent = ctx.obj({ Type: "OutputIntent", S: "GTS_PDFA1", OutputConditionIdentifier: PDFString.of("sRGB IEC61966-2.1"),
      Info: PDFString.of("sRGB IEC61966-2.1"), DestOutputProfile: ctx.register(icc) });
    doc.catalog.set(PDFName.of("OutputIntents"), ctx.obj([ctx.register(intent)]));
    // identifiant de fichier (/ID)
    const alea = crypto.getRandomValues(new Uint8Array(16));
    const id = [...alea].map(b => b.toString(16).padStart(2, "0")).join("");
    ctx.trailerInfo.ID = ctx.obj([PDFHexString.of(id), PDFHexString.of(id)]);
    return doc.save({ useObjectStreams: false });
  }

  // point d'entrée : normalise, contrôle, calcule, fabrique
  async function fabriquer(brute, opt = {}) {
    const f = normaliser(brute);
    const pb = controler(f);
    if (pb.length) { const e = new Error(pb.join(" ; ")); e.problemes = pb; throw e; }
    calculer(f);
    const pdf = await facturx(f, opt);
    const nom = (f.numero.replace(/[^0-9A-Za-z_-]/g, "_") || "facture") + ".pdf";
    return { f, pdf, nom, xml: xmlCII(f), avertissements: avertissements(f) };
  }

  return { VERSION, UNITES, NOM_UNITE, NATURES, normaliser, controler, avertissements, calculer, xmlCII, fabriquer, charger,
    sirenValide, tvaValide, tvaDepuisSiren, euros, date, nb, r2 };
})();
if (typeof module !== "undefined") module.exports = FX;
