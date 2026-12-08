'use strict';

const cases = [
{id:0,name:'Alex Martin',age:54,sex:'M',height:176,weight:70,dose:25,drug:'Privigen',risk:'none',skin:'#e1ae89',hair:'#5b3e31',blanket:'#76cdd0'},
{id:1,name:'Camille Robert',age:42,sex:'F',height:164,weight:62,dose:30,drug:'Gamunex',risk:'headache',skin:'#bf7e5e',hair:'#382b29',blanket:'#b8a7e8'},
{id:2,name:'Morgan Petit',age:67,sex:'M',height:181,weight:78,dose:40,drug:'Gammagard',risk:'none',skin:'#ebc09c',hair:'#929292',blanket:'#78b9e7'},
{id:3,name:'Élodie Bernard',age:36,sex:'F',height:169,weight:66,dose:25,drug:'Tégéline',risk:'reaction',skin:'#b97b60',hair:'#2b211d',blanket:'#e4a5bd'},
{id:4,name:'Sam Leroy',age:59,sex:'M',height:173,weight:84,dose:20,drug:'Clairyg',risk:'none',skin:'#d99a74',hair:'#49352d',blanket:'#a8d89c'},
{id:5,name:'Louise Garnier',age:48,sex:'F',height:160,weight:58,dose:35,drug:'Privigen',risk:'nausea',skin:'#efc7a5',hair:'#936a3f',blanket:'#edc47b'}
];

const modes = {
  normal: ['Garde standard', 'Six lits ouverts. Le lit 1 vous guide sur son premier palier.', 240],
  hard: ['Mode difficile', 'Six lits, moins d’indices. Notez chaque prescription à sa première lecture.', 240]
};
const equipment = {
  pump: ['📟', 'Pompe volumétrique'],
  tube: ['🩸', 'Tubulure adaptée'],
  sha: ['🧴', 'Solution hydroalcoolique'],
  trace: ['📋', 'Deux feuillets de traçabilité'],
  syringe: ['💉', 'Seringue de prémédication'],
  other: ['💊', 'Deuxième médicament à brancher']
};
const pose = {
  id: ['🪪', 'Contrôler identité et flacon'],
  sha: ['🧴', 'Friction hydroalcoolique'],
  purge: ['💧', 'Purger la tubulure'],
  clamp: ['🗜️', 'Clamper'],
  connect: ['🔌', 'Brancher et programmer']
};
const procedure = {
  stop: ['⏹️', 'Stopper la perfusion'],
  eval: ['🩺', 'Évaluer et relever les constantes'],
  alert: ['☎️', 'Alerter le médecin'],
  trace: ['📋', 'Tracer']
};
const observations = {
  none: ['Aucun signe clinique nouveau. Le patient tolère le palier.', '124/74', '78', '98 %', '36,8 °C'],
  headache: ['Céphalée apparue pendant le palier.', '126/78', '88', '98 %', '37,1 °C'],
  reaction: ['Frissons et gêne thoracique.', '92/58', '110', '94 %', '38,1 °C'],
  nausea: ['Nausée et inconfort signalés.', '118/70', '92', '97 %', '37,4 °C']
};
const labels = { wait: 'À préparer', run: 'Palier en cours', due: 'Contrôle dû', procedure: 'Réponse en cours', done: 'Cure terminée', held: 'Dossier transmis' };
const terminal = new Set(['done', 'held']);
const required = ['pump', 'tube', 'sha', 'trace'];
const $ = selector => document.querySelector(selector);
const dialog = $('#dialog');
const desk = $('#desk');
const ward = $('#ward');
const queue = $('#queue-list');
const formatTime = seconds => `${String(Math.floor(Math.ceil(seconds) / 60)).padStart(2, '0')}:${String(Math.ceil(seconds) % 60).padStart(2, '0')}`;
let session;
let sound = true;
let hardUnlocked = false;
let previousPrescriptions = '';
try {
  hardUnlocked = localStorage.getItem('igiv-flow-hard-unlocked') === 'true';
  previousPrescriptions = localStorage.getItem('igiv-flow-prescriptions') || '';
} catch {}
try { sound = localStorage.getItem('igiv-flow-sound') !== 'off'; } catch {}
gameAudio.setEnabled(sound);

