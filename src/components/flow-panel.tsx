"use client";
import { useRef, type ReactNode } from "react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from "motion/react";

export function FlowPanel({
  children,
  className,
  direction = 1,
}: {
  children: ReactNode;
  className: string;
  direction?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const y = useTransform(
    scrollYProgress,
    [0, 0.5, 1],
    [30 * direction, 0, -24 * direction],
  );
  const rotate = useTransform(
    scrollYProgress,
    [0, 0.5, 1],
    [2 * direction, 0, -2 * direction],
  );
  const glow = useTransform(
    scrollYProgress,
    [0, 0.25, 0.5, 0.8, 1],
    [0, 0.15, 0.65, 0.1, 0],
  );
  return (
    <motion.div
      ref={ref}
      className={`${className} flow-panel`}
      style={reduced ? undefined : { y, rotate }}
    >
      <motion.span
        aria-hidden="true"
        className="thought-illumination"
        style={{ opacity: reduced ? 0.1 : glow }}
      />
      {children}
    </motion.div>
  );
}
