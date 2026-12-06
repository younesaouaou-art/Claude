# 🧠 Second Cerveau

Mémoire externe de YOUSEI : capturer, organiser, retrouver, connecter, agir.

## 🗂️ Suivi de dossiers administratifs

Une petite application web, sans installation, pour suivre chaque démarche administrative avec sa fiche :

| Champ | Exemple |
|---|---|
| Nom | Renouvellement titre de séjour |
| Organisme | Préfecture |
| Situation | Titre expire en avril |
| Documents nécessaires | Passeport, photos, justificatif de domicile |
| Documents manquants | Photos |
| Date limite | 2026-03-20 |
| Prochaine action | Prendre RDV en ligne |
| Statut | À faire · En cours · En attente · Terminé |

Ce que fait l'application :

- ⏰ trie les dossiers du plus urgent au moins urgent et colore les échéances (dépassée, sous 7 jours, plus tard) ;
- 📊 affiche un résumé : nombre de dossiers, échéances dépassées, échéances proches, répartition par statut ;
- 🔎 recherche dans le nom, l'organisme, la situation, les documents et la prochaine action (sans tenir compte des accents) et filtre par statut ;
- 💾 garde les données dans le navigateur (`localStorage`), rien n'est envoyé sur Internet ;
- ⬇️⬆️ exporte et importe les dossiers en JSON pour les sauvegarder ou les passer d'un appareil à l'autre.

### Utilisation

Ouvre `app/index.html` dans ton navigateur (double-clic sur le fichier). Pense à exporter régulièrement : vider les données du navigateur efface les dossiers.

### Tests

```bash
npm test
```

Les tests (Node 18+, sans dépendance) couvrent la logique dans `app/dossiers.js` : validation, calcul des échéances, tri, recherche, résumé, export et import.
