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

  root.MOTEUR = {
    spreadPoints, pasCommerce, perspectiveDe, diagnostic, htmlDiagnostic,
    evenementSocial, cartes, noteSur20, titreMandat, apercuCarte
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
