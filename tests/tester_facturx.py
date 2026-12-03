r"""Test de FactureX en ligne (03/12/2026) : remplit la page dans Edge (Playwright), télécharge les Factur-X,
puis les fait valider par veraPDF (PDF/A-3b) et Mustang (EN 16931 + règles françaises).

    ..\FabriqueVideo\.venv\Scripts\python.exe tests\tester_facturx.py [page]   (page = facturx.html par défaut)

Données fictives seulement. Le site est servi en local le temps du test.
"""
import functools
import http.server
import os
import subprocess
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ICI = Path(__file__).resolve().parent
SITE = ICI.parent
SORTIE = ICI / "sortie"
VERAPDF = os.environ.get("VERAPDF", r"C:\Users\admin\AppData\Local\Temp\claude\f921fece29972324\0ad69890-5893-4a36-b1c3-f6d16dbbb8a2\scratchpad\verapdf_dl\inst\verapdf.bat")
MUSTANG = r"C:\Users\admin\Tools\validateurs\Mustang-CLI.jar"
ERREURS = []


def check(ok, msg):
    print(("OK   " if ok else "ÉCHEC ") + msg)
    if not ok:
        ERREURS.append(msg)


def serveur():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(SITE))
    http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
    s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), h)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


VENDEUR = dict(v_nom="Atelier Exemple SARL", v_siren="123456782", v_adresse="12 rue des Lilas", v_cp="69001", v_ville="Lyon",
               v_email="contact@exemple.fr", v_iban="FR7630006000011234567890189", v_mentions="SARL au capital de 5 000 € — RCS Lyon")
CLIENT = dict(a_nom="Boulangerie Démo", a_siren="111111118", a_adresse="3 place du Marché", a_cp="75011", a_ville="Paris")


def remplir(p, vendeur, client, numero, lignes, franchise=False, avoir=None, tva_auto=True):
    for k, v in {**vendeur, **client}.items():
        p.fill("#" + k, v)
    if tva_auto:  # recopie le n° de TVA proposé d'après le SIREN
        for c in ("v_tva", "a_tva"):
            p.fill("#" + c, "")
            p.fill("#" + c, p.locator(f"#{c}_aide").inner_text().split(": ")[-1])
    p.set_checked("#v_franchise", franchise)
    if False:
        p.check("#v_franchise")
    p.fill("#f_numero", numero)
    if avoir:
        p.select_option("#f_type", "381")
        p.fill("#f_origine", avoir)
        p.fill("#f_date_origine", "2027-01-15")
    # lignes
    while p.locator("#lignes tbody tr").count() < len(lignes):
        p.click("#ajout")
    for i, (des, qte, pu, taux) in enumerate(lignes):
        tr = p.locator("#lignes tbody tr").nth(i)
        tr.locator(".l_des").fill(des)
        tr.locator(".l_qte").fill(qte)
        tr.locator(".l_pu").fill(pu)
        if not franchise:
            tr.locator(".l_taux").select_option(taux)


def creer(p, nom):
    try:
        with p.expect_download(timeout=15000) as dl:
            p.click("#creer")
    except Exception:
        raise SystemExit("pas de téléchargement : " + p.locator("#etat").inner_text())
    chemin = SORTIE / nom
    dl.value.save_as(chemin)
    return chemin


