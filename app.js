"use strict";
/* Statecraft — pas de temps hebdomadaire, journal des conséquences.
   Le DOM n'est branché que dans le navigateur : node test/journal-headless.js rejoue le moteur. */
const isBrowser = typeof document !== "undefined";
const $ = s => (isBrowser ? document.querySelector(s) : null);
const f1 = x => (Math.round(x * 10) / 10).toLocaleString("fr-FR");
const f0 = x => Math.round(x).toLocaleString("fr-FR");
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const rnd = (a, b) => a + Math.random() * (b - a);
const esc = s => String(s ?? "").replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
const KEY_FR = "simfr_save_v2";
const DEBUT = "2026-11-02";
const MISSIONS = { retraites: "Retraites", sante: "Santé", education: "Éducation", defense: "Défense", energie: "Énergie", emploi: "Emploi", securite: "Sécurité", collectivites: "Collectivités", autres: "Autres missions" };
const PHOTO_KEYS = ["inflation", "popularite", "chomage", "croissance", "deficitPct", "dettePct", "oat10", "tensionSociale", "confianceMarches"];
const NOMS = { inflation: "inflation", popularite: "popularité", chomage: "chômage", croissance: "croissance", deficitPct: "déficit", dettePct: "dette", oat10: "OAT", tensionSociale: "tension", confianceMarches: "confiance des marchés" };

function tablePays() { return typeof COUNTRIES !== "undefined" ? COUNTRIES : window.COUNTRIES; }
function idDemande() {
  try {
    const q = new URLSearchParams(location.search).get("pays");
    if (q) return q;
  } catch (e) {}
  return isBrowser ? null : "fr";
}
let D = tablePays()[idDemande() || "fr"] || tablePays().fr;
function cleSauvegarde() { return !D || D.id === "fr" || !D.id ? KEY_FR : "statecraft_" + D.id + "_v1"; }
function regles() {
  const base = (D && D.regles) || { seuilVote: 200, seuilCensure: 170, special: { type: "493", label: "Engager le 49.3" }, garde: "Conseil constitutionnel", rejet: "Le 49.3 reste possible." };
  const extra = S && S.regime && S.regime.reglesJeu;
  if (!extra) return base;
  const special = extra.special === null ? { type: "aucun", label: "49.3 aboli" } : (extra.special || base.special);
  return Object.assign({}, base, extra, { special });
}
function monnaie() { return (D && D.monnaie) || { unite: "Md€", taux: "OAT 10 ans", tauxCourt: "OAT", banque: "BCE" }; }
function candidatsActifs() {
  if (S && S.urne && S.urne.length) return S.urne;
  return (D && (D.candidats || D.candidats2027)) || [];
}
function scrutinCourant() {
  if (S && S.scrutin && S.scrutin.date) return S.scrutin;
  return (D && D.election) || { date: "2027-04-12", label: "Élection", type: "presidentielle" };
}
function dateElection() { return scrutinCourant().date || "2027-04-12"; }
const TYPE_REGIME = { fr: "semi", us: "presidentiel", ru: "presidentiel", br: "presidentiel", il: "parlementaire", ir: "guide", cn: "parti", de: "parlementaire", gb: "parlementaire", in: "parlementaire", it: "parlementaire", jp: "parlementaire", ca: "parlementaire", mx: "presidentiel", es: "parlementaire", tr: "presidentiel" };
function typeRegime() {
  if (D && D.institutions && D.institutions.type) return D.institutions.type;
  return TYPE_REGIME[D && D.id] || "parlementaire";
}
function idsPays() {
  const t = tablePays() || {};
  const ordre = (typeof CARRIERE !== "undefined" && CARRIERE.ordre) || ["us", "gb", "ru", "br", "il", "ir", "de", "cn", "in", "fr"];
  const ids = ordre.filter(id => t[id]);
  Object.keys(t).forEach(id => { if (ids.indexOf(id) < 0) ids.push(id); });
  return ids;
}
function nomIndic(k) { if (k === "oat10") return monnaie().tauxCourt || monnaie().taux; return NOMS[k] || k; }

let S = null, view = "dash", timer = null, enCreation = false;

function parseDate(iso) { const [y, m, d] = iso.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); }
function isoDate(d) { return d.toISOString().slice(0, 10); }
function addDays(iso, n) { const d = parseDate(iso); d.setUTCDate(d.getUTCDate() + n); return isoDate(d); }
function addMonths(iso, n) {
  const d = parseDate(iso); const jour = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + n);
  if (d.getUTCDate() < jour) d.setUTCDate(0);
  return isoDate(d);
}
function joursEntre(a, b) { return Math.round((parseDate(b) - parseDate(a)) / 86400000); }
function fmtDate(iso) { return parseDate(iso).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }); }
function fmtCourt(iso) { return parseDate(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }); }
const fage = a => `${Math.floor(a)} ans ${Math.round((a % 1) * 12)} mois`;
const totRec = () => Object.values(S.rec).reduce((a, b) => a + b, 0);
const totDep = () => Object.values(S.dep).reduce((a, b) => a + b, 0);

function photo() {
  const o = {};
  for (const k of PHOTO_KEYS) o[k] = S.e[k];
  return o;
}
function fmtDelta(k, v) {
  if (Math.abs(v) < 0.05) return "";
  const nom = nomIndic(k);
  return `${nom} ${v > 0 ? "+" : ""}${f1(v)} pt`;
}
function formaterLigne(cause, deltas, decisionDate) {
  const parts = [];
  for (const k of PHOTO_KEYS) if (deltas && deltas[k]) { const t = fmtDelta(k, deltas[k]); if (t) parts.push(t); }
  if (!parts.length) return "";
  const quand = decisionDate && decisionDate !== S.date ? ` — décision du ${fmtCourt(decisionDate)}` : "";
  return `${cause}${quand} → ${parts.join(", ")}`;
}
function ajouterDans(cible, src) {
  for (const k of Object.keys(src || {})) cible[k] = (cible[k] || 0) + src[k];
}
function majSolde() {
  const solde = totRec() - totDep();
  S.e.deficitPct = clamp(-solde / S.e.pibMd * 100, -4, 18);
}
function log(t, c, reactions) {
  S.news.unshift({ d: fmtCourt(S.date), t: String(t), c: c || "", reactions: reactions || [] });
  if (S.news.length > 200) S.news.length = 200;
}
function snap() {
  const h = S.hist, e = S.e;
  h.balance = h.balance || []; h.spread = h.spread || [];
  h.pib.push(e.croissance); h.chomage.push(e.chomage); h.inflation.push(e.inflation);
  h.dette.push(e.dettePct); h.oat.push(e.oat10); h.deficit.push(e.deficitPct); h.pop.push(e.popularite);
  h.balance.push(e.balanceMd || 0); h.spread.push(e.spread != null ? e.spread : (e.oat10 - (e.bund10 || 0)));
  for (const k of Object.keys(h)) if (h[k].length > 400) h[k] = h[k].slice(-400);
}
function syncCalendrier() {
  S.annee = +S.date.slice(0, 4);
  S.tri = Math.floor((+S.date.slice(5, 7) - 1) / 3) + 1;
}
function assurerAgregats() {
  if (!S || !S.e) return;
  if (S.e.balanceMd == null) S.e.balanceMd = (D.eco && D.eco.balanceMd != null) ? D.eco.balanceMd : 0;
  if (S.e.bund10 == null) S.e.bund10 = (D.eco && D.eco.bund10 != null) ? D.eco.bund10 : 0;
  S.e.spread = S.e.oat10 - S.e.bund10;
  if (!S.e.perspective && typeof MOTEUR !== "undefined") S.e.perspective = MOTEUR.perspectiveDe(S.e);
  if (!S.e.perspective) S.e.perspective = "stable";
  if (S.ret) {
    if (S.ret.annuites == null) S.ret.annuites = D.id === "fr" ? 43 : 40;
    if (S.ret.cotisation == null) S.ret.cotisation = 100;
    if (S.ret.capitalisation == null) S.ret.capitalisation = 0;
    if (S.ret.deficitMd == null) S.ret.deficitMd = D.id === "fr" ? -6.6 : -4;
  }
  S.hist = S.hist || {};
  S.hist.balance = S.hist.balance || [];
  S.hist.spread = S.hist.spread || [];
}

let actuChargee = null;
function chargerActu() {
  if (typeof fetch !== "function") return;
  const url = (typeof location !== "undefined" && location.href) ? new URL("data/actu.json", location.href).href : "data/actu.json";
  fetch(url).then(r => r.ok ? r.json() : []).then(j => {
    actuChargee = Array.isArray(j) ? j : [];
    if (S) integrerActu(actuChargee);
  }).catch(() => {});
}
function nouvelle(perso) {
  const actuInit = actuChargee || [];
  S = {
    date: DEBUT, annee: D.debut.annee, tri: D.debut.trimestre, tour: 0,
    e: { ...D.eco }, taux: { ...D.taux }, dep: { ...D.depenses }, rec: { ...D.recettes },
    ret: { ...(D.retraites || { ageLegal: 64, ratioCotRet: 1.5, deficitMd: 0, pensionMoy: 0 }) }, smic: (D.smic && D.smic.brutMensuel) || 0, smicNet: (D.smic && D.smic.netMensuel) || 0,
    contraintes: D.contraintes ? JSON.parse(JSON.stringify(D.contraintes)) : null, texteHostile: null, paysId: D.id || "fr",
    effets: [], journal: [], news: [], recap: null,
    biaisSondages: {}, programmesAppliques: [], actu: actuInit, actuAppliquee: {},
    hist: { pib: [], chomage: [], inflation: [], dette: [], oat: [], deficit: [], pop: [], balance: [], spread: [] },
    n493: 0, greve: 0, soutien: D.politique.soutienBase, bce: 2.0,
    fini: false, elu: null, draft: null, flexUE: 0, bouclier: false,
    vitesse: 2, lecture: false, numDecision: 0,
    regime: regimeInitial()
  };
  log(D.intro || "Vous prenez vos fonctions. Chaque décision laissera une ligne au journal, et chaque pas de temps un récapitulatif.", "neg");
  try {
    if (isBrowser) {
      const q = new URLSearchParams(location.search);
      if (q.get("rapide") === "1") S.rapideJusqua = addMonths(DEBUT, 12);
      const defi = q.get("defi");
      if (defi === "deficit" || defi === "rue" || defi === "spread" || defi === "censure") S.defi = defi;
    }
  } catch (e) {}
  poserPerso(perso || persoIncumbent());
  appliquerActuJusqua();
  assurerAgregats();
  S.base = { deficitPct: S.e.deficitPct, dettePct: S.e.dettePct, chomage: S.e.chomage, croissance: S.e.croissance, popularite: S.e.popularite, inflation: S.e.inflation, balanceMd: S.e.balanceMd };
  snap();
  if (isBrowser) { sauver(true); render(); }
  return S;
}

