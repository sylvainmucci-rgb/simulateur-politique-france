"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const root = path.join(__dirname, "..");

function boite(search) {
  const sandbox = {
    console, Math, Date, JSON, Object, Array, Number, String, Boolean, Error,
    parseInt, parseFloat, isNaN, isFinite, URLSearchParams, location: { search: search || "?pays=fr" }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  for (const f of fs.readdirSync(path.join(root, "data")).filter(x => x.endsWith(".js"))) {
    vm.runInContext(fs.readFileSync(path.join(root, "data", f), "utf8"), sandbox, { filename: f });
  }
  vm.runInContext(fs.readFileSync(path.join(root, "moteur.js"), "utf8"), sandbox, { filename: "moteur.js" });
  vm.runInContext(fs.readFileSync(path.join(root, "app.js"), "utf8"), sandbox, { filename: "app.js" });
  return sandbox;
}
function assert(c, m) { if (!c) { console.error("ÉCHEC", m); process.exit(1); } }

const fr = boite("?pays=fr");
const M = fr.MOTEUR;
const groupes = fr.COUNTRIES.fr.politique.assemblee;
const h = M.hemicycle(groupes, { pays: "fr", mode: "vote", partiJoueur: "Renaissance", majorite: 289 });
assert(h.total === 577, "577 sièges " + h.total);
assert(h.svg.includes("289"), "barre des 289");
assert(h.svg.includes("<circle"), "sièges en SVG");
assert(h.comptes.pour > 0, "le camp du joueur vote pour");
const c493 = M.hemicycle(groupes, { pays: "fr", mode: "493", tvaDelta: 1, coupes: true, partiJoueur: "Renaissance" });
assert(c493.comptes.censure >= 289, "TVA hostile : la censure atteint 289 (" + c493.comptes.censure + ")");
const courbe = M.courbeSVG("Spread", [2.1, 2.0, 1.8], false);
assert(courbe.includes("<polyline"), "courbe SVG");
const proj = M.projectionRetraites({ age: 62.75, annuites: 43, cotisation: 100, capitalisation: 0, deficitMd: -6.6 }, { age: 64, annuites: 43, cotisation: 100, capitalisation: 0 });
assert(proj.y10 > proj.solde && proj.tension > 0, "recul de l'âge améliore le solde et tend la rue");

const SIM = fr.SIM;
SIM.nouvelle();
let S = SIM.etat();
S.silenceEvenements = true;
assert(SIM.appliquerRupture("dissolution").ok, "dissolution");
assert(S.regime.parlement === "dissous", "dissoute");
const chambre = SIM.recomposerAssemblee();
const somme = chambre.reduce((a, g) => a + g.s, 0);
assert(somme === 577, "recomposition à 577 (" + somme + ")");
assert(chambre.every(g => g.s > 0 && g.p), "groupes nommés");
assert(!SIM.appliquerRupture("dissolution").ok, "pas deux dissolutions");

SIM.nouvelle();
S = SIM.etat();
S.silenceEvenements = true;
S.e.tensionSociale = 40;
S.regime.crise = 6;
const art = SIM.appliquerRupture("article16");
assert(art.ok && S.regime.article16 && S.regime.article16Conditions === false, "article 16 sans les conditions");
assert(/conditions|menace/i.test(S.uneChapo || ""), "la une dit les conditions");
assert(!SIM.appliquerRupture("dissolution").ok, "pas de dissolution sous l'article 16");

SIM.nouvelle();
S = SIM.etat();
S.silenceEvenements = true;
assert(SIM.appliquerRupture("vie").ok && S.constituante && S.constituante.ouverte, "constituante");
S.constituante.brouillon = { scrutin: "proportionnelle", confiance: "sans493", direct: "ric" };
assert(SIM.promulguerConstituante().ok, "promulgation");
S = SIM.etat();
assert(S.regime.reglesJeu.special === null && S.regime.ric === true, "49.3 aboli et RIC");
SIM.draftInit();
S.draft.mode = "special";
assert(SIM.voter().ok === false, "le 49.3 ne passe plus");

SIM.nouvelle();
S = SIM.etat();
S.silenceEvenements = true;
const avant = S.ret.deficitMd;
const ref = SIM.appliquerRetraites({ age: 64, annuites: 43, cotisation: 100, capitalisation: 0 });
assert(ref.ok && ref.proj.y1 > avant, "la réforme améliore le solde projeté");
assert(S.effets.some(e => /retraite/i.test(e.cause) && e.semaines !== 0), "effet daté");
assert(S.uneKicker === "RETRAITES", "une des retraites");

SIM.nouvelle({ origine: "cree", nom: "Camille Test", parti: "Mouvement libre", ideologie: "gauche", role: "citoyen", traits: ["orateur"], programme: { fiscal: "hausse", social: "depenses", institutions: "reforme" }, popularite: 18 });
S = SIM.etat();
S.silenceEvenements = true;
assert(S.executif === false, "départ de zéro");
assert(SIM.voter().ok === false, "pas de budget");
assert(SIM.actionLevee().ok, "levée de fonds");
assert(SIM.actionDebat().ok, "débat");
assert(!SIM.proposerScrutin().ok, "scrutin trop tôt");
S.perso.assise = 20;
assert(SIM.proposerScrutin().ok && S.scrutin.date > S.date, "scrutin fixé");
assert(/Camille Test/.test(JSON.stringify(S.urne)), "le nom créé est sur le bulletin");

const us = boite("?pays=us");
us.SIM.nouvelle();
const U = us.SIM.etat();
assert(U.perso.nom === "Donald Trump", "nom complet hors présidentielle française");
const hUs = us.MOTEUR.hemicycle(us.COUNTRIES.us.politique.assemblee, { pays: "us", partiJoueur: "Républicains", majorite: 218 });
assert(hUs.total === 435 && hUs.svg.includes("<svg"), "hémicycle américain");
const une = us.MOTEUR.manchette(U);
assert(une.titre && une.kicker, "une américaine");

const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
assert(sw.includes("simfr-v28"), "cache v28");
console.log("Vague 2 : OK", { censure: c493.comptes.censure, solde10: proj.y10, chambres: chambre.map(g => g.p + " " + g.s).join(", ") });
