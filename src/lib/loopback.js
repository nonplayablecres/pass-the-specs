// Speaker + mic check without anyone listening: plays a tone on the left speaker, then a
// different tone on the right, and listens with the machine's own microphone.
// Hearing a tone proves that speaker works, and that the mic works.
import { openMedia } from './media.js';

// Remembered for this test, so the Microphone check can pass itself afterwards
export const loopbackResult = { micHeard: false };

const LEFT_HZ = 660; // soft, musical pitches (a fifth apart) instead of a piercing beep
const RIGHT_HZ = 990;
const NEED_DB = 18; // the tone has to stand this far above the room's background

export async function speakerLoopback({ sinkId = '' } = {}) {
  const stream = await openMedia('microphone', { audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const ctx = new AudioContext();
  try {
    if (ctx.state === 'suspended') await ctx.resume();
    if (sinkId && ctx.setSinkId) await ctx.setSinkId(sinkId).catch(() => {});
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 8192;
    analyser.smoothingTimeConstant = 0;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const bins = new Float32Array(analyser.frequencyBinCount);
    const level = (hz) => {
      analyser.getFloatFrequencyData(bins);
      const i = Math.round((hz / ctx.sampleRate) * analyser.fftSize);
      return Math.max(bins[i - 1], bins[i], bins[i + 1]);
    };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    // How loud each pitch is in the room before we play anything
    const measure = async (hz, ms) => { let peak = -200; const end = performance.now() + ms; while (performance.now() < end) { peak = Math.max(peak, level(hz)); await wait(40); } return peak; };
    const quietL = await measure(LEFT_HZ, 500);
    const quietR = await measure(RIGHT_HZ, 500);

    const play = async (hz, pan) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const panner = ctx.createStereoPanner();
      osc.frequency.value = hz;
      panner.pan.value = pan;
      const t = ctx.currentTime;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.22, t + 0.08); // fade in: no click
      osc.connect(gain).connect(panner).connect(ctx.destination);
      osc.start();
      await wait(250); // let it settle
      const peak = await measure(hz, 900);
      const e = ctx.currentTime;
      gain.gain.setValueAtTime(gain.gain.value, e);
      gain.gain.exponentialRampToValueAtTime(0.0001, e + 0.12); // fade out
      osc.stop(e + 0.15);
      await wait(300);
      return peak;
    };
    const left = await play(LEFT_HZ, -1);
    const right = await play(RIGHT_HZ, 1);
    const res = {
      left: left - quietL >= NEED_DB, right: right - quietR >= NEED_DB,
      leftDb: Math.round(left - quietL), rightDb: Math.round(right - quietR)
    };
    if (res.left || res.right) loopbackResult.micHeard = true;
    return res;
  } finally {
    stream.getTracks().forEach((t) => t.stop());
    ctx.close().catch(() => {});
  }
}
