/*
 * Logique du suivi de dossiers administratifs (sans DOM).
 * Utilisable dans le navigateur (window.Dossiers) et dans Node (require).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.Dossiers = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STATUTS = ['À faire', 'En cours', 'En attente', 'Terminé'];
  const SEUIL_BIENTOT_JOURS = 7;
  const MS_PAR_JOUR = 24 * 60 * 60 * 1000;

  function texte(valeur) {
    return typeof valeur === 'string' ? valeur.trim() : '';
  }

  function liste(valeur) {
    if (Array.isArray(valeur)) {
      return valeur.map(texte).filter(Boolean);
    }
    // Accepte un texte avec un élément par ligne ou séparé par des virgules.
    return texte(valeur)
      .split(/[\n,;]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function dateValide(valeur) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(valeur)) return false;
    const [a, m, j] = valeur.split('-').map(Number);
    const d = new Date(Date.UTC(a, m - 1, j));
    return d.getUTCFullYear() === a && d.getUTCMonth() === m - 1 && d.getUTCDate() === j;
  }

  function genererId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'd-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  /**
   * Vérifie les champs saisis. Renvoie une liste de messages d'erreur (vide si tout va bien).
   */
  function valider(saisie) {
    const erreurs = [];
    if (!texte(saisie && saisie.nom)) erreurs.push('Le nom du dossier est obligatoire.');
    const statut = saisie && saisie.statut;
    if (statut !== undefined && statut !== '' && !STATUTS.includes(statut)) {
      erreurs.push('Statut inconnu : ' + statut + '.');
    }
    const limite = texte(saisie && saisie.dateLimite);
    if (limite && !dateValide(limite)) {
      erreurs.push('La date limite doit être au format AAAA-MM-JJ.');
    }
    return erreurs;
  }

  /**
   * Construit un dossier propre à partir d'une saisie. Lève une erreur si la saisie est invalide.
   * `existant` permet de garder l'identifiant et la date de création lors d'une modification.
   */
  function creerDossier(saisie, existant, maintenant) {
    const erreurs = valider(saisie);
    if (erreurs.length) {
      const err = new Error(erreurs.join(' '));
      err.erreurs = erreurs;
      throw err;
    }
    const horodatage = (maintenant || new Date()).toISOString();
    return {
      id: existant ? existant.id : genererId(),
      nom: texte(saisie.nom),
      organisme: texte(saisie.organisme),
      situation: texte(saisie.situation),
      docsNecessaires: liste(saisie.docsNecessaires),
      docsManquants: liste(saisie.docsManquants),
      dateLimite: texte(saisie.dateLimite) || null,
      prochaineAction: texte(saisie.prochaineAction),
      statut: saisie.statut || 'À faire',
      creeLe: existant ? existant.creeLe : horodatage,
      modifieLe: horodatage,
    };
  }

  function debutJourUTC(date) {
    return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  }

  /**
   * Nombre de jours entre aujourd'hui et la date limite (négatif si dépassée), ou null sans date.
   */
  function joursRestants(dossier, aujourdhui) {
    if (!dossier.dateLimite) return null;
    const [a, m, j] = dossier.dateLimite.split('-').map(Number);
    const limite = Date.UTC(a, m - 1, j);
    return Math.round((limite - debutJourUTC(aujourdhui || new Date())) / MS_PAR_JOUR);
  }

  /**
   * Niveau d'urgence : 'termine', 'depasse', 'aujourdhui', 'bientot', 'ok' ou 'sans-date'.
   */
  function urgence(dossier, aujourdhui) {
    if (dossier.statut === 'Terminé') return 'termine';
    const jours = joursRestants(dossier, aujourdhui);
    if (jours === null) return 'sans-date';
    if (jours < 0) return 'depasse';
    if (jours === 0) return 'aujourdhui';
    if (jours <= SEUIL_BIENTOT_JOURS) return 'bientot';
    return 'ok';
  }

  const ORDRE_URGENCE = { depasse: 0, aujourdhui: 1, bientot: 2, ok: 3, 'sans-date': 4, termine: 5 };

  /**
   * Trie les dossiers du plus urgent au moins urgent, sans modifier le tableau d'origine.
   */
  function trier(dossiers, aujourdhui) {
    return dossiers.slice().sort((x, y) => {
      const ux = ORDRE_URGENCE[urgence(x, aujourdhui)];
      const uy = ORDRE_URGENCE[urgence(y, aujourdhui)];
      if (ux !== uy) return ux - uy;
      if (x.dateLimite && y.dateLimite && x.dateLimite !== y.dateLimite) {
        return x.dateLimite < y.dateLimite ? -1 : 1;
      }
      return x.nom.localeCompare(y.nom, 'fr');
    });
  }

  function normaliser(s) {
    return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }

  /**
   * Filtre par statut (ou 'Tous') et par texte libre (nom, organisme, situation, documents, action).
   */
  function filtrer(dossiers, { statut = 'Tous', recherche = '' } = {}) {
    const termes = normaliser(recherche).split(/\s+/).filter(Boolean);
    return dossiers.filter((d) => {
      if (statut !== 'Tous' && d.statut !== statut) return false;
      if (!termes.length) return true;
      const contenu = normaliser(
        [d.nom, d.organisme, d.situation, d.prochaineAction, ...d.docsNecessaires, ...d.docsManquants].join(' ')
      );
      return termes.every((t) => contenu.includes(t));
    });
  }

  /**
   * Compte les dossiers par statut et les échéances à surveiller.
   */
  function resume(dossiers, aujourdhui) {
    const parStatut = Object.fromEntries(STATUTS.map((s) => [s, 0]));
    let depasses = 0;
    let bientot = 0;
    for (const d of dossiers) {
      parStatut[d.statut] = (parStatut[d.statut] || 0) + 1;
      const u = urgence(d, aujourdhui);
      if (u === 'depasse') depasses++;
      if (u === 'aujourdhui' || u === 'bientot') bientot++;
    }
    return { total: dossiers.length, parStatut, depasses, bientot };
  }

  function exporter(dossiers) {
    return JSON.stringify({ version: 1, dossiers }, null, 2);
  }

  /**
   * Lit un export JSON. Garde uniquement les dossiers valides et renvoie aussi le nombre ignoré.
   */
  function importer(json) {
    let donnees;
    try {
      donnees = JSON.parse(json);
    } catch (e) {
      throw new Error('Fichier illisible : ce n’est pas du JSON valide.');
    }
    const brut = Array.isArray(donnees) ? donnees : donnees && donnees.dossiers;
    if (!Array.isArray(brut)) throw new Error('Fichier sans liste de dossiers.');
    const dossiers = [];
    let ignores = 0;
    for (const item of brut) {
      try {
        const d = creerDossier(item || {}, item && item.id ? item : null);
        if (item.creeLe) d.creeLe = item.creeLe;
        if (item.modifieLe) d.modifieLe = item.modifieLe;
        dossiers.push(d);
      } catch (e) {
        ignores++;
      }
    }
    return { dossiers, ignores };
  }

  return {
    STATUTS,
    SEUIL_BIENTOT_JOURS,
    valider,
    creerDossier,
    joursRestants,
    urgence,
    trier,
    filtrer,
    resume,
    exporter,
    importer,
  };
});
