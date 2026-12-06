/* Interface du suivi de dossiers : affichage, formulaire, stockage local, export/import. */
(function () {
  'use strict';

  const D = window.Dossiers;
  const CLE_STOCKAGE = 'second-cerveau.dossiers.v1';

  const $ = (sel) => document.querySelector(sel);
  const liste = $('#liste');
  const resumeEl = $('#resume');
  const recherche = $('#recherche');
  const filtreStatut = $('#filtre-statut');
  const dialogue = $('#dialogue');
  const formulaire = $('#formulaire');
  const erreursEl = $('#erreurs');

  let dossiers = charger();
  let enEdition = null;

  function charger() {
    try {
      const brut = localStorage.getItem(CLE_STOCKAGE);
      return brut ? D.importer(brut).dossiers : [];
    } catch (e) {
      console.error('Lecture du stockage impossible', e);
      return [];
    }
  }

  function sauvegarder() {
    localStorage.setItem(CLE_STOCKAGE, D.exporter(dossiers));
  }

  function el(tag, attrs, ...enfants) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'class') n.className = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v);
    }
    for (const e of enfants) {
      if (e === null || e === undefined || e === false) continue;
      n.append(e instanceof Node ? e : document.createTextNode(String(e)));
    }
    return n;
  }

  function texteEcheance(d) {
    const j = D.joursRestants(d);
    if (j === null) return 'Pas de date limite';
    const date = new Date(d.dateLimite + 'T00:00:00').toLocaleDateString('fr-FR');
    if (j < 0) return `⚠️ Dépassée depuis ${-j} jour${j < -1 ? 's' : ''} (${date})`;
    if (j === 0) return `⏰ Aujourd’hui (${date})`;
    return `📅 ${date} · dans ${j} jour${j > 1 ? 's' : ''}`;
  }

  function afficherResume() {
    const r = D.resume(dossiers);
    const tuile = (valeur, libelle, classe) =>
      el('div', { class: 'tuile ' + (classe || '') }, el('strong', {}, valeur), el('span', {}, libelle));
    resumeEl.replaceChildren(
      tuile(r.total, 'dossiers'),
      tuile(r.depasses, 'échéances dépassées', r.depasses ? 'alerte' : ''),
      tuile(r.bientot, `à rendre sous ${D.SEUIL_BIENTOT_JOURS} jours`, r.bientot ? 'attention' : ''),
      ...D.STATUTS.map((s) => tuile(r.parStatut[s], s))
    );
  }

  function carte(d) {
    const u = D.urgence(d);
    return el(
      'article',
      { class: 'dossier ' + u },
      el('div', { class: 'entete' }, el('h3', {}, d.nom), el('span', { class: 'badge' }, d.statut)),
      el('p', { class: 'meta' }, d.organisme ? '🏛️ ' + d.organisme + ' · ' : '', el('span', { class: 'echeance ' + u }, texteEcheance(d))),
      d.situation && el('p', {}, d.situation),
      d.prochaineAction && el('p', {}, '👉 ', el('strong', {}, 'Prochaine action : '), d.prochaineAction),
      d.docsManquants.length > 0 &&
        el('div', { class: 'manquants' }, '❌ Documents manquants :', el('ul', {}, ...d.docsManquants.map((x) => el('li', {}, x)))),
      d.docsNecessaires.length > 0 &&
        el('details', {}, el('summary', {}, `📎 Documents nécessaires (${d.docsNecessaires.length})`),
          el('ul', {}, ...d.docsNecessaires.map((x) => el('li', {}, x)))),
      el(
        'div',
        { class: 'boutons' },
        el('button', { type: 'button', onclick: () => ouvrir(d) }, '✏️ Modifier'),
        d.statut !== 'Terminé' && el('button', { type: 'button', onclick: () => changerStatut(d, 'Terminé') }, '✅ Terminé'),
        el('button', { type: 'button', onclick: () => supprimer(d) }, '🗑️ Supprimer')
      )
    );
  }

  function afficher() {
    afficherResume();
    const visibles = D.trier(D.filtrer(dossiers, { statut: filtreStatut.value, recherche: recherche.value }));
    if (!visibles.length) {
      liste.replaceChildren(
        el('p', { class: 'vide' }, dossiers.length ? 'Aucun dossier ne correspond.' : 'Aucun dossier pour l’instant. Clique sur « Nouveau dossier ».')
      );
      return;
    }
    liste.replaceChildren(...visibles.map(carte));
  }

  function ouvrir(d) {
    enEdition = d || null;
    formulaire.reset();
    erreursEl.textContent = '';
    $('#titre-formulaire').textContent = d ? 'Modifier le dossier' : 'Nouveau dossier';
    if (d) {
      for (const champ of ['nom', 'organisme', 'situation', 'prochaineAction', 'statut']) {
        formulaire.elements[champ].value = d[champ] || '';
      }
      formulaire.elements.dateLimite.value = d.dateLimite || '';
      formulaire.elements.docsNecessaires.value = d.docsNecessaires.join('\n');
      formulaire.elements.docsManquants.value = d.docsManquants.join('\n');
    }
    dialogue.showModal();
  }

  function enregistrer(evt) {
    evt.preventDefault();
    const saisie = Object.fromEntries(new FormData(formulaire).entries());
    try {
      const d = D.creerDossier(saisie, enEdition);
      dossiers = enEdition ? dossiers.map((x) => (x.id === d.id ? d : x)) : [...dossiers, d];
      sauvegarder();
      dialogue.close();
      afficher();
    } catch (e) {
      erreursEl.textContent = e.message;
    }
  }

  function changerStatut(d, statut) {
    const maj = D.creerDossier({ ...d, statut }, d);
    dossiers = dossiers.map((x) => (x.id === d.id ? maj : x));
    sauvegarder();
    afficher();
  }

  function supprimer(d) {
    if (!window.confirm(`Supprimer le dossier « ${d.nom} » ?`)) return;
    dossiers = dossiers.filter((x) => x.id !== d.id);
    sauvegarder();
    afficher();
  }

  function exporterFichier() {
    const blob = new Blob([D.exporter(dossiers)], { type: 'application/json' });
    const a = el('a', { href: URL.createObjectURL(blob), download: `dossiers-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.append(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(a.href);
  }

  async function importerFichier(evt) {
    const fichier = evt.target.files[0];
    evt.target.value = '';
    if (!fichier) return;
    try {
      const { dossiers: nouveaux, ignores } = D.importer(await fichier.text());
      const parId = new Map(dossiers.map((d) => [d.id, d]));
      for (const d of nouveaux) parId.set(d.id, d);
      dossiers = [...parId.values()];
      sauvegarder();
      afficher();
      alert(`${nouveaux.length} dossier(s) importé(s)` + (ignores ? `, ${ignores} ignoré(s) car invalides.` : '.'));
    } catch (e) {
      alert(e.message);
    }
  }

  // Initialisation
  for (const s of D.STATUTS) {
    filtreStatut.append(el('option', {}, s));
    formulaire.elements.statut.append(el('option', {}, s));
  }
  $('#btn-nouveau').addEventListener('click', () => ouvrir());
  $('#btn-annuler').addEventListener('click', () => dialogue.close());
  $('#btn-exporter').addEventListener('click', exporterFichier);
  $('#fichier-import').addEventListener('change', importerFichier);
  formulaire.addEventListener('submit', enregistrer);
  recherche.addEventListener('input', afficher);
  filtreStatut.addEventListener('change', afficher);
  afficher();
})();
