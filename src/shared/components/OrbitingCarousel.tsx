import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import type {
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from 'react';

import './OrbitingCarousel.css';

export interface OrbitingCarouselItem {
  readonly id: string;
  readonly image: string;
  readonly alt: string;
  /** Vertical crop offset from -250 (bottom) to 250 (top). */
  readonly offsetY?: number;
}

export interface OrbitingCarouselMotion {
  /** Amount of idle card drift, from 0 to 100. */
  readonly float: number;
  /** Seconds per full rotation. Set to 0 to keep the carousel still. */
  readonly spin: number;
  /** Settling speed after a drag, from 0 to 100. */
  readonly settle: number;
}

export interface OrbitingCarouselProps {
  readonly items: readonly OrbitingCarouselItem[];
  readonly label: string;
  /** One-based initial card position. */
  readonly start?: number;
  readonly cardWidth?: number;
  readonly cardHeight?: number;
  readonly gap?: number;
  readonly depth?: number;
  readonly corner?: number;
  readonly sink?: number;
  readonly motion?: Partial<OrbitingCarouselMotion>;
  readonly background?: string;
  /** Optional synthesized tick when another card reaches the front. */
  readonly sound?: boolean;
  readonly soundVolume?: number;
  readonly height?: CSSProperties['height'];
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly onChange?: (index: number) => void;
}

const DEFAULT_MOTION: OrbitingCarouselMotion = {
  float: 15,
  spin: 0,
  settle: 50,
};

const DEFAULT_CARD_WIDTH = 206;
const DEFAULT_CARD_HEIGHT = 292;
const STAGE_WIDTH = 476;
const STAGE_HEIGHT = 340;
const ORBIT_SPREAD = 138;
const MAX_DEPTH = 150;
const CARD_LEAN = 38;
const DRAG_DISTANCE = 140;
const THROW_AHEAD_MS = 150;
const MAX_THROW_CARDS = 2;
const SETTLE_DURATION_MS = 620;
const CARD_ANGLES = [-4.2, 2.6, -1.4, 3.8, 1.7, -2.9, 0.9, -3.4] as const;
const FLOAT_PERIODS = [4.7, 5.9, 6.7, 5.3, 7.1, 6.1, 5.6, 6.4] as const;

interface CardSpot {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly zIndex: number;
}

interface DragState {
  readonly startX: number;
  readonly startTurn: number;
  readonly scale: number;
  readonly hitIndex: number;
  lastX: number;
  lastTime: number;
  velocity: number;
  furthest: number;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const mix = (from: number, to: number, amount: number) => from + (to - from) * amount;
const quartOut = (amount: number) => 1 - (1 - amount) ** 4;
const settleRate = (speed: number) => 1.6 - (speed / 100) * 1.2;

function finiteOr(value: number | undefined, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function wrapIndex(turn: number, count: number) {
  if (count === 0) return 0;
  return ((Math.round(turn) % count) + count) % count;
}

function getCardSpot(
  index: number,
  count: number,
  turn: number,
  orbit: number,
  depth: number,
): CardSpot {
  const angle = (index - turn) * ((Math.PI * 2) / count);
  const front = (Math.cos(angle) + 1) / 2;

  return {
    x: Math.sin(angle) * orbit,
    y: -(1 - front) * CARD_LEAN,
    scale: mix(1 - clamp(depth, 0, MAX_DEPTH) / 200, 1, front),
    zIndex: Math.round(front * 100),
  };
}

function writeCardSlot(element: HTMLElement, spot: CardSpot, angle: number, scale: number) {
  element.style.transform = `translate(-50%, -50%) translate(${(spot.x * scale).toFixed(2)}px, ${(spot.y * scale).toFixed(2)}px) rotate(${angle.toFixed(2)}deg) scale(${spot.scale.toFixed(4)})`;
  element.style.zIndex = String(spot.zIndex);
}

function cropPosition(offsetY: number | undefined) {
  const offset = clamp(finiteOr(offsetY, 0), -250, 250);
  return `${((0.5 - (offset / 250) * 0.5) * 100).toFixed(2)}%`;
}

function useSpring(target: number, instant: boolean) {
  const [value, setValue] = useState(target);
  const current = useRef(target);
  const velocity = useRef(0);

  useEffect(() => {
    if (instant) {
      current.current = target;
      velocity.current = 0;
      return;
    }

    let animationFrame = 0;
    let previousTime = 0;
    const tick = (time: number) => {
      const delta = previousTime ? clamp((time - previousTime) / 16.67, 0, 2.5) : 1;
      previousTime = time;
      velocity.current += (target - current.current) * 0.16 * delta;
      velocity.current *= 0.72 ** delta;
      current.current += velocity.current * delta;

      if (Math.abs(target - current.current) < 0.002 && Math.abs(velocity.current) < 0.002) {
        current.current = target;
        velocity.current = 0;
        setValue(target);
        animationFrame = 0;
        return;
      }

      setValue(current.current);
      animationFrame = requestAnimationFrame(tick);
    };

    animationFrame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(animationFrame);
    };
  }, [instant, target]);

  return instant ? target : value;
}

let lastSoundAt = 0;
let sharedAudioContext: AudioContext | null = null;

function playTick(volume: number, pitch: number) {
  if (typeof window === 'undefined' || volume <= 0 || typeof window.AudioContext !== 'function') {
    return;
  }

  const now = Date.now();
  if (now - lastSoundAt < 45) return;
  lastSoundAt = now;

  try {
    const context = (sharedAudioContext ??= new window.AudioContext());
    if (context.state === 'suspended') void context.resume();

    const startAt = context.currentTime;
    const output = context.createGain();
    output.gain.value = clamp(volume, 0, 1) * 0.4;
    output.connect(context.destination);

    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(1900 * pitch, startAt);
    oscillator.frequency.exponentialRampToValueAtTime(1500 * pitch, startAt + 0.04);
    envelope.gain.setValueAtTime(0.0001, startAt);
    envelope.gain.exponentialRampToValueAtTime(0.45, startAt + 0.006);
    envelope.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.04);
    oscillator.connect(envelope);
    envelope.connect(output);
    oscillator.start(startAt);
    oscillator.stop(startAt + 0.06);
  } catch {
    // Audio is optional; unsupported or blocked playback stays silent.
  }
}

function OrbitingCard({
  item,
  sink,
  corner,
  scale,
  disabled,
}: Readonly<{
  item: OrbitingCarouselItem;
  sink: number;
  corner: number;
  scale: number;
  disabled: boolean;
}>) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [pointer, setPointer] = useState({ x: 0, y: 0 });
  const [pointerActive, setPointerActive] = useState(false);
  const active = pointerActive && !disabled;
  const x = useSpring(active ? pointer.x : 0, disabled);
  const y = useSpring(active ? pointer.y : 0, disabled);
  const light = useSpring(active ? 1 : 0, disabled);

  const depth = (clamp(sink, 0, 100) / 100) * 13;
  const rotateX = -y * depth;
  const rotateY = x * depth;
  const positionX = ((x + 1) / 2) * 100;
  const positionY = ((y + 1) / 2) * 100;
  const shadow = (clamp(sink, 0, 100) / 100) * 0.5 * light;
  const rim = (clamp(sink, 0, 100) / 100) * 0.16 * light;

  function trackPointer(event: ReactPointerEvent<HTMLDivElement>) {
    const card = cardRef.current;
    if (!card) return;

    const bounds = card.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;

    setPointer({
      x: clamp(((event.clientX - bounds.left) / bounds.width) * 2 - 1, -1, 1),
      y: clamp(((event.clientY - bounds.top) / bounds.height) * 2 - 1, -1, 1),
    });
    setPointerActive(true);
  }

  function releasePointer(event: ReactPointerEvent<HTMLDivElement>) {
    const related = event.relatedTarget;
    if (!(related instanceof Node) || !event.currentTarget.contains(related)) {
      setPointerActive(false);
    }
  }

  return (
    <div
      className="orbiting-carousel-card"
      ref={cardRef}
      onPointerMove={trackPointer}
      onPointerOut={releasePointer}
      onPointerCancel={() => {
        setPointerActive(false);
      }}
      style={{
        borderRadius: corner,
        transform: `translateZ(${(-10 * (clamp(sink, 0, 100) / 100) * light * scale).toFixed(2)}px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg)`,
      }}
    >
      <img
        alt={item.alt}
        className="orbiting-carousel-image"
        draggable={false}
        src={item.image}
        style={{ borderRadius: corner, objectPosition: `50% ${cropPosition(item.offsetY)}` }}
      />
      <span
        aria-hidden="true"
        className="orbiting-carousel-sheen"
        style={{
          borderRadius: corner,
          backgroundImage: `radial-gradient(44% 36% at ${positionX.toFixed(1)}% ${positionY.toFixed(1)}%, rgba(9, 14, 28, ${shadow.toFixed(3)}) 0%, rgba(9, 14, 28, 0) 100%), radial-gradient(54% 44% at ${(100 - positionX).toFixed(1)}% ${(100 - positionY).toFixed(1)}%, rgba(255, 255, 255, ${rim.toFixed(3)}) 0%, rgba(255, 255, 255, 0) 100%)`,
        }}
      />
    </div>
  );
}

