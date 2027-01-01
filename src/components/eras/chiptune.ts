// A small looping tune and sound effects made in the browser, so there are no audio files.
let ctx: AudioContext | null = null;
let loop: number | undefined;

function tone(freq: number, at: number, length: number, volume: number, type: OscillatorType) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + length);
}

function audio() {
  try { ctx ??= new AudioContext(); void ctx.resume(); } catch { ctx = null; }
  return ctx;
}

const ISLAND = [523, 659, 784, 659, 587, 740, 880, 740, 523, 659, 784, 1047, 494, 587, 740, 587];
const BATTLE = [220, 220, 330, 220, 262, 220, 392, 330, 196, 196, 294, 196, 247, 196, 370, 294];

const ROOM = [392, 0, 494, 587, 0, 494, 440, 0, 349, 0, 440, 523, 0, 440, 392, 0];

export function playMusic(track: "island" | "battle" | "room") {
  stopMusic();
  if (!audio()) return;
  const notes = { island: ISLAND, battle: BATTLE, room: ROOM }[track];
  const beat = { island: 0.32, battle: 0.18, room: 0.45 }[track];
  const bar = () => {
    const start = ctx!.currentTime + 0.05;
    notes.forEach((f, i) => {
      if (!f) return;
      tone(f, start + i * beat, beat * 0.9, 0.025, "triangle");
      if (i % 4 === 0) tone(f / 4, start + i * beat, beat * 3.5, 0.04, "sine");
    });
  };
  bar();
  loop = window.setInterval(bar, notes.length * beat * 1000);
}

export function stopMusic() {
  window.clearInterval(loop);
  if (ctx) { void ctx.close(); ctx = null; }
}

export function sfx(kind: "gain" | "hit" | "build" | "win" | "lose") {
  if (!audio()) return;
  const now = ctx!.currentTime;
  const seq = { gain: [880, 1175], hit: [160, 110], build: [392, 523, 659], win: [523, 659, 784, 1047], lose: [330, 262, 196] }[kind];
  seq.forEach((f, i) => tone(f, now + i * 0.09, 0.16, 0.06, kind === "hit" ? "square" : "triangle"));
}
