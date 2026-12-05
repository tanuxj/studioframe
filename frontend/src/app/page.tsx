import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Brand } from "@/components/layout/brand";
import { getSession } from "@/lib/backend/session";
import styles from "./landing.module.css";

export const metadata = {
  title: "StudioFrame: production software for film and video teams",
  description: "Write, break down, visualize, plan and shoot in one connected workspace.",
};

/** Signed-in people go straight to their workspace. */
async function ToApp() {
  if (await getSession()) redirect("/home");
  return null;
}

const TAGS = [
  ["Cast", "#fbc8d4"],
  ["Props", "#d6c5ff"],
  ["Vehicles", "#c6e3ff"],
  ["Wardrobe", "#ffe2a8"],
  ["Stunts", "#ffc7b8"],
  ["Locations", "#c9f0c4"],
  ["Sound", "#fff2a1"],
] as const;

export default function Landing() {
  return (
    <div className={styles.page}>
      <Suspense fallback={null}>
        <ToApp />
      </Suspense>
      <header className={styles.header}>
        <Brand href="/" />
        <nav aria-label="Main">
          <a className={styles.link} href="#write">
            Features
          </a>
          <Link className={styles.link} href="/sign-in">
            Login
          </Link>
          <Link className={styles.signup} href="/sign-up">
            Sign up free
          </Link>
        </nav>
      </header>

      <section className={styles.hero}>
        <h1>The production software for film and video teams.</h1>
        <p className={styles.sub}>Write, break down, visualize and schedule your production in one connected workspace.</p>
        <div className={styles.actions}>
          <Link className={styles.ctaPill} href="/sign-up">
            Start for free
          </Link>
          <Link className={styles.ghostPill} href="/sign-in">
            Log in
          </Link>
        </div>
      </section>

      <nav className={styles.stages} aria-label="Stages">
        <a href="#write">Write</a>
        <a href="#breakdown">Breakdown</a>
        <a href="#visualize">Visualize</a>
        <a href="#plan">Plan</a>
        <a href="#shoot">Shoot</a>
      </nav>

      <section className={styles.section} id="write">
        <div className={styles.copy}>
          <span className={styles.kicker}>Write</span>
          <h2>Screenplays, AV scripts and development documents.</h2>
          <p>A page-accurate screenplay editor with autosave, locking, revisions and Fountain or Final Draft import and export, next to two-column AV scripts and short-form scripts.</p>
          <ul>
            <li>Screenplay, AV script, short-form script and treatment, pitch or notes</li>
            <li>Comments and tasks on any scene, with notifications</li>
            <li>PDF-ready print sheets</li>
          </ul>
        </div>
        <div className={styles.mock} aria-hidden="true">
          <div className={styles.mockBar}>
            <i />
            <i />
            <i />
          </div>
          <div className={styles.mockText}>
            INT. FARMHOUSE KITCHEN - NIGHT
            <br />
            <br />
            Rain hammers the window. MARA (30s) stirs a pot that is long cold.
            <b>MARA</b>
            <b style={{ fontWeight: 400 }}>He said he would be back by dark.</b>
          </div>
        </div>
      </section>

      <section className={styles.section} id="breakdown">
        <div className={styles.copy}>
          <span className={styles.kicker}>Breakdown</span>
          <h2>Tag every element once, use it everywhere.</h2>
          <p>Pull cast, props, vehicles, wardrobe and more out of each scene, with suggestions you review before anything is saved, and reports for every department.</p>
          <ul>
            <li>Element catalogue with merge and bulk edit</li>
            <li>Scene states, notes and impact warnings when the script changes</li>
            <li>CSV reports</li>
          </ul>
        </div>
        <div className={styles.mock} aria-hidden="true">
          <div className={styles.tags}>
            {TAGS.map(([name, color]) => (
              <span key={name} className={styles.tag} style={{ background: color }}>
                {name}
              </span>
            ))}
          </div>
          <div className={`${styles.strip} ${styles.intNight}`}>
            Sc 12 · INT. FARMHOUSE KITCHEN <span>Mara, Tom · 1 2/8</span>
          </div>
        </div>
      </section>

      <section className={styles.section} id="visualize">
        <div className={styles.copy}>
          <span className={styles.kicker}>Visualize</span>
          <h2>Storyboards, shot lists, mood boards and floor plans.</h2>
          <p>Draw frames, sketch from a description, plan camera positions on floor plans, and tie every shot to its scene, frame and plan.</p>
          <ul>
            <li>Storyboards with sequences, drawing tools and PDF export</li>
            <li>Shot lists with size, angle, movement and priority</li>
            <li>Mood boards you can share with a link</li>
          </ul>
        </div>
        <div className={styles.mock} aria-hidden="true">
          <div className={styles.frames}>
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className={styles.frame}>
                {n}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className={styles.section} id="plan">
        <div className={styles.copy}>
          <span className={styles.kicker}>Plan</span>
          <h2>A drag-and-drop stripboard that warns you before the shoot does.</h2>
          <p>Schedule scenes onto shooting days, add meal breaks and company moves, see cast availability on a calendar, and get conflict warnings as you plan.</p>
          <ul>
            <li>Interior or exterior, day or night strips in the colours crews expect</li>
            <li>Calendar view with prep, rehearsal, scouts and holidays</li>
            <li>Saved versions you can restore</li>
          </ul>
        </div>
        <div className={styles.mock} aria-hidden="true">
          <div className={`${styles.strip} ${styles.dayBreak}`}>
            Day 1 · Mon 12 May <span>Call 07:00</span>
          </div>
          <div className={`${styles.strip} ${styles.intDay}`}>
            Sc 3 · INT. OFFICE <span>2/8 · 15 min</span>
          </div>
          <div className={`${styles.strip} ${styles.extDay}`}>
            Sc 7 · EXT. HARBOUR <span>1 4/8 · 1h 30m</span>
          </div>
          <div className={`${styles.strip} ${styles.extNight}`}>
            Sc 9 · EXT. ROAD <span>3/8 · 25 min</span>
          </div>
        </div>
      </section>

      <section className={styles.section} id="shoot">
        <div className={styles.copy}>
          <span className={styles.kicker}>Shoot</span>
          <h2>
            Call sheets and on-set tools<span className={styles.soon}>Coming soon</span>
          </h2>
          <p>Call sheets, cast and crew, locations and the on-set reports are next on the roadmap.</p>
        </div>
        <div className={styles.mock} aria-hidden="true">
          <div className={`${styles.strip} ${styles.dayBreak}`}>Call sheet · Day 1</div>
          <div className={`${styles.strip} ${styles.intDay}`}>Crew call 07:00 · Shooting call 08:00</div>
        </div>
      </section>

      <section className={styles.closing}>
        <h2>Start your next production.</h2>
        <p>Create a free account, set up your organization and invite your team.</p>
        <Link className={styles.ctaPill} href="/sign-up">
          Start for free
        </Link>
      </section>
      <footer className={styles.footer}>
        <span>© 2026 StudioFrame</span>
        <span>
          <Link href="/sign-in">Login</Link>
          <Link href="/sign-up">Sign up</Link>
        </span>
      </footer>
    </div>
  );
}