/* ---------- Décisions : effets immédiats et différés, rattachés à une cause ---------- */
function regimeInitial() {
  const t = typeRegime();
  const constitution = t === "semi" ? "V" : (t === "presidentiel" ? "présidentiel" : t === "parlementaire" ? "parlementaire" : t === "guide" ? "Guide" : t === "parti" ? "parti" : t);
  return { parlement: "normal", decrets: false, article16: false, ordonnances: false, constitution, ric: false, votations: false, proportionnelle: false, senat: t !== "parti", euro: t === "semi" || (D && D.monnaie && D.monnaie.banque === "BCE"), ue: t === "semi" || (D && D.monnaie && D.monnaie.banque === "BCE"), revision: null, democratieLocale: false, coup: 4, crise: 6, sanctions: 0, semaines16: 0, derniereDissolution: null };
}
function assurerRegime() { if (S && !S.regime) S.regime = regimeInitial(); }
function appliquerRupture(id) {
  if (S.executif === false) {
    log("Sans l'exécutif, une rupture de régime n'est pas à votre main. La carrière passe par la campagne et les élections.", "neg");
    if (isBrowser) render();
    return { ok: false, raison: "sans exécutif" };
  }
  assurerRegime();
  const r = (D.ruptures || []).find(x => x.id === id);
  if (!r) return { ok: false, raison: "Option inconnue." };
  const G = S.regime;
  if (id === "dissolution") {
    if (G.article16) return echecRupture(r, "Le Conseil constitutionnel le rappelle : l'article 16 interdit la dissolution.");
    if (G.derniereDissolution && joursEntre(G.derniereDissolution, S.date) < 365) return echecRupture(r, "L'article 12 interdit une nouvelle dissolution dans l'année.");
  }
  if (id === "lever16" && !G.article16) return echecRupture(r, "L'article 16 n'est pas en vigueur.");
  if (id === "retablir" && G.parlement === "normal" && !G.decrets) return echecRupture(r, "Le Parlement siège déjà.");
  if (id === "ordonnances" && S.soutien < 180) return echecRupture(r, "L'Assemblée refuse l'habilitation de l'article 38.");
  if (id === "revision-congres" && S.soutien < 240) return echecRupture(r, "Le Congrès n'a pas les trois cinquièmes. Le Sénat a suffi à bloquer.");
  if (id === "revision-referendum" && S.e.popularite < 40) {
    appliquerEffet({ popularite: -5, tensionSociale: 8 }, {});
    G.crise = clamp(G.crise + 8, 0, 100);
    return echecRupture(r, "Le référendum de révision est perdu. La Constitution ne change pas.");
  }
  if ((id === "ric" || id === "vie" || id === "senat") && !G.revision && G.constitution === "V") {
    G.coup = clamp(G.coup + 8, 0, 100);
    log("Le Conseil constitutionnel et le Conseil d'État constatent que l'article 89 n'a pas été suivi. L'acte est tout de même posé dans le scénario : le risque de crise monte.", "neg");
  }
  const deltas = {};
  appliquerEffet(r.immediat, deltas);
  G.coup = clamp(G.coup + (r.coup || 0), 0, 100);
  G.crise = clamp(G.crise + (r.crise || 0), 0, 100);
  G.sanctions = clamp(G.sanctions + (r.sanctions || 0), 0, 100);
  if (!S.contraintes) S.contraintes = {};
  if (r.sanctions) S.contraintes.sanctions = { niveau: G.sanctions, label: "Sanctions et isolement" };
  for (const df of r.differe || []) S.effets.push({ ...df, echeance: addDays(S.date, df.semaines * 7), cause: r.label, decisionDate: S.date, fait: false, important: true });
  if (r.flags) {
    if (r.flags.parlement) G.parlement = r.flags.parlement;
    ["decrets", "article16", "ordonnances", "ric", "votations", "proportionnelle", "senat", "euro", "ue", "democratieLocale"].forEach(k => { if (r.flags[k] !== undefined) G[k] = r.flags[k]; });
    if (r.flags.constitution) G.constitution = r.flags.constitution;
    if (r.flags.revision) G.revision = r.flags.revision;
  }
  if (id === "dissolution") {
    G.derniereDissolution = S.date;
    S.bonusLegislatif = 0;
    S.effets.push({ echeance: addDays(S.date, 28), cause: "Législatives après dissolution", decisionDate: S.date, fait: false, important: true, legislatives: true });
    poserUne("DISSOLUTION", "L'Assemblée est dissoute", "Article 12. Pas de nouvelle dissolution dans l'année, et aucune sous l'article 16. Le scrutin recomposera les groupes.");
  }
  if (id === "article16") {
    const menace = S.e.tensionSociale >= 68 || G.crise >= 35;
    G.article16Conditions = menace;
    if (!menace) {
      appliquerEffet({ popularite: -4, confianceMarches: -6, tensionSociale: 6 }, deltas);
      G.crise = clamp(G.crise + 10, 0, 100);
      G.sanctions = clamp(G.sanctions + 6, 0, 100);
    }
    poserUne("ARTICLE 16", menace ? "L'exception est ouverte" : "L'article 16 sans la menace grave", menace ? "Le Conseil constitutionnel est consulté. Il statue d'office après soixante jours. La dissolution est interdite." : "Menace grave et immédiate, et interruption des pouvoirs publics : les deux conditions manquent. La rue, le Conseil et les partenaires européens réagissent.");
  }
  if (id === "vie") {
    S.constituante = { ouverte: true, brouillon: { scrutin: "proportionnelle", confiance: "sans493", direct: "ric" } };
    poserUne("VIe RÉPUBLIQUE", "L'Assemblée constituante est ouverte", "Trois choix changent le vote : le scrutin, la confiance, le référendum. Tant qu'ils ne sont pas promulgués, l'ancien 49.3 existe encore.");
  }
  if (id === "ric" || id === "votations") {
    poserUne(id === "ric" ? "RIC" : "VOTATIONS", id === "ric" ? "Le référendum d'initiative est dans le jeu" : "Des votations régulières s'installent", "Chaque texte soumis au peuple bouge la popularité, la tension et la confiance des marchés. Le Parlement encaisse le résultat.");
  }
  if (id === "proportionnelle") S.soutien = Math.round(clamp(Math.min(S.soutien, 210), 120, 260));
  if (id === "euro" || id === "frexit") {
    if (!S.contraintes.change) S.contraintes.change = { indice: 100, depart: 100, fragile: true, label: "Indice du change (100 = euro)" };
    S.contraintes.change.fragile = true;
  }
  const qui = (r.opposants || []).length ? ` S'y opposent : ${(r.opposants || []).join(", ")}.` : "";
  const texte = (formaterLigne(r.label, deltas) || r.label) + qui + ` Risque de crise ${f0(G.crise)}, risque de rupture d'appareil ${f0(G.coup)}, sanctions ${f0(G.sanctions)}.`;
  S.journal.unshift({ date: S.date, texte, statut: "régime", prevus: (r.opposants || []).map(o => "Opposition : " + o), decisionDate: S.date });
  log(texte, (r.coup || 0) > 8 ? "neg" : "", (r.opposants || []).slice(0, 4).map(o => ({ qui: o, texte: "« Nous contestons la procédure, pas seulement le fond. »" })));
  S.recap = { du: S.date, au: S.date, pas: "régime", pause: (r.coup || 0) >= 18 ? "Crise de régime ouverte" : null, titre: "Décision de régime", lignes: [{ dejaFormate: true, cause: texte, prevus: r.opposants || [] }], residual: {}, avant: photo(), apres: photo(), decision: true };
  if (isBrowser) render();
  return { ok: true, regime: G };
}
function echecRupture(r, raison) {
  log(`${r.label} : ${raison}`, "neg", [{ qui: "Conseil constitutionnel", texte: "« La compétence existe. Les conditions, non. »" }]);
  S.journal.unshift({ date: S.date, texte: `${r.label} bloqué → ${raison}`, statut: "régime", prevus: r.opposants || [], decisionDate: S.date });
  if (isBrowser) render();
  return { ok: false, raison };
}
function pasRegime(q, sac) {
  if (!S.regime) return;
  const G = S.regime;
  if (G.article16) {
    G.semaines16 += q * 13;
    G.crise = clamp(G.crise + 1.2 * q * 13, 0, 100);
    S.e.confianceMarches = clamp(S.e.confianceMarches - 0.35 * q * 13, 0, 100);
    if (G.semaines16 > 8 && !G.avertissement16) {
      G.avertissement16 = true;
      sac.push({ cause: "Conseil constitutionnel", statut: "échéance", deltas: {}, important: true, texte: "Soixante jours d'article 16 : le Conseil constitutionnel statue d'office. Maintenir l'exception sans menace grave aggrave la crise." });
    }
  } else G.semaines16 = 0;
  if (G.parlement === "suspendu") G.coup = clamp(G.coup + 2.2 * q * 13, 0, 100);
  if (G.decrets) G.coup = clamp(G.coup + 1.1 * q * 13, 0, 100);
  if (!G.ue) {
    G.sanctions = clamp(G.sanctions + 0.4 * q * 13, 0, 100);
    S.e.croissance = clamp(S.e.croissance - 0.08 * q * 13, -6, 8);
  }
  if (!G.euro) S.e.inflation = clamp(S.e.inflation + 0.12 * q * 13, -1, 40);
  if (G.votations && S.tour % 12 === 0 && S.tour > 0) {
    const sens = S.e.tensionSociale > 55 ? -1 : 1;
    appliquerEffet({ popularite: sens * 1.5, confianceMarches: -1 }, {});
    sac.push({ cause: "Votation", statut: "échéance", deltas: { popularite: sens * 1.5, confianceMarches: -1 }, important: false, texte: "Une initiative populaire est votée. Les marchés lisent l'incertitude, pas seulement le résultat." });
  }
  if (!S.silenceEvenements && G.coup > 62 && Math.random() < G.coup / 800) {
    const deltas = {};
    appliquerEffet({ popularite: -8, confianceMarches: -10, tensionSociale: 12 }, deltas);
    S.soutien = Math.round(clamp(S.soutien - 25, 80, 400));
    G.crise = clamp(G.crise + 15, 0, 100);
    const texte = "Crise de régime : une partie de l'appareil d'État, de la presse et de la rue ne reconnaît plus l'ordre donné. Ce n'est pas un mode d'emploi, c'est la facture.";
    sac.push({ cause: "Crise de régime", statut: "événement", deltas, important: true, texte });
    if (G.coup > 90) {
      S.fini = true;
      sac.push({ cause: "Effondrement des institutions", statut: "événement", deltas: {}, important: true, texte: "Le régime ne tient plus. La partie s'arrête." });
    }
  }
}
function draftInit() {
  S.draft = {
    taux: { ...S.taux },
    dep: Object.fromEntries(Object.keys(S.dep).filter(k => k !== "interets").map(k => [k, 0])),
    age: S.ret.ageLegal, smic: 0, mode: "vote"
  };
}
function analyse(d) {
  const r = { dRec: 0, dDep: 0, soutienG: 0, soutienD: 0, cc: [], alertes: [], greve: 0, inflation: 0 };
  const t = d.taux;
  r.dRec += (t.IR - S.taux.IR) / 100 * S.rec.IR * 0.85;
  r.dRec += (t.TVA - S.taux.TVA) * 10.5 * 0.95;
  r.dRec += (t.IS - S.taux.IS) * 2.3 * 0.8;
  r.dRec += (t.CSG - S.taux.CSG) * 15.5;
  r.inflation += (t.TVA - S.taux.TVA) * 0.4 + d.smic * 0.05;
  r.soutienG += (t.IR - S.taux.IR) * 0.6 + (t.IS - S.taux.IS) * 3 - (t.TVA - S.taux.TVA) * 8 - (t.CSG - S.taux.CSG) * 5;
  r.soutienD -= (t.IR - S.taux.IR) * 0.8 + (t.IS - S.taux.IS) * 4 + (t.TVA - S.taux.TVA) * 6 + (t.CSG - S.taux.CSG) * 4;
  for (const k in d.dep) {
    const v = S.dep[k] * d.dep[k] / 100;
    r.dDep += v;
    r.soutienG += d.dep[k] * (k === "defense" || k === "securite" ? -0.3 : 1.2);
    r.soutienD += d.dep[k] * (k === "defense" || k === "securite" ? 1.2 : -0.4);
    if (d.dep[k] < -3 && (k === "sante" || k === "education")) r.greve += 8;
  }
  const da = d.age - S.ret.ageLegal;
  if (da) { r.dDep -= da * 32; r.soutienG -= da * 50; r.soutienD += da * 8; r.greve += Math.max(0, da) * 25; }
  r.dDep += d.smic * 0.9;
  r.soutienG += d.smic * 4; r.soutienD -= d.smic * 2;
  const pl = regles().plafonds || { IR: 150, TVA: 25, age: true };
  if (pl.IR && t.IR > pl.IR) r.cc.push(regles().texteIR || "Hausse du barème trop forte pour le contrôle constitutionnel du pays.");
  if (pl.TVA && t.TVA > pl.TVA) r.cc.push(regles().texteTVA || "Taux de taxe sur la consommation au-delà du plafond du modèle.");
  if (pl.age !== false && (d.age > 67 || d.age < 60)) r.cc.push("Âge légal hors de 60–67 ans : irréaliste dans ce modèle.");
  if (pl.age !== false && Math.abs(da) > 2) r.cc.push("Variation de l'âge supérieure à 2 ans d'un coup.");
  if (d.smic > 10) r.alertes.push("Coup de pouce salarial supérieur à 10 % : choc sur l'emploi peu qualifié.");
  for (const lr of regles().lignesRouges || []) {
    if (lr.dep && d.dep[lr.dep] < lr.min) r.cc.push(lr.label);
    if (lr.taux && (d.taux[lr.taux] - S.taux[lr.taux]) > lr.maxHausse) r.cc.push(lr.label);
  }
  const g = clamp(r.soutienG, -60, 60), dr = clamp(r.soutienD, -60, 60);
  r.voix = Math.round(clamp(S.soutien + (g > 0 ? g * 1.2 : g * 0.3) + (dr > 0 ? dr : dr * 0.5), 120, 420));
  r.solde = r.dRec - r.dDep;
  r.populariteTVA = -(t.TVA - S.taux.TVA) * 3;
  if (regles().soldePlancher != null && r.solde < regles().soldePlancher) r.cc.push(regles().texteSolde || "La règle budgétaire bloque un creusement de cette ampleur.");
  return r;
}
function appliquerEffet(e, deltas) {
  if (!e) return;
  const def0 = S.e.deficitPct;
  let budget = false;
  if (e.dRec) {
    budget = true;
    if (e.recKey && S.rec[e.recKey] != null) S.rec[e.recKey] += e.dRec;
    else { const t = totRec() || 1; for (const k in S.rec) S.rec[k] += e.dRec * S.rec[k] / t; }
  }
  if (e.depMission) {
    budget = true;
    for (const k in e.depMission) if (S.dep[k] != null) S.dep[k] += e.depMission[k];
  }
  if (budget) {
    majSolde();
    deltas.deficitPct = (deltas.deficitPct || 0) + (S.e.deficitPct - def0);
  }
  const map = { inflation: "inflation", popularite: "popularite", chomage: "chomage", croissance: "croissance", tensionSociale: "tensionSociale", confianceMarches: "confianceMarches" };
  for (const champ of Object.keys(map)) {
    if (!e[champ]) continue;
    const k = map[champ];
    if (k === "inflation") S.e.inflation = clamp(S.e.inflation + e[champ], -1, 15);
    else if (k === "popularite") S.e.popularite = clamp(S.e.popularite + e[champ], 5, 75);
    else if (k === "chomage") S.e.chomage = clamp(S.e.chomage + e[champ], 3, 20);
    else if (k === "croissance") S.e.croissance = clamp(S.e.croissance + e[champ], -6, 8);
    else if (k === "tensionSociale") S.e.tensionSociale = clamp(S.e.tensionSociale + e[champ], 0, 100);
    else if (k === "confianceMarches") S.e.confianceMarches = clamp(S.e.confianceMarches + e[champ], 0, 100);
    deltas[k] = (deltas[k] || 0) + e[champ];
  }
  if (e.smicNet) S.smicNet = e.smicNet;
  if (e.smicBrut) S.smic = e.smicBrut;
  if (e.greve) S.greve = clamp(S.greve + e.greve, 0, 100);
  if (e.bce) S.bce = clamp(S.bce + e.bce, 0, 5);
  if (e.soutien) S.soutien = Math.round(clamp(S.soutien + e.soutien, 80, 400));
}
function apercuDiffere(e) {
  const b = [];
  for (const k of ["inflation", "popularite", "chomage", "croissance", "tensionSociale", "confianceMarches"]) if (e[k]) { const t = fmtDelta(k, e[k]); if (t) b.push(t); }
  if (e.dRec) b.push(`recettes ${e.dRec > 0 ? "+" : ""}${f1(e.dRec)} Md€/an`);
  if (e.depMission) {
    const s = Object.entries(e.depMission).map(([k, v]) => `${MISSIONS[k] || k} ${v > 0 ? "+" : ""}${f1(v)} Md€`).join(", ");
    if (s) b.push(s);
  }
  return b.join(", ") || "effet budgétaire";
}
function appliquerClause(c) {
  S.numDecision = (S.numDecision || 0) + 1;
  const deltas = {};
  appliquerEffet(c.immediat, deltas);
  const prevus = [];
  for (const df of c.differe || []) {
    const echeance = addDays(S.date, df.semaines * 7);
    S.effets.push({ ...df, echeance, cause: c.cause, decisionDate: S.date, fait: false, important: !!c.importantDiffere, num: S.numDecision });
    prevus.push(`${fmtCourt(echeance)} → ${apercuDiffere(df)}`);
  }
  const texte = formaterLigne(c.cause, deltas) || `${c.cause} → pas d'effet immédiat sur les indicateurs`;
  S.journal.unshift({ date: S.date, texte, statut: "immédiat", prevus, decisionDate: S.date, num: S.numDecision });
  if (S.journal.length > 300) S.journal.length = 300;
  log(texte, (deltas.popularite || 0) < -0.05 ? "neg" : (deltas.popularite || 0) > 0.05 ? "pos" : "", c.reactions || []);
  if (prevus.length) log(`Effet différé programmé. ${c.cause} : ${prevus.join(" ; ")}.`, "");
  return { texte, prevus, deltas };
}
function clausesDuTexte(d) {
  const cs = [];
  const tva = d.taux.TVA - S.taux.TVA;
  if (Math.abs(tva) >= 0.05) {
    const mot = tva > 0 ? "Hausse de la TVA" : "Baisse de la TVA";
    cs.push({
      cause: `${mot} (${f1(S.taux.TVA)} % → ${f1(d.taux.TVA)} %)`,
      immediat: { popularite: -tva * 3, tensionSociale: tva * 2 },
      differe: [
        { semaines: 4, inflation: tva * 0.2, dRec: tva * 10.5 * 0.95 * 0.5, recKey: "TVA" },
        { semaines: 8, inflation: tva * 0.2, dRec: tva * 10.5 * 0.95 * 0.5, recKey: "TVA" }
      ],
      reactions: tva > 0 ? [
        { qui: "UFC-Que choisir", texte: "« Un point de TVA se voit dans le panier avant d'apparaître dans les salaires. »" },
        { qui: "Medef", texte: "« La TVA élargit l'assiette. Elle freine aussi la consommation, avec quelques semaines de décalage. »" }
      ] : [
        { qui: "Associations de consommateurs", texte: "« La baisse mettra un à deux mois à arriver sur les étiquettes. »" }
      ]
    });
  }
  const ir = d.taux.IR - S.taux.IR;
  if (Math.abs(ir) >= 1) {
    const dRec = ir / 100 * S.rec.IR * 0.85;
    cs.push({
      cause: `${ir > 0 ? "Barème de l'IR relevé" : "Barème de l'IR allégé"} (${S.taux.IR} → ${d.taux.IR})`,
      immediat: { popularite: -ir * 0.05, tensionSociale: ir * 0.03 },
      differe: [{ semaines: 8, dRec, recKey: "IR", croissance: -dRec / S.e.pibMd * 100 * 0.35 }],
      reactions: [{ qui: ir > 0 ? "Syndicats de cadres" : "Médian des contribuables", texte: ir > 0 ? "« Le prélèvement à la source bougera au prochain taux, pas demain matin. »" : "« L'allègement se verra sur la fiche de paie, pas sur le déficit du mois. »" }]
    });
  }
  const is = d.taux.IS - S.taux.IS;
  if (Math.abs(is) >= 0.05) {
    const dRec = is * 2.3 * 0.8;
    cs.push({
      cause: `${is > 0 ? "Hausse de l'impôt sur les sociétés" : "Baisse de l'impôt sur les sociétés"} (${f1(S.taux.IS)} % → ${f1(d.taux.IS)} %)`,
      immediat: { confianceMarches: -is * 0.4 },
      differe: [{ semaines: 12, dRec, recKey: "IS", croissance: -dRec / S.e.pibMd * 100 * 0.3 }],
      reactions: [{ qui: "Medef", texte: is > 0 ? "« L'investissement réagit avec un ou deux trimestres de retard. »" : "« Le signal est reçu. Les projets ne démarrent pas le jour du vote. »" }]
    });
  }
  const csg = d.taux.CSG - S.taux.CSG;
  if (Math.abs(csg) >= 0.05) {
    const dRec = csg * 15.5;
    cs.push({
      cause: `${csg > 0 ? "Hausse de la CSG" : "Baisse de la CSG"} (${f1(S.taux.CSG)} % → ${f1(d.taux.CSG)} %)`,
      immediat: { popularite: -csg * 2.5, tensionSociale: csg * 1.5 },
      differe: [{ semaines: 4, dRec, recKey: "CSG" }],
      reactions: [{ qui: "CFDT", texte: "« La CSG touche les salaires dès le bulletin suivant. Le pouvoir d'achat, lui, ne se reconstitue pas tout seul. »" }]
    });
  }
  for (const k in d.dep) {
    if (Math.abs(d.dep[k]) < 1) continue;
    const md = S.dep[k] * d.dep[k] / 100;
    const social = k === "sante" || k === "education";
    cs.push({
      cause: `${MISSIONS[k] || k} ${d.dep[k] > 0 ? "+" : ""}${d.dep[k]} %`,
      immediat: {
        popularite: d.dep[k] * (k === "defense" || k === "securite" ? 0.04 : 0.06),
        tensionSociale: d.dep[k] < -3 && social ? 4 : 0,
        greve: d.dep[k] < -3 && social ? 8 : 0
      },
      differe: [
        { semaines: 6, depMission: { [k]: md }, croissance: md / S.e.pibMd * 100 * 0.5 },
        { semaines: 52, croissance: md / S.e.pibMd * 100 * 0.15, chomage: -md / S.e.pibMd * 2 }
      ],
      reactions: [{ qui: social && d.dep[k] < 0 ? "Fédérations du secteur" : "Administration", texte: social && d.dep[k] < 0 ? "« La coupe se voit dans les services avant de se voir dans le déficit. »" : "« L'exécution budgétaire suit le vote de quelques semaines. »" }]
    });
  }
  const da = d.age - S.ret.ageLegal;
  if (Math.abs(da) >= 0.2) {
    cs.push({
      cause: `${da > 0 ? "Report de l'âge légal" : "Abaissement de l'âge légal"} (${fage(S.ret.ageLegal)} → ${fage(d.age)})`,
      immediat: { popularite: -da * 8, tensionSociale: Math.abs(da) * 6, greve: Math.max(0, da) * 20 },
      differe: [
        { semaines: 13, depMission: { retraites: -da * 32 } },
        { semaines: 52, croissance: da > 0 ? 0.12 : -0.1, chomage: da > 0 ? -0.08 : 0.12, confianceMarches: da > 0 ? 1 : -1 }
      ],
      importantDiffere: da >= 0.5,
      reactions: [
        { qui: "Intersyndicale", texte: da > 0 ? "« L'effet sur les départs est différé. La mobilisation, elle, commence tout de suite. »" : "« Revenir sur l'âge soulage l'opinion et pèse sur le solde, avec un temps de montée en charge. »" },
        { qui: "COR (lecture du modèle)", texte: "« Le stock de retraités ne change pas le jour du vote. Le flux de départs, si. »" }
      ]
    });
  }
  if (d.smic >= 0.5) {
    cs.push({
      cause: `Coup de pouce au SMIC +${f1(d.smic)} %`,
      immediat: { popularite: d.smic * 0.5 },
      differe: [{ semaines: 4, inflation: d.smic * 0.05, chomage: d.smic * 0.06 }],
      reactions: [
        { qui: "Salariés au SMIC", texte: "« La fiche de paie bouge tout de suite. L'emploi peu qualifié, on le verra au trimestre. »" },
        { qui: "U2P", texte: "« Les TPE ne répercutent pas un coup de pouce sans délai, ni sans prix. »" }
      ]
    });
  }
  return cs;
}
function poserRecapDecision(titre, resultats) {
  const lignes = resultats.filter(r => r.texte).map(r => ({ cause: r.texte, deltas: {}, dejaFormate: true, prevus: r.prevus }));
  S.recap = { du: S.date, au: S.date, pas: "décision", pause: null, titre, lignes, residual: {}, avant: photo(), apres: photo(), decision: true };
}
function voter() {
  if (S.executif === false) {
    log("Vous n'avez pas l'exécutif. Meetings, alliances et investiture sont dans Carrière. Une élection peut vous y mener.", "neg");
    if (isBrowser) render();
    return { ok: false, raison: "sans exécutif" };
  }
  if (!S.draft) draftInit();
  const d = S.draft, a = analyse(d);
  if (a.cc.length) {
    if (isBrowser) modal(regles().garde || "Contrôle", `<p>Le texte serait bloqué :</p><ul>${a.cc.map(x => `<li>${esc(x)}</li>`).join("")}</ul><p class=note>Modifiez les mesures. Rien n'est appliqué.</p>`);
    return { ok: false, cc: a.cc };
  }
  const R = regles();
  assurerRegime();
  if (d.mode === "vote" && S.regime.parlement === "dissous") {
    log("L'Assemblée est dissoute. Aucun vote tant que les législatives n'ont pas eu lieu.", "neg");
    if (isBrowser) render();
    return { ok: false };
  }
  if (d.mode === "vote" && (S.regime.parlement === "suspendu" || S.regime.decrets)) {
    log("Le Parlement ne siège pas librement. Le texte passe par décret, et la crise s'en nourrit.", "neg", [{ qui: "Conseil d'État", texte: "« Un décret ne remplace pas la loi que vous avez écartée. »" }]);
    S.regime.coup = clamp(S.regime.coup + 4, 0, 100);
  } else if (d.mode === "vote") {
    const seuil = R.seuilVote || 200;
    const ok = a.voix >= seuil;
    log(ok ? `Le texte est adopté (${a.voix} voix, seuil ${seuil}).` : `Rejet : ${a.voix} voix, seuil ${seuil}. ${R.rejet || "Aucun effet."}`, ok ? "pos" : "neg");
    if (!ok) { if (isBrowser) render(); return { ok: false }; }
  } else if (!resoudreSpecial(R.special || { type: "493" }, a)) return { ok: false };
  const cs = clausesDuTexte(d);
  const resultats = cs.map(appliquerClause);
  const frott = frottement(d);
  if (frott) resultats.push(frott);
  const siegeAvant = D.id === "fr" ? decompteCensure(d) : null;
  S.taux = { ...d.taux };
  S.ret.ageLegal = d.age;
  if (d.smic) S.smic *= 1 + d.smic / 100;
  if (!cs.length && d.mode !== "special") {
    log("Texte adopté sans mesure chiffrée nouvelle. Le journal ne enregistre pas d'effet.", "");
    S.journal.unshift({ date: S.date, texte: "Texte sans mesure nouvelle → aucun effet sur les indicateurs", statut: "immédiat", prevus: [], decisionDate: S.date });
  }
  draftInit();
  if (cs.length) poserRecapDecision("Effets immédiats de la décision", resultats);
  else if (d.mode === "special") {
    const last = (S.journal || []).find(j => j.statut === "immédiat" || j.statut === "censure");
    poserRecapDecision("Voie spéciale", [{ texte: last ? last.texte : "Le texte a suivi la procédure spéciale.", prevus: (last && last.prevus) || [] }]);
  } else poserRecapDecision("Décision sans effet chiffré", resultats);
  noterGarde(a, siegeAvant);
  verifierBadges();
  feedback(cs.length ? "Texte adopté" : (d.mode === "special" ? "Procédure spéciale engagée" : "Texte sans effet chiffré"), d.mode === "special" ? "mal" : "bien");
  sauver(true);
  if (isBrowser) render();
  return { ok: true, clauses: cs.length };
}
function noterGarde(a, siege) {
  if (!S || D.id !== "fr" || typeof MOTEUR === "undefined") return;
  const d = MOTEUR.diagnostic({
    pays: "fr", voix: a ? a.voix : S.soutien, seuil: (regles().seuilVote || 200), soutien: S.soutien,
    majorite: 289, cc: (a && a.cc) || [], senat: S.regime ? S.regime.senat : true,
    article16: S.regime && S.regime.article16, deficit: S.e.deficitPct, date: S.date, censureVoix: siege ? siege.voix : 0
  });
  const texte = "Garde-fous : " + d.synthese + ". " + d.lignes.map(l => l.domaine + " (" + l.etat + ")").join(" · ") + ".";
  S.journal.unshift({ date: S.date, texte, statut: "institutions", prevus: d.lignes.map(l => l.domaine + " — " + l.pourquoi), decisionDate: S.date });
  log(texte, d.synthese === "bloqué" ? "neg" : "");
}
function decompteCensure(d) {
  const groupes = (D.politique && D.politique.assemblee) || [];
  let voix = 0;
  const pour = [];
  for (const g of groupes) {
    const n = (g.p || "").toLowerCase();
    if (/ps|lfi|écolog|pcf|gdr/.test(n)) { voix += g.s; pour.push(g.p); }
  }
  const tvaHausse = d && d.taux && S.taux && d.taux.TVA > S.taux.TVA + 0.2;
  const coupes = d && d.dep && Object.keys(d.dep).some(k => d.dep[k] <= -4);
  const rn = groupes.find(g => /rn/i.test(g.p));
  let detail = "Faure et la gauche votent la censure.";
  if (rn && (tvaHausse || coupes)) {
    voix += rn.s;
    pour.push(rn.p);
    detail = "Le texte est hostile : le RN ne négocie pas et vote la censure avec Faure et la gauche.";
  } else if (rn) detail = "Faure vote la censure. Le RN négocie et ne la vote pas.";
  const seuil = (S && S.regime && S.regime.reglesJeu && S.regime.reglesJeu.seuilCensure) || 289;
  return { voix, adoptee: voix >= seuil, detail: detail + " (" + pour.join(", ") + ", seuil " + seuil + ")." };
}
function appliquerArticle47() {
  if (!S || D.id !== "fr") return { ok: false };
  assurerRegime();
  const delai = S.date >= "2027-01-13";
  const deltas = {};
  appliquerEffet({ popularite: delai ? -6 : -8, confianceMarches: delai ? -8 : -12, tensionSociale: delai ? 8 : 12 }, deltas);
  S.regime.crise = clamp(S.regime.crise + (delai ? 16 : 24), 0, 100);
  S.regime.coup = clamp(S.regime.coup + (delai ? 8 : 14), 0, 100);
  const texte = (formaterLigne("Ordonnances de l'article 47", deltas) || "Ordonnances de l'article 47") + (delai
    ? " Le délai de 70 jours est passé. L'Assemblée a pourtant rejeté le PLF le 4 novembre : en 1979 et en 2024, un rejet a été lu comme un vote, et l'ordonnance n'a pas été utilisée. Le faire quand même est constitutionnellement disputé, et politiquement explosif."
    : " Le délai de 70 jours à compter du rejet du 4 novembre n'est pas écoulé (13 janvier 2027). Forcer l'ordonnance avant est encore plus explosif.");
  S.journal.unshift({ date: S.date, texte, statut: "régime", prevus: ["Article 47 de la Constitution. Jamais utilisé sous la Ve."], decisionDate: S.date });
  log(texte, "neg", [{ qui: "Conseil constitutionnel", texte: "« Le Parlement s'est prononcé en rejetant. L'ordonnance n'est pas le chemin tranquille. »" }]);
  feedback("Article 47 : crise budgétaire", "mal");
  if (isBrowser) render();
  return { ok: true };
}
function resoudreSpecial(sp, a) {
  const type = sp.type || "493";
  if (type === "aucun") {
    log("Le 49.3 a été retiré par la constituante. Ce texte doit passer par un vote.", "neg");
    if (isBrowser) render();
    return false;
  }
  if (type === "493") {
    S.n493++;
    const siege = decompteCensure(S.draft);
    const censure = D.id === "fr" ? siege.adoptee : (a.voix < (regles().seuilCensure || 170) || (S.n493 > 3 && Math.random() < 0.3));
    log(D.id === "fr"
      ? `49.3 n°${S.n493}. Censure : ${siege.voix} voix sur 289. ${siege.detail}`
      : `49.3 n°${S.n493}. Motion de censure déposée.`, "neg");
    if (censure) {
      if (S.defi === "censure") S.defiEchec = true;
      const deltas = {};
      appliquerEffet({ popularite: -6, confianceMarches: -8, soutien: -10, tensionSociale: 6 }, deltas);
      feedback("Motion de censure adoptée", "mal");
      const texte = formaterLigne("Motion de censure adoptée après le 49.3", deltas);
      S.journal.unshift({ date: S.date, texte, statut: "immédiat", prevus: [], decisionDate: S.date });
      log(texte, "neg", [{ qui: "Présidents de groupe", texte: "« La censure efface le texte. Elle n'efface pas la séquence politique. »" }]);
      S.recap = { du: S.date, au: S.date, pas: "censure", pause: "Le gouvernement est renversé", titre: "Censure", lignes: [{ dejaFormate: true, cause: texte, prevus: [] }], residual: {}, avant: photo(), apres: photo(), decision: true };
      if (isBrowser) render();
      return false;
    }
    appliquerClause({ cause: `49.3 n°${S.n493} (censure rejetée, le texte passe)`, immediat: { popularite: -3, tensionSociale: 5 }, reactions: [{ qui: "Opinion", texte: "« L'adoption sans vote se paie tout de suite en popularité. Les effets du texte, eux, suivent leur calendrier. »" }] });
    S.n493Tenus = (S.n493Tenus || 0) + 1;
    verifierBadges();
    feedback("Censure rejetée", "bien");
    return true;
  }
  if (type === "reconciliation") {
    const ok = a.voix >= (sp.seuil || 210);
    log(ok ? `Réconciliation budgétaire adoptée (${a.voix} voix, majorité simple des deux chambres dans le modèle).` : `La réconciliation échoue (${a.voix} voix, seuil ${sp.seuil || 210}) : majorité trop étroite ou texte trop clivant.`, ok ? "pos" : "neg", [{ qui: "Sénat", texte: "« La clôture à 60 voix ne s'applique pas à ce véhicule budgétaire. Le veto présidentiel n'est pas en cause : c'est votre texte. »" }]);
    if (!ok) { if (isBrowser) render(); return false; }
    return true;
  }
  if (type === "veto") {
    if (!S.texteHostile) { log("Aucun texte du Congrès en attente. Le veto ne fait pas passer votre propre projet : il bloque celui des chambres.", "neg"); if (isBrowser) render(); return false; }
    const override = a.voix < (sp.overrideVoixBasses || 140);
    if (override) {
      appliquerEffet(S.texteHostile.effet || { popularite: -2 }, {});
      log(`Veto retoqué : les deux tiers outrepassent (${S.texteHostile.titre}).`, "neg");
      S.texteHostile = null;
      if (isBrowser) render();
      return false;
    }
    log(`Veto maintenu. ${S.texteHostile.titre} ne s'applique pas.`, "pos", [{ qui: "Présidence", texte: "« Le Congrès n'a pas les deux tiers. Le texte tombe. »" }]);
    S.texteHostile = null;
    if (isBrowser) render();
    return false;
  }
  if (type === "decret") {
    appliquerClause({ cause: sp.cause || "Décret présidentiel (la chambre enregistre)", immediat: { popularite: -1, confianceMarches: -3 }, reactions: [{ qui: "Observateurs", texte: "« Le décret passe. Le coût est extérieur : sanctions, change, confiance. »" }] });
    if (S.contraintes && S.contraintes.sanctions) S.contraintes.sanctions.niveau = clamp(S.contraintes.sanctions.niveau + 3, 0, 100);
    return true;
  }
  if (type === "mp") {
    log("Mesure provisoire en vigueur. Le Congrès peut la laisser expirer.", "neg", [{ qui: "Centrão", texte: "« Sans appointements à la coalition, la mesure ne vivra pas huit semaines. »" }]);
    S.effets.push({ echeance: addDays(S.date, 56), cause: "Échéance de la mesure provisoire", fait: false, important: true, mpVoix: a.voix, evenement: true });
    return true;
  }
  if (type === "gardiens") {
    const seuil = regles().seuilVote || 180;
    if (a.voix < seuil) { log(`Le Majles rejette le texte (${a.voix} voix, seuil ${seuil}).`, "neg"); if (isBrowser) render(); return false; }
    if (a.cc.length) { log("Le Conseil des gardiens filtre le texte.", "neg"); if (isBrowser) render(); return false; }
    const bloc = Math.random() < (sp.probaBloc || 0.35);
    if (bloc) {
      appliquerEffet({ popularite: -2, confianceMarches: -2 }, {});
      log("Le Conseil des gardiens ou le Guide bloque le texte après le vote du Majles.", "neg", [{ qui: "Conseil des gardiens", texte: "« Le texte contrevient au cadre fixé. »" }]);
      if (isBrowser) render();
      return false;
    }
    log("Le Majles a voté et le Conseil des gardiens laisse passer.", "pos");
    return true;
  }
  if (type === "coalition") {
    const seuil = sp.seuil || regles().seuilVote || 200;
    if (a.voix < seuil) {
      S.soutien = Math.round(clamp(S.soutien - 20, 60, 500));
      appliquerEffet({ popularite: -3, tensionSociale: 6 }, {});
      log(`La coalition ne suit pas (${a.voix} voix, seuil ${seuil}). Le gouvernement se fragilise.`, "neg", [{ qui: "Partenaires de coalition", texte: "« Sans nos voix, il n'y a pas de majorité. »" }]);
      if (isBrowser) render();
      return false;
    }
    log(`La coalition tient (${a.voix} voix). Le texte passe.`, "pos");
    return true;
  }
  if (type === "parti") {
    log(sp.texte || "La direction du Parti tranche. L'assemblée plénière enregistre.", "");
    appliquerClause({ cause: "Décision du centre du Parti", immediat: { popularite: -0.5 }, reactions: [{ qui: "Assemblée nationale populaire", texte: "« Le vote est un enregistrement, pas un veto. »" }] });
    return true;
  }
  return false;
}
function deciderBouclier() {
  if (S.executif === false) return { ok: false, raison: "sans exécutif" };
  const on = !S.bouclier;
  S.bouclier = on;
  const r = appliquerClause({
    cause: on ? "Activation du bouclier tarifaire" : "Levée du bouclier tarifaire",
    immediat: { popularite: on ? 2 : -2, depMission: { energie: on ? 8 : -8 } },
    differe: [{ semaines: 4, inflation: on ? -0.4 : 0.25 }],
    reactions: [{ qui: on ? "Ménages" : "Cour des comptes", texte: on ? "« La facture baisse dans le mois. Le coût budgétaire est déjà là. »" : "« Lever le bouclier rend du déficit et rend aussi de l'inflation. »" }]
  });
  poserRecapDecision("Effets immédiats de la décision", [r]);
  if (isBrowser) render();
}
function deciderFlex() {
  if (S.executif === false) return { ok: false, raison: "sans exécutif" };
  if (S.flexUE) return { ok: false };
  S.flexUE = 1;
  const ok = Math.random() < 0.6;
  const r = appliquerClause({
    cause: ok ? "Flexibilité européenne accordée (défense)" : "Flexibilité européenne refusée",
    immediat: ok ? { confianceMarches: 3 } : { confianceMarches: -2, popularite: -1 },
    reactions: [{ qui: "Commission européenne", texte: ok ? "« La clause est ouverte. Elle ne couvre pas le déficit courant. »" : "« La trajectoire n'est pas jugée assez étayée. »" }]
  });
  log(ok ? "Bruxelles accorde la clause." : "Bruxelles refuse.", ok ? "pos" : "neg");
  poserRecapDecision("Effets immédiats de la décision", [r]);
  if (isBrowser) render();
  return { ok };
}

