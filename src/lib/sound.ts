type AudioWindow = Window &
  typeof globalThis & {
    webkitAudioContext?: typeof AudioContext;
  };

let audioContext: AudioContext | null = null;

function getAudioContext() {
  if (audioContext) return audioContext;

  const AudioContextCtor = window.AudioContext || (window as AudioWindow).webkitAudioContext;
  if (!AudioContextCtor) return null;

  audioContext = new AudioContextCtor();
  return audioContext;
}

export async function primeNotificationSound() {
  const context = getAudioContext();
  if (!context) return false;

  if (context.state === "suspended") {
    await context.resume().catch(() => undefined);
  }

  return context.state === "running";
}

export async function playIncidentSound(kind: "new" | "updated") {
  const context = getAudioContext();
  if (!context) return false;

  if (context.state === "suspended") {
    await context.resume().catch(() => undefined);
  }

  if (context.state !== "running") return false;

  const startAt = context.currentTime + 0.02;
  const tones = kind === "new" ? [880, 1175, 1568] : [740, 988];

  tones.forEach((frequency, index) => {
    playTone(context, frequency, startAt + index * 0.115, 0.095, index === 0 ? 0.16 : 0.12);
  });

  return true;
}

function playTone(context: AudioContext, frequency: number, startAt: number, duration: number, peakGain: number) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();

  oscillator.type = "triangle";
  oscillator.frequency.setValueAtTime(frequency, startAt);

  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.exponentialRampToValueAtTime(peakGain, startAt + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(startAt);
  oscillator.stop(startAt + duration + 0.02);
}
