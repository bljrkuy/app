/* Gentle Web Audio Synth Sound Effects (Respects user soundEnabled preference) */

let audioCtx = null;
let unlockBound = false;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (AudioCtor) {
      audioCtx = new AudioCtor();
    }
  }
  return audioCtx;
}

if (typeof window !== 'undefined' && !unlockBound) {
  unlockBound = true;
  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  };
  window.addEventListener('pointerdown', unlock, { once: true, passive: true });
  window.addEventListener('keydown', unlock, { once: true, passive: true });
}

export function playLearningSound(kind = 'xp', enabled = true) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const notesByKind = {
      xp: [523.25, 659.25],
      quiz_complete: [523.25, 659.25, 783.99],
      daily_reward: [587.33, 739.99, 880],
      achievement: [523.25, 659.25, 783.99, 1046.5],
      level_up: [440, 554.37, 659.25, 880, 1174.66],
      soft_notif: [659.25, 987.77],
    };

    const isSoftNotif = kind === 'soft_notif';
    const peakGain = isSoftNotif ? 0.028 : 0.08;
    const stepDelay = isSoftNotif ? 0.095 : 0.08;
    const duration = isSoftNotif ? 0.34 : 0.24;

    const notes = notesByKind[kind] || notesByKind.xp;
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * stepDelay);
      gain.gain.setValueAtTime(0.0008, now + idx * stepDelay);
      gain.gain.exponentialRampToValueAtTime(peakGain, now + idx * stepDelay + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + idx * stepDelay + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * stepDelay);
      osc.stop(now + idx * stepDelay + duration + 0.02);
    });
  } catch {
    // Ignore Web Audio blocks when autoplay not yet unlocked
  }
}
