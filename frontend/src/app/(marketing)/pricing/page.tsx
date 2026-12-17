import Link from "next/link";
import { questions } from "@/modules/marketing/content";
import styles from "@/modules/marketing/ui/marketing.module.css";
export const metadata = {
  title: "Pricing & access - StudioFrame",
  description: "Current access and billing information for StudioFrame.",
};
export default function Pricing() {
  return (
    <>
      <section className={styles.priceHero}>
        <p className={styles.eyebrow}>Pricing & access</p>
        <h1>
          A place for your
          <br />
          next production.
        </h1>
        <p>You can create an account and explore StudioFrame today.</p>
      </section>
      <section className={styles.access}>
        <div>
          <p className={styles.eyebrow}>Available now</p>
          <h2>Start with the workspace.</h2>
          <p>
            Write scripts, organize your production, and explore the tools with
            your team.
          </p>
          <Link href="/sign-up" className={styles.primary}>
            Create an account
          </Link>
        </div>
        <div>
          <h3>About paid plans</h3>
          <p>
            Paid subscriptions and final plan details are not available yet.
            There is currently no checkout or billing flow.
          </p>
          <p>
            We will publish confirmed prices, limits, and billing terms here
            when subscriptions become available.
          </p>
        </div>
      </section>
      <section id="faq" className={styles.faq}>
        <h2>Questions about getting started.</h2>
        <div>
          {questions.map((f) => (
            <details key={f.q}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