export function OrbitingCarousel({
  items,
  label,
  start = 1,
  cardWidth = DEFAULT_CARD_WIDTH,
  cardHeight = DEFAULT_CARD_HEIGHT,
  gap = 0,
  depth = 100,
  corner = 20,
  sink = 50,
  motion,
  background = 'transparent',
  sound = false,
  soundVolume = 0.5,
  height = STAGE_HEIGHT,
  className,
  style,
  onChange,
}: OrbitingCarouselProps) {
  const count = items.length;
  const startAt = clamp(Math.round(finiteOr(start, 1)) - 1, 0, Math.max(0, count - 1));
  const width = clamp(finiteOr(cardWidth, DEFAULT_CARD_WIDTH), 60, 480);
  const cardH = clamp(finiteOr(cardHeight, DEFAULT_CARD_HEIGHT), 60, 600);
  const gapPx = clamp(finiteOr(gap, 0), -100, 200);
  const depthPx = clamp(finiteOr(depth, 100), 0, MAX_DEPTH);
  const radius = clamp(finiteOr(corner, 20), 0, 40);
  const sinkAmount = clamp(finiteOr(sink, 50), 0, 100);
  const motionSettings = { ...DEFAULT_MOTION, ...motion };
  const float = clamp(finiteOr(motionSettings.float, DEFAULT_MOTION.float), 0, 100);
  const spin = clamp(finiteOr(motionSettings.spin, DEFAULT_MOTION.spin), 0, 60);
  const settle = clamp(finiteOr(motionSettings.settle, DEFAULT_MOTION.settle), 0, 100);
  const orbit = Math.max(
    0,
    ORBIT_SPREAD +
      (count > 1 ? gapPx / Math.max(0.35, Math.abs(Math.sin((Math.PI * 2) / count))) : 0),
  );

  const rootRef = useRef<HTMLDivElement>(null);
  const slotsRef = useRef<(HTMLDivElement | null)[]>([]);
  const turnRef = useRef(startAt);
  const activeRef = useRef(startAt);
  const dragRef = useRef<DragState | null>(null);
  const settleFrameRef = useRef(0);
  const resetSignatureRef = useRef<string | null>(null);
  const livePropsRef = useRef({ sound, soundVolume, onChange });
  const [frame, setFrame] = useState({ width: STAGE_WIDTH, height: STAGE_HEIGHT });
  const [front, setFront] = useState(startAt);
  const [held, setHeld] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  const fit = Math.max(0.1, Math.min(frame.width / STAGE_WIDTH, frame.height / STAGE_HEIGHT));
  const signature = `${String(count)}:${String(startAt)}`;

  useLayoutEffect(() => {
    livePropsRef.current = { sound, soundVolume, onChange };
  }, [onChange, sound, soundVolume]);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => {
      setReducedMotion(preference.matches);
    };
    preference.addEventListener('change', update);
    return () => {
      preference.removeEventListener('change', update);
    };
  }, []);

  useEffect(() => {
    const element = rootRef.current;
    if (!element) return;

    const updateFrame = () => {
      if (!element.clientWidth || !element.clientHeight) return;
      setFrame((current) =>
        current.width === element.clientWidth && current.height === element.clientHeight
          ? current
          : { width: element.clientWidth, height: element.clientHeight },
      );
    };

    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateFrame);
    observer?.observe(element);
    updateFrame();
    window.addEventListener('resize', updateFrame);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateFrame);
    };
  }, []);

  const paint = useCallback(
    (byHand = false) => {
      slotsRef.current.forEach((element, index) => {
        if (!element) return;
        const spot = getCardSpot(index, count, turnRef.current, orbit, depthPx);
        writeCardSlot(element, spot, CARD_ANGLES[index % CARD_ANGLES.length], fit);
      });

      const nextFront = wrapIndex(turnRef.current, count);
      if (nextFront !== activeRef.current) {
        activeRef.current = nextFront;
        setFront(nextFront);
        if (byHand) {
          const liveProps = livePropsRef.current;
          if (liveProps.sound) {
            const pitch = 0.9 + (nextFront / Math.max(1, count - 1)) * 0.3;
            playTick(liveProps.soundVolume, pitch);
          }
          liveProps.onChange?.(nextFront);
        }
      }
    },
    [count, depthPx, fit, orbit],
  );

  useLayoutEffect(() => {
    if (resetSignatureRef.current !== signature) {
      resetSignatureRef.current = signature;
      cancelAnimationFrame(settleFrameRef.current);
      turnRef.current = startAt;
      activeRef.current = startAt;
      setFront(startAt);
    }
    paint();
  }, [paint, signature, startAt]);

  useEffect(() => {
    return () => {
      cancelAnimationFrame(settleFrameRef.current);
    };
  }, []);

  useEffect(() => {
    if (!spin || reducedMotion || held || count < 2) return;

    let animationFrame = 0;
    let previousTime = 0;
    const rotate = (time: number) => {
      if (previousTime) turnRef.current += ((time - previousTime) / 1000) * (count / spin);
      previousTime = time;
      paint();
      animationFrame = requestAnimationFrame(rotate);
    };

    animationFrame = requestAnimationFrame(rotate);
    return () => {
      cancelAnimationFrame(animationFrame);
    };
  }, [count, held, paint, reducedMotion, spin]);

  function glide(to: number) {
    cancelAnimationFrame(settleFrameRef.current);
    const from = turnRef.current;
    if (reducedMotion || from === to) {
      turnRef.current = to;
      paint(true);
      return;
    }

    const duration = SETTLE_DURATION_MS * settleRate(settle);
    let startTime: number | undefined;
    const step = (time: number) => {
      startTime ??= time;
      const progress = Math.min(1, (time - startTime) / duration);
      turnRef.current = mix(from, to, quartOut(progress));
      paint(true);
      if (progress < 1) settleFrameRef.current = requestAnimationFrame(step);
    };

    settleFrameRef.current = requestAnimationFrame(step);
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    cancelAnimationFrame(settleFrameRef.current);

    const root = rootRef.current;
    const rootBounds = root?.getBoundingClientRect();
    const clientWidth = root?.clientWidth ?? 0;
    const outerScale = clientWidth && rootBounds ? rootBounds.width / clientWidth : 1;
    const target = event.target;
    const slot = target instanceof Element ? target.closest('.orbiting-carousel-slot') : null;

    dragRef.current = {
      startX: event.clientX,
      startTurn: turnRef.current,
      lastX: event.clientX,
      lastTime: event.timeStamp,
      velocity: 0,
      scale: Math.max(0.1, fit * outerScale),
      furthest: 0,
      hitIndex: slot ? slotsRef.current.indexOf(slot as HTMLDivElement) : -1,
    };
    setHeld(true);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // The pointer may already have been released by the browser.
    }
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag) return;

    const delta = (event.clientX - drag.startX) / drag.scale;
    drag.furthest = Math.max(drag.furthest, Math.abs(event.clientX - drag.startX));
    const elapsed = Math.max(1, event.timeStamp - drag.lastTime);
    drag.velocity = (drag.velocity + (event.clientX - drag.lastX) / drag.scale / elapsed) / 2;
    drag.lastX = event.clientX;
    drag.lastTime = event.timeStamp;
    turnRef.current = drag.startTurn - delta / DRAG_DISTANCE;
    paint(true);
  }

  function handlePointerUp() {
    const drag = dragRef.current;
    if (!drag) return;

    dragRef.current = null;
    setHeld(false);

    if (drag.furthest < 5) {
      const nearest = Math.round(turnRef.current);
      let distance = drag.hitIndex < 0 ? 0 : (drag.hitIndex - wrapIndex(nearest, count) + count) % count;
      if (distance > count / 2) distance -= count;
      glide(nearest + distance);
      return;
    }

    const carry = clamp((-drag.velocity * THROW_AHEAD_MS) / DRAG_DISTANCE, -MAX_THROW_CARDS, MAX_THROW_CARDS);
    glide(Math.round(turnRef.current + carry));
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const direction = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!direction || count < 2) return;
    event.preventDefault();
    glide(Math.round(turnRef.current) + direction);
  }

  if (count === 0) return null;

  const spills = width > DEFAULT_CARD_WIDTH || cardH > DEFAULT_CARD_HEIGHT || gapPx > 0;
  const rootStyle = {
    position: 'relative',
    width: '100%',
    height,
    overflow: spills ? 'visible' : 'hidden',
    background,
    ...style,
    '--orbiting-carousel-shadow': `0 ${(12 * fit).toFixed(2)}px ${(28 * fit).toFixed(2)}px ${(-10 * fit).toFixed(2)}px rgba(15, 23, 42, 0.28)`,
  } as CSSProperties;

  return (
    <div
      aria-label={label}
      className={['orbiting-carousel', className].filter(Boolean).join(' ')}
      ref={rootRef}
      role="region"
      style={rootStyle}
    >
      <div
        className="orbiting-carousel-stage"
        style={{
          width: STAGE_WIDTH * fit,
          height: STAGE_HEIGHT * fit,
          marginLeft: (-STAGE_WIDTH * fit) / 2,
          marginTop: (-STAGE_HEIGHT * fit) / 2,
        }}
      >
        <div
          aria-label={`${label}, ${String(front + 1)} de ${String(count)}. Use as setas esquerda e direita para navegar.`}
          aria-orientation="horizontal"
          aria-roledescription="carrossel"
          className="orbiting-carousel-track"
          data-held={held}
          onKeyDown={handleKeyDown}
          onPointerCancel={handlePointerUp}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          role="listbox"
          tabIndex={0}
        >
          {items.map((item, index) => (
            <div
              aria-posinset={index + 1}
              aria-selected={front === index}
              aria-setsize={count}
              className="orbiting-carousel-slot"
              data-front={front === index}
              key={item.id}
              ref={(element) => {
                slotsRef.current[index] = element;
              }}
              role="option"
              style={{ width: width * fit, height: cardH * fit }}
            >
              <div
                className="orbiting-carousel-float"
                style={floatStyle(float, fit, index, reducedMotion)}
              >
                <OrbitingCard
                  corner={radius * fit}
                  disabled={held || reducedMotion}
                  item={item}
                  scale={fit}
                  sink={sinkAmount}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
      <span aria-atomic="true" aria-live="polite" className="sr-only">
        {`${items[front]?.alt ?? label}, ${String(front + 1)} de ${String(count)}`}
      </span>
    </div>
  );
}

function floatStyle(float: number, scale: number, index: number, reducedMotion: boolean): CSSProperties {
  const amount = clamp(float, 0, 100) / 100;
  return {
    perspective: `${(800 * scale).toFixed(2)}px`,
    animationName: amount === 0 || reducedMotion ? 'none' : undefined,
    animationDuration: `${FLOAT_PERIODS[index % FLOAT_PERIODS.length].toFixed(1)}s`,
    '--orbiting-lift': `${(amount * 16 * scale).toFixed(2)}px`,
    '--orbiting-sway': `${(amount * 1.4).toFixed(2)}deg`,
  } as CSSProperties;
}
