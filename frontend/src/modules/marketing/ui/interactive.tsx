"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Brand } from "@/components/layout/brand";
import { Icon } from "@/components/icons/icons";
import { PLANS, STAGES, type Stage } from "../data";
import { Mockup } from "./mockups";
import styles from "./marketing.module.css";

/** Fades its content in once when it scrolls into view. Shows immediately for people who prefer reduced motion. */
export function Reveal({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches || typeof IntersectionObserver === "undefined") {
      setShown(true);
      return;
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setShown(true);
          io.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={`${styles.reveal} ${shown ? styles.revealed : ""} ${className ?? ""}`}>
      {children}
    </div>
  );
}

/** Tab strip with the arrow-key behaviour of the ARIA tabs pattern. */
function useTabKeys(count: number, set: (i: number) => void, current: number) {
  return (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const next = e.key === "Home" ? 0 : e.key === "End" ? count - 1 : (current + (e.key === "ArrowRight" ? 1 : -1) + count) % count;
    set(next);
    const tabs = (e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>("[role=tab]");
    tabs[next]?.focus();
  };
}

/** The dark hero's five tabs, each swapping a large app mockup. */
export function HeroTabs() {
  const [i, setI] = useState(0);
  const id = useId();
  const onKey = useTabKeys(STAGES.length, setI, i);
  const stage = STAGES[i];
  return (
    <div className={styles.heroTabs}>
      <div role="tablist" aria-label="What StudioFrame covers" className={styles.pills} onKeyDown={onKey}>
        {STAGES.map((s, n) => (
          <button key={s.key} role="tab" id={`${id}-t${n}`} aria-selected={n === i} aria-controls={`${id}-p`} tabIndex={n === i ? 0 : -1} className={n === i ? styles.pillOn : styles.pill} style={n === i ? { background: s.accent, color: "#fff" } : undefined} onClick={() => setI(n)}>
            {s.name}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-p`} aria-labelledby={`${id}-t${i}`} className={styles.heroStage} key={stage.key}>
        <div className={styles.fade}>
          <Mockup id={stage.subs[0].id} />
        </div>
      </div>
    </div>
  );
}

/** One of the five feature blocks: copy on one side, a coloured card with the mockup and its sub-tabs on the other. */
export function FeatureBlock({ stage, flip }: { stage: Stage; flip: boolean }) {
  const [i, setI] = useState(0);
  const id = useId();
  const onKey = useTabKeys(stage.subs.length, setI, i);
  return (
    <section id={stage.key} className={`${styles.feature} ${flip ? styles.flip : ""}`} aria-labelledby={`${id}-h`}>
      <Reveal className={styles.copy}>
        <span className={styles.stageIcon} style={{ background: stage.tint, color: stage.accent }}>
          <Icon name={stage.icon} size={24} />
        </span>
        <p className={styles.stageName} style={{ color: stage.accent }}>
          {stage.name}
        </p>
        <h2 id={`${id}-h`}>{stage.title}</h2>
        <p className={styles.lead}>{stage.lead}</p>
        <p className={styles.body}>{stage.body}</p>
        <Link href={stage.href} className={styles.explore} style={{ color: stage.accent }}>
          Explore {stage.name} <span aria-hidden="true">→</span>
        </Link>
      </Reveal>
      <Reveal className={styles.cardWrap}>
        <div className={styles.card} style={{ background: stage.accent }}>
          <div className={styles.fade} key={stage.subs[i].id}>
            <div role="tabpanel" id={`${id}-p`} aria-labelledby={`${id}-t${i}`}>
              <Mockup id={stage.subs[i].id} />
            </div>
          </div>
          <div role="tablist" aria-label={`${stage.name} features`} className={styles.subTabs} onKeyDown={onKey}>
            {stage.subs.map((s, n) => (
              <button key={s.id} role="tab" id={`${id}-t${n}`} aria-selected={n === i} aria-controls={`${id}-p`} tabIndex={n === i ? 0 : -1} className={n === i ? styles.subOn : styles.sub} style={n === i ? { color: stage.accent } : undefined} onClick={() => setI(n)}>
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </Reveal>
    </section>
  );
}

const LINKS = [
  { label: "Product", href: "/#write" },
  { label: "Pricing", href: "/pricing" },
  { label: "Resources", href: "/pricing#faq" },
];

/** Sticky white navbar. On a phone the search icon opens a real search over the site's sections and the hamburger opens the menu. */
export function Navbar() {
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [q, setQ] = useState("");
  const id = useId();
  const hits = [
    ...STAGES.map((s) => ({ label: s.name, hint: s.lead, href: `/#${s.key}` })),
    ...STAGES.flatMap((s) => s.subs.map((x) => ({ label: x.label, hint: `${s.name}`, href: `/#${s.key}` }))),
    ...PLANS.map((p) => ({ label: `${p.name} plan`, hint: p.blurb, href: "/pricing" })),
    { label: "Frequently asked questions", hint: "Pricing and data", href: "/pricing#faq" },
  ].filter((h) => !q.trim() || `${h.label} ${h.hint}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <header className={styles.nav}>
      <div className={styles.navInner}>
        <Brand href="/" />
        <nav aria-label="Main" className={styles.navLinks}>
          {LINKS.map((l) => (
            <Link key={l.label} href={l.href}>
              {l.label}
            </Link>
          ))}
        </nav>
        <div className={styles.navRight}>
          <Link href="/sign-in" className={styles.login}>
            Log in
          </Link>
          <Link href="/sign-up" className={styles.startSmall}>
            Start free
          </Link>
          <button type="button" className={styles.iconBtn} aria-label="Search the site" aria-expanded={search} aria-controls={`${id}-s`} onClick={() => { setSearch((v) => !v); setMenu(false); }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
          </button>
          <button type="button" className={`${styles.iconBtn} ${styles.burger}`} aria-label="Menu" aria-expanded={menu} aria-controls={`${id}-m`} onClick={() => { setMenu((v) => !v); setSearch(false); }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d={menu ? "M6 6l12 12M18 6 6 18" : "M4 7h16M4 12h16M4 17h16"} />
            </svg>
          </button>
        </div>
      </div>
      {search && (
        <div id={`${id}-s`} className={styles.panel}>
          <input autoFocus type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search features, plans and questions" aria-label="Search the site" />
          <ul>
            {hits.slice(0, 8).map((h) => (
              <li key={h.label + h.href}>
                <Link href={h.href} onClick={() => setSearch(false)}>
                  <b>{h.label}</b>
                  <span>{h.hint}</span>
                </Link>
              </li>
            ))}
            {hits.length === 0 && <li className={styles.none}>Nothing matches that.</li>}
          </ul>
        </div>
      )}
      {menu && (
        <nav id={`${id}-m`} aria-label="Menu" className={styles.mobileMenu}>
          {LINKS.map((l) => (
            <Link key={l.label} href={l.href} onClick={() => setMenu(false)}>
              {l.label}
            </Link>
          ))}
          <Link href="/sign-in" onClick={() => setMenu(false)}>
            Log in
          </Link>
          <Link href="/sign-up" onClick={() => setMenu(false)}>
            Start free
          </Link>
        </nav>
      )}
    </header>
  );
}

/** Monthly or yearly billing, then the three plans. */
export function PricingPlans() {
  const [yearly, setYearly] = useState(true);
  return (
    <div>
      <div className={styles.toggle} role="group" aria-label="Billing period">
        <button type="button" aria-pressed={!yearly} onClick={() => setYearly(false)}>
          Monthly
        </button>
        <button type="button" aria-pressed={yearly} onClick={() => setYearly(true)}>
          Yearly <small>save about 17%</small>
        </button>
      </div>
      <div className={styles.plans}>
        {PLANS.map((p) => {
          const price = yearly ? p.yearly : p.monthly;
          return (
            <article key={p.name} className={`${styles.plan} ${p.featured ? styles.planOn : ""}`}>
              {p.featured && <span className={styles.badge}>Most popular</span>}
              <h3>{p.name}</h3>
              <p className={styles.blurb}>{p.blurb}</p>
              <p className={styles.price}>
                <b>{price === 0 ? "Free" : `$${price}`}</b>
                {price ? <span> / month{yearly ? ", billed yearly" : ""}</span> : null}
              </p>
              <Link href="/sign-up" className={p.featured ? styles.ctaOn : styles.ctaOff}>
                {p.cta}
              </Link>
              <ul>
                {p.features.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>
      <p className={styles.fine}>Prices are placeholders while billing is not connected.</p>
    </div>
  );
}
