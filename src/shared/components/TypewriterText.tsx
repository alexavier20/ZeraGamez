import { useEffect, useState } from 'react';

import './TypewriterText.css';

interface TypewriterTextProps {
  texts: readonly string[];
  loop?: boolean;
  typingSpeedMs?: number;
  deletingSpeedMs?: number;
  holdDurationMs?: number;
  startDelayMs?: number;
  cursorColor?: string;
}

type Phase = 'typing' | 'holding' | 'deleting';

function getReducedMotionPreference() {
  return (
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function TypewriterText({
  texts,
  loop = true,
  typingSpeedMs = 55,
  deletingSpeedMs = 32,
  holdDurationMs = 1800,
  startDelayMs = 120,
  cursorColor = 'var(--color-brand-bright)',
}: TypewriterTextProps) {
  const [textIndex, setTextIndex] = useState(0);
  const [charIndex, setCharIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>('typing');
  const [hasStarted, setHasStarted] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(getReducedMotionPreference);

  const sequence = texts.map((text) => text.trim()).filter(Boolean);
  const safeSequence = sequence.length ? sequence : [''];
  const currentText = safeSequence[textIndex] ?? safeSequence[0];

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = (event: MediaQueryListEvent) => {
      setReducedMotion(event.matches);
    };

    mediaQuery.addEventListener('change', updatePreference);
    return () => {
      mediaQuery.removeEventListener('change', updatePreference);
    };
  }, []);

  useEffect(() => {
    if (reducedMotion || !currentText) return;

    let timeoutId: number | undefined;

    if (phase === 'typing') {
      if (charIndex < currentText.length) {
        const delay = !hasStarted && textIndex === 0 ? startDelayMs : typingSpeedMs;
        timeoutId = window.setTimeout(() => {
          setCharIndex((index) => index + 1);
          setHasStarted(true);
        }, delay);
      } else {
        timeoutId = window.setTimeout(() => {
          setPhase('holding');
        }, 0);
      }
    } else if (phase === 'holding' && loop) {
      timeoutId = window.setTimeout(() => {
        setPhase('deleting');
      }, holdDurationMs);
    } else if (phase === 'deleting') {
      if (charIndex > 0) {
        timeoutId = window.setTimeout(() => {
          setCharIndex((index) => index - 1);
        }, deletingSpeedMs);
      } else {
        timeoutId = window.setTimeout(() => {
          setTextIndex((index) => (index + 1) % safeSequence.length);
          setPhase('typing');
        }, 0);
      }
    }

    return () => {
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    };
  }, [
    charIndex,
    currentText,
    deletingSpeedMs,
    hasStarted,
    holdDurationMs,
    loop,
    phase,
    reducedMotion,
    safeSequence.length,
    startDelayMs,
    textIndex,
    typingSpeedMs,
  ]);

  const displayedText = reducedMotion ? currentText : currentText.slice(0, charIndex);

  return (
    <span className="typewriter-text">
      <span aria-hidden="true">
        {displayedText}
        {!reducedMotion && (
          <span className="typewriter-text__cursor" style={{ backgroundColor: cursorColor }} />
        )}
      </span>
      <span className="sr-only">{currentText}</span>
    </span>
  );
}