/* ---------- Temps : pas interne au plus d'une semaine ---------- */
const EVENTS = [
  { p: 0.10, important: true, cause: "Choc pétrolier", titre: "Choc pétrolier : le Brent bondit après une escalade au Moyen-Orient.", ton: "neg", immediat: { inflation: 0.45 }, differe: [{ semaines: 4, croissance: -0.15 }] },
  { p: 0.08, important: true, cause: "Perspective d'agence", titre: "Une agence place la dette française sous perspective négative.", ton: "neg", immediat: { confianceMarches: -6 } },
  { p: 0.08, important: true, cause: "Mouvement agricole", titre: "Blocages d'agriculteurs contre le Mercosur.", ton: "neg", immediat: { tensionSociale: 6, popularite: -2 } },
  { p: 0.07, important: false, cause: "Canicule et nucléaire", titre: "Canicule : le nucléaire module, l'électricité se tend.", ton: "neg", immediat: { inflation: 0.15 }, differe: [{ semaines: 2, depMission: { energie: 1.5 } }] },
  { p: 0.07, important: true, cause: "Droits de douane américains", titre: "Washington relève des droits sur les vins, spiritueux et une partie de l'aéronautique.", ton: "neg", differe: [{ semaines: 6, croissance: -0.12 }] },
  { p: 0.08, important: false, cause: "Exportations Airbus", titre: "Airbus livre au-dessus du plan. L'export soutient l'activité.", ton: "pos", differe: [{ semaines: 4, croissance: 0.12 }] },
  { p: 0.06, important: true, cause: "Hôpital saturé", titre: "Épidémie : les urgences saturent, l'ONDAM dérape.", ton: "neg", immediat: { popularite: -1 }, differe: [{ semaines: 2, depMission: { sante: 2 } }] },
  { p: 0.06, important: false, cause: "Ton de la BCE", titre: "La BCE durcit le ton face à l'inflation de la zone euro.", ton: "neg", immediat: { bce: 0.15 } },
  { p: 0.07, important: true, cause: "Menace sécuritaire", titre: "Un attentat est déjoué. La sécurité redevient centrale.", ton: "", immediat: { popularite: 1, tensionSociale: 3 } },
  { p: 0.05, important: true, cause: "Démission d'un ministre", titre: "Un ministre mis en examen démissionne.", ton: "neg", immediat: { popularite: -3 } },
  { p: 0.06, important: false, cause: "Choose France", titre: "Annonces d'investissements étrangers (Choose France).", ton: "pos", immediat: { popularite: 1 }, differe: [{ semaines: 8, croissance: 0.08 }] },
  { p: 0.05, important: true, cause: "Tension bancaire européenne", titre: "Tension sur une banque régionale européenne : fuite vers le Bund.", ton: "neg", immediat: { confianceMarches: -5 }, differe: [{ semaines: 4, croissance: -0.1 }] }
];
function programmerSuite(ev) {
  for (const df of ev.differe || []) {
    S.effets.push({ ...df, echeance: addDays(S.date, df.semaines * 7), cause: ev.cause, decisionDate: S.date, fait: false, important: false, evenement: true });
  }
}
function pasMacro(q) {
  const e = S.e;
  let g = 0.15 * q;
  S.bce = clamp(S.bce + (e.inflation - 2.5) * 0.08 * q, 0, 5);
  g -= (S.bce - 2) * 0.05 * q;
  g -= (e.oat10 - 3.5) * 0.04 * q;
  g -= S.greve * 0.002 * q;
  g += rnd(-0.15, 0.15) * q;
  e.croissanceT = g / Math.max(q, 0.01);
  e.croissance = clamp(e.croissance * (1 - 0.25 * q) + (g / Math.max(q, 0.01) * 4) * (0.25 * q), -6, 8);
  e.inflation = clamp(e.inflation + ((2 - e.inflation) * 0.06 + (g / Math.max(q, 0.01) - 0.25) * 0.12) * q + rnd(-0.08, 0.08) * q - (S.bouclier ? 0.08 * q : 0), -2, Math.max(15, (D.eco.inflation || 3) * 1.8));
  const smicRef = (D.smic && D.smic.brutMensuel) || S.smic || 1;
  e.chomage = clamp(e.chomage + (-0.35 * ((g / Math.max(q, 0.01) * 4) - 1) / 4 + (S.smic / smicRef - 1) * 0.5 / 4) * q + rnd(-0.05, 0.05) * q, 3, 25);
  const gTrim = g / Math.max(q, 0.01);
  const nom = (gTrim * q + Math.max(-0.4, e.inflation) / 4 * q) / 100;
  e.pibMd = clamp(e.pibMd * (1 + nom), Math.min(1500, D.eco.pibMd * 0.4), Math.max(8000, D.eco.pibMd * 2.5));
  for (const k in S.rec) S.rec[k] = Math.max(0, S.rec[k] * (1 + nom * 1.05));
  for (const k in S.dep) if (k !== "interets") S.dep[k] = Math.max(0, S.dep[k] * (1 + Math.max(0, e.inflation) / 400 * 0.9 * q));
  if (S.ret.ageLegal < 62.75) S.dep.retraites += 0.5 * q;
  S.dep.emploi = Math.max(20, S.dep.emploi + (e.chomage - 8.5) * 0.3 * q);
  const spread = clamp(0.15 + 0.035 * (e.dettePct - 100) + 0.18 * (e.deficitPct - 3) + (60 - e.confianceMarches) * 0.015 + S.greve * 0.004, 0.2, 6);
  const oatPlafond = Math.max(14, (D.eco.oat10 || 4) * 2.5);
  const oatCible = clamp(D.eco.bund10 + (S.bce - 2) * 0.6 + spread, 0.5, oatPlafond);
  e.oat10 = clamp(e.oat10 + (oatCible - e.oat10) * 0.35 * q, 0.05, oatPlafond);
  S.dep.interets = Math.max(0, S.dep.interets + (e.oat10 / 100 * e.detteMd - S.dep.interets) * 0.03 * q);
  e.bund10 = (D.eco && D.eco.bund10 != null) ? D.eco.bund10 : (e.bund10 || 0);
  e.spread = e.oat10 - e.bund10;
  if (typeof MOTEUR !== "undefined") {
    const pet = S.contraintes && S.contraintes.petrole;
    const smicRef = (D.smic && D.smic.brutMensuel) || S.smic || 1;
    MOTEUR.pasCommerce(e, q, {
      tarif: (S.contraintes && S.contraintes.commerce && S.contraintes.commerce.tarifs) || 0,
      petroleEcart: pet ? (pet.prix - pet.hypothese) : 0,
      exportateur: !!(pet && pet.exportateur),
      compet: S.smic ? (S.smic / smicRef - 1) : 0
    });
    e.perspective = MOTEUR.perspectiveDe(e);
  }
  majSolde();
  e.detteMd = clamp(e.detteMd + (-(totRec() - totDep())) / 4 * q, 0, Math.max(20000, D.eco.detteMd * 3));
  e.dettePct = e.detteMd / e.pibMd * 100;
  e.confianceMarches = clamp(e.confianceMarches + ((e.deficitPct < 5 ? 1.5 : -1) + (e.dettePct > 125 ? -2 : 0)) * q, 0, 100);
  S.greve = clamp(S.greve * (1 - 0.4 * q), 0, 100);
  e.tensionSociale = clamp(e.tensionSociale * (1 - 0.1 * q) + (S.greve * 0.3 + Math.max(0, e.inflation - 2) * 2 + Math.max(0, e.chomage - 7) * 1.5) * q, 0, 100);
  e.popularite = clamp(e.popularite + ((1.2 * (gTrim - 0.2)) - (e.inflation - 2.5) * 0.5 - (e.chomage - 8.5) * 0.8 - (e.tensionSociale - 50) * 0.04) * q + rnd(-1.2, 1.2) * q, 5, 75);
  pasContraintes(q);
  const notes = ["AAA", "AA+", "AA", "AA-", "A+", "A", "A-", "BBB+", "BBB"];
  let i = notes.indexOf(e.notation); if (i < 0) i = 4;
  if (e.dettePct > 124 && e.deficitPct > 5 && Math.random() < 0.35 * q && i < notes.length - 1) {
    i++; e.notation = notes[i]; e.confianceMarches = clamp(e.confianceMarches - 5, 0, 100);
    return { important: true, cause: "Dégradation de la note", titre: `Dégradation : la France passe à ${notes[i]}.`, ton: "neg", deltas: { confianceMarches: -5 } };
  }
  if (e.deficitPct < 3.5 && Math.random() < 0.2 * q && i > 0) {
    i--; e.notation = notes[i];
    return { important: true, cause: "Relèvement de la note", titre: `Relèvement de la note souveraine à ${notes[i]}.`, ton: "pos", deltas: {} };
  }
  return null;
}
function pasJours(n, sac) {
  const q = n / 91;
  const horizon = addDays(S.date, n);
  pasRegime(q, sac);
  for (const e of S.effets) {
    if (e.fait || e.echeance > horizon) continue;
    e.fait = true;
    const deltas = {};
    if (e.legislatives && S.regime) {
      const chambre = recomposerAssemblee();
      S.regime.parlement = "normal";
      const texte = `Législatives : l'hémicycle est recomposé (${chambre.reduce((a, g) => a + g.s, 0)} sièges). Votre assise : ${S.soutien}.`;
      sac.push({ cause: "Législatives anticipées", decisionDate: e.decisionDate, statut: "échéance", deltas: {}, important: true, texte });
      log(texte, "pos");
      poserUne("LÉGISLATIVES", "L'hémicycle a changé de visage", texte);
      continue;
    }
    if (e.mpVoix != null) {
      const tient = S.soutien >= ((regles().seuilVote || 200) - 30);
      if (!tient) appliquerEffet({ popularite: -2, croissance: -0.2 }, deltas);
      sac.push({ cause: tient ? "Le Congrès confirme la mesure provisoire" : "La mesure provisoire expire faute de coalition", decisionDate: e.decisionDate, statut: "échéance", deltas, important: true, texte: tient ? "La mesure provisoire est confirmée." : "La mesure provisoire tombe : la coalition ne tient pas." });
      continue;
    }
    appliquerEffet(e, deltas);
    sac.push({ cause: e.cause, decisionDate: e.decisionDate, statut: e.evenement ? "événement différé" : "différé", deltas, important: !!e.important, texte: e.cause });
  }
  if (S.texteHostile && S.texteHostile.echeance <= horizon) {
    const deltas = {};
    appliquerEffet(S.texteHostile.effet || {}, deltas);
    sac.push({ cause: S.texteHostile.titre, statut: "texte imposé", deltas, important: true, texte: `${S.texteHostile.titre} entre en vigueur : le veto n'a pas été opposé à temps.` });
    log(`${S.texteHostile.titre} entre en vigueur.`, "neg");
    S.texteHostile = null;
  }
  for (const ev of (D.evenements || EVENTS)) {
    if (S.silenceEvenements) break;
    if (Math.random() >= ev.p * (n / 7) / 13) continue;
    if (ev.poseHostile) {
      S.texteHostile = { titre: ev.titre, effet: ev.poseHostile.effet || ev.immediat || { popularite: -2 }, echeance: addDays(S.date, (ev.poseHostile.semaines || 2) * 7) };
      sac.push({ cause: ev.cause, statut: "événement", deltas: {}, important: true, texte: ev.titre + " Vous pouvez opposer le veto avant l'échéance, depuis Décisions." });
      log(ev.titre, "neg");
      continue;
    }
    const deltas = {};
    appliquerEffet(ev.immediat, deltas);
    programmerSuite(ev);
    sac.push({ cause: ev.cause, statut: "événement", deltas, important: !!ev.important, texte: ev.titre, ton: ev.ton });
    log(ev.titre, ev.ton || "");
  }
  if (!S.silenceEvenements && typeof MOTEUR !== "undefined") {
    const soc = MOTEUR.evenementSocial(S.e, S.tour, S._socialTour);
    if (soc && soc.titre) {
      S._socialTour = S.tour;
      const deltas = {};
      appliquerEffet(soc.immediat, deltas);
      programmerSuite(soc);
      sac.push({ cause: soc.cause, statut: "événement", deltas, important: true, texte: soc.titre, ton: soc.ton });
      log(soc.titre, soc.ton || "neg", [{ qui: "Intersyndicale", texte: "« Le conflit est dans la rue. Le chiffre d'activité arrivera avec retard. »" }]);
    }
  }
  const note = pasMacro(q);
  if (note) {
    sac.push({ cause: note.cause, statut: "événement", deltas: note.deltas || {}, important: true, texte: note.titre, ton: note.ton });
    log(note.titre, note.ton || "");
  }
  const moisAvant = S.date.slice(0, 7);
  S.date = horizon;
  syncCalendrier();
  if (moisAvant.slice(5) !== "04" && S.date.slice(5, 7) === "04" && S.e.deficitPct > 3) {
    const titre = `Semestre européen : déficit ${f1(S.e.deficitPct)} % , au-dessus du plafond de 3 %.`;
    sac.push({ cause: "Semestre européen", statut: "échéance", deltas: {}, important: true, texte: titre });
    log(titre, "neg");
  }
  if (S.rapideJusqua && S.date >= S.rapideJusqua && !S.fini) {
    S.fini = true;
    verifierBadges();
    const texte = "Partie rapide terminée : un an est passé. Le bilan est prêt à être partagé.";
    S.journal.unshift({ date: S.date, texte, statut: "échéance", decisionDate: null });
    sac.push({ cause: "Partie rapide", statut: "échéance", deltas: {}, important: true, texte });
    if (isBrowser) montrerBilan();
  }
  if (S.date >= dateElection() && S.dernierScrutin !== dateElection()) {
    election();
    sac.push({ cause: "Présidentielle 2027", statut: "échéance", deltas: {}, important: true, texte: `Présidentielle : ${S.elu.gagnant} est élu(e).` });
  }
  appliquerActuJusqua(sac);
  S.tour++;
  snap();
}
function libellePas(pas) {
  return { semaine: "1 semaine", mois: "1 mois", trimestre: "1 trimestre", an: "1 an" }[pas] || pas;
}
function cibleDe(pas) {
  if (pas === "semaine") return addDays(S.date, 7);
  if (pas === "mois") return addMonths(S.date, 1);
  if (pas === "trimestre") return addMonths(S.date, 3);
  return addMonths(S.date, 12);
}
function avancer(pas) {
  if (!S || S.fini) return { fini: true };
  const du = S.date;
  const but = cibleDe(pas);
  const avant = photo();
  const groupes = [];
  let pause = null;
  let guard = 0;
  while (S.date < but && !S.fini && guard++ < 400) {
    const n = Math.min(7, joursEntre(S.date, but));
    if (n <= 0) break;
    const sac = [];
    pasJours(n, sac);
    for (const L of sac) {
      let g = groupes.find(x => x.cause === L.cause && x.statut === L.statut);
      if (!g) { g = { cause: L.cause, statut: L.statut, deltas: {}, decisionDate: L.decisionDate, texte: L.texte, important: false }; groupes.push(g); }
      ajouterDans(g.deltas, L.deltas);
      if (L.texte) g.texte = L.texte;
      if (L.important) { g.important = true; pause = L.texte || L.cause; }
    }
    if (pause) break;
  }
  const apres = photo();
  const residual = {};
  for (const k of PHOTO_KEYS) {
    let somme = 0;
    for (const g of groupes) somme += g.deltas[k] || 0;
    residual[k] = (apres[k] - avant[k]) - somme;
  }
  const lignesJournal = [];
  for (const g of groupes) {
    const texte = formaterLigne(g.cause, g.deltas, g.decisionDate);
    if (texte) {
      S.journal.unshift({ date: S.date, texte, statut: g.statut, decisionDate: g.decisionDate });
      lignesJournal.push(texte);
    } else if (g.texte && g.important) {
      S.journal.unshift({ date: S.date, texte: g.texte, statut: g.statut, decisionDate: g.decisionDate });
      lignesJournal.push(g.texte);
    }
  }
  const resTxt = formaterLigne("Conjoncture (inertie, BCE, aléas)", residual);
  if (resTxt) { S.journal.unshift({ date: S.date, texte: resTxt, statut: "pas de temps" }); lignesJournal.push(resTxt); }
  if (S.journal.length > 300) S.journal.length = 300;
  S.recap = { du, au: S.date, pas: libellePas(pas), pause, titre: "Récapitulatif du pas de temps", groupes, residual, avant, apres, lignesJournal, decision: false };
  const entete = `Du ${fmtCourt(du)} au ${fmtCourt(S.date)} (${libellePas(pas)})${pause ? " — pause automatique" : ""}.`;
  log(`${entete} ${lignesJournal.slice(0, 4).join(" · ") || "Indicateurs presque stables."}`, pause ? "neg" : "");
  verifierBadges();
  verifierDefi();
  sauver(true);
  if (isBrowser) render();
  return S.recap;
}
function pasContraintes(q) {
  const c = S.contraintes;
  if (!c) return;
  if (c.sanctions) {
    S.e.croissance = clamp(S.e.croissance - c.sanctions.niveau * 0.004 * q, -6, 8);
    S.e.confianceMarches = clamp(S.e.confianceMarches - c.sanctions.niveau * 0.01 * q, 0, 100);
  }
  if (c.petrole) {
    c.petrole.prix = clamp(c.petrole.prix + rnd(-2, 2) * q * 8, 25, 140);
    const ecart = c.petrole.prix - c.petrole.hypothese;
    if (c.petrole.exportateur) {
      S.rec.autres += ecart * (c.petrole.sensibilite || 0.2) * q;
      S.e.croissance = clamp(S.e.croissance + ecart * 0.01 * q, -6, 8);
    } else S.e.inflation = clamp(S.e.inflation + Math.max(0, ecart) * 0.015 * q, -1, 80);
  }
  if (c.change) {
    c.change.indice = clamp(c.change.indice * (1 + rnd(-0.015, 0.02) * q * 4), 10, 500);
    if (c.change.fragile) {
      const dep = (c.change.indice - c.change.depart) / c.change.depart;
      if (dep > 0) S.e.inflation = clamp(S.e.inflation + dep * 0.4 * q, -1, 80);
    }
  }
  if (c.guerre && c.guerre.niveau > 30) {
    S.dep.defense += (c.guerre.coutParTrimestre || 1) * q;
    S.e.tensionSociale = clamp(S.e.tensionSociale + c.guerre.niveau * 0.01 * q, 0, 100);
  }
  if (c.commerce && c.commerce.tarifs) S.e.croissance = clamp(S.e.croissance - c.commerce.tarifs * 0.01 * q, -6, 8);
}
const ROLES = [
  { id: "president", label: "Président", detail: "Chef de l'État. L'exécutif, seulement si le régime le lui donne." },
  { id: "premier", label: "Premier ministre", detail: "Chef du gouvernement. L'exécutif dans un régime parlementaire ou semi-présidentiel." },
  { id: "depute", label: "Député", detail: "Vous siégez. Pas de budget tant que vous n'avez pas une majorité ou gagné une élection." },
  { id: "chef", label: "Chef de parti", detail: "Vous menez une formation. Campagne, alliances, puis scrutin ou investiture." },
  { id: "citoyen", label: "Citoyen", detail: "Vous fondez un mouvement. Meetings et alliances avant toute élection." }
];
const IDEOLOGIES = [
  { id: "gauche", label: "Gauche" },
  { id: "ecolo", label: "Écologiste" },
  { id: "centre", label: "Centre" },
  { id: "liberal", label: "Libéral" },
  { id: "droite", label: "Droite" },
  { id: "souverainiste", label: "Souverainiste" }
];
const TRAITS = [
  { id: "orateur", label: "Orateur", detail: "Les meetings rapportent davantage." },
  { id: "gestionnaire", label: "Gestionnaire", detail: "Les marchés encaissent mieux un ajustement." },
  { id: "tribune", label: "Tribune", detail: "La rue vous suit. Les marchés s'en méfient." },
  { id: "negociateur", label: "Négociateur", detail: "Une alliance apporte plus de sièges." },
  { id: "rigoriste", label: "Rigoriste", detail: "Couper une dépense vous coûte moins." },
  { id: "social", label: "Social", detail: "Dépenser pour le social vous rapporte plus." }
];
function labelRole(id) { const r = ROLES.find(x => x.id === id); return r ? r.label : (id || ""); }
function labelIdeo(id) { const r = IDEOLOGIES.find(x => x.id === id); return r ? r.label : (id || ""); }
function executifDuRole(role) {
  const t = typeRegime();
  if (role === "citoyen" || role === "depute" || role === "chef") return false;
  if (role === "premier") return t === "parlementaire" || t === "semi";
  if (role === "president") return t !== "parlementaire";
  return false;
}
function figuresPays() {
  if (D && D.personnalites && D.personnalites.length) return D.personnalites;
  const pack = (typeof CARRIERE !== "undefined" && CARRIERE.figures && CARRIERE.figures[D.id]) || [];
  return pack;
}
function persoIncumbent() {
  const figs = figuresPays();
  const inc = figs.find(p => p.defaut) || figs.find(p => p.role === "president" || p.role === "premier") || null;
  if (inc) return { origine: "reel", programme: { fiscal: "stable", social: "stable", institutions: "statut" }, traits: [], ...inc };
  const c = ((D && (D.candidats || D.candidats2027)) || []).find(x => x.joueur) || { n: "Vous", p: "Majorité", base: 20 };
  const t = typeRegime();
  return { origine: "reel", nom: c.n, parti: c.p, ideologie: "centre", role: t === "parlementaire" ? "premier" : "president", traits: [], popularite: D.eco.popularite, programme: { fiscal: "stable", social: "stable", institutions: "statut" }, defaut: true };
}
function poserPerso(perso) {
  const def = persoIncumbent();
  const p = perso || def;
  const meme = p.nom === def.nom && p.role === def.role && p.parti === def.parti && p.origine !== "cree";
  S.perso = {
    nom: p.nom, parti: p.parti, ideologie: p.ideologie || "centre", role: p.role, traits: (p.traits || []).slice(0, 2),
    origine: p.origine || "reel", programme: p.programme || { fiscal: "stable", social: "stable", institutions: "statut" },
    assise: p.role === "citoyen" ? 4 : (meme ? 12 : 10), alliances: [], prochainMeeting: S.date
  };
  S.executif = executifDuRole(S.perso.role);
  const parti = S.perso.parti || "";
  S.financement = /LR|Républicain/.test(parti) || S.perso.nom === "Bruno Retaillea" ? { niveau: 25, label: "Pas de prêt bancaire : campagne sobre. Retaillea accuse Matignon d'avoir retiré une garantie." } : /RN|Rassemblement/.test(parti) ? { niveau: 70, label: "Préaccord de 10,6 M€ avec deux banques européennes, pas encore signé." } : { niveau: 55, label: "Financement de campagne ordinaire (dons et prêt, s'il existe)." };
  S.urne = urneDe(S.perso);
  if (!meme) {
    if (p.popularite) S.e.popularite = clamp(p.popularite, 5, 75);
    if (!S.executif) S.soutien = soutienDeDepart(S.perso);
  }
  const poste = labelRole(S.perso.role);
  const main = S.executif ? "Vous avez l'exécutif : les décisions sont les vôtres, même loin de votre étiquette." : "Vous n'avez pas l'exécutif. La carrière (meetings, alliances, investiture, élections) est le chemin.";
  log(`${S.perso.nom}, ${poste}, ${S.perso.parti}. ${main}`, "");
  S.journal.unshift({ date: S.date, texte: `${S.perso.nom} (${S.perso.parti}, ${labelIdeo(S.perso.ideologie)}) commence comme ${poste}. ${main}`, statut: "carrière", prevus: [], decisionDate: S.date });
}
function urneDe(perso) {
  const src = ((D && (D.candidats || D.candidats2027)) || []).map(c => ({ ...c, joueur: false }));
  let trouve = src.find(c => c.n === perso.nom);
  if (!trouve) {
    const base = perso.role === "citoyen" ? 2 : (perso.role === "depute" ? 6 : 10);
    trouve = { n: perso.nom, p: perso.parti, base, c: "#f5b700", joueur: true };
    src.push(trouve);
  }
  src.forEach(c => { c.joueur = c.n === perso.nom; });
  return src;
}
function soutienDeDepart(perso) {
  if (perso.role === "citoyen") return 22;
  const groupes = (D.politique && D.politique.assemblee) || [];
  const g = groupes.find(x => x.p === perso.parti || (perso.parti && (x.p.indexOf(perso.parti) >= 0 || perso.parti.indexOf(x.p) >= 0)));
  if (perso.role === "depute") return g ? Math.max(30, Math.round(g.s * 0.25)) : 35;
  return g ? Math.max(40, Math.round(g.s * 0.55)) : 48;
}
function ideoGroupe(nom) {
  const n = (nom || "").toLowerCase();
  if (/écolog|vert|green|sansei/.test(n)) return "ecolo";
  if (/\brn\b|rassemblement|reform|afd|souverain|lega|likoud|bjp|akp|mhp|fratelli/.test(n)) return "souverainiste";
  if (/lfi|insoumis|\bps\b|social|travaill|démocrat|democrat|morena|chp|sumar|npd|réformateur|centrist|psoe|parti démocrate|yesh/.test(n)) return "gauche";
  if (/horizon|libéral|liberal|renew|forza/.test(n)) return "liberal";
  if (/conserv|républicain|\blr\b|\bpp\b|cdu|vox|ishin|pld|pouvoir/.test(n)) return "droite";
  if (/renaissance|ensemble|centre|macron|libéraux/.test(n)) return "centre";
  return "centre";
}
function distanceIdeo(a, b) {
  const ordre = ["gauche", "ecolo", "centre", "liberal", "droite", "souverainiste"];
  const ia = ordre.indexOf(a), ib = ordre.indexOf(b);
  if (ia < 0 || ib < 0) return 2;
  return Math.abs(ia - ib);
}
function seuilInvestiture() {
  const base = (D.politique && D.politique.soutienBase) || 200;
  return Math.round(base * 0.72);
}
function actionMeeting() {
  if (!S || !S.perso) return { ok: false, raison: "Pas de personnage." };
  if (S.perso.prochainMeeting && S.date < S.perso.prochainMeeting) return { ok: false, raison: "Le prochain meeting est possible à partir du " + fmtCourt(S.perso.prochainMeeting) + "." };
  const traits = S.perso.traits || [];
  const coef = ((S.financement && S.financement.niveau) || 55) / 55;
  const pop = Math.max(1, Math.round((traits.indexOf("orateur") >= 0 ? 3 : 2) * coef));
  const marche = traits.indexOf("tribune") >= 0 ? -1 : 0;
  appliquerEffet({ popularite: pop, tensionSociale: 1, confianceMarches: marche }, {});
  S.perso.assise = (S.perso.assise || 0) + (traits.indexOf("orateur") >= 0 ? 5 : 3);
  if (!S.executif) S.soutien = Math.round(clamp(S.soutien + 5, 10, 450));
  const j = (S.urne || []).find(c => c.joueur);
  if (j) j.base = (j.base || 0) + (traits.indexOf("orateur") >= 0 ? 0.8 : 0.45);
  S.perso.prochainMeeting = addDays(S.date, 14);
  if (S.regime && S.regime.parlement === "dissous") S.bonusLegislatif = (S.bonusLegislatif || 0) + (traits.indexOf("orateur") >= 0 ? 6 : 4);
  const texte = `Meeting de ${S.perso.nom} → popularité +${pop} pt${S.executif ? "" : ", assise parlementaire +" + 5}. Prochain meeting le ${fmtCourt(S.perso.prochainMeeting)}.`;
  S.journal.unshift({ date: S.date, texte, statut: "carrière", prevus: [], decisionDate: S.date });
  log(texte, "pos", [{ qui: S.perso.parti, texte: "« La salle était pleine. Ce n'est pas encore une majorité. »" }]);
  if (isBrowser) render();
  return { ok: true };
}
function actionAlliance(parti) {
  if (!S || !S.perso) return { ok: false, raison: "Pas de personnage." };
  const groupes = (D.politique && D.politique.assemblee) || [];
  const g = groupes.find(x => x.p === parti);
  if (!g) return { ok: false, raison: "Groupe introuvable." };
  if ((S.perso.alliances || []).indexOf(parti) >= 0) return { ok: false, raison: "Alliance déjà conclue." };
  if (parti === S.perso.parti) return { ok: false, raison: "C'est déjà votre formation." };
  const dist = distanceIdeo(S.perso.ideologie, ideoGroupe(parti));
  const nego = (S.perso.traits || []).indexOf("negociateur") >= 0;
  const part = dist <= 1 ? 0.5 : dist === 2 ? 0.32 : dist === 3 ? 0.16 : 0.08;
  const gain = Math.max(4, Math.round(g.s * part * (nego ? 1.25 : 1)));
  S.perso.alliances.push(parti);
  S.soutien = Math.round(clamp(S.soutien + gain, 10, 480));
  const pop = dist >= 3 ? -2 : dist === 2 ? -1 : 0;
  if (pop) appliquerEffet({ popularite: pop, tensionSociale: dist }, {});
  const texte = `Alliance avec ${parti} → +${gain} d'assise dans le modèle${pop ? ", popularité " + pop + " pt" : ""}. Écart idéologique : ${dist}.`;
  S.journal.unshift({ date: S.date, texte, statut: "carrière", prevus: [], decisionDate: S.date });
  log(texte, dist >= 3 ? "neg" : "pos", [{ qui: parti, texte: dist >= 3 ? "« On vote avec vous sur un texte, pas sur un programme. »" : "« L'accord tient si le texte reste dans le cadre. »" }]);
  if (isBrowser) render();
  return { ok: true, gain };
}
function actionInvestiture() {
  if (!S || !S.perso) return { ok: false, raison: "Pas de personnage." };
  if (S.executif) return { ok: false, raison: "Vous avez déjà l'exécutif." };
  const t = typeRegime();
  if (t === "presidentiel" || t === "guide") return { ok: false, raison: "Dans ce régime, l'Assemblée ne fait pas le chef de l'exécutif. Il faut gagner l'élection." };
  const seuil = seuilInvestiture();
  if (S.soutien < seuil) return { ok: false, raison: "Assise " + S.soutien + ". Le modèle en demande " + seuil + " pour former un gouvernement." };
  S.executif = true;
  S.perso.role = "premier";
  S.soutien = Math.max(S.soutien, (D.politique && D.politique.soutienBase) || S.soutien);
  const texte = `${S.perso.nom} est investi${t === "semi" ? " à la tête du gouvernement" : ""}. L'exécutif est à vous. Le programme affiché ne vous lie pas : vous en payez l'écart.`;
  S.journal.unshift({ date: S.date, texte, statut: "carrière", prevus: [], decisionDate: S.date });
  log(texte, "pos", [{ qui: "Parlement", texte: "« La confiance est votée. Elle se retire de la même façon. »" }]);
  if (isBrowser) render();
  return { ok: true };
}
function appliquerResultatElectoral(joueurGagne, type) {
  const t = typeRegime();
  const base = (D.politique && D.politique.soutienBase) || 200;
  const parlementaire = t === "parlementaire" || t === "semi";
  if (type === "legislatives" && !parlementaire) {
    S.soutien = Math.round(clamp(S.soutien + (joueurGagne ? 25 : -30), 40, 450));
    return;
  }
  if (joueurGagne) {
    S.executif = true;
    S.perso.role = (type === "presidentielle" && t !== "parlementaire") ? "president" : "premier";
    S.soutien = Math.round(base);
    S.e.popularite = clamp(S.e.popularite + 4, 5, 75);
    return;
  }
  if (type === "presidentielle" && t === "parlementaire") return;
  S.executif = false;
  if (S.perso) S.perso.role = "chef";
  S.soutien = Math.round(clamp(S.soutien * 0.45, 20, 180));
  S.e.popularite = clamp(S.e.popularite - 6, 5, 75);
  S.fini = false;
}
function frottement(d) {
  if (!S.perso || !d) return null;
  const id = S.perso.ideologie;
  const prog = S.perso.programme || {};
  const traits = S.perso.traits || [];
  let pop = 0, conf = 0, tension = 0;
  const vals = Object.keys(d.dep || {}).map(k => d.dep[k]);
  const baisse = vals.some(v => v <= -4);
  const hausse = vals.some(v => v >= 4);
  const ageHausse = S.ret && d.age > S.ret.ageLegal + 0.2;
  const taxeHausse = (d.taux && S.taux) && (d.taux.TVA > S.taux.TVA + 0.2 || d.taux.IR > S.taux.IR + 4);
  const taxeBaisse = (d.taux && S.taux) && (d.taux.TVA < S.taux.TVA - 0.2 || d.taux.IR < S.taux.IR - 4);
  if ((id === "gauche" || id === "ecolo" || prog.social === "depenses") && (baisse || ageHausse)) { pop -= 3; tension += 4; }
  if ((id === "liberal" || id === "droite" || prog.fiscal === "baisse") && (hausse || taxeHausse)) { conf -= 2; pop -= 1; }
  if ((id === "gauche" || prog.social === "depenses") && hausse) pop += 1;
  if (id === "souverainiste" && taxeBaisse) pop += 1;
  if (traits.indexOf("rigoriste") >= 0 && baisse) pop += 1;
  if (traits.indexOf("social") >= 0 && hausse) pop += 1;
  if (traits.indexOf("gestionnaire") >= 0 && conf < 0) conf += 1;
  if (traits.indexOf("tribune") >= 0 && pop > 0) { pop += 1; conf -= 1; }
  if (!pop && !conf && !tension) return null;
  return appliquerClause({
    cause: `Ligne affichée (${labelIdeo(id)}) : votre décision s'en écarte ou s'y tient`,
    immediat: { popularite: pop, confianceMarches: conf, tensionSociale: tension },
    reactions: [{ qui: S.perso.parti, texte: "« On vous jugera sur l'écart entre le programme annoncé et le texte voté. Rien ne vous interdisait de voter autrement. »" }]
  });
}
function election() {
  const tenu = scrutinCourant();
  const c = candidatsActifs().map(x => ({ ...x }));
  const pj = c.find(x => x.joueur);
  c.forEach(x => { const b = partiBiais(x.p); if (b) x.base = (x.base || 0) + b; });
  if (pj) pj.base = clamp((pj.base || 20) * 0.5 + (S.e.popularite - 20) * 0.45 + ((S.perso && !S.executif) ? (S.perso.assise || 0) * 0.15 : 0) + (S.e.croissance > 1 ? 3 : 0) - Math.max(0, S.e.chomage - 6) * 0.8, 2, 70);
  c.forEach(x => { x.s = Math.max(0.5, x.base + rnd(-2.5, 2.5)); });
  const t = c.reduce((a, b) => a + b.s, 0) || 1;
  c.forEach(x => { x.s = x.s / t * 100; });
  c.sort((a, b) => b.s - a.s);
  const [a, b] = c;
  const famille = tenu.familleFavorisee || "RN";
  const r2a = a.p === famille ? clamp(48 + (S.e.tensionSociale - 50) * 0.1 - (b.joueur ? (S.e.popularite - 30) * 0.15 : 0) + rnd(-3, 3), 35, 68) : (a.joueur ? clamp(47 + (S.e.popularite - 40) * 0.25, 42, 64) : 54);
  const gagnant = r2a > 50 ? a : b;
  const type = tenu.type || "presidentielle";
  S.elu = { t1: c, finale: [a, b], r2: [r2a, 100 - r2a], gagnant: gagnant.n, type, joueur: !!(gagnant && gagnant.joueur) };
  appliquerResultatElectoral(!!(gagnant && gagnant.joueur), type);
  const suite = tenu.suite || { date: addMonths(tenu.date, (type === "legislatives" ? 4 : 5) * 12), label: tenu.label || "Élection suivante", type, familleFavorisee: famille };
  S.dernierScrutin = tenu.date;
  S.scrutin = suite;
  const texte = `${tenu.label || "Élection"} : ${gagnant.n} arrive en tête avec ${f1(Math.max(r2a, 100 - r2a))} % au second tour du modèle. ${S.executif ? "Vous avez l'exécutif." : "Vous restez dans l'opposition : la campagne continue."}`;
  S.journal.unshift({ date: S.date, texte, statut: "échéance", decisionDate: null });
  log(texte, gagnant && gagnant.joueur ? "pos" : "neg");
  view = "elec";
  arreterLecture();
}

