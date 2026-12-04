"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/icons/icons";
import { cn } from "@/lib/utils/cn";
import { globalNav, isActivePath, type NavItem } from "./nav-config";
import styles from "./navigation.module.css";

export function GlobalNav({ items = globalNav }: { items?: NavItem[] }) {
  const pathname = usePathname();
  return <GlobalNavView items={items} pathname={pathname} />;
}

/** Presentational part, separate from usePathname so it can be rendered and tested with any path. */
export function GlobalNavView({ items, pathname }: { items: NavItem[]; pathname: string }) {
  return (
    <nav aria-label="Main" className={styles.globalNav}>
      <ul>
        {items.map((item) => {
          const active = item.available && isActivePath(pathname, item.href);
          return (
            <li key={item.key}>
              {item.available ? (
                <Link href={item.href} className={cn(styles.globalLink, active && styles.active)} aria-current={active ? "page" : undefined}>
                  <Icon name={item.icon} size={16} />
                  <span>{item.label}</span>
                </Link>
              ) : (
                <span className={cn(styles.globalLink, styles.soon)} aria-disabled="true" title="Coming soon">
                  <Icon name={item.icon} size={16} />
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
