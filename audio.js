'use strict';

const gameAudio = (() => {
  const motifs = {
    open: [[330, .06, 0]],
    select: [[440, .06, 0], [554, .08, .06]],
    start: [[330, .13, 0], [440, .14, .09], [660, .2, .19]],
    due: [[740, .16, 0], [554, .19, .2], [740, .2, .44]],
    error: [[262, .13, 0], [196, .19, .12]],
    finish: [[392, .16, 0], [494, .16, .1], [587, .16, .2], [784, .28, .3]]
  };
  let context;
  let master;
  let enabled = true;

  function unlock() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!enabled || !Audio) return;
    try {
      if (!context) {
        context = new Audio();
        master = context.createGain();
        master.gain.value = .74;
        master.connect(context.destination);
      }
      if (context.state === 'suspended') context.resume().catch(() => {});
    } catch {
      context = undefined;
    }
  }

  function play(name) {
    if (!enabled || context?.state !== 'running') return;
    for (const [frequency, duration, delay] of motifs[name]) {
      const start = context.currentTime + delay;
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      oscillator.type = name === 'due' ? 'triangle' : 'sine';
      oscillator.frequency.value = frequency;
      envelope.gain.setValueAtTime(.001, start);
      envelope.gain.exponentialRampToValueAtTime(name === 'due' ? .12 : .07, start + .014);
      envelope.gain.exponentialRampToValueAtTime(.001, start + duration);
      oscillator.connect(envelope);
      envelope.connect(master);
      oscillator.start(start);
      oscillator.stop(start + duration);
    }
  }

  function setEnabled(value) {
    enabled = value;
    if (master) master.gain.setTargetAtTime(value ? .74 : 0, context.currentTime, .016);
    if (enabled) unlock();
  }

  return { play, unlock, setEnabled };
})();