/* ---------- Lecture ---------- */
function arreterLecture() {
  if (S) S.lecture = false;
  if (timer) clearInterval(timer);
  timer = null;
  if (isBrowser) majLecture();
}
function basculerLecture() {
  if (!S || S.fini) return;
  if (S.lecture) { arreterLecture(); if (isBrowser) render(); return; }
  S.lecture = true;
  const vit = S.vitesse || 2;
  const ms = vit >= 4 ? 420 : vit === 1 ? 1200 : 650;
  if (isBrowser) majLecture();
  timer = setInterval(() => {
    if (!S || !S.lecture || S.fini) { arreterLecture(); return; }
    const rec = avancer(S.vitesse >= 4 ? "mois" : "semaine");
    if (!rec || rec.pause || rec.fini || S.fini) arreterLecture();
  }, ms);
}
function majLecture() {
  const b = $("#lecture");
  if (!b) return;
  b.textContent = S && S.lecture ? "⏸ Pause" : "▶ Lecture";
  b.classList.toggle("on", !!(S && S.lecture));
}

/* ---------- Interface ---------- */
function kpi(k, v, cls, jauge) {
  const ton = cls === "bad" ? "mauvais" : cls === "good" ? "bon" : cls === "warn" ? "moyen" : "";
  const w = jauge == null ? 0 : Math.max(4, Math.min(100, jauge));
  return `<div class="card carte-kpi ${ton}"><div class=k>${k}</div><div class="v ${cls || ""}">${v}</div>${jauge == null ? "" : `<div class=jauge><span style="width:${w}%"></span></div>`}</div>`;
}
function fleche(hist, hautBon) {
  const h = S && S.hist && S.hist[hist];
  if (!h || h.length < 2) return "";
  const d = h[h.length - 1] - h[h.length - 2];
  if (Math.abs(d) < 0.05) return `<span class=stable>→</span>`;
  const monte = d > 0;
  const bon = hautBon ? monte : !monte;
  return `<span class="${bon ? "good" : "bad"}">${monte ? "↑" : "↓"}</span>`;
}
function toast(texte, kind) {
  if (!isBrowser) return;
  const el = document.createElement("div");
  el.className = "toast " + (kind || "");
  el.textContent = texte;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}
