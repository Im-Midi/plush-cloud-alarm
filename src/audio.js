// Web Audio synthesizer for morning chimes and UI feedback.

export const RINGTONES = [
  { id: 'marimba', name: '晨曦木琴', notes: [523.25, 659.25, 783.99, 1046.5, 783.99, 659.25] },
  { id: 'chime', name: '云端风铃', notes: [587.33, 739.99, 880.0, 1174.66, 880.0, 739.99] },
  { id: 'harp', name: '森林竖琴', notes: [440.0, 554.37, 659.25, 880.0, 1108.73, 880.0] }
];

let ctx = null;
let enabled = true;
let alarmTimer = null;

function ensureCtx() {
  if (!enabled) return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!ctx) ctx = new Ctx();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function setSoundEnabled(flag) {
  enabled = Boolean(flag);
  if (!enabled) stopAlarmLoop();
}

export function isSoundEnabled() {
  return enabled;
}

function playNote(freq, delay = 0, duration = 0.28, vol = 0.06, type = 'sine') {
  const ac = ensureCtx();
  if (!ac) return;
  const t = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(vol, t + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0008, t + duration);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(t);
  osc.stop(t + duration + 0.02);
}

export function previewRingtone(ringtoneId = 'marimba') {
  const tone = RINGTONES.find(r => r.id === ringtoneId) || RINGTONES[0];
  const wave = ringtoneId === 'harp' ? 'triangle' : 'sine';
  tone.notes.forEach((f, idx) => {
    playNote(f, idx * 0.16, 0.36, 0.065, wave);
  });
}

export function startAlarmLoop(ringtoneId = 'marimba') {
  stopAlarmLoop();
  if (!enabled) return;
  previewRingtone(ringtoneId);
  alarmTimer = setInterval(() => {
    if (!enabled) {
      stopAlarmLoop();
      return;
    }
    previewRingtone(ringtoneId);
  }, 1900);
}

export function stopAlarmLoop() {
  if (alarmTimer) {
    clearInterval(alarmTimer);
    alarmTimer = null;
  }
}

export function playSfx(kind = 'tick', step = 1) {
  const ac = ensureCtx();
  if (!ac) return;
  if (kind === 'snooze-step') {
    const base = 520 + Math.min(step, 6) * 58;
    playNote(base, 0, 0.11, 0.05, 'sine');
  } else if (kind === 'confetti') {
    playNote(523.25, 0, 0.16, 0.055, 'sine');
    playNote(659.25, 0.06, 0.18, 0.055, 'sine');
    playNote(987.77, 0.12, 0.24, 0.06, 'sine');
  } else if (kind === 'water') {
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.exponentialRampToValueAtTime(760, t + 0.11);
    g.gain.setValueAtTime(0.05, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(t);
    osc.stop(t + 0.15);
  } else if (kind === 'undo') {
    playNote(493.88, 0, 0.11, 0.045, 'triangle');
    playNote(392.0, 0.07, 0.15, 0.045, 'triangle');
  } else if (kind === 'dismiss') {
    playNote(659.25, 0, 0.16, 0.05, 'sine');
    playNote(880.0, 0.08, 0.24, 0.055, 'sine');
  } else {
    playNote(680, 0, 0.07, 0.038, 'sine');
  }
}
