"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NavIcon } from "@/components/icons/nav-icons";
import { cn } from "@/lib/utils/cn";
import { globalNav, isActivePath, type NavItem } from "./nav-config";
import styles from "./navigation.module.css";

export function GlobalNav({
  items = globalNav,
  badges,
}: {
  items?: NavItem[];
  badges?: Record<string, number>;
}) {
  const pathname = usePathname();
  return <GlobalNavView items={items} pathname={pathname} badges={badges} />;
}

/** Presentational part, separate from usePathname so it can be rendered and tested with any path. */
export function GlobalNavView({
  items,
  pathname,
  badges = {},
}: {
  items: NavItem[];
  pathname: string;
  badges?: Record<string, number>;
}) {
  return (
    <nav aria-label="Main" className={styles.globalNav}>
      <ul>
        {items.map((item) => {
          const active = item.available && isActivePath(pathname, item.href);
          return (
            <li key={item.key}>
              {item.available ? (
                <Link
                  href={item.href}
                  title={item.label}
                  className={cn(styles.globalLink, active && styles.active)}
                  aria-current={active ? "page" : undefined}
                >
                  <NavIcon id={item.key} size={20} />
                  <span>{item.label}</span>
                  {(badges[item.key] ?? 0) > 0 && (
                    <span
                      className={styles.badge}
                      data-testid={`nav-badge-${item.key}`}
                    >
                      {badges[item.key] > 99 ? "99+" : badges[item.key]}
                      <span className="sr-only"> unread</span>
                    </span>
                  )}
                </Link>
              ) : (
                <span
                  className={cn(styles.globalLink, styles.soon)}
                  aria-disabled="true"
                  title="Coming soon"
                >
                  <NavIcon id={item.key} size={20} />
                  <span>{item.label}</span>
                  <span className="sr-only"> (coming soon)</span>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
