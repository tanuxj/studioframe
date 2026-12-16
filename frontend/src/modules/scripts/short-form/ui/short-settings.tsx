"use client";
import { useId, useState } from "react";
import {
  ChevronDown,
  Clock3,
  FileText,
  SlidersHorizontal,
  Smartphone,
} from "lucide-react";
import { Field, Input, Select, Textarea } from "@/components/forms/field";
import {
  ASPECTS,
  PLATFORMS,
  type Aspect,
  type Platform,
  type ShortMeta,
} from "@/modules/scripts/short-form/model";
import { DurationInput } from "./writing-controls";
import styles from "./short-workspace.module.css";

export function ShortSettings({
  meta,
  editable,
  epoch,
  onChange,
}: {
  meta: ShortMeta;
  editable: boolean;
  epoch: number;
  onChange: (patch: Partial<ShortMeta>) => void;
}) {
  const [panel, setPanel] = useState<"advanced" | "post" | null>(null),
    id = useId();
  const advancedCount = [
      meta.creator,
      meta.product,
      meta.music,
      meta.disclosure,
    ].filter(Boolean).length,
    postCount = [meta.caption, meta.hashtags, meta.postingNotes].filter(
      Boolean,
    ).length;
  return (
    <div className={styles.settings}>
      <div className={styles.settingsBar}>
        <div className={styles.quickSettings}>
          <label>
            <Smartphone size={14} />
            <span>Platform</span>
            <Select
              aria-label="Platform"
              value={meta.platform}
              disabled={!editable}
              onChange={(e) =>
                onChange({ platform: e.target.value as Platform })
              }
            >
              {PLATFORMS.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </Select>
          </label>
          <label>
            <span>Format</span>
            <Select
              aria-label="Aspect ratio"
              value={meta.aspect}
              disabled={!editable}
              onChange={(e) => onChange({ aspect: e.target.value as Aspect })}
            >
              {ASPECTS.map((aspect) => (
                <option key={aspect} value={aspect}>
                  {aspect}
                </option>
              ))}
            </Select>
          </label>
          <label>
            <Clock3 size={14} />
            <span>Target</span>
            <DurationInput
              key={epoch}
              seconds={meta.targetSeconds}
              label="Target length"
              limit={3600}
              disabled={!editable}
              onChange={(targetSeconds) => onChange({ targetSeconds })}
            />
          </label>
        </div>
        <div className={styles.settingsToggles}>
          <button
            id={`${id}-advanced`}
            type="button"
            aria-expanded={panel === "advanced"}
            aria-controls={panel === "advanced" ? `${id}-panel` : undefined}
            onClick={() => setPanel(panel === "advanced" ? null : "advanced")}
          >
            <SlidersHorizontal size={14} />
            Advanced settings
            {advancedCount > 0 && <span className={styles.contentDot} />}
            <ChevronDown size={12} />
          </button>
          <button
            id={`${id}-post`}
            type="button"
            aria-expanded={panel === "post"}
            aria-controls={panel === "post" ? `${id}-panel` : undefined}
            onClick={() => setPanel(panel === "post" ? null : "post")}
          >
            <FileText size={13} />
            Post details
            {postCount > 0 && <span className={styles.contentDot} />}
            <ChevronDown size={12} />
          </button>
        </div>
      </div>
      {panel && (
        <section
          id={`${id}-panel`}
          className={styles.settingsPanel}
          role="region"
          aria-labelledby={`${id}-${panel}`}
        >
          {panel === "advanced" ? (
            <>
              <p className={styles.settingsHint}>
                The people, product, and production details behind the script.
              </p>
              <div className={styles.settingsGrid}>
                <Field label="Creator or talent on camera">
                  <Input
                    value={meta.creator ?? ""}
                    disabled={!editable}
                    maxLength={200}
                    placeholder="Who is bringing this to life?"
                    onChange={(e) =>
                      onChange({ creator: e.target.value || undefined })
                    }
                  />
                </Field>
                <Field label="Product, offer and brand mentions">
                  <Input
                    value={meta.product ?? ""}
                    disabled={!editable}
                    maxLength={500}
                    placeholder="The product, brand, or offer"
                    onChange={(e) =>
                      onChange({ product: e.target.value || undefined })
                    }
                  />
                </Field>
                <Field label="Music and audio notes">
                  <Textarea
                    rows={2}
                    value={meta.music ?? ""}
                    disabled={!editable}
                    maxLength={1000}
                    placeholder="Sound, mood, and licensing notes"
                    onChange={(e) =>
                      onChange({ music: e.target.value || undefined })
                    }
                  />
                </Field>
                <Field label="Disclosure and legal notes">
                  <Textarea
                    rows={2}
                    value={meta.disclosure ?? ""}
                    disabled={!editable}
                    maxLength={1000}
                    placeholder="Paid partnership, #ad, usage rights…"
                    onChange={(e) =>
                      onChange({ disclosure: e.target.value || undefined })
                    }
                  />
                </Field>
              </div>
            </>
          ) : (
            <>
              <p className={styles.settingsHint}>
                Keep the caption and posting plan alongside the script.
              </p>
              <div className={styles.postGrid}>
                <Field label="Caption">
                  <Textarea
                    rows={3}
                    value={meta.caption ?? ""}
                    disabled={!editable}
                    maxLength={2200}
                    placeholder="A reason to stop scrolling."
                    onChange={(e) =>
                      onChange({ caption: e.target.value || undefined })
                    }
                  />
                </Field>
                <Field label="Hashtags">
                  <Textarea
                    rows={3}
                    value={meta.hashtags ?? ""}
                    disabled={!editable}
                    maxLength={500}
                    placeholder="#YourStory"
                    onChange={(e) =>
                      onChange({ hashtags: e.target.value || undefined })
                    }
                  />
                </Field>
                <Field label="Posting notes">
                  <Textarea
                    rows={3}
                    value={meta.postingNotes ?? ""}
                    disabled={!editable}
                    maxLength={1000}
                    placeholder="Timing, tagged accounts, cover frame…"
                    onChange={(e) =>
                      onChange({ postingNotes: e.target.value || undefined })
                    }
                  />
                </Field>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
