"use client";
import type { ReactNode } from "react";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Ellipsis } from "lucide-react";
import { Menu } from "@/components/ui/menu";
import styles from "./overview.module.css";
export type MenuLink = { label: string; href: string; icon?: ReactNode };
export function ActionMenu({ items }: { items: MenuLink[] }) {
  return (
    <Menu
      label="Project actions"
      trigger={<Ellipsis size={17} strokeWidth={1.75} />}
      triggerClassName={styles.iconBtn}
      entries={items.map((item) => ({ kind: "item", ...item }))}
    />
  );
}

export function OverviewReload() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      className={styles.textAction}
      disabled={pending}
      onClick={() => startTransition(() => router.refresh())}
    >
      {pending ? "Reloading…" : "Reload overview"}
    </button>
  );
}
