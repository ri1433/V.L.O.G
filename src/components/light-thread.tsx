"use client";

import { useEffect, useId, useRef, useState, type RefObject } from "react";
import {
  motion,
  useMotionValue,
  useMotionValueEvent,
  useSpring,
  type MotionValue,
} from "motion/react";

/** A measured, continuous path through the story, ending at the actual CTA. */
export function LightThread({
  root,
  arrival,
  reduced,
}: {
  root: RefObject<HTMLDivElement | null>;
  arrival: MotionValue<number>;
  reduced: boolean;
}) {
  const id = useId().replaceAll(":", "");
  const path = useRef<SVGPathElement>(null);
  const [geometry, setGeometry] = useState({ width: 1, height: 1, d: "" });
  const raw = useMotionValue(0);
  const progress = useSpring(raw, {
    stiffness: 90,
    damping: 28,
    restDelta: 0.0001,
  });
  const tipX = useMotionValue(0);
  const tipY = useMotionValue(0);
  const length = useRef(0);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    let frame = 0;
    const measure = () => {
      const bounds = element.getBoundingClientRect();
      const hero = element.querySelector(".hero")?.getBoundingClientRect();
      const story = element
        .querySelector(".story-section")
        ?.getBoundingClientRect();
      const promise = element
        .querySelector(".promise-section")
        ?.getBoundingClientRect();
      const button = element
        .querySelector(".record-orb")
        ?.getBoundingClientRect();
      if (!hero || !story || !promise || !button) return;
      const w = bounds.width;
      const heroEnd = hero.bottom - bounds.top;
      const storyEnd = story.bottom - bounds.top;
      const promiseEnd = promise.bottom - bounds.top;
      const bx = button.left - bounds.left + button.width / 2;
      const by = button.top - bounds.top + button.height / 2;
      // Monotonic vertical travel lets scroll position map to the ray's real arc.
      const d = `M ${w * 0.72} 30
        C ${w * 1.03} ${heroEnd * 0.16}, ${w * 0.99} ${heroEnd * 0.54}, ${w * 0.78} ${heroEnd * 0.66}
        S ${w * 0.03} ${heroEnd * 0.89}, ${w * 0.09} ${heroEnd + 65}
        C ${w * 0.13} ${heroEnd + (storyEnd - heroEnd) * 0.45}, ${w * 0.96} ${heroEnd + (storyEnd - heroEnd) * 0.48}, ${w * 0.9} ${storyEnd - 45}
        S ${w * 0.04} ${storyEnd + (promiseEnd - storyEnd) * 0.3}, ${w * 0.1} ${storyEnd + (promiseEnd - storyEnd) * 0.63}
        C ${w * 0.15} ${promiseEnd - 20}, ${w * 0.9} ${promiseEnd - 10}, ${w * 0.86} ${promiseEnd + 50}
        C ${w * 0.82} ${promiseEnd + (by - promiseEnd) * 0.48}, ${bx} ${by - 85}, ${bx} ${by}`;
      setGeometry((previous) =>
        previous.d === d && previous.height === bounds.height
          ? previous
          : { width: w, height: bounds.height, d },
      );
    };
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    });
    observer.observe(element);
    frame = requestAnimationFrame(measure);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [root]);

  useEffect(() => {
    const element = root.current;
    const line = path.current;
    if (!element || !line || !geometry.d) return;
    length.current = line.getTotalLength();
    const samples = Array.from(
      { length: 401 },
      (_, i) => line.getPointAtLength((length.current * i) / 400).y,
    );
    let frame = 0;
    const update = () => {
      const focus =
        -element.getBoundingClientRect().top + window.innerHeight * 0.68;
      let lo = 0;
      let hi = samples.length - 1;
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (samples[mid] < focus) lo = mid + 1;
        else hi = mid;
      }
      raw.set(reduced ? 1 : lo / 400);
      if (reduced) arrival.set(1);
    };
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [geometry, root, raw, reduced, arrival]);

  useMotionValueEvent(progress, "change", (value) => {
    if (!path.current || !length.current) return;
    const point = path.current.getPointAtLength(
      Math.max(0, Math.min(1, value)) * length.current,
    );
    tipX.set(point.x);
    tipY.set(point.y);
    arrival.set(
      reduced ? 1 : Math.max(0, Math.min(1, (value - 0.955) / 0.045)),
    );
  });

  return (
    <svg
      className="light-thread"
      data-testid="light-thread"
      viewBox={`0 0 ${geometry.width} ${geometry.height}`}
      aria-hidden="true"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient
          id={`${id}-color`}
          x1="0"
          y1="0"
          x2="0"
          y2="1"
          gradientUnits="objectBoundingBox"
        >
          <stop offset="0%" stopColor="#eae5db" />
          <stop offset="82%" stopColor="#fff8ed" />
          <stop offset="100%" stopColor="#ef514c" />
        </linearGradient>
        <filter
          id={`${id}-blur`}
          x="-100%"
          y="-100%"
          width="300%"
          height="300%"
        >
          <feGaussianBlur stdDeviation="5" />
        </filter>
        <radialGradient id={`${id}-head`}>
          <stop stopColor="#fff" stopOpacity=".9" />
          <stop offset=".2" stopColor="#fff4de" stopOpacity=".4" />
          <stop offset="1" stopColor="#fff4de" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path ref={path} d={geometry.d} className="thread-guide" />
      <motion.path
        d={geometry.d}
        className="thread-bloom"
        stroke={`url(#${id}-color)`}
        filter={`url(#${id}-blur)`}
        style={{ pathLength: reduced ? 1 : progress }}
      />
      <motion.path
        d={geometry.d}
        className="thread-core"
        stroke={`url(#${id}-color)`}
        style={{ pathLength: reduced ? 1 : progress }}
      />
      {!reduced && (
        <>
          <motion.circle cx={tipX} cy={tipY} r="32" fill={`url(#${id}-head)`} />
          <motion.circle cx={tipX} cy={tipY} r="2.5" fill="#fff8ed" />
        </>
      )}
    </svg>
  );
}
