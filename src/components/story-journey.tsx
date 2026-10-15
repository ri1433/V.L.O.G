"use client";
import Link from "next/link";
import { useRef } from "react";
import {
  motion,
  useMotionValue,
  useTransform,
  useReducedMotion,
} from "motion/react";
import { Icon } from "./icon";
import { LightThread } from "./light-thread";
import { FlowPanel } from "./flow-panel";

export function StoryJourney({ promise = false }: { promise?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const arrival = useMotionValue(0);
  const revealScale = useTransform(arrival, [0, 1], [0.88, 1]);
  const haloScale = useTransform(arrival, [0, 1], [0.7, 1.2]);
  return (
    <div ref={root} className="story-journey">
      <LightThread root={root} arrival={arrival} reduced={Boolean(reduce)} />
      <section className="hero chapter">
        <div className="hero-orbit" aria-hidden="true">
          <div className="orbit-ring ring-one" />
          <div className="orbit-ring ring-two" />
          <div className="orbit-ring ring-three" />
          <div className="orbit-core" />
          <span className="orbit-caption">EVERY LIFE LEAVES A LIGHT.</span>
        </div>
        <div className="hero-content">
          <p className="eyebrow">
            <span className="tiny-light" /> A LITTLE OF YOU. FOR ALL THE YEARS
            AHEAD.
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
            The laugh before the story. The details only you remember.
            <br className="desktop-break" /> Keep your voice, your memories,
            your little pieces of life.
          </p>
          <a href="#the-story" className="text-action">
            Follow the thread <span className="down-arrow">↓</span>
          </a>
          <div className="hero-note">
            <span>01 — A PLACE TO BEGIN</span>
            <span>SCROLL TO EXPLORE</span>
          </div>
        </div>
      </section>
      <section id="the-story" className="chapter story-section">
        <div className="section-index">
          <span>01 / THE LITTLE THINGS</span>
          <span className="line" />
        </div>
        <div className="story-split">
          <div>
            <p className="eyebrow">ORDINARY DAYS. EXTRAORDINARY MEMORIES.</p>
            <h2>
              You don’t need
              <br />a perfect story.
              <br />
              <em>Just your own.</em>
            </h2>
            <p className="body-copy">
              A childhood kitchen. Advice you still carry. A story you’ve told a
              hundred times. Someday, the everyday things may mean everything.
            </p>
          </div>
          <FlowPanel className="memory-composition" direction={-1}>
            <motion.div
              className="memory-note note-back"
              whileInView={reduce ? {} : { rotate: -9, y: -12 }}
              viewport={{ once: true }}
            >
              <span>THINGS WORTH REMEMBERING</span>
              <p>
                “What did home
                <br />
                sound like?”
              </p>
              <div className="waveform" aria-hidden="true">
                {Array.from({ length: 28 }, (_, i) => (
                  <i
                    key={i}
                    style={{ height: `${12 + ((i * 17 + 9) % 46)}px` }}
                  />
                ))}
              </div>
            </motion.div>
            <motion.div
              className="memory-note note-front"
              whileInView={reduce ? {} : { rotate: 6, y: 10 }}
              viewport={{ once: true }}
            >
              <span>A QUESTION TO START WITH</span>
              <p>
                “What’s one thing
                <br />
                you hope we
                <br />
                <em>never forget?</em>”
              </p>
              <span className="note-bottom">
                <Icon name="sound" /> YOUR VOICE TELLS IT BEST.
              </span>
            </motion.div>
          </FlowPanel>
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
              copy: "The pauses, the laughter, the way you tell it. Your original recording is always the heart of your story.",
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
        <p className="thread-finale">
          A thought. A feeling. A story that stays.
        </p>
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
            href="/record?camera=1"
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
