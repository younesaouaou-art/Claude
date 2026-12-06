const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../app/dossiers.js');

// Date de référence fixe : 10 mars 2026 à midi (heure locale).
const AUJ = new Date(2026, 2, 10, 12, 0, 0);

function dossier(champs) {
  return D.creerDossier({ nom: 'Test', ...champs }, null, AUJ);
}

test('valider exige un nom', () => {
  assert.deepEqual(D.valider({ nom: '  ' }), ['Le nom du dossier est obligatoire.']);
  assert.deepEqual(D.valider({ nom: 'CAF' }), []);
});

test('valider refuse un statut inconnu et une date impossible', () => {
  const erreurs = D.valider({ nom: 'X', statut: 'Perdu', dateLimite: '2026-02-30' });
  assert.equal(erreurs.length, 2);
});

test('creerDossier nettoie la saisie et découpe les listes', () => {
  const d = dossier({
    nom: '  Renouvellement titre  ',
    organisme: ' Préfecture ',
    docsNecessaires: 'Passeport\nJustificatif de domicile, Photos',
    docsManquants: ['  Photos ', ''],
    dateLimite: '2026-03-20',
  });
  assert.equal(d.nom, 'Renouvellement titre');
  assert.equal(d.organisme, 'Préfecture');
  assert.deepEqual(d.docsNecessaires, ['Passeport', 'Justificatif de domicile', 'Photos']);
  assert.deepEqual(d.docsManquants, ['Photos']);
  assert.equal(d.statut, 'À faire');
  assert.ok(d.id);
  assert.equal(d.creeLe, AUJ.toISOString());
});

test('creerDossier garde id et date de création en modification', () => {
  const d = dossier({ nom: 'A' });
  const plusTard = new Date(2026, 2, 12);
  const maj = D.creerDossier({ ...d, statut: 'En cours' }, d, plusTard);
  assert.equal(maj.id, d.id);
  assert.equal(maj.creeLe, d.creeLe);
  assert.equal(maj.modifieLe, plusTard.toISOString());
  assert.equal(maj.statut, 'En cours');
});

test('creerDossier lève une erreur explicite si invalide', () => {
  assert.throws(() => D.creerDossier({ nom: '' }), /obligatoire/);
});

test('joursRestants et urgence', () => {
  assert.equal(D.joursRestants(dossier({}), AUJ), null);
  assert.equal(D.joursRestants(dossier({ dateLimite: '2026-03-15' }), AUJ), 5);
  assert.equal(D.urgence(dossier({ dateLimite: '2026-03-09' }), AUJ), 'depasse');
  assert.equal(D.urgence(dossier({ dateLimite: '2026-03-10' }), AUJ), 'aujourdhui');
  assert.equal(D.urgence(dossier({ dateLimite: '2026-03-17' }), AUJ), 'bientot');
  assert.equal(D.urgence(dossier({ dateLimite: '2026-03-18' }), AUJ), 'ok');
  assert.equal(D.urgence(dossier({}), AUJ), 'sans-date');
  assert.equal(D.urgence(dossier({ dateLimite: '2026-03-01', statut: 'Terminé' }), AUJ), 'termine');
});

test('joursRestants traverse le changement d’heure sans décalage', () => {
  // Passage à l'heure d'été fin mars en France.
  assert.equal(D.joursRestants(dossier({ dateLimite: '2026-04-10' }), AUJ), 31);
});

test('trier place les plus urgents en premier', () => {
  const ds = [
    dossier({ nom: 'Fini', dateLimite: '2026-03-01', statut: 'Terminé' }),
    dossier({ nom: 'Sans date' }),
    dossier({ nom: 'Loin', dateLimite: '2026-06-01' }),
    dossier({ nom: 'Bientôt B', dateLimite: '2026-03-14' }),
    dossier({ nom: 'Bientôt A', dateLimite: '2026-03-12' }),
    dossier({ nom: 'En retard', dateLimite: '2026-03-01' }),
  ];
  assert.deepEqual(
    D.trier(ds, AUJ).map((d) => d.nom),
    ['En retard', 'Bientôt A', 'Bientôt B', 'Loin', 'Sans date', 'Fini']
  );
  assert.equal(ds[0].nom, 'Fini', 'le tableau d’origine n’est pas modifié');
});

test('filtrer par statut et par texte, sans tenir compte des accents', () => {
  const ds = [
    dossier({ nom: 'Impôts', organisme: 'DGFiP', statut: 'En cours' }),
    dossier({ nom: 'Allocations', organisme: 'CAF', docsManquants: 'Relevé d’identité bancaire' }),
  ];
  assert.equal(D.filtrer(ds, { statut: 'En cours' }).length, 1);
  assert.equal(D.filtrer(ds, { recherche: 'impots' })[0].nom, 'Impôts');
  assert.equal(D.filtrer(ds, { recherche: 'caf releve' })[0].nom, 'Allocations');
  assert.equal(D.filtrer(ds, { recherche: 'caf impots' }).length, 0);
  assert.equal(D.filtrer(ds).length, 2);
});

test('resume compte statuts et échéances', () => {
  const ds = [
    dossier({ dateLimite: '2026-03-01' }),
    dossier({ dateLimite: '2026-03-12', statut: 'En attente' }),
    dossier({ dateLimite: '2026-03-01', statut: 'Terminé' }),
  ];
  const r = D.resume(ds, AUJ);
  assert.equal(r.total, 3);
  assert.equal(r.depasses, 1);
  assert.equal(r.bientot, 1);
  assert.deepEqual(r.parStatut, { 'À faire': 1, 'En cours': 0, 'En attente': 1, 'Terminé': 1 });
});

test('exporter puis importer conserve les dossiers', () => {
  const ds = [dossier({ nom: 'A', dateLimite: '2026-04-01' }), dossier({ nom: 'B', statut: 'En cours' })];
  const { dossiers, ignores } = D.importer(D.exporter(ds));
  assert.equal(ignores, 0);
  assert.deepEqual(dossiers, ds);
});

test('importer ignore les entrées invalides et refuse un fichier illisible', () => {
  const json = JSON.stringify([{ nom: 'OK' }, { nom: '' }, { nom: 'Mauvaise date', dateLimite: 'demain' }]);
  const { dossiers, ignores } = D.importer(json);
  assert.equal(dossiers.length, 1);
  assert.equal(ignores, 2);
  assert.throws(() => D.importer('pas du json'), /illisible/);
  assert.throws(() => D.importer('{"autre": 1}'), /liste de dossiers/);
});
