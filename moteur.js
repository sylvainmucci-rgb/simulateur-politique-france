"use strict";
/* Formules lisibles du modèle : spread, commerce, diagnostic institutionnel, bilan.
   Branché par app.js. Les ordres de grandeur sont des règles de jeu, pas une prévision. */
(function (root) {
  function n(x, d) { const v = Number(x); return Number.isFinite(v) ? v : (d || 0); }

  function spreadPoints(e) {
    const oat = n(e && e.oat10);
    const bund = n(e && e.bund10);
    return oat - bund;
  }

  function pasCommerce(e, q, ctx) {
    const tarif = n(ctx && ctx.tarif);
    const petrole = n(ctx && ctx.petroleEcart);
    const compet = n(ctx && ctx.compet);
    const exportateur = !!(ctx && ctx.exportateur);
    const g = n(e.croissance);
    const demande = exportateur ? (g - 1) * -0.4 : (g - 1.1) * 0.6;
    const choc = (exportateur ? petrole * 0.15 : -petrole * 0.03) - tarif * 0.04 - compet * 3;
    e.balanceMd = n(e.balanceMd) + (demande + choc) * q;
    return e.balanceMd;
  }

  function perspectiveDe(e) {
    if (!e) return "stable";
    if (n(e.deficitPct) > 5 && n(e.dettePct) > 110) return "négative";
    if (n(e.deficitPct) <= 3 && n(e.dettePct) < 100) return "positive";
    if (n(e.deficitPct) <= 3) return "stable";
    return "stable";
  }

  function diagnostic(p) {
    const lignes = [];
    const pays = p.pays || "fr";
    const voix = Math.round(n(p.voix));
    const seuil = Math.round(n(p.seuil, 200));
    const soutien = Math.round(n(p.soutien));
    const majorité = Math.round(n(p.majorite, pays === "fr" ? 289 : seuil));
    const cc = p.cc || [];
    if (cc.length) {
      lignes.push({ domaine: "Contrôle", etat: "bloqué", pourquoi: cc[0] });
    }
    if (pays === "fr") {
      const abs = soutien >= 289;
      lignes.push({
        domaine: "Assemblée",
        etat: abs ? "faisable" : "difficile",
        pourquoi: abs
          ? "Majorité absolue acquise : " + soutien + " voix sur 289."
          : "Majorité absolue non acquise : " + soutien + " voix, il en faut 289. Le modèle peut encore adopter au seuil relatif de " + seuil + " voix (" + voix + " estimées). Sans 289, le texte reste fragile."
      });
      lignes.push({
        domaine: "Sénat et CMP",
        etat: p.senat === false ? "bloqué" : "difficile",
        pourquoi: p.senat === false
          ? "Le Sénat a été écarté : la navette n'existe plus, et c'est une crise, pas une procédure."
          : "Navette : le Sénat peut amender et ralentir. En désaccord, commission mixte paritaire. Sur le PLF et le PLFSS, l'Assemblée a le dernier mot. Le Sénat a rejeté le 16 novembre 2026 la désindexation des pensions : ce n'est pas la loi promulguée."
      });
      const censure = n(p.censureVoix);
      lignes.push({
        domaine: "49.3",
        etat: censure >= 289 ? "bloqué" : "difficile",
        pourquoi: censure >= 289
          ? "Motion de censure estimée à " + Math.round(censure) + " voix sur 289 : le 49.3 renverse le gouvernement et le texte tombe."
          : "Le 49.3 fait adopter le texte sans vote. Censure estimée : " + Math.round(censure) + " voix, seuil 289. Faure et la gauche votent la censure. Le RN ne s'y joint que si le texte est hostile (TVA en hausse ou coupes fortes)."
      });
      lignes.push({
        domaine: "Article 47",
        etat: "difficile",
        pourquoi: p.date >= "2027-01-13"
          ? "Le délai de 70 jours après le rejet du PLF le 4 novembre est passé (13 janvier 2027). L'ordonnance reste disputée : en 1979 et en 2024, un rejet a été lu comme un vote. Jamais utilisée sous la Ve. Ce n'est pas le chemin du vote ordinaire."
          : "Le vote ordinaire ne dépend pas de l'article 47. Avant le 13 janvier 2027, le délai de 70 jours après le rejet du 4 novembre n'est pas écoulé : forcer l'ordonnance est encore plus explosif."
      });
      if (p.article16) {
        lignes.push({ domaine: "Article 16", etat: "bloqué", pourquoi: "L'article 16 interdit la dissolution. Le Conseil constitutionnel statue d'office après 60 jours." });
      }
      if (n(p.deficit) > 3) {
        lignes.push({
          domaine: "Droit de l'UE",
          etat: "difficile",
          pourquoi: "Déficit " + n(p.deficit).toFixed(1).replace(".", ",") + " % du PIB, au-dessus du plafond de 3 %. Procédure pour déficit excessif : Bruxelles ne bloque pas chaque article, la trajectoire se paie en spread et en semestre européen."
        });
      } else {
        lignes.push({ domaine: "Droit de l'UE", etat: "faisable", pourquoi: "Le déficit du modèle est revenu au plus à 3 % du PIB. La procédure ne disparaît pas d'un clic, mais le chiffre ne l'aggrave plus." });
      }
      lignes.push({
        domaine: "Constitution",
        etat: cc.length ? "bloqué" : "faisable",
        pourquoi: cc.length ? cc.join(" ") : "Rien dans ce curseur ne heurte, dans le modèle, le Conseil constitutionnel. Une révision (RIC, VIe République, suppression du Sénat) passe par l'article 89 : même texte dans les deux chambres, puis référendum ou Congrès aux trois cinquièmes."
      });
    } else {
      lignes.push({
        domaine: "Chambre",
        etat: voix >= seuil ? "faisable" : "bloqué",
        pourquoi: voix >= seuil
          ? "Score politique " + voix + ", au-dessus du seuil " + seuil + "."
          : "Score politique " + voix + ", sous le seuil " + seuil + ". Le texte ne passe pas."
      });
      if (cc.length) lignes.push({ domaine: "Contrôle", etat: "bloqué", pourquoi: cc.join(" ") });
    }
    const bloque = lignes.some(l => l.etat === "bloqué");
    const difficile = lignes.some(l => l.etat === "difficile");
    return { lignes, synthese: bloque ? "bloqué" : difficile ? "difficile" : "faisable" };
  }

  function htmlDiagnostic(d) {
    const cls = { faisable: "est", difficile: "modele", bloqué: "param" };
    return d.lignes.map(l => `<div class="garde"><span class="badge ${cls[l.etat] || "modele"}">${l.etat}</span> <b>${l.domaine}.</b> ${l.pourquoi}</div>`).join("");
  }

  function evenementSocial(e, tour, deja) {
    const t = n(e && e.tensionSociale);
    if (t < 68 || deja === tour) return null;
    const tirage = Math.random();
    const seuil = t > 85 ? 0.62 : t > 76 ? 0.4 : 0.22;
    if (tirage > seuil) return { passe: true };
    if (t > 85) {
      return {
        cause: "Blocages",
        titre: "Blocages : dépôts, rocades ou raffineries. L'activité décroche avant même le chiffre du trimestre.",
        ton: "neg",
        important: true,
        immediat: { croissance: -0.18, popularite: -2, tensionSociale: 3, confianceMarches: -2, greve: 18 },
        differe: [{ semaines: 3, croissance: -0.12, chomage: 0.08 }]
      };
    }
    if (t > 76) {
      return {
        cause: "Manifestations",
        titre: "Manifestations nationales. La rue pèse sur la semaine parlementaire.",
        ton: "neg",
        important: true,
        immediat: { popularite: -1, tensionSociale: 2, greve: 8 },
        differe: [{ semaines: 2, confianceMarches: -1 }]
      };
    }
    return {
      cause: "Grèves",
      titre: "Grèves reconduites dans un service public. Le conflit n'est pas encore un blocage général.",
      ton: "neg",
      important: true,
      immediat: { popularite: -1, croissance: -0.06, greve: 14, tensionSociale: 1 },
      differe: [{ semaines: 2, croissance: -0.05 }]
    };
  }

  function cartes() {
    return [
      { t: "La rue devant Matignon", d: "Les syndicats demandent un geste cette semaine. Céder calme la tension tout de suite et coûte un peu de crédibilité budgétaire dans six semaines.", a: "Ouvrir une concertation payée", b: "Tenir le cap", ea: { popularite: 2, tensionSociale: -4 }, eb: { popularite: -2, tensionSociale: 5, confianceMarches: 1 }, da: [{ semaines: 6, depMission: { emploi: 1.2 }, confianceMarches: -1 }], db: [{ semaines: 3, greve: 10, croissance: -0.08 }] },
      { t: "Le spread s'ouvre à l'aube", d: "Les OAT décrochent du Bund avant votre texte. Rassurer resserre le spread plus tard. Ignorer, c'est laisser la charge de la dette dériver.", a: "Annoncer une trajectoire chiffrée", b: "Dire que les marchés n'ont pas à voter", ea: { confianceMarches: 4, popularite: -1 }, eb: { confianceMarches: -4, tensionSociale: 1 }, da: [{ semaines: 4, confianceMarches: 2 }], db: [{ semaines: 4, confianceMarches: -2 }] },
      { t: "Un allié lâche la semaine", d: "Sans compromis, l'ordre du jour meurt. Le siège symbolique ne donne pas 289 voix. Il évite une humiliation immédiate.", a: "Donner un gage", b: "Refuser le marchandage", ea: { tensionSociale: -2 }, eb: { popularite: -1, tensionSociale: 4 }, da: [{ semaines: 2, popularite: -0.5 }], db: [{ semaines: 1, confianceMarches: -1 }] },
      { t: "L'agence met sous surveillance", d: "Perspective négative évoquée, pas encore une dégradation. Un signal budgétaire peut suffire. Un haussement d'épaules aussi.", a: "Geler une dépense nouvelle", b: "Contester la méthode de l'agence", ea: { confianceMarches: 3, popularite: -1 }, eb: { confianceMarches: -3, popularite: 1 }, da: [{ semaines: 8, confianceMarches: 2 }], db: [{ semaines: 8, confianceMarches: -2 }] },
      { t: "Le Sénat réécrit l'article", d: "La chambre haute renvoie un morceau du texte. Accepter la navette prend du temps. Passer en force rapproche le 49.3.", a: "Accepter la navette", b: "Préparer le 49.3", ea: { popularite: 1, tensionSociale: -1 }, eb: { popularite: -2, tensionSociale: 4, confianceMarches: 1 }, da: [{ semaines: 4, confianceMarches: 1 }], db: [{ semaines: 2, tensionSociale: 2 }] }
    ];
  }

  function noteSur20(s) {
    const e = (s && s.e) || {};
    const base = (s && s.base) || {};
    let pts = 0;
    const def = n(e.deficitPct, 5);
    pts += def <= 3 ? 4 : def <= 4 ? 3 : def <= 5.5 ? 2 : def <= 7 ? 1 : 0;
    const dd = n(e.dettePct) - n(base.dettePct, e.dettePct);
    pts += dd <= -2 ? 3 : dd <= 1 ? 2 : dd <= 6 ? 1 : 0;
    const ch = n(e.chomage) - n(base.chomage, e.chomage);
    pts += ch <= -0.4 ? 3 : ch <= 0.2 ? 2 : ch <= 1 ? 1 : 0;
    const g = n(e.croissance);
    pts += g >= 1.5 ? 3 : g >= 0.8 ? 2 : g >= 0.2 ? 1 : 0;
    const pop = n(e.popularite);
    pts += pop >= 45 ? 3 : pop >= 32 ? 2 : pop >= 22 ? 1 : 0;
    const ten = n(e.tensionSociale);
    pts += ten <= 40 ? 2 : ten <= 60 ? 1 : 0;
    const conf = n(e.confianceMarches);
    pts += conf >= 60 ? 2 : conf >= 45 ? 1 : 0;
    return Math.max(0, Math.min(20, pts));
  }

  function titreMandat(s, note) {
    const e = (s && s.e) || {};
    if (s && s.regime && s.regime.constitution === "VI") return "L'architecte de la VIe";
    if (s && s.regime && !s.regime.ue) return "Le mandat de la rupture européenne";
    if (s && s.regime && s.regime.article16) return "L'exception qui s'installe";
    if (n(e.tensionSociale) >= 75) return "Le mandat de la rue";
    if (n(e.deficitPct) <= 3 && note >= 12) return "Le pompier du déficit";
    if ((n(e.oat10) - n(e.bund10)) >= 2.2) return "Le quinquennat du spread";
    if (n(e.popularite) >= 48 && n(e.deficitPct) > 4.5) return "L'emprunt de popularité";
    if (n(e.chomage) + 0.3 < n(s && s.base && s.base.chomage, e.chomage) && n(e.croissance) > 1) return "Le retour de l'emploi";
    if ((s && s.n493Tenus || 0) >= 3) return "Le survivant du 49.3";
    if (note >= 15) return "Le mandat qui tient";
    if (note >= 10) return "Le milieu de mandat";
    if (note >= 6) return "La séquence usée";
    return "Le mandat à la dérive";
  }

  function apercuCarte(cote, carte) {
    const e = cote === "a" ? carte.ea : carte.eb;
    const d = cote === "a" ? carte.da : carte.db;
    return { immediat: e || {}, differe: d || [] };
  }

  function xml(s) {
    return String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]));
  }
  function rangGroupe(nom) {
    const x = (nom || "").toLowerCase();
    if (/lfi|insoumis/.test(x)) return 0;
    if (/pcf|gdr|commun/.test(x)) return 1;
    if (/écolog|ecolo|vert|green/.test(x)) return 2;
    if (/\bps\b|socialiste|travaill|labour|démocrate|democrat|morena|psoe|sumar/.test(x)) return 3;
    if (/liot|divers|centre|vacant/.test(x)) return 4;
    if (/ensemble|renaissance|horizons|modem|libéral/.test(x)) return 5;
    if (/\blr\b|républicain|republican|conserv|cdu|droite|pp\b/.test(x)) return 6;
    if (/rn|rassemblement|reform|souverain|afd|lega|likoud/.test(x)) return 7;
    return 4;
  }
  function ordreHemicycle(groupes) {
    return (groupes || []).map(g => ({ p: g.p, s: Math.max(0, Math.round(n(g.s))), c: g.c || "#4fa3d1" })).filter(g => g.s > 0).sort((a, b) => rangGroupe(a.p) - rangGroupe(b.p) || a.p.localeCompare(b.p, "fr"));
  }
  function groupeDuJoueur(parti, groupes) {
    const liste = groupes || [];
    if (!parti) return null;
    const direct = liste.find(g => g.p === parti || (parti.length > 2 && (g.p.indexOf(parti) >= 0 || parti.indexOf(g.p) >= 0)));
    if (direct) return direct.p;
    const p = parti.toLowerCase();
    if (/renaissance|horizons|modem|ensemble/.test(p)) {
      const e = liste.find(g => /ensemble/i.test(g.p));
      if (e) return e.p;
    }
    if (/^lr$|les républicains|républicain/.test(p) && !/us|américain/.test(p)) {
      const e = liste.find(g => /^LR\b/i.test(g.p));
      if (e) return e.p;
    }
    return null;
  }
  function postureGroupes(groupes, ctx) {
    const c = ctx || {};
    const hostile = n(c.tvaDelta) > 0.2 || !!c.coupes;
    const joueur = groupeDuJoueur(c.partiJoueur, groupes);
    const allies = c.alliances || [];
    return ordreHemicycle(groupes).map(g => {
      if (c.mode === "composition") return { p: g.p, s: g.s, c: g.c, vote: "siege" };
      const low = g.p.toLowerCase();
      const allie = g.p === joueur || allies.indexOf(g.p) >= 0;
      let vote = "abstention";
      const gauche = /ps|lfi|écolog|ecolo|pcf|gdr/.test(low);
      const rn = /\brn\b|rassemblement/.test(low);
      if (c.pays === "fr" && c.mode === "493") vote = (gauche || (rn && hostile)) ? "censure" : "subit";
      else if (allie) vote = "pour";
      else if (c.pays === "fr" && gauche) vote = (hostile || n(c.ageDelta) > 0.2) ? "contre" : (c.haussesSociales ? "pour" : "abstention");
      else if (c.pays === "fr" && rn) vote = hostile ? "contre" : "abstention";
      else if (c.pays === "fr" && /^lr\b|républicain/.test(low)) vote = (n(c.ageDelta) > 0.2 || n(c.tvaDelta) > 0.2) ? "pour" : (c.haussesSociales ? "contre" : "abstention");
      else if (allie) vote = "pour";
      return { p: g.p, s: g.s, c: g.c, vote };
    });
  }
  function hemicycle(groupes, opts) {
    const o = opts || {};
    const ranges = postureGroupes(groupes, o);
    const total = ranges.reduce((a, g) => a + g.s, 0) || 1;
    const majorite = Math.round(n(o.majorite, o.pays === "fr" ? 289 : Math.floor(total / 2) + 1));
    const rows = total > 400 ? 7 : 5;
    const counts = [];
    let left = total;
    for (let r = 0; r < rows; r++) {
      const k = Math.max(1, Math.round(left / (rows - r)));
      counts.push(Math.min(k, left));
      left -= counts[r];
    }
    if (left > 0) counts[counts.length - 1] += left;
    const teinte = { contre: "#8a3034", abstention: "#5c6b7a", censure: "#ed2939" };
    let si = 0;
    const dots = [];
    const cx = 200, cy = 198;
    for (let r = 0; r < rows; r++) {
      const nb = counts[r];
      const radius = 52 + r * (rows > 5 ? 20 : 26);
      for (let k = 0; k < nb; k++) {
        let curseur = si;
        let g = ranges[0];
        let acc = 0;
        for (const gr of ranges) { if (curseur < acc + gr.s) { g = gr; break; } acc += gr.s; }
        const t = nb === 1 ? 0.5 : k / (nb - 1);
        const ang = Math.PI * (1 - t);
        const x = cx + Math.cos(ang) * radius;
        const y = cy - Math.sin(ang) * radius;
        const fill = (g && teinte[g.vote]) || (g && g.c) || "#4fa3d1";
        dots.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rows > 5 ? 2.15 : 3.1}" fill="${xml(fill)}"><title>${xml(g ? g.p + " · " + g.vote : "")}</title></circle>`);
        si++;
      }
    }
    const tMaj = total <= 1 ? 0.5 : Math.min(0.98, (majorite - 1) / (total - 1));
    const angM = Math.PI * (1 - tMaj);
    const x2 = cx + Math.cos(angM) * (52 + (rows - 1) * (rows > 5 ? 20 : 26) + 8);
    const y2 = cy - Math.sin(angM) * (52 + (rows - 1) * (rows > 5 ? 20 : 26) + 8);
    const comptes = { pour: 0, contre: 0, abstention: 0, censure: 0, subit: 0 };
    ranges.forEach(g => { comptes[g.vote] = (comptes[g.vote] || 0) + g.s; });
    const svg = `<svg class="hemicycle" viewBox="0 0 400 220" role="img" aria-label="Hémicycle">
      <line x1="${cx}" y1="${cy}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#f5b700" stroke-width="1.4" stroke-dasharray="3 2"/>
      <text x="${x2.toFixed(1)}" y="${Math.max(12, y2 - 4).toFixed(1)}" fill="#f5b700" font-size="11" font-family="system-ui,sans-serif" text-anchor="middle">${majorite}</text>
      ${dots.join("")}
    </svg>`;
    return { svg, ranges, total, majorite, comptes };
  }
  function repartirSieges(weights, total) {
    const sum = weights.reduce((a, b) => a + b, 0) || 1;
    const exact = weights.map(w => w / sum * total);
    const seats = exact.map(x => Math.floor(x));
    let left = total - seats.reduce((a, b) => a + b, 0);
    exact.map((x, i) => ({ i, f: x - Math.floor(x) })).sort((a, b) => b.f - a.f).forEach(o => { if (left > 0) { seats[o.i]++; left--; } });
    return seats;
  }
  function recomposer(groupes, ctx) {
    const c = ctx || {};
    const base = (groupes || []).map(g => ({ p: g.p, s: Math.max(0, Math.round(n(g.s))), c: g.c || "#4fa3d1" })).filter(g => g.s > 0);
    const total = base.reduce((a, g) => a + g.s, 0) || 1;
    const items = base.map(g => ({ ...g }));
    const joueur = groupeDuJoueur(c.partiJoueur, items);
    if (c.partiJoueur && !joueur) items.push({ p: c.partiJoueur, s: 1, c: "#f5b700" });
    const allies = c.alliances || [];
    const weights = items.map(g => {
      let w = Math.max(1, g.s);
      const low = g.p.toLowerCase();
      if (g.p === joueur || g.p === c.partiJoueur || allies.indexOf(g.p) >= 0) w *= 1 + n(c.bonus) / 35 + (n(c.popularite, 30) - 28) / 140;
      if (/lfi|écolog|ecolo|pcf|\bps\b/.test(low) && n(c.tension) > 60) w *= 1.12;
      if (/rn|rassemblement/.test(low) && n(c.tension) > 52) w *= 1.08;
      if (/ensemble/.test(low) && n(c.popularite, 40) < 30) w *= 0.84;
      return Math.max(0.4, w);
    });
    let seats = repartirSieges(weights, total);
    if (!c.proportionnelle) {
      let imax = 0;
      seats.forEach((s, i) => { if (s > seats[imax]) imax = i; });
      let bonus = Math.round(total * 0.05);
      for (let guard = 0; bonus > 0 && guard < 400; guard++) {
        let j = -1;
        seats.forEach((s, i) => { if (i !== imax && s > 4 && (j < 0 || s > seats[j])) j = i; });
        if (j < 0) break;
        seats[j]--; seats[imax]++; bonus--;
      }
    }
    const somme = seats.reduce((a, b) => a + b, 0);
    if (somme !== total && seats.length) seats[0] += total - somme;
    return items.map((g, i) => ({ p: g.p, s: seats[i], c: g.c })).filter(g => g.s > 0);
  }
  function projectionRetraites(base, proj) {
    const b = base || {};
    const p = proj || {};
    const dAge = n(p.age) - n(b.age);
    const dAnn = n(p.annuites) - n(b.annuites);
    const dCot = (n(p.cotisation, 100) - n(b.cotisation, 100)) / 100;
    const dCap = n(p.capitalisation) - n(b.capitalisation);
    const solde = n(b.deficitMd, -6.6);
    const y1 = solde + dAge * 8 + dAnn * 1.6 + dCot * 45 - dCap * 18;
    const y5 = solde + dAge * 18 + dAnn * 4 + dCot * 38 - dCap * 32;
    const y10 = solde + dAge * 26 + dAnn * 6.5 + dCot * 32 - dCap * 44;
    const tension = Math.max(0, dAge) * 8 + Math.max(0, -dAnn) * 1.2 + Math.max(0, dCot) * 10 + Math.max(0, dCap) * 14;
    return { y1, y5, y10, tension, dAge, dAnn, dCot, dCap, solde };
  }
  function manchette(s) {
    const G = (s && s.regime) || {};
    const e = (s && s.e) || {};
    const news = (s && s.news && s.news[0] && s.news[0].t) || "";
    if (s && s.uneTitre) return { kicker: s.uneKicker || "MANDAT", titre: s.uneTitre, chapo: s.uneChapo || "" };
    if (G.constitution === "VI") return { kicker: "CONSTITUANTE", titre: "La VIe République est sur la table", chapo: "Le scrutin, la confiance et le référendum peuvent changer. Tant que la constituante n'a pas tranché, l'ancien 49.3 existe encore." };
    if (G.article16) return { kicker: "POUVOIRS EXCEPTIONNELS", titre: "L'article 16 est en vigueur", chapo: G.article16Conditions ? "Menace grave retenue par le modèle. Le Conseil constitutionnel est consulté et statue d'office après soixante jours. La dissolution est interdite." : "Les deux conditions — menace grave et immédiate, et interruption des pouvoirs publics — ne sont pas réunies. L'acte est posé, et il se paie." };
    if (G.parlement === "dissous") return { kicker: "DISSOLUTION", titre: "L'Assemblée est dissoute", chapo: "Quatre semaines de campagne. L'hémicycle sera recomposé, pas seulement un curseur de soutien." };
    if (n(e.tensionSociale) >= 75) return { kicker: "LA RUE", titre: "Le pays se bloque", chapo: news || "Grèves, manifestations ou blocages tiennent la semaine." };
    if ((s && s.n493) > 0) return { kicker: "49.3", titre: "La responsabilité du gouvernement est engagée", chapo: "La censure se compte à 289 voix. Le texte, lui, suit son calendrier." };
    return { kicker: "SALLE DE CRISE", titre: news ? String(news).slice(0, 140) : "La semaine politique s'ouvre", chapo: (s && s.perso && s.perso.nom) ? s.perso.nom + " est en fonction." : "Le mandat est ouvert." };
  }
  function courbeSVG(label, values, hautBon) {
    const vals = (values || []).slice(-72);
    const w = 320, h = 86, pad = 8;
    if (!vals.length) return `<div class="card courbe"><div class="k">${xml(label)}</div><p class="note">En attente du premier pas de temps.</p></div>`;
    const mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals);
    const span = (mx - mn) || 1;
    const coords = vals.map((v, i) => {
      const x = vals.length < 2 ? w / 2 : pad + i / (vals.length - 1) * (w - pad * 2);
      const y = h - pad - (v - mn) / span * (h - pad * 2);
      return [x, y];
    });
    const pts = coords.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
    const last = vals[vals.length - 1];
    const prev = vals.length > 1 ? vals[vals.length - 2] : last;
    const monte = last >= vals[0];
    const bon = hautBon ? monte : !monte;
    const stroke = bon ? "#55efc4" : "#ff7675";
    const point = coords.length < 2 ? `<circle cx="${coords[0][0].toFixed(1)}" cy="${coords[0][1].toFixed(1)}" r="4" fill="${stroke}"/>` : "";
    return `<div class="card courbe"><div class="k">${xml(label)}</div><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${xml(label)}"><polyline fill="none" stroke="${stroke}" stroke-width="2.5" points="${pts}"/>${point}</svg><b>${xml(String(Math.round(last * 10) / 10).replace(".", ","))}</b></div>`;
  }
  function themesReferendum() {
    return [
      { id: "retraites", label: "Retraites", oui: { popularite: -1, tensionSociale: 5, confianceMarches: 2 }, non: { popularite: 1, tensionSociale: -1, confianceMarches: -1 } },
      { id: "fiscal", label: "Impôt et déficit", oui: { popularite: -3, confianceMarches: 3, tensionSociale: 2 }, non: { popularite: 2, confianceMarches: -2 } },
      { id: "institutions", label: "Institutions", oui: { popularite: 1, confianceMarches: -3, tensionSociale: 4 }, non: { popularite: -1, confianceMarches: 1 } },
      { id: "climat", label: "Énergie et climat", oui: { popularite: 1, tensionSociale: 2, confianceMarches: -1 }, non: { popularite: -1 } }
    ];
  }

  root.MOTEUR = {
    spreadPoints, pasCommerce, perspectiveDe, diagnostic, htmlDiagnostic,
    evenementSocial, cartes, noteSur20, titreMandat, apercuCarte,
    ordreHemicycle, groupeDuJoueur, postureGroupes, hemicycle, recomposer, projectionRetraites, manchette, courbeSVG, themesReferendum
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
