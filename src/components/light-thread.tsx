"use client";

import { useEffect, useId, useState, type RefObject } from "react";
import {
  motion,
  useMotionValue,
  useTransform,
  useSpring,
  useMotionValueEvent,
  type MotionValue,
} from "motion/react";

type Tree = {
  width: number;
  height: number;
  end: number;
  trunks: string[];
  twigs: string[];
  knots: [number, number][];
};

// Measure in page coordinates so both streams reach the real button even
// after text wraps or the layout switches to a stacked mobile album.
function measure(root: HTMLDivElement): Tree {
  const box = root.getBoundingClientRect();
  const rect = (name: string) =>
    root.querySelector(name)!.getBoundingClientRect();
  const hero = rect(".hero");
  const h = hero.bottom - box.top;
  const s = rect(".story-section").bottom - box.top;
  const p = rect(".promise-section").bottom - box.top;
  const orb = rect(".record-orb");
  const cx = orb.left + orb.width / 2 - box.left;
  const end = orb.top + orb.height / 2 - box.top;
  const tree: Tree = {
    width: box.width,
    height: box.height,
    end,
    trunks: [],
    twigs: [],
    knots: [],
  };
  const small = hero.width <= 760;
  for (const side of [0, 1]) {
    const x = (n: number) =>
      hero.left - box.left + hero.width * (side ? 1 - n : n);
    const photo = (n: number) => {
      const b = rect(".print-anchor-" + n);
      return [b.left + b.width / 2 - box.left, b.top + b.height / 2 - box.top];
    };
    const [a, b] = photo(side);
    const [c, d] = photo(side + 2);
    const j = x(small ? 0.022 : side ? 0.06 : 0.086);
    const k = h * (side ? 0.45 : 0.51);
    const m = x(side ? 0.31 : 0.24);
    const n = (h + s) / 2;
    const rim = x(small ? 0.027 : 0.054);
    const top = p + (end - p) * 0.66;
    tree.trunks.push(`M ${x(0.36)} -30 Q ${x(0.32)} ${b * 0.58} ${a} ${b}
    C ${x(0.03)} ${b + h * 0.09} ${j} ${k - h * 0.13} ${j} ${k}
    C ${j} ${k + h * 0.15} ${x(0.02)} ${d - h * 0.1} ${c} ${d}
    C ${x(0.37)} ${d + h * 0.13} ${m} ${h - 20} ${m} ${h}
    C ${m} ${h + 84} ${rim} ${h + 65} ${rim} ${n}
    S ${x(0.12)} ${s - 55} ${x(0.29)} ${s}
    C ${x(0.38)} ${s + 30} ${rim} ${s + 8} ${rim} ${s + 90}
    C ${rim} ${s + 160} ${x(0.012)} ${(s + p) / 2 - 80} ${rim} ${(s + p) / 2}
    S ${x(0.18)} ${p - 130} ${x(0.16)} ${p}
    C ${x(0.15)} ${p + 70} ${rim} ${p + 90} ${rim} ${top}
    C ${rim} ${end - 40} ${x(0.33)} ${end - 12} ${cx} ${end}`);
    tree.twigs.push(
      `M ${x(-0.08)} ${b * 0.4} Q ${x(0.02)} ${b * 0.85} ${a} ${b}
    M ${x(-0.08)} ${k - h * 0.2} C ${x(0.015)} ${k - h * 0.09} ${j} ${k - h * 0.12} ${j} ${k}
    M ${a} ${b} C ${x(small ? 0.005 : 0.27)} ${k} ${x(0.015)} ${k} ${c} ${d}
    M ${x(-0.11)} ${d - h * 0.12} C ${x(0.06)} ${d} ${x(0.03)} ${h - 64} ${m} ${h}
    M ${a} ${b} Q ${x(0.1)} ${b * 0.52} ${x(0.11)} -25
    M ${x(-0.06)} ${n - 190} Q ${rim} ${n - 85} ${rim} ${n}
    M ${x(0.24)} ${(s + p) / 2} Q ${x(0.28)} ${p - 160} ${x(0.16)} ${p}
    M ${x(-0.08)} ${p + 50} Q ${rim} ${top - 75} ${rim} ${top}
    M ${x(0.16)} ${p} C ${x(small ? -0.15 : 0.08)} ${end - 80} ${x(0.26)} ${end - 54} ${cx} ${end}
    M ${x(-0.08)} ${end - 157} C ${x(0.12)} ${end + 35} ${x(0.31)} ${end + 25} ${cx} ${end}`,
    );
    if (!side || small) {
      const album = rect(".album-stack");
      const ay = album.top + album.height / 2 - box.top;
      tree.twigs.push(
        `M ${album.left + album.width / 2 - box.left} ${ay} C ${x(0.15)} ${ay - 30} ${rim} ${n - 100} ${rim} ${n}`,
      );
    }
    tree.knots.push(
      [j, k],
      [m, h],
      [rim, n],
      [x(0.29), s],
      [x(0.16), p],
      [rim, top],
    );
  }
  return tree;
}

