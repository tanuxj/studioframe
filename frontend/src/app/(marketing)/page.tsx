import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/backend/session";
import { STAGES } from "@/modules/marketing/data";
import { ArrowRight, Clapperboard } from "lucide-react";
import {
  FeatureBlock,
  HeroTabs,
  Reveal,
} from "@/modules/marketing/ui/interactive";
import styles from "@/modules/marketing/ui/marketing.module.css";

export const metadata = {
  title: "StudioFrame: production software for film and video teams",
  description:
    "Write, break down, visualize, plan and shoot in one connected workspace.",
};

/** Signed-in people go straight to their workspace. */
async function ToApp() {
  if (await getSession()) redirect("/home");
  return null;
}

export default function Landing() {
  return (
    <>
      <Suspense fallback={null}>
        <ToApp />
      </Suspense>

      <section className={styles.hero}>
        <div className={styles.heroTop}>
          <div>
            <span className={styles.heroEyebrow}>
              <span /> THE WORKSPACE FOR YOUR NEXT GREAT STORY
            </span>
            <h1>
              From first spark.
              <br />
              To <em>final frame.</em>
            </h1>
            <Link href="/sign-up" className={styles.bigCta}>
              Start your story <ArrowRight size={17} />
            </Link>
            <p className={styles.note}>
              Free to start. Space to grow. No card needed.
            </p>
          </div>
          <div className={styles.heroAside}>
            <span className={styles.heroGlyph} aria-hidden="true">
              <Clapperboard size={30} strokeWidth={1.1} />
            </span>
            <p className={styles.heroSub}>
              Less coordinating.
              <br />
              More <em>creating.</em>
            </p>
            <p>
              Scripts, storyboards, schedules, and your crew. A thoughtful home
              for every part of the production.
            </p>
            <a href="#workflow">
              Meet your new workspace <ArrowRight size={14} />
            </a>
          </div>
        </div>
        <HeroTabs />
      </section>

      <section
        className={styles.proof}
        aria-label="Made for every kind of production"
      >
        <p>A BIGGER PICTURE. WHATEVER YOU’RE MAKING.</p>
        <div className={styles.logos}>
          {[
            "Feature films",
            "Short films",
            "Documentaries",
            "Commercials",
            "Music videos",
          ].map((l) => (
            <span key={l}>{l}</span>
          ))}
        </div>
      </section>

      <Reveal className={styles.intro}>
        <span id="workflow" className={styles.introAnchor} />
        <p className={styles.introKicker}>ONE CONNECTED WORKFLOW</p>
        <h2>
          Every detail in place.
          <br />
          <em>Every department in sync.</em>
        </h2>
        <p>
          Let the story lead. Keep the script, the plan, and the people making
          it happen together, from that first idea to the last day on set.
        </p>
      </Reveal>

      {STAGES.map((s, i) => (
        <FeatureBlock key={s.key} stage={s} flip={i % 2 === 1} />
      ))}

      <section className={styles.ctaBand}>
        <span className={styles.heroEyebrow}>YOUR NEXT CHAPTER</span>
        <h2>
          Good stories deserve
          <br />
          <em>a great place to start.</em>
        </h2>
        <p>Bring the idea. We’ll help you bring it together.</p>
        <Link href="/sign-up" className={styles.bigCta}>
          Make something great <ArrowRight size={16} />
        </Link>
      </section>
    </>
  );
}
