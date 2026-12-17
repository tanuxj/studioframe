"use client";

import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { Dialog } from "@/components/dialogs/dialog";
import { Button } from "@/components/ui/button";
import { describeAudit } from "@/modules/organizations/audit-format";
import { formatDateTime } from "@/lib/formatters/date";
import type { ProjectActivity } from "@/modules/projects/service";
import styles from "./overview.module.css";

const initialsOf = (name: string | null) =>
  (name ?? "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "?";
const shortDate = (date: Date) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(date);
function relativeTime(date: Date, now: Date) {
  const minutes = Math.max(
    0,
    Math.floor((now.getTime() - date.getTime()) / 60000),
  );
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  if (minutes < 10080) return `${Math.floor(minutes / 1440)}d ago`;
  return date.getUTCFullYear() === now.getUTCFullYear()
    ? shortDate(date)
    : `${shortDate(date)} ${date.getUTCFullYear()}`;
}

function ActivityList({
  activity,
  now,
  grouped = false,
}: {
  activity: ProjectActivity[];
  now: string;
  grouped?: boolean;
}) {
  const reference = new Date(now);
  const groups = new Map<string, ProjectActivity[]>();
  for (const event of activity) {
    const key = grouped
      ? new Date(event.createdAt).toISOString().slice(0, 10)
      : "all";
    groups.set(key, [...(groups.get(key) ?? []), event]);
  }
  return (
    <div className={styles.activityGroups}>
      {[...groups].map(([key, events]) => (
        <div key={key}>
          {grouped && (
            <h3 className={styles.activityDate}>
              {new Intl.DateTimeFormat("en-GB", {
                day: "numeric",
                month: "long",
                year: "numeric",
                timeZone: "UTC",
              }).format(new Date(events[0].createdAt))}
            </h3>
          )}
          <ol className={styles.timeline}>
            {events.map((event) => {
              const date = new Date(event.createdAt);
              return (
                <li key={event.id}>
                  <span className={styles.avatar} aria-hidden="true">
                    {initialsOf(event.actorName)}
                  </span>
                  <div>
                    <p>
                      <strong>{event.actorName ?? "Someone"}</strong>{" "}
                      {describeAudit(event)}
                    </p>
                    <time
                      dateTime={date.toISOString()}
                      title={formatDateTime(date)}
                    >
                      {relativeTime(date, reference)}
                    </time>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </div>
  );
}

export function ActivityTimeline({
  activity,
  now,
}: {
  activity: ProjectActivity[];
  now: string;
}) {
  const [all, setAll] = useState(false);
  return (
    <section className={styles.section} aria-labelledby="ov-activity">
      <div className={styles.sectionHead}>
        <h2 id="ov-activity">Recent activity</h2>
        {activity.length > 6 && (
          <button
            type="button"
            className={styles.textAction}
            onClick={() => setAll(true)}
          >
            View all <ArrowUpRight size={12} />
          </button>
        )}
      </div>
      {activity.length ? (
        <ActivityList activity={activity.slice(0, 6)} now={now} />
      ) : (
        <p className={styles.activityEmpty}>
          Project updates will appear here.
        </p>
      )}
      <Dialog
        open={all}
        title="Project activity"
        onClose={() => setAll(false)}
        actions={<Button onClick={() => setAll(false)}>Done</Button>}
      >
        <div className={styles.activityHistory}>
          <ActivityList activity={activity} now={now} grouped />
        </div>
      </Dialog>
    </section>
  );
}
