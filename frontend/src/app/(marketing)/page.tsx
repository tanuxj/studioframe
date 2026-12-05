import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/backend/session";
import { LOGOS, STAGES, TESTIMONIAL } from "@/modules/marketing/data";
import { FeatureBlock, HeroTabs, Reveal } from "@/modules/marketing/ui/interactive";
import styles from "@/modules/marketing/ui/marketing.module.css";

export const metadata = {
  title: "StudioFrame: production software for film and video teams",
  description: "Write, break down, visualize, plan and shoot in one connected workspace.",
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
        <h1>From first draft to final shot, in one place.</h1>
        <p className={styles.heroSub}>Write the script, break it down, plan every frame and run the shoot with a team that always sees the latest version.</p>
        <Link href="/sign-up" className={styles.bigCta}>
          Start free
        </Link>
        <p className={styles.note}>No card needed.</p>
        <HeroTabs />
      </section>

      <section className={styles.proof} aria-label="Teams using StudioFrame">
        <p>Trusted by teams making things that matter (sample names)</p>
        <div className={styles.logos}>
          {LOGOS.map((l) => (
            <span key={l}>{l}</span>
          ))}
        </div>
      </section>

      <Reveal className={styles.intro}>
        <h2>From first draft to final shot</h2>
        <p>One script feeds the breakdown, the breakdown feeds the schedule, and the schedule feeds the call sheet. Change one thing and everything that depends on it follows.</p>
      </Reveal>

      {STAGES.map((s, i) => (
        <FeatureBlock key={s.key} stage={s} flip={i % 2 === 1} />
      ))}

      <section className={styles.quote} aria-label="Testimonial">
        <Reveal>
          <blockquote>“{TESTIMONIAL.quote}”</blockquote>
          <cite>
            {TESTIMONIAL.name}, {TESTIMONIAL.role}
          </cite>
          <span className={styles.placeholder}>Placeholder testimonial</span>
        </Reveal>
      </section>

      <section className={styles.ctaBand}>
        <h2>Start your next production.</h2>
        <p>Create a free account, set up your organization and invite your team.</p>
        <Link href="/sign-up" className={styles.bigCta}>
          Start free
        </Link>
      </section>
    </>
  );
}
