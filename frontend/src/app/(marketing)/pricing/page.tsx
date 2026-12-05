import { FAQ } from "@/modules/marketing/data";
import { PricingPlans } from "@/modules/marketing/ui/interactive";
import styles from "@/modules/marketing/ui/marketing.module.css";

export const metadata = { title: "Pricing · StudioFrame", description: "Plans for solo writers, production companies and studios." };

export default function Pricing() {
  return (
    <>
      <section className={styles.priceHero}>
        <h1>Simple plans for every production</h1>
        <p>Start free. Move up when your team grows.</p>
      </section>
      <PricingPlans />
      <section className={styles.faq} id="faq" aria-labelledby="faq-h">
        <h2 id="faq-h" className={styles.sectionTitle}>
          Frequently asked questions
        </h2>
        {FAQ.map((f) => (
          <details key={f.q}>
            <summary>{f.q}</summary>
            <p>{f.a}</p>
          </details>
        ))}
      </section>
    </>
  );
}
