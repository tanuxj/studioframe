"use client";
import { useState } from "react";
import { ChevronDown, FileWarning } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/forms/field";
import type { BreakdownView } from "@/modules/breakdown/service";
import type { breakdownApi } from "./breakdown-api";
import styles from "./breakdown-workspace.module.css";

type Resolve = Parameters<ReturnType<typeof breakdownApi>["resolve"]>[0];
export function BreakdownChanges({
  view,
  editable,
  busy,
  onResolve,
}: {
  view: BreakdownView;
  editable: boolean;
  busy: boolean;
  onResolve: (input: Resolve) => void;
}) {
  const count = view.impact.changed.length + view.impact.orphaned.length;
  if (!count) return null;
  return (
    <details className={styles.changes}>
      <summary>
        <FileWarning size={15} />
        <span>
          Screenplay changes detected{" "}
          <small>
            {count} scene{count === 1 ? "" : "s"} affected
          </small>
        </span>
        <span className={styles.reviewLabel}>Review changes</span>
        <ChevronDown size={14} />
      </summary>
      <div className={styles.changeBody}>
        <p>
          Existing breakdown items are safe. Review each change before
          reconciling it.
        </p>
        <ul className={styles.impactList} data-testid="impact">
          {view.impact.changed.map((change) => (
            <li key={change.sceneBlockId}>
              <div>
                <small>Heading changed</small>
                <p>
                  {change.was} <span aria-hidden="true">&#8594;</span>{" "}
                  <strong>{change.now}</strong>
                </p>
                <small>{change.itemCount} items retained</small>
              </div>
              {editable && (
                <Button
                  disabled={busy}
                  onClick={() =>
                    onResolve({
                      action: "confirm",
                      sceneBlockId: change.sceneBlockId,
                    })
                  }
                >
                  Keep items
                </Button>
              )}
            </li>
          ))}
          {view.impact.orphaned.map((orphan) => (
            <OrphanRow
              key={orphan.sceneBlockId}
              orphan={orphan}
              scenes={view.scenes}
              editable={editable}
              busy={busy}
              onResolve={onResolve}
            />
          ))}
        </ul>
      </div>
    </details>
  );
}

function OrphanRow({
  orphan,
  scenes,
  editable,
  busy,
  onResolve,
}: {
  orphan: { sceneBlockId: string; sceneHeading: string; itemCount: number };
  scenes: BreakdownView["scenes"];
  editable: boolean;
  busy: boolean;
  onResolve: (input: {
    action: "move" | "discard";
    sceneBlockId: string;
    toSceneBlockId?: string;
  }) => void;
}) {
  const [to, setTo] = useState("");
  return (
    <li>
      <span>
        Scene removed: <strong>{orphan.sceneHeading}</strong> (
        {orphan.itemCount} item{orphan.itemCount === 1 ? "" : "s"})
      </span>
      {editable && (
        <>
          <Select
            aria-label={`Move items from ${orphan.sceneHeading} to`}
            value={to}
            onChange={(e) => setTo(e.target.value)}
          >
            <option value="">Move to…</option>
            {scenes.map((s) => (
              <option key={s.blockId} value={s.blockId}>
                {s.number ?? s.index}. {s.heading}
              </option>
            ))}
          </Select>
          <Button
            disabled={busy || !to}
            onClick={() =>
              onResolve({
                action: "move",
                sceneBlockId: orphan.sceneBlockId,
                toSceneBlockId: to,
              })
            }
          >
            Move
          </Button>
          <Button
            disabled={busy}
            onClick={() =>
              onResolve({
                action: "discard",
                sceneBlockId: orphan.sceneBlockId,
              })
            }
          >
            Remove items
          </Button>
        </>
      )}
    </li>
  );
}
