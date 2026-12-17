import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { getSession } from "@/lib/backend/session";
import { workflows, questions } from "@/modules/marketing/content";
import { HeroTabs, ProductImage } from "@/modules/marketing/ui/interactive";
import styles from "@/modules/marketing/ui/marketing.module.css";
export const metadata = {
  title: "StudioFrame - The filmmaking workspace",
  description:
    "Write scripts, break down scenes, build storyboards and plan your shoot. One connected workspace for filmmakers.",
  openGraph: {
    title: "StudioFrame - From first draft to final frame",
    description: "The filmmaking workspace.",
    images: ["/images/product/overview.webp"],
  },
};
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
        <p className={styles.eyebrow}>
          <span />
          The filmmaking workspace
        </p>
        <h1>
          From the first draft
          <br />
          to the final frame.
        </h1>
        <p className={styles.heroDescription}>
          Write scripts. Visualize scenes. Plan your shoot.
          <br className={styles.desktopBreak} /> Bring your entire production
          together in one workspace.
        </p>
        <div className={styles.heroActions}>
          <Link href="/sign-up" className={styles.primary}>
            Start creating <ArrowRight size={17} />
          </Link>
          <a href="#product" className={styles.secondary}>
            Explore the workspace <span aria-hidden="true">&darr;</span>
          </a>
        </div>
        <HeroTabs />
      </section>
      <section id="workflow" className={styles.workflow}>
        <div className={styles.sectionHeading}>
          <p className={styles.eyebrow}>A connected process</p>
          <h2>
            One workspace.
            <br />
            Every stage of your story.
          </h2>
          <p>
            From an idea on the page to a plan for the day. Keep the details
            connected as your production takes shape.
          </p>
        </div>
        <ol>
          {workflows.map((w, i) => (
            <li key={w.key}>
              <a href={`#${w.key}`}>
                <span>0{i + 1}</span>
                <h3>
                  {w.name}
                  <ArrowRight size={18} />
                </h3>
                <p>{w.description}</p>
              </a>
            </li>
          ))}
        </ol>
      </section>
      {workflows.map((w, i) => (
        <section
          key={w.key}
          id={w.key}
          className={`${styles.feature} ${i === 2 ? styles.dark : ""}`}
        >
          <div className={styles.featureHeading}>
            <div>
              <p className={styles.eyebrow}>
                0{i + 1} / {w.name}
              </p>
              <h2>{w.title}</h2>
            </div>
            <div>
              <p>{w.description}</p>
              <Link href="/sign-up">
                Start your next project <ArrowRight size={16} />
              </Link>
            </div>
          </div>
          <ProductImage
            name={w.image}
            alt={`${w.name} in StudioFrame with real demonstration project data`}
          />
          {w.key === "shoot" && (
            <p className={styles.caption}>
              Shot lists stay linked to scenes, with production notes in reach.
            </p>
          )}
        </section>
      ))}
      <section className={styles.team}>
        <div className={styles.featureHeading}>
          <div>
            <p className={styles.eyebrow}>The people behind the picture</p>
            <h2>
              Keep everyone
              <br />
              on the same page.
            </h2>
          </div>
          <p>
            Add your cast and crew, keep track of production tasks, and see the
            whole project from a single overview.
          </p>
        </div>
        <div className={styles.teamShots}>
          <ProductImage
            name="crew"
            alt="Cast and crew directory with fictional production roles"
          />
          <ProductImage
            name="overview"
            alt="The Last Light project overview with scheduled scenes and tasks"
          />
        </div>
      </section>
      <section className={styles.audience}>
        <p className={styles.eyebrow}>Made for the work you do</p>
        <h2>
          For the people
          <br />
          behind the story.
        </h2>
        <div>
          {[
            [
              "Screenwriters",
              "Stay close to the story, from your first scene to your next revision.",
            ],
            [
              "Directors",
              "Develop characters, sketch sequences, and plan the shots that matter.",
            ],
            [
              "Producers",
              "Bring the schedule, crew, and daily details into view.",
            ],
            [
              "Independent filmmakers",
              "Give a small team one place to bring an ambitious idea together.",
            ],
            [
              "Film students",
              "Build a clear process from the script to the shooting day.",
            ],
            [
              "Production teams",
              "Keep scripts, visual plans, and production work in the same project.",
            ],
          ].map(([title, body]) => (
            <article key={title}>
              <h3>{title}</h3>
              <p>{body}</p>
            </article>
          ))}
        </div>
      </section>
      <section id="faq" className={styles.faq}>
        <div>
          <p className={styles.eyebrow}>A few things to know</p>
          <h2>Before the first take.</h2>
        </div>
        <div>
          {questions.map((f) => (
            <details key={f.q}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>
      <section className={styles.finalCta}>
        <p className={styles.eyebrow}>Your next production</p>
        <h2>Your next story starts here.</h2>
        <p>Bring the idea. Give it a place to become something real.</p>
        <Link href="/sign-up" className={styles.primary}>
          Get started with StudioFrame <ArrowRight size={17} />
        </Link>
      </section>
    </>
  );
}