function confettis() {
  if (!isBrowser) return;
  for (let i = 0; i < 36; i++) {
    const c = document.createElement("i");
    c.className = "confetti";
    c.style.left = Math.random() * 100 + "vw";
    c.style.background = ["#55efc4", "#fdcb6e", "#74b9ff", "#ff7675", "#fff"][i % 5];
    c.style.animationDelay = (Math.random() * 0.4) + "s";
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 1800);
  }
}
function secousse() {
  if (!isBrowser) return;
  document.body.classList.add("secousse");
  setTimeout(() => document.body.classList.remove("secousse"), 500);
}
function son(kind) {
  try {
    if (!isBrowser || localStorage.getItem("simfr_son") !== "1") return;
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "triangle";
    o.frequency.value = kind === "mal" ? 110 : kind === "fete" ? 660 : 440;
    g.gain.value = 0.04;
    o.connect(g); g.connect(ctx.destination);
    o.start();
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    o.stop(ctx.currentTime + 0.26);
  } catch (e) {}
}
function feedback(texte, kind) {
  toast(texte, kind);
  if (kind === "fete") { confettis(); son("fete"); }
  else if (kind === "mal") { secousse(); son("mal"); }
  else son("neutre");
}
function majFlash() {
  if (!isBrowser) return;
  const el = $("#flashTexte");
  if (!el || !S) return;
  const reelles = ((S.actu) || []).filter(it => it && it.date && it.date <= S.date).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0).slice(0, 4).map(it => it.evenement);
  const titres = (S.news || []).slice(0, 3).map(n => n.t);
  const tout = reelles.concat(titres);
  el.textContent = tout.length ? tout.join("   ·   FLASH   ·   ") : "En attente d'une dépêche.";
}
function verifierBadges() {
  if (!S) return;
  S.badges = S.badges || [];
  const ajouter = (id, label) => {
    if (S.badges.includes(id)) return;
    S.badges.push(id);
    feedback("Succès : " + label, "fete");
    S.journal.unshift({ date: S.date, texte: "Succès débloqué : " + label, statut: "succès", prevus: [], decisionDate: S.date });
  };
  if (S.e.deficitPct <= 3) ajouter("equilibre", "Déficit ramené à 3 %");
  if ((S.n493Tenus || 0) >= 3) ajouter("censures", "Trois 49.3 sans chute");
  if (S.elu && S.elu.joueur && S.date >= "2032-01-01") ajouter("2032", "Réélu en 2032");
  if (S.e.notation === "AAA") ajouter("aaa", "Note AAA");
  if (S.e.spread != null && S.e.spread < 1.2 && S.paysId === "fr") ajouter("spread", "Spread OAT-Bund sous 1,2 pt");
  if (S.e.tensionSociale <= 40 && S.tour > 4) ajouter("rue", "La rue s'apaise");
  if ((S.badges || []).length >= 4) ajouter("collection", "Quatre succès");
}
function libelleDefi(id) {
  return {
    deficit: "Ramener le déficit à 3 % du PIB",
    rue: "Ramener la tension sociale sous 45",
    spread: "Resserrer le spread OAT-Bund sous 1,2 point",
    censure: "Faire passer trois 49.3 sans être censuré"
  }[id] || id;
}
function verifierDefi() {
  if (!S || !S.defi || S.defiGagne || S.defiEchec) return;
  const ok = (S.defi === "deficit" && S.e.deficitPct <= 3)
    || (S.defi === "rue" && S.e.tensionSociale < 45)
    || (S.defi === "spread" && S.e.spread != null && S.e.spread < 1.2)
    || (S.defi === "censure" && (S.n493Tenus || 0) >= 3);
  if (!ok) return;
  S.defiGagne = true;
  const texte = "Défi réussi : " + libelleDefi(S.defi) + ".";
  S.journal.unshift({ date: S.date, texte, statut: "défi", prevus: [], decisionDate: S.date });
  log(texte, "pos");
  feedback("Défi réussi", "fete");
  if (isBrowser) montrerBilan();
}
function carteReigns() {
  if (!S || S.fini) return "";
  if (S.carteDate === S.date) return "";
  const cartes = (typeof MOTEUR !== "undefined" && MOTEUR.cartes) ? MOTEUR.cartes() : [];
  if (!cartes.length) return "";
  const c = cartes[S.tour % cartes.length];
  S._carte = c;
  const boutons = `<button type=button data-reigns="a">${esc(c.a)}</button> <button type=button data-reigns="b">${esc(c.b)}</button>`;
  return `<div class="carte-choix"><div class=k>Dilemme · effet domino</div><h2>${esc(c.t)}</h2><p>${esc(c.d)}</p><div class=row>${boutons}</div><p class=note>Chaque côté a un effet immédiat et une suite datée. Le journal rattache les deux à cette carte.</p></div>`;
}
function resoudreCarte(cote) {
  if (!S || !S._carte || S.carteDate === S.date) return;
  const e = cote === "a" ? S._carte.ea : S._carte.eb;
  const suite = cote === "a" ? S._carte.da : S._carte.db;
  const deltas = {};
  appliquerEffet(e, deltas);
  const prevus = [];
  for (const df of suite || []) {
    const echeance = addDays(S.date, (df.semaines || 4) * 7);
    S.effets.push({ ...df, echeance, cause: S._carte.t, decisionDate: S.date, fait: false, important: false });
    prevus.push(`${fmtCourt(echeance)} → ${apercuDiffere(df)}`);
  }
  S.carteDate = S.date;
  const texte = formaterLigne(S._carte.t, deltas) || S._carte.t;
  S.journal.unshift({ date: S.date, texte, statut: "choix", prevus, decisionDate: S.date });
  log(texte, (deltas.popularite || 0) < 0 || (deltas.confianceMarches || 0) < 0 ? "neg" : "pos", [
    { qui: cote === "a" ? "Majorité" : "Opposition", texte: cote === "a" ? "« Le geste est immédiat. La facture est datée. »" : "« Vous avez choisi le conflit. Il ne s'arrête pas ce soir. »" }
  ]);
  feedback(cote === "a" ? S._carte.a : S._carte.b, (deltas.confianceMarches || 0) < -1 || (deltas.popularite || 0) < -1 ? "mal" : "bien");
  verifierBadges();
  sauver(true);
  if (isBrowser) render();
}
function htmlMouvements(avant, apres) {
  const bits = [];
  for (const k of PHOTO_KEYS) {
    const d = apres[k] - avant[k];
    if (Math.abs(d) < 0.05) continue;
    bits.push(`<span class="${d < 0 && (k === "popularite" || k === "croissance" || k === "confianceMarches") || d > 0 && (k === "inflation" || k === "chomage" || k === "deficitPct" || k === "dettePct" || k === "tensionSociale") ? "bad" : "good"}">${esc(NOMS[k])} ${d > 0 ? "+" : ""}${f1(d)} pt</span> (${f1(avant[k])} → ${f1(apres[k])})`);
  }
  return bits.length ? bits.join(" · ") : "Indicateurs stables à 0,05 pt près.";
}
function htmlRecap() {
  const r = S.recap;
  if (!r) return `<div class=card id=recap><b>Aucun pas de temps pour l'instant.</b><p class=note>La barre fixe en bas avance d'une semaine, d'un mois, d'un trimestre ou d'un an. La lecture enchaîne les pas et s'arrête sur un événement important.</p></div>`;
  const lignes = r.decision ? (r.lignes || []).map(L => `<li><span class=cause>${esc(L.cause)}</span>${(L.prevus || []).length ? `<div class=note>Différé : ${L.prevus.map(esc).join(" · ")}</div>` : ""}</li>`).join("")
    : (r.lignesJournal || []).map(t => `<li>${esc(t)}</li>`).join("");
  const pause = r.pause ? `<p class=bad>Pause automatique : ${esc(r.pause)}. Le reste du saut n'a pas été joué. Relancez le temps pour continuer.</p>` : "";
  const tete = r.decision ? esc(r.titre) : `Récapitulatif — ${esc(fmtCourt(r.du))} → ${esc(fmtCourt(r.au))} (${esc(r.pas)})`;
  const mouv = r.decision ? "" : `<p>${htmlMouvements(r.avant, r.apres)}</p>`;
  return `<div class="card recap" id=recap><h2>${tete}</h2>${pause}${mouv}${lignes ? `<ul class=propre>${lignes}</ul>` : ""}</div>`;
}
function htmlAlertes() {
  if (!S) return "";
  const e = S.e;
  const puces = [];
  if (D.id === "fr" && S.soutien < 289) puces.push("Majorité absolue non acquise : " + f0(S.soutien) + " / 289");
  if (e.deficitPct > 3 && (D.id === "fr" || (D.monnaie && D.monnaie.banque === "BCE"))) puces.push("Déficit " + f1(e.deficitPct) + " % — plafond de 3 %");
  if ((e.spread != null ? e.spread : 0) > 1.8) puces.push("Spread " + f1(e.spread) + " pt, perspective " + (e.perspective || "stable"));
  if (e.tensionSociale >= 68) puces.push(e.tensionSociale >= 85 ? "Blocages possibles" : e.tensionSociale >= 76 ? "Manifestations probables" : "Grèves possibles");
  if (S.regime && S.regime.article16) puces.push("Article 16 en vigueur");
  if (S.regime && S.regime.parlement === "dissous") puces.push("Assemblée dissoute");
  if (!puces.length) return "";
  return `<div class="alerte-bandeau" role="status">${puces.map(p => `<span>${esc(p)}</span>`).join("")}</div>`;
}
function htmlBudget() {
  if (!S) return "";
  const max = Math.max(1, ...Object.values(S.rec), ...Object.values(S.dep));
  const barre = (k, v, couleur) => `<div class="budget-ligne"><span>${esc(MISSIONS[k] || k)}</span><span class="budget-piste"><i style="width:${Math.max(4, v / max * 100)}%;background:${couleur}"></i></span><b>${f0(v)}</b></div>`;
  const solde = totRec() - totDep();
  return `<h2>Budget en ${esc(monnaie().unite)}</h2><div class="grid budget-grid"><div class=card><b>Recettes ${f0(totRec())}</b>${Object.entries(S.rec).map(([k, v]) => barre(k, v, "#3d8bfd")).join("")}</div><div class=card><b>Dépenses ${f0(totDep())}</b>${Object.entries(S.dep).map(([k, v]) => barre(k, v, k === "interets" ? "#ed2939" : "#f5b700")).join("")}</div></div><p class=note>Solde ${solde >= 0 ? "+" : ""}${f0(solde)} ${esc(monnaie().unite)}. La charge d'intérêts (${f0(S.dep.interets)}) suit l'OAT avec retard : une partie du stock est à taux fixe. Déficit affiché ${f1(S.e.deficitPct)} % du PIB. Balance commerciale ${f0(S.e.balanceMd || 0)} ${esc(monnaie().unite)} — règle de scénario, pas un arrêté des douanes.</p>`;
}
function htmlAVenir() {
  const p = (S.effets || []).filter(e => !e.fait).sort((a, b) => a.echeance < b.echeance ? -1 : 1).slice(0, 6);
  if (!p.length) return "";
  return `<div class=card><b>Effets différés encore devant vous</b><ul class=propre>${p.map(e => `<li>${esc(fmtCourt(e.echeance))} — <span class=cause>${esc(e.cause)}</span> → ${esc(apercuDiffere(e))}${e.decisionDate ? ` <span class=quand>décision du ${esc(fmtCourt(e.decisionDate))}</span>` : ""}</li>`).join("")}</ul></div>`;
}
function poserUne(kicker, titre, chapo) {
  if (!S) return;
  S.uneKicker = kicker;
  S.uneTitre = titre;
  S.uneChapo = chapo || "";
}
function chambreActuelle() {
  if (S && S.chambre && S.chambre.length) return S.chambre;
  return (D && D.politique && D.politique.assemblee) ? D.politique.assemblee.map(g => ({ p: g.p, s: g.s, c: g.c })) : [];
}
function contexteVote(d, mode) {
  const dep = (d && d.dep) || {};
  const coupes = Object.keys(dep).some(k => dep[k] <= -4);
  const haussesSociales = ["sante", "education", "retraites", "emploi"].some(k => (dep[k] || 0) >= 4);
  return {
    pays: D && D.id, mode: mode || "vote",
    tvaDelta: d && d.taux && S && S.taux ? d.taux.TVA - S.taux.TVA : 0,
    ageDelta: d && S && S.ret ? d.age - S.ret.ageLegal : 0,
    coupes, haussesSociales,
    partiJoueur: S && S.perso && S.perso.parti,
    alliances: (S && S.perso && S.perso.alliances) || [],
    majorite: (D && D.politique && D.politique.majoriteAbsolue) || (D && D.id === "fr" ? 289 : 0)
  };
}
function blocHemicycle(d, mode) {
  if (typeof MOTEUR === "undefined") return "";
  const h = MOTEUR.hemicycle(chambreActuelle(), contexteVote(d, mode));
  const c = h.comptes;
  const legende = mode === "composition"
    ? `Majorité absolue : ${h.majorite} voix. ${h.total} sièges, de la gauche vers la droite.`
    : D.id === "fr" && mode === "493"
    ? `Censure ${f0(c.censure)} / ${h.majorite}. ${c.censure >= h.majorite ? "La motion passe." : "La motion échoue, le texte est adopté."}`
    : `Pour ${f0(c.pour)} · contre ${f0(c.contre)} · abstention ${f0(c.abstention)}. Majorité absolue : ${h.majorite}.`;
  return `<div class="hemicycle-bloc">${h.svg}<p class="legend-vote">${legende} <span class="note">${h.total} sièges. Le trait doré marque la majorité absolue.</span></p></div>`;
}
function recomposerAssemblee() {
  const ctx = {
    pays: D.id,
    popularite: S.e.popularite,
    tension: S.e.tensionSociale,
    proportionnelle: !!(S.regime && S.regime.proportionnelle),
    partiJoueur: S.perso && S.perso.parti,
    alliances: (S.perso && S.perso.alliances) || [],
    bonus: S.bonusLegislatif || 0
  };
  S.chambre = (typeof MOTEUR !== "undefined") ? MOTEUR.recomposer(chambreActuelle(), ctx) : chambreActuelle();
  const nom = (typeof MOTEUR !== "undefined") ? MOTEUR.groupeDuJoueur(ctx.partiJoueur, S.chambre) : null;
  let appui = 0;
  S.chambre.forEach(g => {
    if (g.p === nom || g.p === ctx.partiJoueur || ctx.alliances.indexOf(g.p) >= 0) appui += g.s;
  });
  S.soutien = Math.round(appui || Math.min.apply(null, S.chambre.map(g => g.s)));
  return S.chambre;
}
function htmlCourbes() {
  if (typeof MOTEUR === "undefined" || !S) return "";
  const h = S.hist || {};
  const series = [
    ["Popularité", h.pop, true],
    ["Dette / PIB", h.dette, false],
    ["Déficit", h.deficit, false],
    ["Chômage", h.chomage, false],
    ["Spread", h.spread, false]
  ];
  return `<h2>Courbes du mandat</h2><div class="grid graphes">${series.map(([l, v, bon]) => MOTEUR.courbeSVG(l, v, bon)).join("")}</div>`;
}
function htmlUne() {
  const u = (typeof MOTEUR !== "undefined") ? MOTEUR.manchette(S) : { kicker: "SALLE DE CRISE", titre: (S.news[0] && S.news[0].t) || "La semaine s'ouvre", chapo: "" };
  return `<article class="une" id="une"><div class="k">${esc(u.kicker)}</div><h2 class="manchette">${esc(u.titre)}</h2><p>${esc(u.chapo)}</p><button type="button" id="partageUne">Partager la une</button></article>`;
}
function texteUne() {
  const u = (typeof MOTEUR !== "undefined") ? MOTEUR.manchette(S) : { kicker: "", titre: "", chapo: "" };
  return `Statecraft — ${u.kicker}\n${u.titre}\n${u.chapo}\nhttps://simulateur-politique-france.onrender.com/`;
}
const nw = n => `<div class="news ${esc(n.c)}"><span class=k>${esc(n.d)}</span> — ${esc(n.t)}${(n.reactions || []).map(r => `<div class=reaction><span class=avatar>${esc(String(r.qui || "?").slice(0, 1))}</span><b>${esc(r.qui)}.</b> ${esc(r.texte)}</div>`).join("")}</div>`;
function page(html) { $("#main").innerHTML = htmlRecap() + htmlAVenir() + html; }
function render() {
  if (!isBrowser) return;
  document.body.classList.toggle("est-accueil", !S && !enCreation);
  if (!S) { if (enCreation) renderCreation(); else renderAccueil(); return; }
  document.querySelectorAll("nav button").forEach(b => b.classList.toggle("on", b.dataset.v === view));
  const quand = fmtDate(S.date);
  const dateEl = $("#date"), horloge = $("#horloge");
  if (dateEl) dateEl.textContent = quand;
  if (horloge) horloge.textContent = quand;
  document.querySelectorAll("[data-pas]").forEach(b => { b.disabled = !!S.fini; });
  const lec = $("#lecture");
  if (lec) lec.disabled = !!S.fini;
  majLecture();
  const vit = $("#vitesse");
  if (vit && document.activeElement !== vit) vit.value = String(S.vitesse || 2);
  const e = S.e;
  if (view === "dash") page(`${htmlAlertes()}<div class="pop-hero ${e.popularite < 30 ? "mauvais" : e.popularite < 45 ? "moyen" : "bon"}"><div class=k>Popularité ${fleche("pop", true)}</div><div class=grand>${f0(e.popularite)}<small>%</small></div><div class=jauge><span style="width:${Math.max(6, Math.min(100, e.popularite / 75 * 100))}%"></span></div></div>
    <p class=note>Statecraft — ${esc(D.nom)}. ${esc(quand)}. ${esc(D.bandeau || "")}</p>
    ${S.defi ? `<div class="card defi"><b>Défi.</b> ${esc(libelleDefi(S.defi))} ${S.defiGagne ? "<span class=good>Réussi.</span>" : S.defiEchec ? "<span class=bad>Raté.</span>" : "<span class=warn>En cours.</span>"}</div>` : ""}
    ${S.perso ? `<div class=card><b>${esc(S.perso.nom)}</b> — ${esc(labelRole(S.perso.role))}, ${esc(S.perso.parti)}, ${esc(labelIdeo(S.perso.ideologie))}. ${S.executif ? "<span class=good>Exécutif : vous faites votre politique.</span>" : "<span class=warn>Pas d'exécutif : la campagne est dans Carrière.</span>"} <span class=note>Traits : ${esc((S.perso.traits || []).join(", ") || "aucun")}. Programme annoncé : fiscal ${esc((S.perso.programme || {}).fiscal || "stable")}, social ${esc((S.perso.programme || {}).social || "stable")}, institutions ${esc((S.perso.programme || {}).institutions || "statut")}.</span></div>` : ""}
    <div class=grid>${kpi("Croissance " + fleche("pib", true), f1(e.croissance) + " %", e.croissance < 0.5 ? "bad" : "good", Math.max(8, Math.min(100, (e.croissance + 2) * 16)))}${kpi("Inflation " + fleche("inflation", false), f1(e.inflation) + " %", e.inflation > 3 ? "bad" : e.inflation > 2 ? "warn" : "good", Math.min(100, e.inflation * 10))}
    ${kpi("Chômage", f1(e.chomage) + " %", e.chomage > 8 ? "bad" : "")}${kpi("Dette", f1(e.dettePct) + " %", e.dettePct > 100 ? "bad" : "")}${kpi("Déficit", f1(e.deficitPct) + " %", e.deficitPct > 3 ? "bad" : "good")}
    ${kpi(monnaie().taux, f1(e.oat10) + " %", e.oat10 > 4 ? "bad" : "")}${kpi("Spread", f1(e.spread != null ? e.spread : (e.oat10 - (e.bund10 || 0))) + " pt", (e.spread || 0) > 1.8 ? "bad" : "")}${kpi("Balance", f0(e.balanceMd || 0) + " " + esc(monnaie().unite), (e.balanceMd || 0) < 0 ? "bad" : "good")}${kpi("Note " + esc(e.perspective || "stable"), esc(e.notation || "—"), e.perspective === "négative" ? "bad" : "")}${kpi("Charge de la dette", f0(S.dep.interets) + " " + esc(monnaie().unite))}${kpi("PIB", f0(e.pibMd) + " " + esc(monnaie().unite))}${kpi("Popularité", f0(e.popularite) + " %", e.popularite < 30 ? "bad" : "")}
    ${kpi("Tension", f0(e.tensionSociale), e.tensionSociale > 60 ? "bad" : "")}${kpi(monnaie().banque, f1(S.bce) + " %")}${S.smic ? kpi(D.smic.label || "Salaire minimum", f0(S.smic) + " " + (D.smic.unite || "€")) : ""}${S.smicNet ? kpi("SMIC net", f0(S.smicNet) + " €") : ""}
    ${S.contraintes && S.contraintes.petrole ? kpi(S.contraintes.petrole.label, f0(S.contraintes.petrole.prix) + " $") : ""}
    ${S.contraintes && S.contraintes.sanctions ? kpi("Sanctions", f0(S.contraintes.sanctions.niveau) + "/100", S.contraintes.sanctions.niveau > 50 ? "bad" : "") : ""}
    ${S.contraintes && S.contraintes.change ? kpi(S.contraintes.change.label, f0(S.contraintes.change.indice)) : ""}
    ${S.texteHostile ? kpi("Texte à veto", "en attente", "bad") : ""}
    ${S.regime ? kpi("Régime", S.regime.constitution + (S.regime.article16 ? " · art. 16" : "") + (S.regime.ue ? "" : " · hors UE") + (S.regime.euro ? "" : " · hors euro"), S.regime.crise > 40 ? "bad" : "") : ""}
    ${S.regime ? kpi("Crise de régime", f0(S.regime.crise) + "/100", S.regime.crise > 40 ? "bad" : "") : ""}
    ${S.regime ? kpi("Rupture d'appareil", f0(S.regime.coup) + "/100", S.regime.coup > 40 ? "bad" : "") : ""}</div>
    ${htmlBudget()}
    ${htmlCourbes()}
    <p><button type=button id=voirBilan>Bilan du moment</button></p>
    ${(S.badges || []).length ? `<h2>Succès</h2><p>${S.badges.map(b => `<span class="badge est">${esc(b)}</span>`).join(" ")}</p>` : ""}
    ${carteReigns()}
    <h2>Une</h2>${htmlUne()}
    <h2>Dernières nouvelles</h2>${S.news.slice(0, 4).map(nw).join("")}`);
    document.querySelectorAll("[data-reigns]").forEach(b => b.onclick = () => resoudreCarte(b.dataset.reigns));
    const voirBilan = $("#voirBilan");
    if (voirBilan) voirBilan.onclick = () => montrerBilan();
    const partageUne = $("#partageUne");
    if (partageUne) partageUne.onclick = () => {
      const text = texteUne();
      const fallback = () => modal("Une", `<p>Copiez la manchette :</p><textarea readonly>${esc(text)}</textarea>`);
      if (navigator.share) navigator.share({ title: "Statecraft", text, url: "https://simulateur-politique-france.onrender.com/" }).catch(err => { if (!err || err.name !== "AbortError") fallback(); });
      else if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => toast("Une copiée", "bien")).catch(fallback);
      else fallback();
    };
    majFlash();
  if (view === "vie") renderCarriere();
  if (view === "dec") renderDec();
  if (view === "regime") renderRegime();
  if (view === "prog") renderProgrammes();
  if (view === "actu") renderActu();
  if (view === "parl") {
    const P = chambreActuelle();
    const maxS = Math.max(...P.map(p => p.s), 1);
    const senat = D.politique.senat;
    const dissous = S.regime && S.regime.parlement === "dissous";
    page(`<h2>${esc(D.politique.chambreNom || "Assemblée")} — ${D.politique.sieges || chambreActuelle().reduce((a, g) => a + g.s, 0)} sièges</h2>
      <div class=card id=hemi>${blocHemicycle(S.draft, "composition")}</div>
      <div class=card>${chambreActuelle().map(p => `<div class=row><label>${esc(p.p)}</label><span class=bar style="width:${p.s / maxS * 70}%;background:${p.c || "#4fa3d1"}"></span>${p.s}</div>`).join("")}</div>
      ${dissous ? `<div class=card><b>Campagne législative</b><p>Le scrutin tombe quatre semaines après la dissolution. Chaque meeting déplace des sièges avant la recomposition. Bonus actuel : <b>${f0(S.bonusLegislatif || 0)}</b>.</p><button type=button id=meetingLeg>Meeting législatif</button></div>` : ""}
      ${senat ? `<h2>${esc(senat.nom)}</h2><div class=card>${senat.groupes.map(p => `<div class=row><label>${esc(p.p)}</label><span class=bar style="width:${p.s / senat.sieges * 70}%;background:${p.c || "#4fa3d1"}"></span>${p.s}</div>`).join("")}<p class=note>${esc(senat.note || "")}</p></div>` : ""}
      <div class=card><p>Soutien estimé du camp au pouvoir : <b>${S.soutien}</b>${D.id === "fr" ? ` / majorité absolue <b>289</b>. ${S.soutien >= 289 ? "<span class=good>Majorité absolue.</span>" : "<span class=bad>Majorité absolue non acquise.</span>"}` : ""}. ${esc(D.politique.note || "")}</p>
      ${D.id === "fr" ? `<p class=note>Navette : le Sénat amende, la CMP tranche le désaccord, l'Assemblée a le dernier mot sur les lois de finances. Le 49.3 contourne le vote et ouvre une motion de censure à 289 voix. L'article 47 (ordonnances budgétaires) n'a jamais été utilisé sous la Ve. L'article 12 dissout, pas deux fois dans l'année, et pas sous l'article 16. L'article 89 révise. Le RIC et la VIe République ne sont pas dans le texte actuel.</p>` : ""}
      <p class=note>${esc((D.regles && D.regles.modeEmploi) || "Le temps se règle dans la barre du bas.")}</p></div>`);
    const ml = $("#meetingLeg");
    if (ml) ml.onclick = () => actionMeeting();
  }
  if (view === "journal") page(`<h2>Journal des conséquences</h2><p class=note>Chaque ligne rattache un effet à sa cause : décision, événement, ou conjoncture. Les effets différés reviennent à leur date, avec la date de la décision d'origine.</p>
    ${(S.journal || []).map(j => `<div class=news><span class=k>${esc(fmtCourt(j.date))}</span> <span class=quand>${esc(j.statut)}</span> — ${esc(j.texte)}${(j.prevus || []).map(p => `<div class=note>Prévu ${esc(p)}</div>`).join("")}</div>`).join("") || "<p>Le journal est vide.</p>"}`);
  if (view === "news") page(`<h2>Fil d'actualités</h2>${S.news.map(nw).join("")}`);
  if (view === "elec") renderElec();
  if (view === "src") page(`<h2>Sources</h2><div class=card><table>${D.sources.map(s => `<tr><td><b>${esc(s[0])}</b></td><td>${esc(s[1])}</td></tr>`).join("")}</table></div>
    <p class=note>Le pas interne est d'au plus une semaine (une fraction de semaine en fin de mois pour tomber sur la date civile). Un trimestre de l'ancien modèle est réparti sur treize semaines. Les effets chiffrés d'une décision sont des règles pédagogiques : +1 point de TVA = +0,4 point d'inflation différée et −3 points de popularité immédiate. Ce n'est pas une prévision.</p>`);
  majFlash();
  montrerTuto();
  drawCharts();
}
function htmlGardeLive(a, d) {
  if (typeof MOTEUR === "undefined" || !S || !a) return "";
  const siege = D.id === "fr" ? decompteCensure(d) : { voix: 0, detail: "" };
  const diag = MOTEUR.diagnostic({
    pays: D.id, voix: a.voix, seuil: regles().seuilVote || 200, soutien: S.soutien,
    majorite: (D.politique && D.politique.majoriteAbsolue) || (D.id === "fr" ? 289 : 0),
    cc: a.cc || [], senat: S.regime ? S.regime.senat : true,
    article16: !!(S.regime && S.regime.article16), deficit: S.e.deficitPct, date: S.date, censureVoix: siege.voix
  });
  return `<p><b>Faisable, difficile ou bloqué : ${esc(diag.synthese)}.</b></p>` + diag.lignes.map(l => `<div class="garde"><span class="badge ${l.etat === "faisable" ? "est" : l.etat === "bloqué" ? "param" : "modele"}">${esc(l.etat)}</span> <b>${esc(l.domaine)}.</b> ${esc(l.pourquoi)}</div>`).join("") + (D.id === "fr" && siege.detail ? `<p class=note>${esc(siege.detail)}</p>` : "");
}
function renderDec() {
  if (S.executif === false) {
    page(`<h2>Décisions</h2><p class=note>${esc(S.perso ? S.perso.nom : "Vous")} n'a pas l'exécutif. Le budget, les textes et les ruptures se débloquent après une investiture ou une élection gagnée. Votre ligne politique ne vous est pas imposée : une fois au pouvoir, vous votez ce que vous voulez, et l'écart avec le programme annoncé a un coût.</p><p><button type=button id=versVie>Aller à la carrière</button></p>`);
    const b = $("#versVie"); if (b) b.onclick = () => { view = "vie"; render(); };
    return;
  }
  if (!S.draft) draftInit();
  const d = S.draft, a = analyse(d);
  const sl = (lab, path, min, max, step, val, txt) => `<div class=row><label>${lab}</label><input type=range min=${min} max=${max} step=${step} value=${val} data-p="${path}"><b>${txt}</b></div>`;
  if (!S.brouillonRetraite) S.brouillonRetraite = { age: S.ret.ageLegal, annuites: S.ret.annuites || 43, cotisation: S.ret.cotisation || 100, capitalisation: S.ret.capitalisation || 0 };
  const br = S.brouillonRetraite;
  const prev = (typeof MOTEUR !== "undefined") ? MOTEUR.projectionRetraites(S.ret, br) : null;
  page(`<h2>Décisions</h2><p class=note>Adopter un texte écrit tout de suite les effets immédiats dans les indicateurs, le journal et les actualités. Le reste est daté : il tombe quand le temps avance, et le récapitulatif le rattache à cette décision.</p>
    <div class=card id=hemi>${blocHemicycle(d, d.mode === "special" ? "493" : "vote")}</div>
    ${D.id === "fr" ? `<p><button type=button id=voirCensure>Voir qui voterait la censure</button></p>` : ""}
    <div class=card><b>Fiscalité</b>${sl("Barème IR (100 = actuel)", "taux.IR", 70, 170, 5, d.taux.IR, String(d.taux.IR))}${sl("TVA (%)", "taux.TVA", 15, 28, 0.5, d.taux.TVA, f1(d.taux.TVA) + " %")}
    ${sl("Impôt sur les sociétés (%)", "taux.IS", 15, 40, 0.5, d.taux.IS, f1(d.taux.IS) + " %")}${sl("CSG (%)", "taux.CSG", 7, 13, 0.1, d.taux.CSG, f1(d.taux.CSG) + " %")}</div>
    <div class=card><b>Dépenses (%)</b>${Object.keys(d.dep).map(k => sl(MISSIONS[k] || k, "dep." + k, -15, 15, 1, d.dep[k], (d.dep[k] > 0 ? "+" : "") + d.dep[k] + " %")).join("")}</div>
    <div class=card id=retraites><b>Retraites</b>
      <p class=note>Module séparé du curseur d'âge du budget. Âge, annuités, cotisations et capitalisation. Les soldes à 1, 5 et 10 ans sont une règle du jeu, pas un rapport du COR. Les inscrire déplace la dépense de retraites à 13 semaines, puis le complément à cinq ans, et la tension tout de suite.</p>
      ${sl("Âge légal de la réforme", "ret.age", 60, 67, 0.25, br.age, fage(br.age))}
      ${sl("Durée de cotisation (annuités)", "ret.annuites", 40, 45, 0.5, br.annuites, f1(br.annuites) + " ans")}
      ${sl("Indice de cotisation (100 = actuel)", "ret.cotisation", 80, 130, 1, br.cotisation, String(br.cotisation))}
      ${sl("Part de capitalisation", "ret.capitalisation", 0, 0.3, 0.05, br.capitalisation, Math.round(br.capitalisation * 100) + " %")}
      <p id=prevRet>${prev ? `Solde du régime : ${f1(prev.solde)} aujourd'hui, ${f1(prev.y1)} à 1 an, ${f1(prev.y5)} à 5 ans, ${f1(prev.y10)} à 10 ans. Tension politique du modèle : +${f1(prev.tension)}.` : ""}</p>
      <button type=button id=appliquerRet>Inscrire la réforme des retraites</button>
    </div>
    <div class=card><b>Social</b>${sl("Âge légal", "age", 59, 68, 0.25, d.age, fage(d.age))}${sl("Coup de pouce SMIC", "smic", 0, 15, 0.5, d.smic, "+" + f1(d.smic) + " %")}
    ${D.plfss ? `<p class=note><b>PLFSS ${esc(String(D.plfss.annee))}.</b> ${esc(D.plfss.note)}</p>` : ""}</div>
    ${(D.extra && D.extra.flex === false) ? "" : `<div class=card><div class=row><button type=button id=flex ${S.flexUE ? "disabled" : ""}>Flexibilité européenne (défense)</button><button type=button id=boucl>${S.bouclier ? "Lever" : "Activer"} le bouclier tarifaire</button></div></div>`}
    <div class=card id=est><b>Estimation, avant le vote</b>
      <p>Solde <b class=${a.solde >= 0 ? "good" : "bad"}>${a.solde >= 0 ? "+" : ""}${f1(a.solde)} ${esc(monnaie().unite)}/an</b>. Inflation différée liée à la taxe sur la consommation : ${f1(a.inflation)} pt. Score politique : ${a.voix} (vote dès ${regles().seuilVote || 200}). ${a.cc.map(x => `<span class=bad>${esc(x)}</span>`).join(" ")}</p>
      <p class=note>Court terme : +1 point de taxe sur la consommation, popularité −3 pt le jour du vote, inflation encore inchangée. Moyen terme : +0,4 pt d'inflation à 4 et 8 semaines, recettes en deux fois. Une dépense ou l'âge légal ont en plus un écho à un an (croissance, chômage, confiance), sans recompter deux fois le même milliard.</p>
      <div id=garde>${htmlGardeLive(a, d)}</div>
      <div class=row><button class=primary type=button id=vote>${esc((D.regles && D.regles.labelVote) || "Soumettre au vote")}</button><button type=button id=v493>${esc((regles().special && regles().special.label) || "Engager le 49.3")}</button>${D.id === "fr" ? `<button type=button id=art47>Ordonnances article 47</button>` : ""}${regles().veto ? `<button type=button id=veto>${esc(regles().veto.label || "Veto")}</button>` : ""}<button type=button id=raz>Annuler</button></div>
      ${D.id === "fr" ? `<p class=note>49.3 : Faure vote la censure. Le RN ne la vote que si le texte est hostile (TVA en hausse ou coupes fortes). Il faut 289 voix, la majorité absolue. L'article 47, jamais utilisé sous la Ve, ne s'ouvre vraiment qu'après 70 jours sans prononcé. L'Assemblée a rejeté le PLF le 4 novembre : s'en servir quand même est explosif.</p>` : ""}
    </div>`);
  $("#main").querySelectorAll("input[type=range]").forEach(i => i.oninput = () => {
    const [p, q] = i.dataset.p.split(".");
    const val = +i.value;
    if (p === "ret") S.brouillonRetraite[q] = val;
    else if (q) d[p][q] = val; else d[p] = val;
    const b = i.parentElement.querySelector("b");
    if (p === "age" || (p === "ret" && q === "age")) b.textContent = fage(val);
    else if (p === "smic") b.textContent = "+" + f1(val) + " %";
    else if (p === "dep") b.textContent = (val > 0 ? "+" : "") + val + " %";
    else if (p === "ret" && q === "annuites") b.textContent = f1(val) + " ans";
    else if (p === "ret" && q === "capitalisation") b.textContent = Math.round(val * 100) + " %";
    else if (p === "taux" && q !== "IR") b.textContent = f1(val) + " %";
    else b.textContent = String(Math.round(val * 100) / 100);
    if (p === "ret") {
      const pr = (typeof MOTEUR !== "undefined") ? MOTEUR.projectionRetraites(S.ret, S.brouillonRetraite) : null;
      const el = $("#prevRet");
      if (pr && el) el.textContent = `Solde du régime : ${f1(pr.solde)} aujourd'hui, ${f1(pr.y1)} à 1 an, ${f1(pr.y5)} à 5 ans, ${f1(pr.y10)} à 10 ans. Tension politique du modèle : +${f1(pr.tension)}.`;
      return;
    }
    const est = $("#est");
    if (!est) return;
    const a2 = analyse(d);
    est.querySelector("p").innerHTML = `Solde <b class=${a2.solde >= 0 ? "good" : "bad"}>${a2.solde >= 0 ? "+" : ""}${f1(a2.solde)} ${esc(monnaie().unite)}/an</b>. Inflation différée liée à la taxe sur la consommation : ${f1(a2.inflation)} pt. Score politique : ${a2.voix} (vote dès ${regles().seuilVote || 200}). ${a2.cc.map(x => `<span class=bad>${esc(x)}</span>`).join(" ")}`;
    const garde = $("#garde");
    if (garde) garde.innerHTML = htmlGardeLive(a2, d);
    const hemi = $("#hemi");
    if (hemi) hemi.innerHTML = blocHemicycle(d, "vote");
  });
  const appliquerRet = $("#appliquerRet");
  if (appliquerRet) appliquerRet.onclick = () => appliquerRetraites(S.brouillonRetraite);
  const voirCensure = $("#voirCensure");
  if (voirCensure) voirCensure.onclick = () => { const hemi = $("#hemi"); if (hemi) hemi.innerHTML = blocHemicycle(d, "493"); };
  $("#vote").onclick = () => { d.mode = "vote"; voter(); };
  $("#v493").onclick = () => { d.mode = "special"; voter(); };
  const art47 = $("#art47");
  if (art47) art47.onclick = () => appliquerArticle47();
  const veto = $("#veto");
  if (veto) veto.onclick = () => { resoudreSpecial({ type: "veto", ...(regles().veto || {}) }, analyse(d)); };
  $("#raz").onclick = () => { draftInit(); render(); };
  const flex = $("#flex"), boucl = $("#boucl");
  if (flex) flex.onclick = () => deciderFlex();
  if (boucl) boucl.onclick = () => deciderBouclier();
}
function appliquerRetraites(p) {
  if (!S || !p || typeof MOTEUR === "undefined") return { ok: false };
  if (S.executif === false) return { ok: false, raison: "sans exécutif" };
  const base = { age: S.ret.ageLegal, annuites: S.ret.annuites, cotisation: S.ret.cotisation, capitalisation: S.ret.capitalisation, deficitMd: S.ret.deficitMd };
  const proj = MOTEUR.projectionRetraites(base, p);
  const depAn1 = base.deficitMd - proj.y1;
  const depAn5 = (base.deficitMd - proj.y5) - depAn1;
  const r = appliquerClause({
    cause: `Réforme des retraites (${fage(p.age)}, ${f1(p.annuites)} annuités, cotisations ${f0(p.cotisation)}, capitalisation ${Math.round(p.capitalisation * 100)} %)`,
    immediat: { popularite: -proj.tension * 0.35, tensionSociale: proj.tension * 0.45, confianceMarches: proj.y5 > base.deficitMd ? 2 : -1, greve: Math.max(0, proj.dAge) * 10 },
    differe: [
      { semaines: 13, depMission: { retraites: depAn1 } },
      { semaines: 260, depMission: { retraites: depAn5 } }
    ],
    importantDiffere: Math.abs(proj.dAge) >= 0.5,
    reactions: [
      { qui: "Intersyndicale", texte: proj.dAge > 0 ? "« L'âge bouge. La rue ne attend pas le solde à dix ans. »" : "« Reculer l'âge soulage la tension et creuse le solde. »" },
      { qui: "Lecture du modèle", texte: `Solde ${f1(base.deficitMd)} aujourd'hui, ${f1(proj.y1)} à un an, ${f1(proj.y5)} à cinq ans, ${f1(proj.y10)} à dix ans. Ce n'est pas un rapport du COR.` }
    ]
  });
  S.ret.ageLegal = p.age;
  S.ret.annuites = p.annuites;
  S.ret.cotisation = p.cotisation;
  S.ret.capitalisation = p.capitalisation;
  S.ret.deficitMd = proj.y1;
  if (S.draft) S.draft.age = p.age;
  S.brouillonRetraite = { ...p };
  poserUne("RETRAITES", "La réforme des retraites est engagée", `Solde du régime dans le modèle : ${f1(proj.y1)} Md à un an, ${f1(proj.y5)} à cinq ans, ${f1(proj.y10)} à dix ans.`);
  poserRecapDecision("Réforme des retraites", [r]);
  sauver(true);
  if (isBrowser) render();
  return { ok: true, proj };
}
function lancerReferendum(themeId) {
  if (!S || S.executif === false) return { ok: false, raison: "Sans l'exécutif, le référendum n'est pas à votre main." };
  assurerRegime();
  const G = S.regime;
  const ouvert = G.ric || G.votations || G.constitution === "VI";
  if (!ouvert) return { ok: false, raison: "Le RIC n'est pas dans la Constitution. L'article 11 ne couvre pas un thème libre. Instaurez-le : le Conseil constatera que l'article 89 n'a pas été suivi." };
  if (S.prochainReferendum && S.date < S.prochainReferendum) return { ok: false, raison: "Prochain référendum possible le " + fmtCourt(S.prochainReferendum) + "." };
  const theme = ((typeof MOTEUR !== "undefined" && MOTEUR.themesReferendum()) || []).find(t => t.id === themeId);
  if (!theme) return { ok: false, raison: "Thème inconnu." };
  const oui = S.e.popularite - 36 + (S.e.tensionSociale > 65 ? -8 : 3) + rnd(-6, 6) >= 12;
  const effet = oui ? theme.oui : theme.non;
  appliquerEffet(effet, {});
  S.prochainReferendum = addDays(S.date, 56);
  if (!oui) S.soutien = Math.round(clamp(S.soutien - 12, 40, 450));
  const texte = `Référendum « ${theme.label} » : ${oui ? "oui" : "non"}. Popularité ${f0(S.e.popularite)} %, tension ${f0(S.e.tensionSociale)}.`;
  S.journal.unshift({ date: S.date, texte, statut: "référendum", prevus: [], decisionDate: S.date });
  log(texte, oui ? "pos" : "neg", [{ qui: "Marchés", texte: "« Le peuple a tranché. Le spread lit l'incertitude autant que le résultat. »" }]);
  poserUne("RÉFÉRENDUM", (oui ? "Oui" : "Non") + " au référendum sur " + theme.label.toLowerCase(), texte);
  sauver(true);
  if (isBrowser) render();
  return { ok: true, oui };
}
function promulguerConstituante() {
  if (!S || !S.constituante || !S.constituante.ouverte) return { ok: false, raison: "Pas de constituante ouverte." };
  const b = S.constituante.brouillon || {};
  if (!b.scrutin || !b.confiance || !b.direct) return { ok: false, raison: "Il manque un choix." };
  assurerRegime();
  S.regime.reglesJeu = {
    seuilVote: b.scrutin === "proportionnelle" ? 250 : 210,
    seuilCensure: b.confiance === "facile" ? 240 : 289,
    special: b.confiance === "sans493" ? null : { type: "493", label: "Engager le 49.3" }
  };
  S.regime.proportionnelle = b.scrutin === "proportionnelle";
  S.regime.ric = b.direct === "ric" || b.direct === "votations";
  S.regime.votations = b.direct === "votations";
  S.regime.constitution = "VI";
  S.constituante.ouverte = false;
  S.constituante.texte = `Scrutin ${b.scrutin}, confiance ${b.confiance}, démocratie ${b.direct}. Seuil de vote ${S.regime.reglesJeu.seuilVote}. Censure à ${S.regime.reglesJeu.seuilCensure}.`;
  if (S.regime.proportionnelle) recomposerAssemblee();
  const texte = "Constituante promulguée. " + S.constituante.texte;
  S.journal.unshift({ date: S.date, texte, statut: "régime", prevus: [], decisionDate: S.date });
  log(texte, "");
  poserUne("VIe RÉPUBLIQUE", "Les nouvelles règles sont en vigueur", S.constituante.texte);
  sauver(true);
  if (isBrowser) render();
  return { ok: true, regles: S.regime.reglesJeu };
}
function actionDebat() {
  if (!S || !S.perso) return { ok: false, raison: "Pas de personnage." };
  if (S.executif) return { ok: false, raison: "Vous êtes déjà au pouvoir. Le débat de campagne est derrière vous." };
  if (S.prochainDebat && S.date < S.prochainDebat) return { ok: false, raison: "Prochain débat le " + fmtCourt(S.prochainDebat) + "." };
  const orateur = (S.perso.traits || []).indexOf("orateur") >= 0;
  appliquerEffet({ popularite: orateur ? 3 : 1, tensionSociale: 1 }, {});
  const j = (S.urne || []).find(c => c.joueur);
  if (j) j.base = (j.base || 0) + (orateur ? 1.1 : 0.45);
  S.perso.assise = (S.perso.assise || 0) + 4;
  if (!S.executif) S.soutien = Math.round(clamp(S.soutien + 4, 10, 450));
  S.prochainDebat = addDays(S.date, 21);
  const texte = `Débat de ${S.perso.nom} → intentions en hausse${orateur ? " (l'orateur l'emporte)" : ""}. Prochain débat le ${fmtCourt(S.prochainDebat)}.`;
  S.journal.unshift({ date: S.date, texte, statut: "carrière", prevus: [], decisionDate: S.date });
  log(texte, "pos", [{ qui: "Plateau", texte: "« Un débat ne fait pas une majorité. Il déplace un sondage. »" }]);
  if (isBrowser) render();
  return { ok: true };
}
function actionLevee() {
  if (!S || !S.perso) return { ok: false, raison: "Pas de personnage." };
  if (S.leveeFaite) return { ok: false, raison: "La levée de fonds a déjà eu lieu." };
  const ideo = S.perso.ideologie;
  const ok = Math.random() < (ideo === "liberal" || ideo === "droite" || ideo === "centre" ? 0.72 : 0.42);
  S.financement = ok
    ? { niveau: 82, label: "Un prêt de campagne est accordé. Les meetings rapportent davantage." }
    : { niveau: 28, label: "Les banques refusent. La campagne vit de dons. Les meetings rapportent moins." };
  S.leveeFaite = true;
  appliquerEffet(ok ? { confianceMarches: 1 } : { popularite: -1 }, {});
  const texte = ok ? "Levée de fonds réussie." : "Levée de fonds refusée.";
  S.journal.unshift({ date: S.date, texte: texte + " " + S.financement.label, statut: "carrière", prevus: [], decisionDate: S.date });
  log(texte + " " + S.financement.label, ok ? "pos" : "neg");
  if (isBrowser) render();
  return { ok: true, finance: ok };
}
function proposerScrutin() {
  if (!S || !S.perso) return { ok: false, raison: "Pas de personnage." };
  if (S.executif) return { ok: false, raison: "Vous avez déjà l'exécutif." };
  if (S.scrutinForce) return { ok: false, raison: "Le calendrier électoral a déjà été avancé." };
  if ((S.perso.assise || 0) < 12 && S.soutien < 70) return { ok: false, raison: "Assise trop faible. Encore des meetings et un débat avant d'imposer une date." };
  const date = addDays(S.date, 70);
  S.scrutin = Object.assign({}, scrutinCourant(), { date, label: "Scrutin de campagne" });
  S.scrutinForce = true;
  const texte = `Scrutin fixé au ${fmtCourt(date)}. Dix semaines pour les meetings, le financement et les sondages.`;
  S.journal.unshift({ date: S.date, texte, statut: "carrière", prevus: [], decisionDate: S.date });
  log(texte, "pos");
  if (isBrowser) render();
  return { ok: true, date };
}
function renderRegime() {
  assurerRegime();
  const G = S.regime;
  const liste = D.ruptures || [];
  if (!liste.length) { page(`<h2>Régime</h2><p class=note>Ce pays n'a pas, dans cette version, de menu de rupture constitutionnelle. Les institutions du quotidien sont dans Parlement et Décisions.</p>`); return; }
  const etat = `Constitution ${esc(G.constitution)}. Parlement : ${esc(G.parlement)}. ${G.article16 ? "Article 16 en vigueur. " : ""}${G.decrets ? "Décrets hors habilitation. " : ""}${G.euro ? "Dans l'euro. " : "Hors de l'euro. "}${G.ue ? "Dans l'UE." : "Hors de l'UE."} Sénat ${G.senat ? "maintenu" : "écarté"}. Proportionnelle ${G.proportionnelle ? "oui" : "non"}. RIC ${G.ric ? "oui" : "non"}.`;
  const groupes = [...new Set(liste.map(r => r.groupe))];
  const themes = (typeof MOTEUR !== "undefined" && MOTEUR.themesReferendum) ? MOTEUR.themesReferendum() : [];
  const cnst = S.constituante && S.constituante.ouverte ? S.constituante : null;
  const b = (cnst && cnst.brouillon) || {};
  const constituante = cnst ? `<div class=card><b>Assemblée constituante</b><p>Trois choix. Les promulguer change le seuil de vote, la censure et le 49.3.</p>
    <p>Scrutin</p><div class=row><button type=button data-regle="scrutin:proportionnelle" class="${b.scrutin === "proportionnelle" ? "on" : ""}">Proportionnelle</button><button type=button data-regle="scrutin:majoritaire" class="${b.scrutin === "majoritaire" ? "on" : ""}">Prime majoritaire</button></div>
    <p>Confiance</p><div class=row><button type=button data-regle="confiance:sans493" class="${b.confiance === "sans493" ? "on" : ""}">Abolir le 49.3</button><button type=button data-regle="confiance:facile" class="${b.confiance === "facile" ? "on" : ""}">Censure à 240</button><button type=button data-regle="confiance:ve" class="${b.confiance === "ve" ? "on" : ""}">Garder 289 et le 49.3</button></div>
    <p>Démocratie directe</p><div class=row><button type=button data-regle="direct:ric" class="${b.direct === "ric" ? "on" : ""}">RIC</button><button type=button data-regle="direct:votations" class="${b.direct === "votations" ? "on" : ""}">Votations fréquentes</button><button type=button data-regle="direct:non" class="${b.direct === "non" ? "on" : ""}">Pas de RIC</button></div>
    <p><button type=button class=primary id=promulguer>Promulguer la Constitution</button></p>
    ${S.constituante.texte ? `<p class=note>${esc(S.constituante.texte)}</p>` : ""}</div>` : (S.constituante && S.constituante.texte ? `<div class=card><b>Règles en vigueur</b><p>${esc(S.constituante.texte)}</p></div>` : "");
  const ref = (D.id === "fr") ? `<div class=card><b>Référendum</b><p class=note>${(G.ric || G.votations || G.constitution === "VI") ? "Le peuple peut être saisi. Un échec coûte de l'assise. Les marchés lisent l'incertitude." : "Sans RIC ni votations, le bouton explique le blocage. L'article 11 ne suffit pas."}</p><div class=row>${themes.map(t => `<button type=button data-ref="${esc(t.id)}">${esc(t.label)}</button>`).join("")}</div></div>` : "";
  page(`<h2>Régime — décisions de rupture</h2><p>${etat}</p><p class=note>Crise ${f0(G.crise)}/100 · rupture d'appareil ${f0(G.coup)}/100 · sanctions ${f0(G.sanctions)}/100. ${G.article16 ? (G.article16Conditions ? "Article 16 : la menace grave est retenue. " : "Article 16 : les conditions ne sont pas réunies. ") : ""}Ces actes restent possibles. Ils ne sont pas gratuits.</p>
    ${constituante}${ref}
    ${groupes.map(g => `<h2>${esc(g)}</h2>` + liste.filter(r => r.groupe === g).map(r => `<div class=card><b>${esc(r.label)}</b><p>${esc(r.detail)}</p><p class=note>S'y opposent : ${esc((r.opposants || []).join(", ") || "personne de façon structurée")}. Coût immédiat dans le modèle : crise ${r.crise > 0 ? "+" : ""}${r.crise || 0}, appareil ${r.coup > 0 ? "+" : ""}${r.coup || 0}, sanctions ${r.sanctions > 0 ? "+" : ""}${r.sanctions || 0}.</p><button type=button data-rupture="${esc(r.id)}">Engager</button></div>`).join("")).join("")}`);
  document.querySelectorAll("[data-rupture]").forEach(b => b.onclick = () => appliquerRupture(b.dataset.rupture));
  document.querySelectorAll("[data-regle]").forEach(btn => btn.onclick = () => {
    const [cle, val] = btn.dataset.regle.split(":");
    S.constituante.brouillon[cle] = val;
    render();
  });
  const prom = $("#promulguer");
  if (prom) prom.onclick = () => { const r = promulguerConstituante(); if (!r.ok && isBrowser) modal("Constituante", `<p>${esc(r.raison || "")}</p>`); };
  document.querySelectorAll("[data-ref]").forEach(btn => btn.onclick = () => {
    const r = lancerReferendum(btn.dataset.ref);
    if (!r.ok && isBrowser) modal("Référendum", `<p>${esc(r.raison || "")}</p>`);
  });
}
function programmesPays() { return (typeof PROGRAMMES !== "undefined" && PROGRAMMES[D.id]) || D.programmes || []; }
function partiBiais(p) {
  const b = (S && S.biaisSondages) || {};
  if (b[p]) return b[p];
  if (String(p || "").indexOf("PS") === 0 && b.PS) return b.PS;
  return 0;
}
function appliquerActuJusqua(sac) {
  if (!S || !S.actu) return;
  S.actuAppliquee = S.actuAppliquee || {};
  S.biaisSondages = S.biaisSondages || {};
  for (const it of S.actu) {
    if (!it || !it.date || it.date > S.date || S.actuAppliquee[it.id]) continue;
    S.actuAppliquee[it.id] = true;
    const b = it.biais || {};
    const deltas = {};
    if (b.popularite) appliquerEffet({ popularite: b.popularite }, deltas);
    if (it.effet) appliquerEffet(it.effet, deltas);
    if (it.smicBrut) S.smic = it.smicBrut;
    if (it.smicNet) S.smicNet = it.smicNet;
    let suite = it.differe || [];
    if (it.cleUnique) {
      S.faitsUniques = S.faitsUniques || {};
      if (S.faitsUniques[it.cleUnique]) suite = [];
      S.faitsUniques[it.cleUnique] = true;
    }
    for (const df of suite) {
      const echeance = df.echeance || addDays(S.date, (df.semaines || 8) * 7);
      S.effets.push({ ...df, echeance, cause: it.evenement, decisionDate: it.date, fait: false, important: false });
    }
    const sondages = [];
    if (it.smicBrut) sondages.push("SMIC brut " + f0(it.smicBrut) + " €");
    if (it.smicNet) sondages.push("SMIC net " + f0(it.smicNet) + " €");
    for (const k of Object.keys(b)) {
      if (k === "popularite") continue;
      S.biaisSondages[k] = (S.biaisSondages[k] || 0) + b[k];
      sondages.push(`${k} ${b[k] > 0 ? "+" : ""}${f1(b[k])} pt`);
    }
    const texte = `Actu réelle — ${it.evenement}` + (sondages.length ? ` → intentions ${sondages.join(", ")}` : " → pas de biais de sondage");
    S.journal.unshift({ date: S.date, texte, statut: "actualité", prevus: [it.source || ""], decisionDate: it.date });
    if ((it.coup || it.crise) && S.regime) {
      S.regime.coup = clamp(S.regime.coup + (it.coup || 0), 0, 100);
      S.regime.crise = clamp(S.regime.crise + (it.crise || 0), 0, 100);
    }
    if (sac) sac.push({ cause: "Actu réelle — " + it.evenement, statut: "actualité", deltas, important: !!it.important, texte });
    log(`${texte}. Règle du jeu, pas un sondage d'institut.`, (b.popularite || 0) < 0 ? "neg" : "");
  }
}
function integrerActu(items) {
  actuChargee = items || [];
  if (!S) return;
  S.actu = actuChargee;
  appliquerActuJusqua();
  if (isBrowser) {
    majFlash();
    if (view === "actu" || view === "dash") render();
  }
}
function appliquerProgramme(id) {
  const m = programmesPays().flatMap(p => (p.mesures || []).map(x => ({ ...x, parti: p.parti, candidat: p.candidat }))).find(x => x.id === id);
  if (!m) return { ok: false };
  S.programmesAppliques = S.programmesAppliques || [];
  if (S.programmesAppliques.includes(id)) return { ok: false, raison: "Déjà appliquée." };
  const deltas = {};
  appliquerEffet(m.immediat, deltas);
  if (m.smicBrut) S.smic = m.smicBrut;
  if (m.smicNet) S.smicNet = m.smicNet;
  if (m.cleUnique) {
    S.faitsUniques = S.faitsUniques || {};
    if (S.faitsUniques[m.cleUnique]) return { ok: false, raison: "Déjà inscrite par l'actualité ou une autre mesure." };
    S.faitsUniques[m.cleUnique] = true;
  }
  for (const df of m.differe || []) {
    const echeance = df.echeance || addDays(S.date, (df.semaines || 8) * 7);
    S.effets.push({ ...df, echeance, cause: m.titre + " (" + m.parti + ")", decisionDate: S.date, fait: false, important: !!m.important });
  }
  if (m.coup || m.crise) {
    assurerRegime();
    S.regime.coup = clamp(S.regime.coup + (m.coup || 0), 0, 100);
    S.regime.crise = clamp(S.regime.crise + (m.crise || 0), 0, 100);
  }
  if (m.biais) {
    S.biaisSondages = S.biaisSondages || {};
    for (const k of Object.keys(m.biais)) S.biaisSondages[k] = (S.biaisSondages[k] || 0) + m.biais[k];
  }
  S.programmesAppliques.push(id);
  const texte = (formaterLigne(m.titre + " — " + m.parti, deltas) || m.titre) + " Verdict du module : " + (m.faisable && m.faisable.verdict || "") + ".";
  S.journal.unshift({ date: S.date, texte, statut: "programme", prevus: [m.source || ""], decisionDate: S.date });
  log(texte, (deltas.confianceMarches || 0) < -1 || (deltas.popularite || 0) < 0 ? "neg" : "pos", [{ qui: m.parti, texte: m.propose || "" }]);
  S.recap = { du: S.date, au: S.date, pas: "programme", pause: null, titre: "Mesure de programme", lignes: [{ dejaFormate: true, cause: texte, prevus: [] }], residual: {}, avant: photo(), apres: photo(), decision: true };
  if (isBrowser) render();
  return { ok: true };
}
function choisirPrimaire(oui) {
  if (!S) return { ok: false };
  if (S.primaire) return { ok: false, raison: "Le choix est déjà fait." };
  S.primaire = oui ? "oui" : "non";
  S.biaisSondages = S.biaisSondages || {};
  const b = oui ? { LR: 0.8, Renaissance: 0.5, Horizons: -0.4 } : { Horizons: 0.5, LR: -0.3, Renaissance: -0.3 };
  const lignes = [];
  for (const k of Object.keys(b)) {
    S.biaisSondages[k] = (S.biaisSondages[k] || 0) + b[k];
    lignes.push(`${k} ${b[k] > 0 ? "+" : ""}${f1(b[k])} pt`);
  }
  const texte = oui
    ? `Candidat unique : vous entrez dans la primaire. Philipp accepte la réunion de Gérard Larcher pour le rassemblement, la présidentielle et les législatives, mais pas la primaire. « Cette primaire, je n'y participerai pas. Point. » Le candidat unique dépend de ce refus. Intentions ${lignes.join(", ")}.`
    : `Candidat unique : vous refusez la primaire, comme Philipp. Il veut bien la réunion, pas le départage. Sans lui, il n'y a pas de candidat unique. Intentions ${lignes.join(", ")}.`;
  S.journal.unshift({ date: S.date, texte, statut: "carrière", prevus: ["France 24, 11 novembre 2026 ; franceinfo, 12 novembre 2026."], decisionDate: S.date });
  log(texte, oui ? "pos" : "");
  if (isBrowser) render();
  return { ok: true };
}
function renderProgrammes() {
  const list = programmesPays();
  if (!list.length) { page("<h2>Programmes</h2><p class=note>Pas de corpus sourcé pour ce pays dans cette version.</p>"); return; }
  const primaire = (D.id === "fr") ? `<div class=card><b>Primaire / candidat unique du bloc central</b><p>Gérard Larcher propose de réunir Retaillea, Lisnar, Atta et Philipp. Le 16 novembre, Philipp accepte la réunion, seulement pour le rassemblement, la présidentielle et les législatives. « Cette primaire, je n'y participerai pas. Point. » Il tacle Lisnar : la liberté qu'il revendique n'est pas l'ultralibéralisme de Javier Milei. Atta, Retaillea et Lisnar sont pour la primaire. Leurs directeurs de campagne se voient le 17 novembre, sans l'équipe de Philipp. Le candidat unique dépend surtout de ce refus.</p><p>${S.primaire ? "Choix déjà enregistré : " + (S.primaire === "oui" ? "vous entrez dans la primaire, Philipp reste dehors" : "vous refusez la primaire, comme Philipp") + "." : ""}</p><button type=button id=primOui ${S.primaire ? "disabled" : ""}>Entrer dans la primaire</button> <button type=button id=primNon ${S.primaire ? "disabled" : ""}>Refuser la primaire</button></div>` : "";
  const bloc = list.map(p => `<h2>${esc(p.parti)} — ${esc(p.candidat)}</h2><p class=note>${esc(p.intro || "")}</p>` + (p.mesures || []).map(m => {
    const f = m.faisable || {};
    const deja = (S.programmesAppliques || []).includes(m.id);
    const v = f.verdict || "";
    const cls = /infaisable|bloqu|non en/i.test(v) ? "param" : /faisable|^oui$/i.test(v) ? "est" : "modele";
    return `<div class=card><b>${esc(m.titre)}</b> <span class="badge ${cls}">${esc(v)}</span>
      <p>${esc(m.propose)}</p>
      <p><b>Coût.</b> ${esc(m.cout)} <span class=note>${esc(m.source)}</span></p>
      <div class=tablewrap><table><tr><th>Budget</th><th>Constitution</th><th>Droit européen</th><th>Marchés</th><th>Majorité</th></tr>
      <tr><td>${esc(f.budget || "")}</td><td>${esc(f.constitution || "")}</td><td>${esc(f.europe || "")}</td><td>${esc(f.marches || "")}</td><td>${esc(f.majorite || "")}</td></tr></table></div>
      <p class=note>${esc(f.pourquoi || "")}</p>
      <button type=button data-prog="${esc(m.id)}" ${deja ? "disabled" : ""}>${deja ? "Déjà appliquée" : "Appliquer dans la partie"}</button></div>`;
  }).join("")).join("");
  page(`<h2>Programmes 2027</h2><p class=note>Mesures relevées sur les sites des partis, dans la presse et dans des chiffrages publiés. Quand un coût n'a pas été isolé, c'est écrit. Faisable, difficile ou bloqué : budget, Constitution, droit européen, marchés, majorité. Seuls les candidats à la présidentielle perdent la dernière lettre.</p>${primaire}${bloc}`);
  document.querySelectorAll("[data-prog]").forEach(b => b.onclick = () => appliquerProgramme(b.dataset.prog));
  const oui = $("#primOui"), non = $("#primNon");
  if (oui) oui.onclick = () => choisirPrimaire(true);
  if (non) non.onclick = () => choisirPrimaire(false);
}
function renderActu() {
  const items = (S && S.actu) || [];
  if (!items.length) { page(`<h2>Actu réelle</h2><p class=note>Le fichier data/actu.json n'est pas encore chargé, ou il est vide.</p>`); return; }
  const biais = S.biaisSondages || {};
  const deja = Object.keys(biais).filter(k => biais[k]).map(k => `${k} ${biais[k] > 0 ? "+" : ""}${f1(biais[k])}`).join(", ") || "aucun";
  page(`<h2>Actu réelle</h2><p class=note>Faits datés, avec leur source. Quand la date du jeu atteint la date de l'événement, un biais de sondage est ajouté. Ce biais est une règle du jeu, pas un sondage d'institut. Biais déjà intégrés : ${esc(deja)}. Ils se voient dans l'onglet Élections.</p>` + items.map(it => {
    const passe = it.date <= S.date;
    return `<div class=news><span class=k>${esc(it.date)}</span> — <b>${esc(it.evenement)}</b> <span class="badge ${passe ? "est" : "modele"}">${passe ? "Déjà dans la partie" : "Pas encore atteint"}</span><p>${esc(it.resume)}</p>${(it.propositions || []).length ? `<ul class=propre>${it.propositions.map(p => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}<p class=note>${esc(it.source)}</p></div>`;
  }).join(""));
}
function renderCarriere() {
  const p = S.perso || {};
  const seuil = seuilInvestiture();
  const groupes = ((D.politique && D.politique.assemblee) || []).filter(g => g.p !== p.parti);
  const t = typeRegime();
  const investiturePossible = t !== "presidentiel" && t !== "guide";
  page(`<h2>Carrière</h2>
    <div class=card><b>${esc(p.nom || "")}</b> — ${esc(labelRole(p.role))} · ${esc(p.parti || "")} · ${esc(labelIdeo(p.ideologie))}
    <p>${S.executif ? "Vous dirigez. Les décisions de l'onglet Décisions sont libres." : "Vous n'avez pas le budget. Un meeting toutes les deux semaines, des alliances, puis l'investiture ou l'élection."}</p>
    <p>Assise du modèle : <b>${f0(S.soutien)}</b>${investiturePossible && !S.executif ? ` · investiture à partir de ${seuil}` : ""}. Meetings : assise de campagne ${f0(p.assise || 0)}. ${p.prochainMeeting && S.date < p.prochainMeeting ? `Prochain meeting le ${esc(fmtCourt(p.prochainMeeting))}.` : "Un meeting est possible maintenant."}</p>
    <p class=note>Financement de campagne : <b>${f0((S.financement && S.financement.niveau) || 55)}/100</b>. ${esc((S.financement && S.financement.label) || "")} Un meeting rapporte moins sans prêt.</p>
    <p class=note>Alliances déjà nouées : ${esc((p.alliances || []).join(", ") || "aucune")}. Prochain scrutin : ${esc(fmtCourt(dateElection()))}, ${esc(scrutinCourant().label || "")}.</p>
    <button type=button id=meeting ${p.prochainMeeting && S.date < p.prochainMeeting ? "disabled" : ""}>Tenir un meeting</button>
    ${S.executif ? "" : `<button type=button id=debat>Débat</button> <button type=button id=levee ${S.leveeFaite ? "disabled" : ""}>Levée de fonds</button> <button type=button id=scrutinCamp>Fixer le scrutin dans 10 semaines</button>`}
    ${investiturePossible ? `<button type=button id=invest ${S.executif || S.soutien < seuil ? "disabled" : ""}>Demander l'investiture</button>` : "<p class=note>Dans ce régime, l'Assemblée ne nomme pas le chef de l'exécutif. Le chemin passe par l'élection.</p>"}
    </div>
    ${S.executif ? "" : `<h2>Sondages de campagne</h2><div class=card>${(S.urne || []).map(c => `<div class=row><label>${esc(c.n)}</label><span class=bar style="width:${Math.min(70, Math.max(2, c.base))}%;background:${c.c || "#f5b700"}"></span>${f1(c.base)} %</div>`).join("")}<p class=note>Règle du modèle, pas un institut. Un débat et les meetings déplacent ces intentions avant le scrutin.</p></div>`}
    <h2>Alliances</h2>
    <p class=note>Le rapprochement est une règle du modèle, pas une négociation réelle. Plus les lignes sont éloignées, moins l'appoint est solide.</p>
    ${groupes.map(g => `<div class=card><b>${esc(g.p)}</b> — ${g.s} sièges · ligne du modèle : ${esc(labelIdeo(ideoGroupe(g.p)))}
      <div><button type=button data-all="${esc(g.p)}" ${(p.alliances || []).indexOf(g.p) >= 0 ? "disabled" : ""}>${(p.alliances || []).indexOf(g.p) >= 0 ? "Déjà allié" : "Proposer une alliance"}</button></div></div>`).join("")}`);
  const m = $("#meeting"); if (m) m.onclick = () => actionMeeting();
  const deb = $("#debat"); if (deb) deb.onclick = () => { const r = actionDebat(); if (!r.ok) modal("Débat", `<p>${esc(r.raison || "")}</p>`); };
  const lev = $("#levee"); if (lev) lev.onclick = () => { const r = actionLevee(); if (!r.ok) modal("Financement", `<p>${esc(r.raison || "")}</p>`); };
  const sc = $("#scrutinCamp"); if (sc) sc.onclick = () => { const r = proposerScrutin(); if (!r.ok) modal("Scrutin", `<p>${esc(r.raison || "")}</p>`); };
  const inv = $("#invest"); if (inv) inv.onclick = () => { const r = actionInvestiture(); if (!r.ok && isBrowser) modal("Investiture", `<p>${esc(r.raison || "")}</p>`); };
  document.querySelectorAll("[data-all]").forEach(b => b.onclick = () => actionAlliance(b.dataset.all));
}
function renderCreation() {
  const figs = figuresPays();
  const partis = ((D.politique && D.politique.assemblee) || []).map(g => g.p);
  const t = typeRegime();
  const cartes = figs.map(f => `<button type=button class="card choix" data-fig="${esc(f.nom)}"><b>${esc(f.nom)}</b><br><span class=note>${esc(labelRole(f.role))} · ${esc(f.parti)} · ${esc(labelIdeo(f.ideologie))}</span></button>`).join("");
  $("#main").innerHTML = `<h2>Qui incarnez-vous ?</h2>
    <p class=note>${esc(D.nom)}. ${esc((D.fiche && D.fiche.resume) || "")} Seuls les candidats à la présidentielle perdent la dernière lettre. Les autres personnalités gardent leur nom. Un personnage créé garde le nom que vous écrivez. Le programme annoncé ne vous interdit aucune décision : il a un coût si vous vous en écartez. Régime du modèle : ${esc(t)}.</p>
    <h2>Personnalités</h2><div class="choices">${cartes}</div>
    <h2>Créer un personnage</h2>
    <div class=card>
      <div class=row><label>Nom</label><input id=cnom type=text maxlength=48 placeholder="Votre nom"></div>
      <div class=row><label>Parti</label><select id=cparti><option value="">Nouveau parti</option>${partis.map(p => `<option>${esc(p)}</option>`).join("")}</select></div>
      <div class=row><label>Nom du nouveau parti</label><input id=cnpart type=text maxlength=48 placeholder="Si vous n'en choisissez pas un existant"></div>
      <div class=row><label>Idéologie</label><select id=cido>${IDEOLOGIES.map(i => `<option value="${i.id}">${esc(i.label)}</option>`).join("")}</select></div>
      <div class=row><label>Départ</label><select id=crole>${ROLES.map(r => `<option value="${r.id}">${esc(r.label)} — ${esc(r.detail)}</option>`).join("")}</select></div>
      <div class=row><label>Fiscal</label><select id=cfis><option value=baisse>Baisser les prélèvements</option><option value=stable selected>Tenir le cap</option><option value=hausse>Financer par l'impôt</option></select></div>
      <div class=row><label>Social</label><select id=csoc><option value=coupes>Réduire la dépense sociale</option><option value=stable selected>Tenir le cap</option><option value=depenses>Dépenser davantage</option></select></div>
      <div class=row><label>Institutions</label><select id=cinst><option value=statut selected>Statu quo</option><option value=reforme>Réforme</option><option value=rupture>Rupture</option></select></div>
      <p>Deux traits au plus.</p>
      ${TRAITS.map(tr => `<label class=note><input type=checkbox value="${tr.id}" data-trait> ${esc(tr.label)} — ${esc(tr.detail)}</label><br>`).join("")}
      <p class=note>Partir de zéro : vous n'avez pas l'exécutif. Meetings, débat, levée de fonds, sondages, puis un scrutin. Au pouvoir : vous votez dès le premier jour. Le rôle choisi ci-dessus est repris, sauf si vous forcez l'un des deux départs.</p>
      <p><button type=button id=cgo class=primary>Fonder avec ce rôle</button> <button type=button id=zero>Partir de zéro</button> <button type=button id=pouvoir>Commencer au pouvoir</button></p>
    </div>`;
  document.querySelectorAll("[data-fig]").forEach(b => b.onclick = () => {
    const f = figs.find(x => x.nom === b.dataset.fig);
    if (!f) return;
    enCreation = false;
    nouvelle({ ...f, origine: "reel", traits: f.traits || [], programme: { fiscal: "stable", social: "stable", institutions: "statut" } });
    view = "dash";
    render();
  });
  const fonder = (force) => {
    const nom = ($("#cnom").value || "").trim();
    if (nom.length < 2) { modal("Personnage", "<p>Indiquez un nom d'au moins deux lettres.</p>"); return; }
    const partiSel = $("#cparti").value;
    const parti = partiSel || ($("#cnpart").value || "").trim() || "Mouvement";
    const traits = [];
    document.querySelectorAll("[data-trait]").forEach(c => { if (c.checked && traits.length < 2) traits.push(c.value); });
    let role = $("#crole").value;
    if (force === "zero") role = "citoyen";
    if (force === "pouvoir") role = typeRegime() === "parlementaire" || typeRegime() === "semi" ? "premier" : "president";
    enCreation = false;
    nouvelle({
      origine: "cree", nom, parti, nouveau: !partiSel, ideologie: $("#cido").value, role, traits,
      programme: { fiscal: $("#cfis").value, social: $("#csoc").value, institutions: $("#cinst").value },
      popularite: role === "citoyen" ? 18 : 28
    });
    if (force === "zero") poserUne("CAMPAGNE", nom + " part de zéro", "Pas d'exécutif. Le chemin passe par les meetings, un débat, l'argent et un scrutin.");
    view = force === "zero" ? "vie" : "dash";
    render();
  };
  const go = $("#cgo");
  if (go) go.onclick = () => fonder(null);
  const zero = $("#zero");
  if (zero) zero.onclick = () => fonder("zero");
  const pouvoir = $("#pouvoir");
  if (pouvoir) pouvoir.onclick = () => fonder("pouvoir");
  const dateEl = $("#date"), horloge = $("#horloge");
  if (dateEl) dateEl.textContent = "Créer un personnage";
  if (horloge) horloge.textContent = D.nom;
}
function ficheBilan() {
  const note = (typeof MOTEUR !== "undefined") ? MOTEUR.noteSur20(S) : 10;
  const titre = (typeof MOTEUR !== "undefined") ? MOTEUR.titreMandat(S, note) : "Mandat";
  return { note, titre };
}
function textePartage(bilan) {
  const url = "https://simulateur-politique-france.onrender.com/";
  if (!bilan || !S || !D) return "Statecraft — simulateur politique. Jouable tout de suite, sans compte.\n" + url;
  const b = ficheBilan();
  const e = S.e;
  return `Statecraft — ${b.titre}\nNote ${b.note}/20 · ${D.nom}\n${S.perso ? S.perso.nom : "Partie"} au ${S.date}\nCroissance ${f1(e.croissance)} % · inflation ${f1(e.inflation)} % · chômage ${f1(e.chomage)} %\nDéficit ${f1(e.deficitPct)} % · dette ${f1(e.dettePct)} % · ${monnaie().tauxCourt || "taux"} ${f1(e.oat10)} % · spread ${f1(e.spread || 0)} pt\nBalance ${f0(e.balanceMd || 0)} ${monnaie().unite} · popularité ${f0(e.popularite)} %\nSuccès : ${(S.badges || []).join(", ") || "aucun"}\n${url}`;
}
function partager(bilan) {
  const text = textePartage(!!bilan);
  const url = "https://simulateur-politique-france.onrender.com/";
  const fallback = () => modal("Partager", `<p>Copiez ce bilan :</p><textarea readonly id="partageTexte">${esc(text)}</textarea>`);
  if (navigator.share) {
    navigator.share({ title: "Statecraft", text, url }).catch(err => { if (!err || err.name !== "AbortError") fallback(); });
    return;
  }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => toast("Texte copié", "bien")).catch(fallback);
    return;
  }
  fallback();
}
function montrerBilan() {
  if (!isBrowser || !S) return;
  const b = ficheBilan();
  const e = S.e;
  const d = document.createElement("div");
  d.className = "modal";
  d.innerHTML = `<div class="bilan-carte" id="bilanCarte"><p class="kicker">Bilan de mandat</p><h2>${esc(b.titre)}</h2><div class="note-mandat">${b.note}<small>/20</small></div><p>${esc(S.perso ? S.perso.nom : "Partie")} · ${esc(D.nom)} · ${esc(fmtCourt(S.date))}</p><ul class="propre bilan-chiffres"><li>Croissance ${f1(e.croissance)} %</li><li>Inflation ${f1(e.inflation)} %</li><li>Chômage ${f1(e.chomage)} %</li><li>Déficit ${f1(e.deficitPct)} % du PIB</li><li>Dette ${f1(e.dettePct)} %</li><li>${esc(monnaie().taux)} ${f1(e.oat10)} % · spread ${f1(e.spread || 0)} pt</li><li>Balance ${f0(e.balanceMd || 0)} ${esc(monnaie().unite)}</li><li>Popularité ${f0(e.popularite)} %</li></ul><p class=note>Succès : ${esc((S.badges || []).join(", ") || "aucun")}</p><button type=button class=primary id=partageBilan>Partager</button> <button type=button id=fermeBilan>Fermer</button></div>`;
  document.body.appendChild(d);
  d.querySelector("#partageBilan").onclick = () => partager(true);
  d.querySelector("#fermeBilan").onclick = () => d.remove();
}
function montrerTuto() {
  if (!isBrowser || !S || document.getElementById("tuto")) return;
  try { if (localStorage.getItem("simfr_tuto") === "1") return; } catch (e) { return; }
  const etapes = [
    "Une minute pour entrer. Le temps est dans la barre du bas : +1 semaine fait vivre le pays.",
    "Décider : un curseur, puis le vote. L'effet s'écrit tout de suite, et plus tard à sa date.",
    "Programmes : chaque mesure est faisable, difficile ou bloquée. L'appliquer a un coût visible.",
    "Actu réelle : un fait daté peut bouger les sondages. Ce n'est pas un institut."
  ];
  let i = 0;
  const d = document.createElement("div");
  d.className = "modal";
  d.id = "tuto";
  const paint = () => {
    d.innerHTML = `<div><h2>Prise en main ${i + 1}/4</h2><p>${esc(etapes[i])}</p><button type=button id=tutoNext>${i === 3 ? "C'est parti" : "Suivant"}</button></div>`;
    d.querySelector("#tutoNext").onclick = () => {
      if (i === 3) { try { localStorage.setItem("simfr_tuto", "1"); } catch (e) {} d.remove(); }
      else { i++; paint(); }
    };
  };
  paint();
  document.body.appendChild(d);
}
let promptInstall = null;
if (isBrowser) window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); promptInstall = e; });
function binderPartage() {
  document.querySelectorAll("#partager, #partagerJeu").forEach(b => b.onclick = () => partager(false));
  document.querySelectorAll("#installer").forEach(b => b.onclick = async () => {
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent || "");
    if (promptInstall) { try { await promptInstall.prompt(); } catch (e) {} return; }
    modal("Installer", ios ? "<p>Sur iPhone ou iPad : bouton Partager, puis Sur l'écran d'accueil.</p>" : "<p>Dans le menu du navigateur : Installer Statecraft, ou Ajouter à l'écran d'accueil.</p>");
  });
}
function sauveTrouvee() {
  try {
    if (typeof localStorage === "undefined") return null;
    const clefs = [];
    for (let i = 0; i < localStorage.length; i++) clefs.push(localStorage.key(i));
    for (const k of clefs) {
      if (k !== KEY_FR && !String(k).startsWith("statecraft_")) continue;
      const s = JSON.parse(localStorage.getItem(k) || "null");
      if (s && s.e && s.date && s.paysId) return s;
    }
  } catch (e) {}
  return null;
}
function renderAccueil() {
  const save = sauveTrouvee();
  const marianne = `<svg class="marianne" viewBox="0 0 120 140" aria-hidden="true"><circle cx="60" cy="38" r="22" fill="#f3d5b5"/><path d="M28 36c6-24 58-24 64 0-8 6-16-8-32-8S36 42 28 36z" fill="#ed2939"/><path d="M38 34c8-16 36-16 44 0" fill="none" stroke="#f5b700" stroke-width="4"/><path d="M24 78c8-22 64-22 72 0v48H24z" fill="#002395"/><path d="M24 92h72" stroke="#fff" stroke-width="8"/><circle cx="60" cy="108" r="6" fill="#f5b700"/></svg>`;
  $("#main").innerHTML = `<section class="accueil">${marianne}<p class="kicker">Salle de crise</p><h1>Statecraft</h1><p class="soustitre-accueil">Élysée : Pouvoir &amp; Chaos</p><p>Un mandat jouable tout de suite, sans compte. Semaine, mois ou année : le pays répond. Seuls les candidats à la présidentielle perdent la dernière lettre.</p><div class="accueil-actions"><button type=button class="primary gros" id="jouer">Mandat complet</button><button type=button class="gros" id="rapideAccueil">Partie rapide · 1 an</button><button type=button class="gros" id="continuer" ${save ? "" : "disabled"}>${save ? "Continuer · " + esc(save.paysId || "fr") + " · " + esc(save.date) : "Continuer"}</button><button type=button class="gros" id="choisirPerso">Choisir ou créer un personnage</button><a class="gros lien" href="#pays">Tous les pays</a></div><div class="defis"><p class="kicker">Défis</p><button type=button data-defi="deficit">Sous les 3 %</button><button type=button data-defi="rue">Calmer la rue</button><button type=button data-defi="spread">Tenir le spread</button><button type=button data-defi="censure">Survivre au 49.3</button></div><div id="pays"></div></section>`;
  const pays = $("#pays");
  if (pays) {
    const table = tablePays();
    pays.innerHTML = `<div class="choices">${idsPays().map(id => { const c = table[id]; const f = c.fiche || {}; return `<a class="card choix" href="?pays=${esc(id)}"><h2>${esc(f.drapeau || "")} ${esc(c.nom)}</h2><p>${esc(f.resume || "")}</p></a>`; }).join("")}</div>`;
  }
  $("#jouer").onclick = () => { location.href = "?pays=fr&nouveau=1"; };
  $("#choisirPerso").onclick = () => { location.href = "?pays=fr&nouveau=1"; };
  const rapideAccueil = $("#rapideAccueil");
  if (rapideAccueil) rapideAccueil.onclick = () => { location.href = "?pays=fr&nouveau=1&rapide=1"; };
  document.querySelectorAll("[data-defi]").forEach(b => b.onclick = () => { location.href = "?pays=fr&nouveau=1&defi=" + encodeURIComponent(b.dataset.defi); });
  const outils = document.createElement("div");
  outils.className = "accueil-outils";
  outils.innerHTML = `<button type=button id="installer">Installer l'app</button> <button type=button id="partager">Partager</button> <a class="lien-avis" href="https://github.com/sylvainmucci-rgb/simulateur-politique-france/issues/new">Un avis</a>`;
  $("#jouer").parentElement.appendChild(outils);
  const cont = $("#continuer");
  if (cont && save) cont.onclick = () => { location.href = "?pays=" + encodeURIComponent(save.paysId || "fr"); };
  const dateEl = $("#date"), horloge = $("#horloge");
  if (dateEl) dateEl.textContent = "Statecraft";
  if (horloge) horloge.textContent = "Choisir une partie";
  document.body.classList.add("est-accueil");
}
function renderChoix() {
  const table = tablePays();
  const cartes = idsPays().map(id => {
    const c = table[id];
    const f = c.fiche || {};
    return `<a class="card choix" href="?pays=${esc(id)}"><h2>${esc(f.drapeau || "")} ${esc(c.nom)}</h2><p>${esc(f.resume || "")}</p></a>`;
  }).join("");
  $("#main").innerHTML = `<h2>Statecraft</h2><p class=note>Élysée : Pouvoir &amp; Chaos</p><p>Choisissez un pays. Ensuite, un personnage : une personnalité réelle, ou la vôtre, et un point de départ. Au pouvoir, vous faites votre politique. Sans l'exécutif, la campagne, les alliances et les élections sont le chemin. Seuls les candidats à la présidentielle perdent la dernière lettre.</p><div class="choices">${cartes}</div>`;
  const dateEl = $("#date"), horloge = $("#horloge");
  if (dateEl) dateEl.textContent = "Choisir un pays";
  if (horloge) horloge.textContent = "En attente d'un pays";
}
function renderElec() {
  const tenu = scrutinCourant();
  const label = tenu.label || "Élection";
  const liste = candidatsActifs();
  const barres = `<div class=card>${liste.map(c => { const brut = c.joueur ? clamp((c.base || 20) * 0.6 + (S.e.popularite - 20) * 0.3 + ((S.perso && !S.executif) ? (S.perso.assise || 0) * 0.15 : 0), 2, 60) : c.base; const v = Math.max(0.5, brut + partiBiais(c.p)); return `<div class=row><label>${esc(c.n)} (${esc(c.p)})</label><span class=bar style="width:${Math.min(70, v)}%;background:${c.c}"></span>${f0(v)} %</div>`; }).join("")}</div>`;
  const dernier = S.elu ? `<div class=card><b>Dernier scrutin du modèle</b> — ${esc(S.elu.gagnant)} en tête. Second tour : ${esc(S.elu.finale[0].n)} ${f1(S.elu.r2[0])} % — ${esc(S.elu.finale[1].n)} ${f1(S.elu.r2[1])} %. ${S.executif ? "<span class=good>Vous avez l'exécutif.</span>" : "<span class=warn>Vous êtes dans l'opposition. La carrière continue.</span>"}</div>` : "";
  page(`<h2>${esc(label)}</h2><p class=note>Prochain scrutin le ${esc(fmtCourt(dateElection()))}. Avancer le temps y mène ; la lecture s'y arrête. ${esc(D.noteCandidats || "")}</p>
    ${barres}
    <p class=note>Les points ajoutés par l'onglet Actu réelle, et l'assise d'une campagne hors de l'exécutif, sont une règle du modèle. Ils ne sont pas un sondage.</p>
    ${dernier}`);
}
function drawCharts() {
  if (!isBrowser) return;
  document.querySelectorAll("canvas[data-h]").forEach(c => {
    const d = (S.hist && S.hist[c.dataset.h]) || [];
    if (!d.length) return;
    const x = c.getContext("2d");
    c.width = Math.max(280, c.clientWidth * 2); c.height = 280;
    const W = c.width, H = c.height, mn = Math.min(...d), mx = Math.max(...d), span = (mx - mn) || 1;
    x.clearRect(0, 0, W, H); x.strokeStyle = "#7eb6ff"; x.lineWidth = 3; x.beginPath();
    d.forEach((v, i) => { const px = d.length < 2 ? W / 2 : i / (d.length - 1) * (W - 8) + 4; const py = H - 8 - (v - mn) / span * (H - 16); i ? x.lineTo(px, py) : x.moveTo(px, py); });
    x.stroke();
  });
}
function modal(titre, html) {
  if (!isBrowser) return;
  const d = document.createElement("div");
  d.className = "modal";
  d.innerHTML = `<div><h2>${esc(titre)}</h2>${html}<button type=button>OK</button></div>`;
  d.querySelector("button").onclick = () => d.remove();
  document.body.appendChild(d);
}
function sauver(silent) {
  if (typeof localStorage === "undefined" || !S) return;
  const copie = { ...S, lecture: false };
  try { localStorage.setItem(cleSauvegarde(), JSON.stringify(copie)); } catch (e) {}
  if (!silent) modal("Sauvegarde", "<p>Partie enregistrée dans ce navigateur.</p>");
}
function boot() {
  if (!isBrowser) return;
  let saved = null;
  if (!idDemande()) { renderAccueil(); lier(); return; }
  let forcerNouveau = false;
  try { forcerNouveau = new URLSearchParams(location.search).get("nouveau") === "1"; } catch (e) {}
  if (forcerNouveau) { try { localStorage.removeItem(cleSauvegarde()); } catch (e) {} }
  try { saved = JSON.parse(localStorage.getItem(cleSauvegarde()) || "null"); } catch (e) { saved = null; }
    if (saved && saved.e && saved.date && saved.journal && saved.effets && saved.paysId === D.id) {
    S = saved; S.lecture = false;
    if (!S.perso) poserPerso(persoIncumbent());
    else if (S.executif == null) S.executif = executifDuRole(S.perso.role);
    assurerAgregats();
  } else { enCreation = true; lier(); return; }
  lier();
}
function lier() {
  document.querySelectorAll("nav button").forEach(b => b.onclick = () => {
    if (b.dataset.v === "choix") { location.href = "./index.html"; return; }
    if (!S) return;
    view = b.dataset.v; render();
  });
  document.querySelectorAll("[data-pas]").forEach(b => b.onclick = () => { if (!S) return; if (S.lecture) arreterLecture(); avancer(b.dataset.pas); });
  $("#lecture").onclick = () => basculerLecture();
  $("#vitesse").onchange = () => { S.vitesse = +$("#vitesse").value; if (S.lecture) { arreterLecture(); basculerLecture(); } };
  $("#save").onclick = () => sauver(false);
  $("#reset").onclick = () => { if (typeof confirm === "function" && !confirm("Recommencer ?")) return; arreterLecture(); try { localStorage.removeItem(cleSauvegarde()); } catch (e) {} S = null; enCreation = !!idDemande(); view = "dash"; render(); };
  const plus = $("#plusNav");
  if (plus) plus.onclick = () => document.body.classList.toggle("nav-ouverte");
  const outilsBtn = $("#outilsBtn");
  if (outilsBtn) outilsBtn.onclick = () => document.body.classList.toggle("outils-ouverts");
  const sonBtn = $("#sonBtn");
  if (sonBtn) {
    const majSon = () => { sonBtn.textContent = localStorage.getItem("simfr_son") === "1" ? "Sons : oui" : "Sons : non"; };
    majSon();
    sonBtn.onclick = () => { localStorage.setItem("simfr_son", localStorage.getItem("simfr_son") === "1" ? "0" : "1"); majSon(); son("neutre"); };
  }
  binderPartage();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  chargerActu();
  render();
}
const SIM = { nouvelle, avancer, voter, draftInit, deciderBouclier, resoudreSpecial, appliquerRupture, appliquerProgramme, integrerActu, choisirPrimaire, actionMeeting, actionAlliance, actionInvestiture, appliquerRetraites, lancerReferendum, promulguerConstituante, actionDebat, actionLevee, proposerScrutin, recomposerAssemblee, photo, fmtDate, addDays, addMonths, etat: () => S, idsPays };
if (typeof globalThis !== "undefined") globalThis.SIM = SIM;
boot();