def main(page="facturx.html"):
    SORTIE.mkdir(exist_ok=True)
    for f in SORTIE.glob("*"):
        f.unlink()
    s = serveur()
    url = f"http://127.0.0.1:{s.server_port}/{page}"
    fichiers = []
    with sync_playwright() as pw:
        nav = pw.chromium.launch(channel="msedge")
        p = nav.new_page()
        console = []
        p.on("console", lambda m: console.append(m.text) if m.type == "error" else None)
        p.on("pageerror", lambda e: console.append(str(e)))
        p.goto(url)
        # 1. facture normale, deux taux
        remplir(p, VENDEUR, CLIENT, "2027-001", [("Création de site vitrine", "1", "1200", "20"),
                                                 ("Formation à l'outil (½ journée)", "2", "350,50", "10"),
                                                 ("Livre « Bien démarrer »", "3", "19.90", "5.5")])
        p.check("#v_garder")
        fichiers.append(creer(p, "facture_2taux.pdf"))
        check("créée" in p.locator("#etat").inner_text(), "facture normale créée : " + p.locator("#etat").inner_text()[:90])
        # 2. appel répété (même page, 2e facture) — test des appels répétés
        p.fill("#f_numero", "2027-002")
        fichiers.append(creer(p, "facture_repetee.pdf"))
        check("2027-002" in p.locator("#etat").inner_text(), "2e facture sur la même page")
        # 3. avoir
        p.reload()
        remplir(p, {}, CLIENT, "AV-2027-001", [("Remboursement partiel", "1", "100", "20")], avoir="2027-001", tva_auto=False)
        p.fill("#a_tva", "")
        fichiers.append(creer(p, "avoir.pdf"))
        check("créée" in p.locator("#etat").inner_text(), "avoir créé (vendeur mémorisé ? " + p.input_value("#v_nom") + ")")
        # 4. franchise de TVA, 30 lignes (plusieurs pages)
        p.reload()
        p.uncheck("#v_garder")
        remplir(p, VENDEUR, CLIENT, "2027-003", [(f"Article de démonstration n° {i} avec une désignation assez longue pour être coupée sur deux lignes dans le PDF", "2", "12,5", "0") for i in range(30)], franchise=True)
        fichiers.append(creer(p, "franchise_30lignes.pdf"))
        check("créée" in p.locator("#etat").inner_text(), "franchise + 30 lignes")
        # 5. erreurs bloquantes
        p.reload()
        p.fill("#v_nom", "Test"); p.fill("#v_siren", "123456789"); p.fill("#f_numero", "X1")
        p.click("#creer")
        t = p.locator("#etat").inner_text()
        check("SIREN du vendeur invalide" in t and "nom du client vide" in t, "erreurs bloquantes affichées")
        # 5 bis. n° de TVA mal formé refusé, même en franchise
        p.reload()
        remplir(p, VENDEUR, CLIENT, "2027-009", [("Test", "1", "10", "0")], franchise=True)
        p.fill("#v_tva", "NDETVA123")
        p.click("#creer")
        check("TVA du vendeur invalide" in p.locator("#etat").inner_text(), "TVA mal formée refusée en franchise")
        # 6. XML seul
        remplir(p, VENDEUR, CLIENT, "2027-004", [("Conseil", "1", "500", "20")])
        with p.expect_download() as dl:
            p.click("#xml")
        x = SORTIE / "seul.xml"
        dl.value.save_as(x)
        check(b"urn:cen.eu:en16931:2017" in x.read_bytes(), "XML seul téléchargé")
        # 7. téléphone
        p.set_viewport_size({"width": 360, "height": 800})
        largeur = p.evaluate("document.documentElement.scrollWidth")
        check(largeur <= 360, f"pas de défilement horizontal à 360 px ({largeur})")
        p.screenshot(path=str(SORTIE / "telephone.png"), full_page=True)
        check(not console, "aucune erreur JavaScript " + "; ".join(console[:3]))
        nav.close()
    s.shutdown()
    # validations
    for f in fichiers:
        r = subprocess.run([VERAPDF, "--flavour", "3b", "--format", "text", str(f)], capture_output=True, text=True, shell=False)
        check(r.stdout.startswith("PASS"), f"veraPDF 3b {f.name} : {r.stdout.strip()[:80]}")
        r = subprocess.run(["java", "-jar", MUSTANG, "--action", "validate", "--source", str(f), "--no-notices"], capture_output=True, text=True)
        ok = 'status="invalid"' not in r.stdout and 'summary status="valid"' in r.stdout
        if not ok:
            (SORTIE / (f.stem + "_mustang.xml")).write_text(r.stdout, encoding="utf-8")
        check(ok, f"Mustang {f.name}")
    print("\n" + ("TOUT EST BON" if not ERREURS else f"{len(ERREURS)} ÉCHEC(S)"))
    return 0 if not ERREURS else 1


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:]))
