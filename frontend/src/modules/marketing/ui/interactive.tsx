"use client";
import { useId, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Menu, X, ArrowUpRight } from "lucide-react";
import { Brand } from "@/components/layout/brand";
import { workflows } from "../content";
import styles from "./marketing.module.css";
export function Navbar() {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <header className={styles.nav}>
      <div className={styles.navInner}>
        <Brand />
        <nav className={styles.navLinks} aria-label="Main navigation">
          <details>
            <summary>Product</summary>
            <div className={styles.dropdown}>
              {workflows.map((w) => (
                <Link key={w.key} href={`/#${w.key}`}>
                  {w.name}
                  <small>{w.title}</small>
                </Link>
              ))}
            </div>
          </details>
          <Link href="/#workflow">Workflows</Link>
          <Link href="/pricing">Pricing</Link>
          <Link href="/#faq">Resources</Link>
        </nav>
        <div className={styles.navRight}>
          <Link href="/sign-in" className={styles.login}>
            Log in
          </Link>
          <Link href="/sign-up" className={styles.startSmall}>
            Get started <ArrowUpRight size={14} />
          </Link>
          <button
            className={styles.burger}
            onClick={() => setOpen(!open)}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls={id}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>
      {open && (
        <nav
          id={id}
          className={styles.mobileMenu}
          aria-label="Mobile navigation"
        >
          {[
            ["Product", "/#product"],
            ["Workflows", "/#workflow"],
            ["Pricing", "/pricing"],
            ["Resources", "/#faq"],
            ["Log in", "/sign-in"],
            ["Get started", "/sign-up"],
          ].map(([label, href]) => (
            <Link key={label} href={href} onClick={() => setOpen(false)}>
              {label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
export function ProductImage({
  name,
  alt,
  priority = false,
}: {
  name: string;
  alt: string;
  priority?: boolean;
}) {
  return (
    <div className={styles.screenshot}>
      <Image
        src={`/images/product/${name}.webp`}
        alt={alt}
        width={1440}
        height={1000}
        sizes="(max-width: 768px) 100vw, 1280px"
        priority={priority}
      />
    </div>
  );
}
export function HeroTabs() {
  const [i, setI] = useState(0);
  const id = useId();
  const active = workflows[i];
  return (
    <div id="product" className={styles.showcase}>
      <div
        className={styles.tabs}
        role="tablist"
        aria-label="Explore the filmmaking workspace"
        onKeyDown={(e) => {
          if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key))
            return;
          e.preventDefault();
          const n =
            e.key === "Home"
              ? 0
              : e.key === "End"
                ? 4
                : (i + (e.key === "ArrowRight" ? 1 : -1) + 5) % 5;
          setI(n);
          e.currentTarget
            .querySelectorAll<HTMLButtonElement>("button")
            [n].focus();
        }}
      >
        {workflows.map((w, n) => (
          <button
            key={w.key}
            role="tab"
            id={`${id}-${n}`}
            aria-controls={`${id}-panel`}
            aria-selected={n === i}
            tabIndex={n === i ? 0 : -1}
            onClick={() => setI(n)}
          >
            <span>0{n + 1}</span>
            {w.name}
          </button>
        ))}
      </div>
      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${i}`}>
        <p className={styles.tabCaption}>{active.description}</p>
        <div className={styles.fade} key={active.key}>
          <ProductImage
            name={active.image}
            alt={`StudioFrame ${active.name.toLowerCase()} workspace showing the fictional film The Last Light`}
            priority={i === 0}
          />
        </div>
      </div>
      <p className={styles.caption}>
        Inside StudioFrame / The Last Light, a demonstration production
      </p>
    </div>
  );
}
