import Link from "next/link";
import { Brand } from "@/components/layout/brand";
import { FOOTER } from "@/modules/marketing/data";
import { Navbar } from "@/modules/marketing/ui/interactive";
import styles from "@/modules/marketing/ui/marketing.module.css";

/** The public site: sticky navbar on top, multi-column footer below. */
export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className={styles.page}>
      <Navbar />
      <main>{children}</main>
      <footer className={styles.footer}>
        <div className={styles.footGrid}>
          <div>
            <Brand href="/" />
            <p style={{ marginTop: 12, maxWidth: 280 }}>
              Production planning for film and video teams: write, break down,
              visualize, plan and shoot.
            </p>
          </div>
          {FOOTER.map((c) => (
            <nav key={c.title} aria-label={c.title}>
              <h3>{c.title}</h3>
              <ul>
                {c.links.map((l) => (
                  <li key={l.label}>
                    <Link href={l.href}>{l.label}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <p className={styles.copyright}>© StudioFrame. All rights reserved.</p>
      </footer>
    </div>
  );
}