function shuffled(keys) {
  const items = [...keys];
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function choiceOrder(kind, items) {
  const order = shuffled(items);
  if (order.join(',') === session.lastChoiceOrder[kind]) {
    [order[0], order[1]] = [order[1], order[0]];
  }
  session.lastChoiceOrder[kind] = order.join(',');
  return order;
}

function randomPrescriptions() {
  const prescriptions = shuffled(cases.map(({ drug, dose }) => ({ drug, dose })));
  if (JSON.stringify(prescriptions) === previousPrescriptions) {
    [prescriptions[0], prescriptions[1]] = [prescriptions[1], prescriptions[0]];
  }
  previousPrescriptions = JSON.stringify(prescriptions);
  try { localStorage.setItem('igiv-flow-prescriptions', previousPrescriptions); } catch {}
  return prescriptions;
}

function score() {
  return Math.max(0, session.earned - session.mistakes.length);
}

function renderScore() {
  $('#score').textContent = score();
  $('#mobile-score').textContent = `Note : ${score()}/100`;
  $('#mobile-score-change').textContent = session.scoreChange;
  $('#score-cap').textContent = `Plafond ${session.cap} pts`;
  $('#score-change').textContent = session.scoreChange;
}

function award(patient, points, reason) {
  if (!points) return;
  session.earned += points;
  session.scoreChange = `+${points} ${points === 1 ? 'pt' : 'pts'} · Lit ${patient.id + 1} · ${reason}`;
  renderScore();
}

function newSession(mode) {
  if (mode === 'hard' && !hardUnlocked) return;
  const [label, objective, duration] = modes[mode];
  const prescriptions = randomPrescriptions();
  const cap = mode === 'hard' ? 100 : 50;
  session = {
    mode, remaining: duration, started: false, finished: false, selected: null,
    checked: 0, mistakes: [], trace: [], cap, earned: 0, unlockedThisRun: false,
    scoreChange: 'Les gains et pénalités apparaissent ici.', lastChoiceOrder: Object.create(null),
    patients: cases.map((item, index) => ({
      ...item, ...prescriptions[index], state: 'wait', step: 'prescription', remaining: prescriptions[index].dose, vial: null,
      pointBudget: Math.floor(cap / cases.length) + Number(index < cap % cases.length),
      earnedGear: false, earnedPose: false, earnedControl: 0, vials: [],
      timer: 0, dueAt: null, notes: '', prescribedSeen: false, tutorialDone: false, feedback: '', choices: [], selectedGear: new Set(), sequence: []
    }))
  };
  if (dialog.open) dialog.close();
  $('#mode-label').textContent = label;
  $('#objective').textContent = objective;
  $('#results').hidden = true;
  renderScore();
  ward.innerHTML = session.patients.map(patient => `
    <button class="bed" type="button" data-patient="${patient.id}" data-state="wait" style="--blanket:${patient.blanket}" aria-controls="desk">
      <span class="bed-title"><span class="bed-number">LIT ${patient.id + 1}</span><span>${patient.name}</span></span><span class="tutorial-marker" ${isTutorial(patient) ? '' : 'hidden'}>Tutoriel</span>
      <span class="scene" aria-hidden="true" style="--skin:${patient.skin};--hair:${patient.hair}">
        <span class="cot"><span class="pillow"></span><span class="person"></span><span class="blanket"></span></span>
        <span class="pump"></span><span class="caregiver">✚</span>
      </span>
      <span class="bed-state"><i class="state-dot"></i><span class="state-label">À préparer</span><span class="bed-time" aria-hidden="true"></span></span>
    </button>`).join('');
  renderBoard();
  renderDesk(false);
}

const isHard = () => session.mode === 'hard';
const isTutorial = patient => !isHard() && patient.id === 0 && !patient.tutorialDone;
const controlRisk = patient => patient.remaining === patient.dose ?
  (isTutorial(patient) ? 'reaction' : patient.risk) : 'none';
const current = () => session.patients[session.selected];
const announce = message => { $('#announcements').textContent = message; };
const controlState = patient => ['run', 'due', 'procedure'].includes(patient.state);

function renderBoard() {
  $('#game-clock').textContent = formatTime(session.remaining);
  $('#progress').innerHTML = `${session.patients.filter(patient => terminal.has(patient.state)).length} <small>/ ${session.patients.length}</small>`;
  for (const patient of session.patients) {
    const card = ward.children[patient.id];
    const state = patient.state;
    card.dataset.state = state;
    card.setAttribute('aria-current', String(patient.id === session.selected));
    card.querySelector('.state-label').textContent = labels[state];
    card.querySelector('.state-dot').className = `state-dot ${terminal.has(state) ? 'end' : state === 'procedure' ? 'due' : state}`;
    card.querySelector('.bed-time').textContent = state === 'run' ? formatTime(patient.timer) : '';
    card.querySelector('.tutorial-marker').hidden = !isTutorial(patient);
    card.toggleAttribute('data-tutorial-target', !session.finished && isTutorial(patient) &&
      (session.selected === null || (patient.state === 'due' && session.selected !== patient.id)));
    card.disabled = session.finished;
  }
  const lines = session.finished ? [] : session.patients.filter(controlState).sort((a, b) =>
    Number(a.state === 'run') - Number(b.state === 'run') || (a.dueAt ?? a.timer) - (b.dueAt ?? b.timer)
  );
  const due = lines.filter(patient => patient.state !== 'run').length;
  $('#due-count').textContent = due;
  $('#due-count').classList.toggle('urgent', due > 0);
  $('#queue-summary').textContent = due ? `${due} ${due === 1 ? 'contrôle à traiter' : 'contrôles à traiter'}` :
    lines.length ? 'Paliers à surveiller' : 'Aucun contrôle en cours';

  const order = lines.map(patient => patient.id).join(',');
  if (queue.dataset.order !== order) {
    const focused = queue.contains(document.activeElement) ? document.activeElement.dataset.patient : undefined;
    queue.dataset.order = order;
    queue.innerHTML = order ? lines.map(patient => `
      <button type="button" class="queue-item" data-patient="${patient.id}">
        <strong>Lit ${patient.id + 1} · ${patient.name}</strong><span></span>
      </button>`).join('') : '<p class="queue-empty">Les paliers actifs apparaîtront ici.</p>';
    if (focused !== undefined) queue.querySelector(`[data-patient="${focused}"]`)?.focus({preventScroll: true});
  }
  lines.forEach((patient, index) => {
    const item = queue.children[index];
    item.dataset.state = patient.state === 'run' ? 'run' : 'due';
    item.toggleAttribute('data-tutorial-target', isTutorial(patient) && patient.state === 'due' &&
      session.selected !== patient.id);
    item.lastElementChild.textContent = patient.state === 'run' ? formatTime(patient.timer) : labels[patient.state];
  });
  const countdown = $('#desk-countdown');
  if (countdown && current()?.state === 'run') countdown.textContent = formatTime(current().timer);
}

function selectPatient(id) {
  if (session.finished || !session.patients[id]) return;
  if (session.selected === id) { $('#desk-title').focus(); return; }
  if (desk.querySelector('details')) desk.querySelector('details').open = false;
  session.selected = id;
  const patient = current();
  const firstRead = isHard() && patient.step === 'prescription' && !patient.prescribedSeen;
  gameAudio.play('open');
  renderBoard();
  renderDesk(true);
  if (firstRead) patient.prescribedSeen = true;
}

function closeDesk() {
  const card = ward.children[session.selected];
  session.selected = null;
  renderBoard();
  renderDesk(false);
  card?.focus();
}

function action(id, label, type = 'primary', tutorialTarget = false) {
  return `<button type="button" class="${type}" data-action="${id}" ${tutorialTarget ? 'data-tutorial-target' : ''}>${label}</button>`;
}

function steps(step) {
  if (isHard()) return '';
  return `<ol class="flow-steps" aria-label="Étapes du parcours">${[
    ['prescription', 'Prescription'], ['dose', 'Flacon'], ['gear', 'Matériel'], ['pose', 'Pose'], ['monitor', 'Surveillance']
  ].map(([key, label]) => `<li ${step === key ? 'aria-current="step"' : ''}>${label}</li>`).join('')}</ol>`;
}

function choices(patient, collection, kind) {
  return `<div class="choice-grid">${patient.choices.map(key => {
    const [icon, label] = collection[key];
    const complete = kind !== 'gear' && patient.sequence.includes(key);
    const status = kind === 'gear' ? `aria-pressed="${patient.selectedGear.has(key)}"` : complete ? 'disabled' : '';
    const next = isTutorial(patient) && kind !== 'gear' && key === Object.keys(collection)[patient.sequence.length];
    const recommendedGear = kind === 'gear' && isTutorial(patient) && required.includes(key) && !patient.selectedGear.has(key);
    const pictogram = complete ? '✓' : key === 'id' ? '<span class="id-card-icon"></span>' : icon;
    return `<button type="button" class="choice ${complete ? 'completed' : ''} ${next ? 'next-gesture' : ''}" data-${kind}="${key}" ${status}${next || recommendedGear ? ' data-tutorial-target' : ''}><span class="choice-icon" aria-hidden="true">${pictogram}</span>${label}</button>`;
  }).join('')}</div>`;
}

function tutorialHint(patient) {
  if (!isTutorial(patient)) return '';
  const hints = {
    prescription: 'Repérez le traitement prescrit, puis préparez le premier flacon.',
    dose: 'Pour essayer, prenez le flacon de 20 g. Après le contrôle, vérifiez s’il reste une quantité à administrer.',
    gear: 'Sélectionnez la pompe, la tubulure, la solution hydroalcoolique et les feuillets de traçabilité.',
    pose: 'Suivez le geste surligné, puis passez au suivant.',
    run: 'Ouvrez un autre lit pendant le palier. La file des contrôles vous indiquera quand revenir.',
    due: 'Le patient présente des signes nouveaux. Lisez l’observation, puis cliquez sur « Appliquer la procédure EI ».',
    procedure: 'Cliquez sur le geste qui clignote. Le geste suivant s’allumera après validation.'
  };
  const hint = hints[patient.state === 'wait' ? patient.step : patient.state];
  if (!hint) return '';
  const motionLabel = document.documentElement.classList.contains('tutorial-pulse-paused') ?
    'Reprendre le clignotement' : 'Mettre le clignotement en pause';
  return `<p class="tip" data-tutorial-target><strong>Tutoriel · Lit 1</strong>${hint}</p>
    <button type="button" class="quiet" id="tutorial-motion" data-action="tutorial-motion">${motionLabel}</button>`;
}

function tutorialCanValidateGear(patient) {
  return isTutorial(patient) && patient.selectedGear.size === required.length &&
    required.every(key => patient.selectedGear.has(key));
}

function deskContent(patient) {
  const guided = isTutorial(patient);
  if (patient.state === 'run') return steps('monitor') +
    `<div class="summary"><strong>Prochain contrôle dans <span id="desk-countdown">${formatTime(patient.timer)}</span></strong>${isHard() ? 'Palier en cours' : `Flacon en cours · ${patient.vial} g`}</div>` +
    (isTutorial(patient) ? action('other-bed', 'Ouvrir un autre lit', 'secondary', true) : '');
  if (patient.state === 'due') {
    const [observation, ...vitals] = observations[controlRisk(patient)];
    return steps('monitor') +
      `<div class="case-note"><strong>Observation</strong>${observation}</div><dl class="vitals">${['TA', 'FC', 'SpO₂', 'Température'].map((label, i) => `<div><dt>${label}</dt><dd>${vitals[i]}</dd></div>`).join('')}</dl><div class="actions">${action('continue', 'Poursuivre', 'secondary')}${action('incident', 'Appliquer la procédure EI', 'secondary', guided && controlRisk(patient) !== 'none')}</div>`;
  }
  if (patient.state === 'procedure') return steps('monitor') +
    `<p>Sélectionnez les actions dans l’ordre prévu par le scénario.</p>${choices(patient, procedure, 'incident-step')}`;
  if (patient.state === 'held') return '<div class="summary"><strong>Perfusion interrompue</strong>Le dossier est transmis à l’équipe dans le scénario. La quantité administrée pendant le palier interrompu reste à confirmer.</div>';
  if (patient.state === 'done') return '<div class="summary"><strong>Cure terminée</strong>Tous les flacons de ce dossier ont été contrôlés dans le scénario.</div>';
  if (patient.step === 'dose') return steps('dose') +
    `<div class="summary"><strong>${isHard() ? patient.drug : `${patient.remaining} g restants`}</strong>${isHard() ? 'Choisissez un flacon à partir de vos notes.' : `${patient.drug} · Choisissez un flacon pour ce passage.`}</div><div class="choice-grid doses">${patient.vials.map(amount => `<button type="button" class="choice" data-dose="${amount}" ${guided && amount === 20 ? 'data-tutorial-target' : ''}>${amount} g</button>`).join('')}</div>` +
    (isHard() ? '' : action('back-prescription', 'Retour à la prescription', 'secondary'));
  if (patient.step === 'gear') return steps('gear') +
    `<p>Flacon choisi : <strong>${patient.vial} g</strong>. Composez le plateau de matériel.</p><p id="gear-count" class="gear-count" aria-live="polite">Sélection : ${patient.selectedGear.size} / ${patient.choices.length}</p>${choices(patient, equipment, 'gear')}<div class="actions">${action('back-dose', 'Changer de flacon', 'secondary')}${action('validate-gear', 'Valider le plateau', 'primary', tutorialCanValidateGear(patient))}</div>`;
  if (patient.step === 'pose') return steps('pose') +
    `<p>Cliquez sur les gestes dans l’ordre attendu. <strong>${patient.sequence.length} / 5</strong></p>${choices(patient, pose, 'pose-step')}`;
  const dose = isHard() && patient.prescribedSeen ? '' : ` · ${patient.dose} g prescrits`;
  const detail = isHard() ? patient.prescribedSeen ? 'Prescription déjà consultée. Reportez-vous à vos notes.' :
    'Notez la dose avant de changer de lit ou de passer à la préparation.' :
    `${patient.remaining} g restants · ${patient.age} ans · ${patient.weight} kg`;
  return steps('prescription') + `<div class="summary"><strong>${patient.drug}${dose}</strong>${detail}</div>` +
    action('prepare', 'Préparer le flacon', 'primary', guided);
}

function renderDesk(focus, target = '') {
  const patient = current();
  const notesOpen = desk.querySelector('details')?.open;
  if (!patient || session.finished) {
    desk.innerHTML = `<div class="desk-heading"><h2 id="desk-title" tabindex="-1">${session.finished ? 'Garde terminée' : 'Dossier patient'}</h2></div><div class="desk-body"><p>${session.finished ? 'Consultez le bilan pour retrouver les décisions prises pendant la simulation.' : 'Sélectionnez un lit. La prescription, le matériel et la surveillance s’afficheront ici.'}</p>${session.finished ? action('results', 'Voir le bilan') : !isHard() && isTutorial(session.patients[0]) ? action('open-first', 'Commencer le tutoriel · Lit 1', 'primary', true) : ''}</div>`;
  } else {
    desk.innerHTML = `<div class="desk-heading"><div><p>Dossier · Lit ${patient.id + 1}</p><h2 id="desk-title" tabindex="-1">${patient.name}</h2></div>${action('close', 'Fermer', 'quiet')}</div><div class="desk-body">${tutorialHint(patient)}${deskContent(patient)}<div id="feedback" ${patient.feedback ? 'class="feedback"' : 'hidden'}>${patient.feedback}</div><details><summary>Notes de garde</summary><label for="notes" class="visually-hidden">Notes pour ${patient.name}</label><textarea id="notes" maxlength="1000" placeholder="Notez les éléments à suivre."></textarea></details></div>`;
    $('#notes').value = patient.notes;
    desk.querySelector('details').open = isHard() || Boolean(notesOpen);
  }
  if (focus) (desk.querySelector(target || '#desk-title') || $('#desk-title')).focus();
}

function mistake(patient, feedback) {
  session.mistakes.push(`Lit ${patient.id + 1} · ${feedback}`);
  session.scoreChange = `−1 pt · Lit ${patient.id + 1} · Erreur à corriger`;
  renderScore();
  patient.feedback = feedback;
  gameAudio.play('error');
  announce(feedback);
  renderDesk(true, '[data-action="validate-gear"], .choice:not(:disabled), [data-action="continue"]');
}

function log(patient, message) {
  session.trace.push(`Lit ${patient.id + 1} · ${message}`);
}

function nextStep(patient, step, configuration = {}) {
  Object.assign(patient, configuration, { step, feedback: '' });
  gameAudio.play('select');
  renderDesk(true);
}

function startInfusion(patient) {
  if (patient.state !== 'wait' || patient.step !== 'pose' || patient.sequence.length !== Object.keys(pose).length) return;
  if (!patient.earnedPose) {
    patient.earnedPose = true;
    award(patient, 1, 'Pose validée');
  }
  const timer = isTutorial(patient) ? 12 : 30;
  Object.assign(patient, { state: 'run', timer, dueAt: null, feedback: '' });
  log(patient, `Palier lancé pour un flacon de ${patient.vial} g.`);
  if (!session.started) resetClock();
  session.started = true;
  gameAudio.play('start');
  announce(`Palier lancé au lit ${patient.id + 1}. Contrôle dans ${timer} secondes.`);
  renderBoard();
  renderDesk(true);
}

function resolveControl(patient) {
  patient.tutorialDone = true;
  session.checked++;
  const interrupted = patient.state === 'procedure';
  if (interrupted) {
    Object.assign(patient, { state: 'held', vial: null, feedback: '' });
    log(patient, 'Palier interrompu et dossier transmis. Quantité administrée à confirmer.');
  } else {
    log(patient, `Contrôle réalisé. Flacon de ${patient.vial} g comptabilisé.`);
    patient.remaining -= patient.vial;
    Object.assign(patient, { state: patient.remaining === 0 ? 'done' : 'wait', step: 'prescription', vial: null, feedback: '' });
  }
  const controlBudget = patient.pointBudget - 2;
  const earned = interrupted ? controlBudget :
    Math.floor(controlBudget * (patient.dose - patient.remaining) / patient.dose);
  award(patient, earned - patient.earnedControl, interrupted ? 'Incident traité' : 'Contrôle validé');
  patient.earnedControl = earned;
  patient.sequence = [];
  patient.selectedGear.clear();
  gameAudio.play(terminal.has(patient.state) ? 'finish' : 'select');
  announce(patient.state === 'wait' ? `Contrôle validé au lit ${patient.id + 1}.` : `Lit ${patient.id + 1} : ${labels[patient.state]}.`);
  if (session.patients.every(item => terminal.has(item.state))) return endSession();
  renderBoard();
  renderDesk(true);
}

function advanceSequence(patient, collection, key) {
  const handlingIncident = collection === procedure;
  const expected = Object.keys(collection);
  if (patient.sequence.includes(key)) return;
  if (key !== expected[patient.sequence.length]) {
    patient.sequence = [];
    return mistake(patient, isHard() ? 'Ordre incorrect. Reprenez la séquence.' : handlingIncident ? 'Reprenez la procédure depuis la première action attendue dans le scénario.' : 'Reprenez depuis le contrôle de l’identité et du flacon.');
  }
  patient.sequence.push(key);
  patient.feedback = '';
  if (patient.sequence.length === expected.length) {
    return handlingIncident ? resolveControl(patient) : startInfusion(patient);
  }
  gameAudio.play('select');
  announce(`${patient.sequence.length} sur ${expected.length} actions validées.`);
  renderDesk(true, '.choice:not(:disabled)');
}

function patientAction(button) {
  const { action: command, dose, gear, poseStep, incidentStep } = button.dataset;
  if (command === 'open-first') return selectPatient(0);
  if (command === 'close') return closeDesk();
  if (command === 'tutorial-motion') {
    const paused = document.documentElement.classList.toggle('tutorial-pulse-paused');
    button.textContent = paused ? 'Reprendre le clignotement' : 'Mettre le clignotement en pause';
    return;
  }
  if (command === 'other-bed') {
    const next = session.patients.find(item => item.id !== session.selected && item.state === 'wait');
    return next ? selectPatient(next.id) : closeDesk();
  }
  if (command === 'results') return showResults();
  const patient = current();
  if (!patient || session.finished) return;

  if (patient.state === 'wait') {
    if (command === 'prepare' && patient.step === 'prescription') return nextStep(patient, 'dose', { vials: choiceOrder('dose', [5, 10, 20]) });
    if (command === 'back-prescription' && patient.step === 'dose') return nextStep(patient, 'prescription');
    if (command === 'back-dose' && patient.step === 'gear') return nextStep(patient, 'dose', { vial: null, vials: choiceOrder('dose', [5, 10, 20]) });
    if (dose && patient.step === 'dose') {
      const amount = Number(dose);
      if (![5, 10, 20].includes(amount)) return;
      if (amount > patient.remaining) return mistake(patient, isHard() ?
        'Ce flacon dépasse la quantité attendue. Vérifiez vos notes.' :
        `Ce flacon dépasse les ${patient.remaining} g restants. Choisissez une autre présentation.`);
      return nextStep(patient, 'gear', { vial: amount, choices: choiceOrder('gear', Object.keys(equipment)), selectedGear: new Set(), sequence: [] });
    }
    if (gear && patient.step === 'gear' && patient.choices.includes(gear)) {
      if (patient.selectedGear.has(gear)) patient.selectedGear.delete(gear);
      else patient.selectedGear.add(gear);
      const selected = patient.selectedGear.has(gear);
      button.setAttribute('aria-pressed', String(selected));
      button.toggleAttribute('data-tutorial-target', isTutorial(patient) && required.includes(gear) && !selected);
      desk.querySelector('[data-action="validate-gear"]').toggleAttribute('data-tutorial-target', tutorialCanValidateGear(patient));
      $('#gear-count').textContent = `Sélection : ${patient.selectedGear.size} / ${patient.choices.length}`;
      gameAudio.play('select');
    }
    if (command === 'validate-gear' && patient.step === 'gear') {
      const missing = required.filter(key => !patient.selectedGear.has(key)).map(key => equipment[key][1]);
      const extra = [...patient.selectedGear].filter(key => !required.includes(key)).map(key => equipment[key][1]);
      const problems = [];
      if (missing.length) problems.push(`À ajouter pour ce scénario : ${missing.join(', ')}.`);
      if (extra.length) problems.push(`À retirer pour ce scénario : ${extra.join(', ')}.`);
      if (problems.length) return mistake(patient, isHard() ? 'Revérifiez la composition du plateau.' : problems.join(' '));
      if (!patient.earnedGear) {
        patient.earnedGear = true;
        award(patient, 1, 'Plateau validé');
      }
      return nextStep(patient, 'pose', { choices: choiceOrder('pose', Object.keys(pose)), sequence: [] });
    }
    if (poseStep && patient.step === 'pose') return advanceSequence(patient, pose, poseStep);
  }

  if (patient.state === 'due') {
    const risk = controlRisk(patient);
    const adverse = risk !== 'none';
    if (command === 'continue') {
      if (adverse) return mistake(patient, isHard() ? 'Relisez l’observation et réévaluez votre choix.' : `Relisez l’observation du scénario. ${observations[risk][0]} Le choix attendu est la procédure d’événement indésirable.`);
      return resolveControl(patient);
    }
    if (command === 'incident') {
      if (!adverse) return mistake(patient, isHard() ? 'Relisez l’observation et réévaluez votre choix.' : 'Le scénario ne présente aucun signe nouveau. Le choix attendu est de poursuivre la prise en charge.');
      patient.state = 'procedure';
      nextStep(patient, 'monitor', { choices: choiceOrder('incident', Object.keys(procedure)), sequence: [] });
      renderBoard();
    }
  }
  if (patient.state === 'procedure' && incidentStep) advanceSequence(patient, procedure, incidentStep);
}

function showDialog(title, content) {
  dialog.innerHTML = `<div class="dialog-content"><h2 id="dialog-title">${title}</h2>${content}<div class="actions">${action('dismiss', 'Fermer', 'quiet')}</div></div>`;
  if (!dialog.open) dialog.showModal();
  else dialog.querySelector('button').focus();
}

function showResults() {
  const complete = session.patients.filter(patient => patient.state === 'done').length;
  const handedOff = session.patients.filter(patient => patient.state === 'held').length;
  const trace = [...session.trace].reverse();
  const invitation = isHard() ? '' : `<p>${session.unlockedThisRun ? 'Vous venez de débloquer le mode difficile.' : 'Le mode difficile est accessible.'} Vous devrez noter combien vous avez donné et combien il reste à donner à chaque patient. Seul ce mode permet d’obtenir 100 %.</p>`;
  showDialog('Bilan de garde',
    `<div class="score-result"><strong>${isHard() ? 'Votre note' : 'Bravo, vous avez obtenu'} ${score()}/100</strong><span>${session.earned} pts gagnés · ${session.mistakes.length} pts de pénalité · Plafond ${session.cap} pts</span></div>
    ${invitation}
    <div class="summary"><strong>${complete} ${complete === 1 ? 'cure terminée' : 'cures terminées'} · ${handedOff} ${handedOff === 1 ? 'dossier transmis' : 'dossiers transmis'}</strong>${session.checked} ${session.checked === 1 ? 'contrôle traité' : 'contrôles traités'} · ${session.patients.length - complete - handedOff} ${session.patients.length - complete - handedOff === 1 ? 'dossier en cours' : 'dossiers en cours'}</div>
    <h3>Points à revoir</h3>${session.mistakes.length ? `<ul class="debrief">${session.mistakes.map(item => `<li>${item}</li>`).join('')}</ul>` : '<p>Aucune correction enregistrée.</p>'}
    ${trace.length ? `<details><summary>Journal de la partie</summary><ul class="debrief">${trace.map(item => `<li>${item}</li>`).join('')}</ul></details>` : ''}
    <div class="actions">${action('replay', 'Rejouer')}${isHard() ? action('modes', 'Changer de mode', 'secondary') : '<button type="button" class="secondary" data-mode="hard">Jouer en mode difficile</button>'}</div>`);
}

function endSession() {
  if (session.finished) return;
  session.finished = true;
  if (!isHard() && !hardUnlocked) {
    hardUnlocked = true;
    session.unlockedThisRun = true;
    try { localStorage.setItem('igiv-flow-hard-unlocked', 'true'); } catch {}
  }
  $('#results').hidden = false;
  renderBoard();
  renderDesk(false);
  $('#results').focus({preventScroll: true});
  announce('Garde terminée. Le bilan est disponible.');
  showResults();
}

function showModes() {
  const restart = session.started || session.selected !== null;
  showDialog('Choisir un mode', (restart ? '<p>Le changement de mode démarre une nouvelle partie.</p>' : '') +
    Object.entries(modes).map(([key, [label, description]]) =>
      `<button type="button" class="secondary mode-option" data-mode="${key}" ${key === 'hard' && !hardUnlocked ? 'disabled' : ''}><strong>${label}</strong><small>${key === 'hard' && !hardUnlocked ? 'Terminez une garde normale pour le débloquer.' : description}</small></button>`).join(''));
}

function showHelp() {
  showDialog('Comment jouer',
    '<p>Ouvrez un lit, consultez la prescription, choisissez un flacon, puis composez le plateau et ordonnez les gestes de pose.</p>' +
    '<p>Le premier palier du tutoriel dure 12 secondes. Les autres paliers durent 30 secondes dans le jeu. La file des contrôles donne accès aux observations et aux décisions de surveillance.</p>' +
    '<p>En garde chronométrée, les deux types de chrono commencent au premier palier et avancent ensemble. Ils sont suspendus dans l’aide et quand l’onglet est masqué.</p>' +
    '<p>Le premier plateau validé et la première pose validée rapportent chacun 1 point par patient. Les contrôles suivants rapportent des points selon l’avancement de la prise en charge. Chaque erreur coûte 1 point. Le maximum est de 50 en garde normale et de 100 en mode difficile.</p>' +
    '<p>Utilisez Tab pour naviguer, Entrée pour activer un bouton et Échap pour fermer le dossier ou la fenêtre ouverte.</p>');
}

function updateSound() {
  $('#sound').setAttribute('aria-pressed', String(sound));
  $('#sound span').textContent = sound ? 'Son actif' : 'Son coupé';
}

document.addEventListener('click', event => {
  gameAudio.unlock();
  const patientButton = event.target.closest('[data-patient]');
  if (patientButton) selectPatient(Number(patientButton.dataset.patient));
});
desk.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (button && !button.disabled) patientAction(button);
});
desk.addEventListener('input', event => {
  if (event.target.id === 'notes' && current()) current().notes = event.target.value;
});
dialog.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.mode) {
    newSession(button.dataset.mode);
    $('#change-mode').focus();
  }
  if (button.dataset.action === 'dismiss') dialog.close();
  if (button.dataset.action === 'modes') showModes();
  if (button.dataset.action === 'replay') {
    newSession(session.mode);
    ward.querySelector('button').focus();
  }
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !dialog.open && session.selected !== null && !session.finished) closeDesk();
});
$('#change-mode').addEventListener('click', showModes);
$('#help').addEventListener('click', showHelp);
$('#results').addEventListener('click', showResults);
$('#sound').addEventListener('click', () => {
  sound = !sound;
  gameAudio.setEnabled(sound);
  try { localStorage.setItem('igiv-flow-sound', sound ? 'on' : 'off'); } catch {}
  updateSound();
});