export function LightThread({
  root,
  arrival,
  reduced,
}: {
  root: RefObject<HTMLDivElement | null>;
  arrival: MotionValue<number>;
  reduced: boolean;
}) {
  const id = useId();
  const [tree, setTree] = useState<Tree>();
  const raw = useMotionValue(0);
  const focus = useSpring(raw, { stiffness: 110, damping: 26 });
  const band = useTransform(focus, (y) => y - 95);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let end = 0;
    const update = () =>
      raw.set(
        Math.min(end + 6, -el.getBoundingClientRect().top + innerHeight * 0.76),
      );
    const resize = () => {
      const geometry = measure(el);
      end = geometry.end;
      setTree(geometry);
      update();
      focus.jump(raw.get());
      arrival.set(
        reduced ? 1 : Math.min(1, Math.max(0, (raw.get() - end + 92) / 92)),
      );
    };
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", resize);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", resize);
    };
  }, [root, reduced, arrival, raw, focus]);
  useMotionValueEvent(focus, "change", (y) => {
    if (tree && !reduced)
      arrival.set(Math.min(1, Math.max(0, (y - tree.end + 92) / 92)));
  });
  if (!tree) return null;
  return (
    <svg
      className="light-thread"
      data-testid="light-thread"
      viewBox={`0 0 ${tree.width} ${tree.height}`}
      aria-hidden="true"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient
          id={id + "-light"}
          gradientUnits="userSpaceOnUse"
          x1="0"
          x2="0"
          y1={0}
          y2={tree.end}
        >
          <stop stopColor="#fff7e2" stopOpacity="0" />
          <stop offset=".045" stopColor="#fff5e0" />
          <stop offset=".97" stopColor="#fff2de" />
          <stop offset="1" stopColor="#ff534e" />
        </linearGradient>
        <radialGradient id={id + "-star"}>
          <stop stopColor="#fff" />
          <stop offset=".14" stopColor="#fff7e1" stopOpacity=".55" />
          <stop offset="1" stopColor="#fff2cc" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id + "-pulse"} x2="0" y2="1">
          <stop stopColor="white" stopOpacity="0" />
          <stop offset=".5" stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <mask
          id={id + "-spark"}
          maskUnits="userSpaceOnUse"
          x="0"
          y="0"
          width={tree.width}
          height={tree.height}
        >
          <motion.rect
            width={tree.width}
            y={band}
            height={190}
            fill={`url(#${id}-pulse)`}
          />
        </mask>
        <clipPath id={id + "-lit"}>
          <motion.rect
            width={tree.width}
            height={reduced ? tree.height : focus}
          />
        </clipPath>
        <g id={id + "-tree"} fill="none">
          {tree.trunks.map((d, i) => (
            <path key={i} d={d} />
          ))}
          {tree.twigs.map((d, i) => (
            <path key={i} d={d} opacity=".56" />
          ))}
        </g>
      </defs>
      {tree.trunks.map((d, i) => (
        <path key={i} d={d} className="thread-guide" />
      ))}
      <g stroke={`url(#${id}-light)`}>
        <use href={"#" + id + "-tree"} strokeWidth="1" opacity=".3" />
        <g clipPath={`url(#${id}-lit)`}>
          {[
            [22, 0.025],
            [10, 0.045],
            [4, 0.12],
            [1.2, 0.72],
          ].map(([w, o]) => (
            <use
              key={w}
              href={"#" + id + "-tree"}
              strokeWidth={w}
              opacity={o}
            />
          ))}
        </g>
        {!reduced && (
          <g mask={`url(#${id}-spark)`}>
            <use href={"#" + id + "-tree"} strokeWidth={14} opacity=".12" />
            <use href={"#" + id + "-tree"} strokeWidth={2.4} />
          </g>
        )}
      </g>
      {tree.knots.map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <ellipse
            className="branch-star"
            style={{ animationDelay: -i + "s" }}
            rx="28"
            ry="28"
            fill={`url(#${id}-star)`}
          />
          <path
            fill="#fff"
            d="M0 -11 Q1 -1 8 0 Q1 1 0 11 Q-1 1 -8 0 Q-1 -1 0 -11"
          />
        </g>
      ))}
    </svg>
  );
}
