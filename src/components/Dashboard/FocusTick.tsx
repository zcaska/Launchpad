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
    samples[i] = 0.07 * Math.min(t * 3000, 1) * (tap + ring);
  }
  return buffer;
}

export function FocusTick({ running }: { running: boolean }) {
  const audio = useRef<{ context: AudioContext; sample: AudioBuffer } | undefined>(undefined);
  const [enabled, setEnabled] = useState(() => {
    try { return localStorage.getItem(preference) === 'on'; }
    catch { return false; }
  });

  function playTick() {
    const current = audio.current;
    if (!current || current.context.state !== 'running') return;
    const source = current.context.createBufferSource();
    source.buffer = current.sample;
    source.connect(current.context.destination);
    source.start();
  }

  // Create and resume the context in the trusted click, before React enters focus.
  async function unlock(preview = false) {
    try {
      if (!audio.current) {
        const context = new AudioContext();
        audio.current = { context, sample: makeTick(context) };
      }
      const current = audio.current;
      if (current.context.state !== 'running') await current.context.resume();
      if (preview && audio.current === current && !document.hidden) playTick();
    } catch {
      setEnabled(false);
    }
  }

  useEffect(() => {
    if (!enabled) return;
    const start = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('[data-focus-start]')) void unlock();
    };
    document.addEventListener('click', start, true);
    return () => {
      document.removeEventListener('click', start, true);
      void audio.current?.context.close().catch(() => {});
      audio.current = undefined;
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !running) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) playTick();
    }, 1000);
    return () => window.clearInterval(timer);
  }, [enabled, running]);

  return (
    <button type="button" className="lp-clock-sound"
      aria-label="Tick during focus" aria-pressed={enabled}
      title={enabled ? 'Mute clock ticking' : 'Enable quiet ticking during focus'}
      onClick={() => {
        try { localStorage.setItem(preference, enabled ? 'off' : 'on'); }
        catch { /* The toggle still works for this session. */ }
        if (!enabled) void unlock(true);
        setEnabled(!enabled);
      }}>
      {enabled ? <SpeakerLow size={19} aria-hidden="true" /> : <SpeakerSlash size={19} aria-hidden="true" />}
    </button>
  );
}