let last = performance.now();
const resetClock = () => { last = performance.now(); };
document.addEventListener('visibilitychange', resetClock);
dialog.addEventListener('close', resetClock);

function tick() {
  const now = performance.now();
  const elapsed = (now - last) / 1000;
  last = now;
  if (dialog.open || document.hidden || !session.started || session.finished) return;
  const activeTime = Math.min(elapsed, session.remaining);
  session.remaining -= activeTime;
  const due = [];
  for (const patient of session.patients) {
    if (patient.state !== 'run') continue;
    const prior = patient.timer;
    patient.timer = Math.max(0, prior - activeTime);
    if (patient.timer > 0) continue;
    patient.state = 'due';
    patient.dueAt = now - (activeTime - prior) * 1000;
    due.push(patient);
  }
  if (due.length) {
    gameAudio.play('due');
    announce(`Contrôle requis : ${due.map(patient => `lit ${patient.id + 1}, ${patient.name}`).join(' ; ')}.`);
    if (due.includes(current())) {
      const editingNotes = document.activeElement?.id === 'notes';
      const focusDesk = desk.contains(document.activeElement);
      renderDesk(focusDesk);
      if (editingNotes) $('#notes').focus();
    }
  }
  if (session.remaining === 0) return endSession();
  renderBoard();
}

updateSound();
newSession('normal');
setInterval(tick, 200);
