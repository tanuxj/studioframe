"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Banner } from "@/components/feedback/banner";
import { EmptyState } from "@/components/feedback/empty-state";
import { Button } from "@/components/ui/button";
import { collabApi, type NotificationItem } from "@/modules/collab/ui/collab-api";
import styles from "./notifications.module.css";

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function NotificationList({ items, unread }: { items: NotificationItem[]; unread: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const markAll = async () => {
    setBusy(true);
    setError(null);
    try {
      await collabApi.markRead({ all: true });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not mark as read.");
    } finally {
      setBusy(false);
    }
  };

  if (items.length === 0) return <EmptyState title="Nothing yet" description="You will be told here when someone mentions you, replies to your comment, or gives you a task." />;
  return (
    <>
      {error && <Banner tone="error">{error}</Banner>}
      <div className={styles.bar}>
        <span className={styles.count} data-testid="unread-count">
          {unread === 0 ? "All caught up" : `${unread} unread`}
        </span>
        {unread > 0 && (
          <Button onClick={markAll} loading={busy}>
            Mark all as read
          </Button>
        )}
      </div>
      <ul className={styles.list} data-testid="notifications">
        {items.map((n) => {
          const body = (
            <>
              <span className={styles.title}>{n.title}</span>
              {n.body && <span className={styles.body}>{n.body}</span>}
              <span className={styles.meta}>
                {n.actorName ? `${n.actorName} · ` : ""}
                {/* Formatted in the reader's own locale and zone, so the server's rendering of it will differ. */}
                <time dateTime={n.createdAt} suppressHydrationWarning>
                  {when(n.createdAt)}
                </time>
              </span>
            </>
          );
          return (
            <li key={n.id} className={n.read ? styles.item : `${styles.item} ${styles.unread}`} data-read={n.read}>
              {n.link ? (
                <Link
                  href={n.link}
                  className={styles.link}
                  onClick={() => {
                    if (!n.read) void collabApi.markRead({ ids: [n.id] }).catch(() => undefined);
                  }}
                >
                  {body}
                </Link>
              ) : (
                <div className={styles.link}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
