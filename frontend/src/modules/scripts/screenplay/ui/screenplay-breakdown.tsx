"use client";

import { useEffect, useMemo, useState } from "react";
import { BreakdownWorkspace } from "@/modules/breakdown/ui/breakdown-workspace";
import { breakdownApi } from "@/modules/breakdown/ui/breakdown-api";
import type { BreakdownView } from "@/modules/breakdown/service";
import type { Suggestion } from "@/modules/breakdown/suggest";
import { Banner } from "@/components/feedback/banner";
import { Skeleton } from "@/components/feedback/skeleton";
import { Button } from "@/components/ui/button";
import styles from "./writing-workspace.module.css";

export function ScreenplayBreakdown({
  projectId,
  scriptId,
  editable,
  archived,
  saveFirst,
}: {
  projectId: string;
  scriptId: string;
  editable: boolean;
  archived: boolean;
  saveFirst: () => Promise<boolean>;
}) {
  const api = useMemo(
    () => breakdownApi(projectId, scriptId),
    [projectId, scriptId],
  );
  const [data, setData] = useState<{
      view: BreakdownView;
      suggestions: Suggestion[];
    } | null>(null),
    [error, setError] = useState<string | null>(null),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        if (!(await saveFirst()))
          throw Error(
            "Save the screenplay before opening its production breakdown.",
          );
        const [view, suggestions] = await Promise.all([
          api.get(),
          api.suggestions(),
        ]);
        if (live) setData({ view, suggestions });
      } catch (e) {
        if (live)
          setError(
            e instanceof Error
              ? e.message
              : "The breakdown could not be loaded.",
          );
      }
    })();
    return () => {
      live = false;
    };
  }, [api, saveFirst, attempt]);
  return (
    <section
      className={styles.authoringView}
      aria-label="Screenplay production breakdown"
    >
      <header className={styles.viewHeader}>
        <div>
          <p className={styles.kicker}>FROM THE PAGE TO PRODUCTION</p>
          <h2>Every scene. Every detail.</h2>
          <p>
            Review suggested elements, connect departments, and prepare the
            shoot. Suggestions are added only when you accept them.
          </p>
        </div>
      </header>
      {error ? (
        <Banner
          tone="error"
          action={
            <Button
              onClick={() => {
                setError(null);
                setAttempt((n) => n + 1);
              }}
            >
              Try again
            </Button>
          }
        >
          {error}
        </Banner>
      ) : data ? (
        <BreakdownWorkspace
          projectId={projectId}
          scriptId={scriptId}
          initial={data.view}
          initialSuggestions={data.suggestions}
          canEdit={editable}
          archived={archived}
        />
      ) : (
        <Skeleton height={260} />
      )}
    </section>
  );
}
