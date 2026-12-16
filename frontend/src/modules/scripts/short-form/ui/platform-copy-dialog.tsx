"use client";
import { useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Dialog } from "@/components/dialogs/dialog";
import { Field, Input, Select } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { Banner } from "@/components/feedback/banner";
import {
  ASPECTS,
  PLATFORMS,
  formatDuration,
  parseDuration,
  platformLabel,
  type Aspect,
  type Platform,
  type ShortMeta,
} from "@/modules/scripts/short-form/model";
import { scriptApi } from "../../screenplay/ui/script-api";
import styles from "./short-workspace.module.css";

export function PlatformCopyDialog({
  current,
  title,
  scriptId,
  onClose,
  beforeCopy,
  onCopied,
}: {
  current: ShortMeta;
  title: string;
  scriptId: string;
  onClose: () => void;
  beforeCopy: () => Promise<boolean>;
  onCopied: (id: string) => void;
}) {
  const other = PLATFORMS.find((p) => p.key !== current.platform)!.key;
  const [platform, setPlatform] = useState<Platform>(other),
    [aspect, setAspect] = useState<Aspect>(current.aspect),
    [target, setTarget] = useState(
      current.targetSeconds ? formatDuration(current.targetSeconds) : "",
    );
  const [name, setName] = useState(
      `${title} · ${platformLabel(other)}`.slice(0, 120),
    ),
    [customName, setCustomName] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false),
    seconds = parseDuration(target),
    invalid = !!target.trim() && (seconds === null || seconds > 3600);
  const copy = async () => {
    if (busyRef.current || invalid) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      if (!(await beforeCopy()))
        throw Error(
          "Save the working draft before copying. Your changes are still here; check the connection and try again.",
        );
      const made = await scriptApi.duplicate(scriptId, {
        title: name.trim() || undefined,
        platform,
        aspect,
        targetSeconds: seconds && seconds > 0 ? seconds : undefined,
      });
      onCopied(made.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not copy the script.");
      busyRef.current = false;
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      title="Copy to another platform"
      onClose={() => {
        if (!busyRef.current) onClose();
      }}
      actions={
        <>
          <Button disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={invalid}
            onClick={() => void copy()}
          >
            Make the copy
            <ArrowRight size={14} />
          </Button>
        </>
      }
    >
      <p className={styles.dialogIntro}>
        Keep the spoken lines, on-screen text, and production notes. Visual
        directions, scene timing, and post details start fresh for the new
        platform.
      </p>
      {error && <Banner tone="error">{error}</Banner>}
      <div className={styles.dialogGrid}>
        <Field label="Platform">
          <Select
            disabled={busy}
            value={platform}
            onChange={(e) => {
              const next = e.target.value as Platform;
              setPlatform(next);
              if (!customName)
                setName(`${title} · ${platformLabel(next)}`.slice(0, 120));
            }}
          >
            {PLATFORMS.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Aspect ratio">
          <Select
            disabled={busy}
            value={aspect}
            onChange={(e) => setAspect(e.target.value as Aspect)}
          >
            {ASPECTS.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </Select>
        </Field>
        <Field
          label="Target length"
          error={invalid ? "Use 30s or 0:45, up to 60:00." : undefined}
        >
          <Input
            disabled={busy}
            value={target}
            placeholder="0:30"
            inputMode="numeric"
            onChange={(e) => setTarget(e.target.value)}
          />
        </Field>
        <Field label="Name of the copy">
          <Input
            disabled={busy}
            value={name}
            maxLength={120}
            onChange={(e) => {
              setCustomName(true);
              setName(e.target.value);
            }}
          />
        </Field>
      </div>
    </Dialog>
  );
}
