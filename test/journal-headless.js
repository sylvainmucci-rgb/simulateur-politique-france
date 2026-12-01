"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

function load(search) {
  const sandbox = {
    console, Math, Date, JSON, Object, Array, Number, String, Boolean, Error,
    parseInt, parseFloat, isNaN, isFinite, URLSearchParams, NaN, Infinity,
    location: { search: search || "" }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  const root = path.join(__dirname, "..");
  vm.runInContext(fs.readFileSync(path.join(root, "data/fr.js"), "utf8"), sandbox, { filename: "data/fr.js" });
  const prog = path.join(root, "data/programmes.js");
  if (fs.existsSync(prog)) vm.runInContext(fs.readFileSync(prog, "utf8"), sandbox, { filename: "data/programmes.js" });
  const usPath = path.join(root, "data/us.js");
  if (fs.existsSync(usPath)) vm.runInContext(fs.readFileSync(usPath, "utf8"), sandbox, { filename: "data/us.js" });
  vm.runInContext(fs.readFileSync(path.join(root, "moteur.js"), "utf8"), sandbox, { filename: "moteur.js" });
  vm.runInContext(fs.readFileSync(path.join(root, "app.js"), "utf8"), sandbox, { filename: "app.js" });
  return sandbox;
}
let echecs = 0;
function assert(c, m) { if (!c) { echecs++; console.error("ÉCHEC : " + m); throw new Error(m); } }

const sb = load();
const SIM = sb.SIM;
SIM.nouvelle();
let S = SIM.etat();
S.silenceEvenements = true;
assert(S.date === "2026-11-02", "date de départ " + S.date);
const pop0 = S.e.popularite;
const inf0 = S.e.inflation;
SIM.draftInit();
S.draft.taux.TVA = 21;
const vote = SIM.voter();
assert(vote.ok, "vote TVA");
S = SIM.etat();
const journalVote = S.journal.map(j => j.texte).join(" | ");
assert(/TVA/.test(journalVote), "journal cite la TVA : " + journalVote);
assert(/popularité/.test(journalVote) && /-\s*3/.test(journalVote.replace("−", "-")), "popularité −3 : " + journalVote);
assert(Math.abs((pop0 - 3) - S.e.popularite) < 0.05, "popularité appliquée " + S.e.popularite + " vs " + (pop0 - 3));
assert(S.effets.filter(e => !e.fait && /TVA/.test(e.cause)).length === 2, "deux échéances TVA");
assert(Math.abs(S.e.inflation - inf0) < 0.05, "l'inflation ne bouge pas le jour du vote");

SIM.avancer("semaine");
S = SIM.etat();
assert(S.date === "2026-11-09", "une semaine pile " + S.date);
assert(S.recap && S.recap.pas === "1 semaine", "récap de la semaine");

for (let i = 0; i < 4; i++) SIM.avancer("semaine");
S = SIM.etat();
assert(S.date === "2026-12-07", "cinq semaines " + S.date);
const apres4 = S.journal.map(j => j.texte).join(" | ");
assert(/TVA/.test(apres4) && /inflation/.test(apres4), "inflation différée rattachée à la TVA : " + apres4);
assert(S.effets.filter(e => e.fait && /TVA/.test(e.cause)).length >= 1, "une échéance TVA est tombée");
for (let i = 0; i < 6; i++) SIM.avancer("semaine");
S = SIM.etat();
assert(S.effets.filter(e => e.fait && /TVA/.test(e.cause)).length === 2, "les deux échéances TVA sont tombées");
assert(S.e.inflation > inf0 + 0.15, "l'inflation garde la trace de la TVA (" + S.e.inflation + " contre " + inf0 + ")");

const rec = SIM.avancer("mois");
function somme(k) {
  let s = 0;
  for (const g of rec.groupes) s += g.deltas[k] || 0;
  s += rec.residual[k] || 0;
  return s;
}
const obs = rec.apres.inflation - rec.avant.inflation;
assert(Math.abs(somme("inflation") - obs) < 0.02, "le récap explique l'inflation " + somme("inflation") + " vs " + obs);
assert(rec.lignesJournal && rec.lignesJournal.length >= 1, "lignes de récap");

SIM.nouvelle();
S = SIM.etat();
S.silenceEvenements = true;
const du = S.date;
S.effets.push({ echeance: SIM.addDays(S.date, 10), cause: "Alerte test", inflation: 0.3, important: true, fait: false, decisionDate: S.date });
const recPause = SIM.avancer("an");
S = SIM.etat();
const ecoule = Math.round((new Date(S.date) - new Date(du)) / 86400000);
assert(recPause.pause && /Alerte test/.test(recPause.pause), "pause sur l'alerte : " + recPause.pause);
assert(ecoule < 21, "le saut d'un an s'est arrêté (" + ecoule + " j)");
assert(/Alerte test/.test(S.journal.map(j => j.texte).join(" ")), "journal de l'alerte");

const sw = fs.readFileSync(path.join(__dirname, "..", "sw.js"), "utf8");
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const manifest = fs.readFileSync(path.join(__dirname, "..", "manifest.json"), "utf8");
assert(/simfr-v\d+/.test(sw) && sw.includes("data/us.js"), "cache SW");
assert(html.includes("Statecraft") && html.includes('data-pas="mois"') && html.includes('id="horloge"'), "titre et barre de temps");
assert(html.includes('data-v="prog"') && html.includes("Actu réelle") && html.includes("data/programmes.js"), "onglets programmes et actu");
assert(sw.includes("data/programmes.js") && sw.includes("data/actu.json") && sw.includes("simfr-v27") && sw.includes("og-image.png") && sw.includes("moteur.js"), "cache des programmes");
assert(fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8").includes("chargerActu()"), "l'actu se charge aussi pour une nouvelle partie");
const actuTxt = fs.readFileSync(path.join(__dirname, "..", "data/actu.json"), "utf8");
const progTxt = fs.readFileSync(path.join(__dirname, "..", "data/programmes.js"), "utf8");
assert(actuTxt.includes("la pique vise Rine") && actuTxt.includes("rine-programme-2026-11-11") && !actuTxt.includes("pique à Lisnar"), "actu : le programme et la pique sont ceux de Rine");
assert(progTxt.includes("Teddy Rine") && progTxt.includes("rine-travail") && !progTxt.includes("lisnar-travail"), "programmes : Rine a le paquet social");
assert(manifest.includes("Statecraft") && manifest.includes("Élysée"), "manifest");
const us = load("?pays=us");
us.SIM.nouvelle();
const U = us.SIM.etat();
U.silenceEvenements = true;
assert(U.paysId === "us", "pays us");
assert(us.COUNTRIES.us.politique.assemblee[0].s === 219, "Chambre 219");
assert(us.COUNTRIES.us.politique.senat.groupes[0].s === 53, "Sénat 53");
assert(JSON.stringify(us.COUNTRIES.us.candidats).includes("Donald Trump"), "Trump en toutes lettres");
assert(!JSON.stringify(us.COUNTRIES.us).includes("Trum\""), "plus de troncature américaine");
us.SIM.draftInit();
U.draft.mode = "special";
const voteUs = us.SIM.voter();
assert(voteUs.ok, "réconciliation US");
U.texteHostile = { titre: "Projet hostile du Congrès", effet: { popularite: -4 }, echeance: "2026-11-20" };
const popAvant = U.e.popularite;
us.SIM.resoudreSpecial({ type: "veto" }, { voix: 235, cc: [] });
assert(!us.SIM.etat().texteHostile, "le veto bloque le texte du Congrès");
assert(Math.abs(us.SIM.etat().e.popularite - popAvant) < 0.05, "le texte vetoé ne s'applique pas");
SIM.nouvelle();
S = SIM.etat();
S.silenceEvenements = true;
const actu = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data/actu.json"), "utf8"));
assert(actu.every(it => it.date && it.evenement && it.resume && it.source && Array.isArray(it.propositions)), "actu.json complet");
SIM.integrerActu(actu);
S = SIM.etat();
assert(Math.abs((S.biaisSondages.LFI || 0) - 0.4) < 0.01, "biais LFI déjà daté " + S.biaisSondages.LFI);
assert(Math.abs((S.biaisSondages.RN || 0) + 0.4) < 0.01, "biais RN déjà daté " + S.biaisSondages.RN);
assert(Math.abs(S.e.popularite - (24 - 0.3)) < 0.05, "popularité du contre-budget " + S.e.popularite);
const popSmic = S.e.popularite;
const appl = SIM.appliquerProgramme("lfi-smic");
assert(appl.ok, "mesure LFI appliquée");
S = SIM.etat();
assert(Math.abs(S.e.popularite - (popSmic + 3)) < 0.05, "popularité du SMIC " + S.e.popularite);
assert(/LFI/.test(S.journal[0].texte) && /SMIC/.test(S.journal[0].texte), "journal du programme : " + S.journal[0].texte);
assert(S.effets.some(e => !e.fait && /SMIC/.test(e.cause)), "effet différé du SMIC");
assert(!SIM.appliquerProgramme("lfi-smic").ok, "pas de double application");
SIM.avancer("semaine");
S = SIM.etat();
assert(S.date === "2026-11-09", "semaine après actu " + S.date);
assert(S.biaisSondages.LFI > 2.5, "Bourget et le livre bougent LFI " + S.biaisSondages.LFI);
const baseLfi = sb.COUNTRIES.fr.candidats2027.find(c => c.p === "LFI").base;
assert(baseLfi + S.biaisSondages.LFI > baseLfi + 2, "les intentions LFI intègrent l'actu");
const prim = SIM.choisirPrimaire(true);
assert(prim.ok && S.primaire === "oui" && S.biaisSondages.LR > 0, "primaire : participer bouge LR");
assert(!SIM.choisirPrimaire(false).ok, "primaire déjà choisie");
assert(sb.PROGRAMMES.fr.some(p => p.candidat === "Bruno Le Maire" && p.mesures.some(m => m.faisable.verdict === "Bloqué")), "programme Le Maire");
const depAvant = S.dep.autres;
const retAvant = S.dep.retraites;
S.date = "2026-12-01";
SIM.integrerActu(actu);
S = SIM.etat();
assert(S.smicNet === 1502, "Smic net au 1er décembre " + S.smicNet);
assert(Math.abs(S.smic - 1867.02) < 0.01, "le brut de décembre n'est pas inventé");
assert(S.dep.autres >= depAvant + 1 - 0.01, "dépense +1 Md€ " + S.dep.autres);
assert(S.dep.retraites >= retAvant + 4 - 0.01, "désindexation : +4 Md€ " + S.dep.retraites);
assert(actu.some(it => it.id === "philippe-reunion-2026-11-16"), "actu Philipp");
assert(sb.PROGRAMMES.fr.some(p => (p.mesures || []).some(m => m.id === "rn-retraites" && m.faisable.verdict === "Difficile" && /quinzaine/i.test(m.cout))), "retraites RN : quinzaine de milliards");
assert(sb.PROGRAMMES.fr.some(p => (p.mesures || []).some(m => m.id === "epr-csg" && m.faisable.verdict === "Infaisable")), "CSG infaisable");
assert(!JSON.stringify(sb.COUNTRIES.fr.candidats2027).includes("Villepin"), "Villepin n'est pas un candidat déclaré");
assert(sb.PROGRAMMES.fr.some(p => (p.mesures || []).some(m => m.id === "lfi-donbass" && m.faisable.verdict === "Infaisable")), "Donbass infaisable");
const plf = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data/actu.json"), "utf8")).find(x => x.id === "plfss-senat-2026-11-12");
assert(plf && plf.differe[0].echeance === "2027-04-01" && plf.differe[0].dRec === 3.7, "article 7 daté au 1er avril");
console.log("Journal et temps : OK");
console.log(JSON.stringify({ date: S.date, pause: recPause.pause, inflationApresTVA: inf0 }, null, 2));
