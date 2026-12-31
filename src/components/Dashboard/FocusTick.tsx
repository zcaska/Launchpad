import { SpeakerLow, SpeakerSlash } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';

const preference = 'levier.focusTick';

// A soft mechanical tap with a short, damped resonance.
function makeTick(context: AudioContext) {
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * 0.035), context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    const t = i / context.sampleRate;
    const tap = (Math.random() - 0.5) * Math.exp(-t * 650);
    const ring = Math.sin(2 * Math.PI * 1080 * t) * Math.exp(-t * 180);
    samples[i] = 0.025 * Math.min(t * 3000, 1) * (tap + ring);
  }
  return buffer;
}

export function FocusTick({ running }: { running: boolean }) {
  const button = useRef<HTMLButtonElement>(null);
  const [enabled, setEnabled] = useState(() => {
    try { return localStorage.getItem(preference) === 'on'; }
    catch { return false; }
  });

  useEffect(() => {
    if (!enabled || !running) return;
    let audio: AudioContext | undefined;
    let sample: AudioBuffer | undefined;
    let timer: number;
    const stop = () => {
      window.clearTimeout(timer);
      void audio?.close().catch(() => {});
      audio = undefined;
      sample = undefined;
    };
    const schedule = () => {
      timer = window.setTimeout(() => {
        if (audio?.state === 'running' && sample && !document.hidden && button.current?.getClientRects().length) {
          const source = audio.createBufferSource();
          source.buffer = sample;
          source.connect(audio.destination);
          source.start();
        }
        schedule();
      }, 1000 - Date.now() % 1000);
    };
    const resume = () => {
      if (audio?.state === 'suspended') void audio.resume().catch(() => {});
    };
    const update = () => {
      stop();
      if (document.hidden) return;
      try {
        audio = new AudioContext();
        sample = makeTick(audio);
        resume();
        schedule();
      } catch {
        stop();
        setEnabled(false);
      }
    };
    update();
    // A restored preference may require a fresh gesture after navigation.
    document.addEventListener('pointerup', resume);
    document.addEventListener('keydown', resume);
    document.addEventListener('visibilitychange', update);
    return () => {
      document.removeEventListener('pointerup', resume);
      document.removeEventListener('keydown', resume);
      document.removeEventListener('visibilitychange', update);
      stop();
    };
  }, [enabled, running]);

  return (
    <button ref={button} type="button" className="lp-clock-sound"
      aria-label="Tick during focus" aria-pressed={enabled}
      title={enabled ? 'Mute clock ticking' : 'Enable quiet ticking during focus'}
      onClick={() => {
        try { localStorage.setItem(preference, enabled ? 'off' : 'on'); }
        catch { /* The toggle still works for this session. */ }
        setEnabled(!enabled);
      }}>
      {enabled ? <SpeakerLow size={19} aria-hidden="true" /> : <SpeakerSlash size={19} aria-hidden="true" />}
    </button>
  );
}
