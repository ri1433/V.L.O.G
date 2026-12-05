"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import {
  motion,
  useMotionValue,
  useTransform,
  useReducedMotion,
} from "motion/react";
import { Icon } from "./icon";
import { LightThread } from "./light-thread";
import { FlowPanel } from "./flow-panel";

import { prompts } from "@/features/recording/prompts";
import "./album.css";

const memories = [
  {
    name: "Sunday mornings",
    alt: "A grandmother and child laughing as they roll dough",
    prompt: 1,
  },
  {
    name: "Up we go!",
    alt: "A father lifting his child above the waves",
    prompt: 0,
  },
  {
    name: "The long way home",
    alt: "Two friends laughing in an open car",
    prompt: 4,
  },
  { name: "Our song", alt: "A couple dancing cheek to cheek", prompt: 5 },
];
function Print({ index }: { index: number }) {
  return (
    <span className="album-print">
      <span
        className={"snapshot snapshot-" + index}
        role="img"
        aria-label={memories[index].alt}
      />
      <span className="ink-caption">{memories[index].name}</span>
    </span>
  );
}

export function StoryJourney({ promise = false }: { promise?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const [active, setActive] = useState(1);
  const arrival = useMotionValue(0);
  const revealScale = useTransform(arrival, [0, 1], [0.88, 1]);
  const haloScale = useTransform(arrival, [0, 1], [0.7, 1.2]);
  return (
    <div ref={root} className="story-journey">
      <LightThread root={root} arrival={arrival} reduced={Boolean(reduce)} />
      <section className="hero chapter">
        {memories.map((photo, i) => (
          <a
            key={photo.name}
            href="#the-story"
            className={"print-anchor print-anchor-" + i}
            onClick={() => setActive(i)}
            aria-label={"Explore " + photo.name}
          >
            <Print index={i} />
          </a>
        ))}
        <div className="hero-content">
          <p className="eyebrow">
            <span aria-hidden="true">✦</span> A VIDEO JOURNAL FOR YOUR LIFE
          </p>
          <h1>
            {promise ? (
              <>
                Your story
                <br />
                belongs <em>to you.</em>
              </>
            ) : (
              <>
                Some moments
                <br />
                deserve to <em>stay.</em>
              </>
            )}
          </h1>
          <p className="hero-description">
            A photograph keeps a face. Tell the story behind it
            <br className="desktop-break" /> in your own voice, for the days you
            want to hear it again.
          </p>
          <a href="#the-story" className="album-invite">
            Follow a memory <span aria-hidden="true">↓</span>
          </a>
        </div>
      </section>
      <section id="the-story" className="chapter story-section">
        <div className="section-index">
          <span>01 / A MEMORY COMES TO MIND</span>
          <span className="line" />
        </div>
        <div className="story-split">
          <FlowPanel className="album-stack">
            <motion.div
              key={active}
              initial={reduce ? false : { rotate: 3, opacity: 0.45 }}
              animate={{ rotate: 0, opacity: 1 }}
            >
              <Print index={active} />
            </motion.div>
          </FlowPanel>
          <div className="album-question">
            <p className="eyebrow">A QUESTION TO TAKE WITH YOU</p>
            <h2 aria-live="polite">
              <em>“{prompts[memories[active].prompt]}”</em>
            </h2>
            <p className="body-copy">
              Choose a photograph that stirs a memory. Its question will be
              waiting when you record.
            </p>
            <div
              className="album-picker"
              role="group"
              aria-label="Choose a memory"
            >
              {memories.map((photo, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={photo.name}
                  aria-pressed={i === active}
                  onClick={() => setActive(i)}
                >
                  <span
                    aria-hidden="true"
                    className={"snapshot snapshot-" + i}
                  />
                </button>
              ))}
            </div>
            <a className="text-action" href="#begin">
              Tell this story <span aria-hidden="true">↓</span>
            </a>
          </div>
        </div>
      </section>
      <section id="promise" className="chapter promise-section">
        <div className="section-index">
          <span>02 / OUR PROMISE TO YOU</span>
          <span className="line" />
        </div>
        <div className="promise-heading">
          <h2>
            Personal by nature.
            <br />
            <em>Yours by design.</em>
          </h2>
          <p className="body-copy">
            A quiet space for your stories.
            <br />
            Built around the things that matter.
          </p>
        </div>
        <div className="promise-grid">
          {[
            {
              icon: "shield" as const,
              n: "01",
              title: "Your space.",
              copy: "No audience to impress. No followers to count. In this demo, your videos stay in this browser on this device.",
            },
            {
              icon: "sound" as const,
              n: "02",
              title: "Your real voice.",
              copy: "Remember a phrase? Search the words you spoke and hear them in your own voice. Your browser transcribes your videos here.",
            },
            {
              icon: "spark" as const,
              n: "03",
              title: "Your choice.",
              copy: "Keep a moment. Download a copy. Delete it when you want. Sharing with family will always be your decision.",
            },
          ].map((item, i) => (
            <FlowPanel
              key={item.n}
              className="promise-card"
              direction={i % 2 === 0 ? 1 : -1}
            >
              <div className="promise-card-top">
                <Icon name={item.icon} size={28} />
                <span>{item.n}</span>
              </div>
              <h3>{item.title}</h3>
              <p>{item.copy}</p>
            </FlowPanel>
          ))}
        </div>
      </section>
      <section className="chapter begin-section" id="begin">
        <div className="end-glow" aria-hidden="true" />
        <p className="eyebrow">03 / YOUR NEXT CHAPTER</p>
        <h2>
          A minute today.
          <br />
          <em>A memory tomorrow.</em>
        </h2>
        <p className="body-copy">
          Take a breath. Be yourself. Start with whatever comes to mind.
        </p>
        <p className="thread-finale">“{prompts[memories[active].prompt]}”</p>
        <motion.div
          className="record-arrival"
          style={{ scale: reduce ? 1 : revealScale }}
        >
          <motion.div
            className="record-aura"
            aria-hidden="true"
            style={{
              opacity: reduce ? 0.55 : arrival,
              scale: reduce ? 1 : haloScale,
            }}
          />
          <motion.div
            className="record-halo"
            aria-hidden="true"
            style={{ opacity: reduce ? 0.5 : arrival }}
          />
          <Link
            href={
              memories[active].prompt
                ? "/record?camera=1#" + memories[active].prompt
                : "/record?camera=1"
            }
            className="record-orb"
            aria-label="Record a story"
          >
            <Icon name="camera" size={32} />
            <motion.span
              className="record-shimmer"
              aria-hidden="true"
              style={{ opacity: reduce ? 0 : arrival }}
            />
          </Link>
        </motion.div>
        <p className="record-caption">
          Record a story <span>↗</span>
        </p>
        <p className="local-caption">
          No sign-up needed · Saved on this device
        </p>
        <Link href="/library" className="text-action">
          Visit your library <Icon name="arrow" size={16} />
        </Link>
        <p className="demo-footnote">
          Try a test story. Browser storage isn’t a backup and can be cleared.
          <br />
          Download the moments you want to keep.
        </p>
        {promise && (
          <Link href="/" className="text-action">
            Back to VLOG
          </Link>
        )}
      </section>
    </div>
  );
}
