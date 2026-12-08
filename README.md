# IgIV Flow

Minijeu de simulation pédagogique autour de l’administration des IgIV.

## Démarrer

Ouvrez `index.html` dans un navigateur récent. Gardez les fichiers HTML, CSS et JavaScript dans le même dossier. Le jeu fonctionne hors ligne et ne demande aucune installation.

- **Garde standard** — six lits accessibles dès le départ. Le lit 1 guide le premier palier, ramené à 12 secondes. Les autres paliers durent 30 secondes.
- **Mode difficile** — six lits et moins d’indices. La dose prescrite apparaît à la première lecture de chaque dossier. Les notes par patient restent disponibles pendant la partie.

La garde chronométrée commence au premier palier. La fenêtre d’aide et un onglet masqué suspendent tous les chronos. La file Contrôles reste accessible pendant la consultation des dossiers. Les notes de garde et le journal sont conservés pendant la partie. Les prescriptions fictives sont redistribuées à chaque nouvelle garde. Les choix de flacon, de matériel et de gestes sont mélangés à chaque nouvelle étape. Le réglage du son est mémorisé par le navigateur lorsque son stockage local est disponible.

## Note et déblocage

La note est affichée sur 100 avec un plafond de 50 points en garde standard. Le premier plateau et la première pose validés rapportent chacun un point par patient. Les contrôles attribuent le reste des points selon l’avancement de la prise en charge. Chaque erreur retire un point, avec un plancher à zéro. Le bilan explique les gains et les pénalités.

La première garde normale terminée débloque le mode difficile et son plafond de 100 points. Le navigateur mémorise le déblocage lorsque son stockage local est disponible.

## Scénario

Les patients et les situations sont fictifs. Le matériel, les présentations, les gestes, les constantes et les décisions attendues reprennent le cadre du prototype. L’événement indésirable mène à une transmission de dossier dans le jeu, avec une quantité administrée à confirmer. Le scénario doit être validé avec le protocole local avant utilisation en formation.

## Fichiers

- `index.html` — structure de l’interface.
- `style.css` — styles responsifs et illustrations.
- `game.js` — scénarios, règles, chronos, interactions et bilan.
- `audio.js` — signaux sonores générés par Web Audio.
