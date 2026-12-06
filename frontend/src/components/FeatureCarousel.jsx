import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { featureSteps } from '../data/feature-steps';

const INTERVAL_MS = 3800;

/*
 * The hero's stand-in on devices that can't run the live 3D garden: the six steps as screenshots.
 * It only plays by itself where it can be paused (a mouse pointer, motion allowed); touch screens
 * and reduced-motion visitors step through it with the dots (WCAG 2.2.2). Public-site tokens.
 */
const canAutoplay = () => typeof window !== 'undefined'
  && window.matchMedia?.('(hover: hover) and (pointer: fine)').matches
  && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export default function FeatureCarousel() {
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(() => !canAutoplay());
  const [autoplay] = useState(canAutoplay);

  const advance = useCallback(() => {
    setCurrent(i => (i + 1) % featureSteps.length);
  }, []);

  useEffect(() => {
    if (paused) return;
    const id = setInterval(advance, INTERVAL_MS);
    return () => clearInterval(id);
  }, [paused, advance]);

  const step = featureSteps[current];

  return (
    <>
      <style>{`
        .gs-fc-root { display: flex; flex-direction: column; width: 100%; font-family: var(--gs-font-body); }
        .gs-fc-img-frame { position: relative; overflow: hidden; aspect-ratio: 16 / 10; border-radius: var(--gs-radius-lg) var(--gs-radius-lg) 0 0;
          background: var(--gs-sand-deep); }
        .gs-fc-img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: top; display: block; }
        .gs-fc-step-pill { position: absolute; top: 12px; left: 12px; z-index: 10; padding: 6px 10px; border-radius: var(--gs-radius);
          background: var(--gs-sand); color: var(--gs-ink); font-size: var(--gs-text-xs); font-weight: 500; pointer-events: none; }
        .gs-fc-caption { padding: 20px 22px; background: var(--gs-forest-deep); color: var(--gs-sand);
          border-radius: 0 0 var(--gs-radius-lg) var(--gs-radius-lg); display: flex; flex-direction: column; gap: 16px; }
        .gs-fc-caption-body { display: flex; align-items: flex-start; gap: 14px; min-height: 52px; }
        .gs-fc-num { font-family: var(--gs-font-display); font-size: 28px; font-weight: 350; line-height: 1; color: var(--gs-clay-soft);
          font-variant-numeric: lining-nums; flex-shrink: 0; min-width: 20px; }
        .gs-fc-title { margin: 0 0 4px; font-family: var(--gs-font-display); font-size: 19px; font-weight: 400; line-height: 1.25; }
        .gs-fc-desc { margin: 0; font-size: var(--gs-text-sm); line-height: 1.55; color: var(--gs-sage); }
        .gs-fc-dots { display: flex; align-items: center; gap: 2px; }
        .gs-fc-dot-btn { background: none; border: none; padding: 10px 4px; cursor: pointer; display: flex; align-items: center; justify-content: center; }
        .gs-fc-dot { width: 20px; height: 3px; border-radius: 2px; background: rgba(245,239,227,0.24); transition: background-color var(--gs-dur-ui) ease; }
        .gs-fc-dot.active { background: var(--gs-sand); }
        /* Progress: scaled, not resized, so it never triggers layout */
        .gs-fc-progress { position: absolute; bottom: 0; left: 0; right: 0; height: 2px; z-index: 10; background: var(--gs-clay-soft); transform-origin: left; }
      `}</style>

      <div
        className="gs-fc-root"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(!autoplay)}
        onFocus={() => setPaused(true)}
      >
        {/* ── Image ── */}
        <div className="gs-fc-img-frame">
          <AnimatePresence mode="wait">
            <motion.img
              key={current}
              src={step.image}
              alt={step.title}
              className="gs-fc-img"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
            />
          </AnimatePresence>

          {/* Step pill */}
          <div className="gs-fc-step-pill">Step {current + 1} of {featureSteps.length}</div>

          {/* Auto-play progress bar */}
          {!paused && (
            <motion.div
              key={current}
              className="gs-fc-progress"
              initial={{ transform: 'scaleX(0)' }}
              animate={{ transform: 'scaleX(1)' }}
              transition={{ duration: INTERVAL_MS / 1000, ease: 'linear' }}
            />
          )}
        </div>

        {/* ── Caption ── */}
        <div className="gs-fc-caption">
          <AnimatePresence mode="wait">
            <motion.div
              key={current}
              className="gs-fc-caption-body"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
            >
              <span className="gs-fc-num" aria-hidden="true">{current + 1}</span>
              <div>
                <p className="gs-fc-title">{step.title}</p>
                <p className="gs-fc-desc">{step.description}</p>
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Dot indicators */}
          <div className="gs-fc-dots">
            {featureSteps.map((_, i) => (
              <button
                key={i}
                className="gs-fc-dot-btn"
                type="button"
                onClick={() => setCurrent(i)}
                aria-label={`Step ${i + 1}: ${featureSteps[i].title}`}
                aria-current={i === current ? 'step' : undefined}
              >
                <span className={`gs-fc-dot ${i === current ? 'active' : ''}`} />
              </button>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
