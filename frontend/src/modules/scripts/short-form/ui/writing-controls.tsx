"use client";
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type TextareaHTMLAttributes,
} from "react";
import {
  formatDuration,
  parseDuration,
} from "@/modules/scripts/short-form/model";
import { cn } from "@/lib/utils/cn";
import styles from "./short-workspace.module.css";

/** Resizes when text changes, a disclosure opens, or the available writing width changes. */
export function WritingArea({
  value,
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { value: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      if (!el.clientWidth) return;
      el.style.height = "0px";
      el.style.height = `${el.scrollHeight + 2}px`;
    };
    fit();
    let width = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth !== width) {
        width = el.clientWidth;
        fit();
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [value]);
  return (
    <textarea
      ref={ref}
      value={value}
      rows={1}
      maxLength={3000}
      className={cn(styles.writingArea, className)}
      {...props}
    />
  );
}

export function DurationInput({
  seconds,
  onChange,
  disabled,
  label,
  limit = 600,
  compact = false,
  estimate = 0,
}: {
  seconds?: number;
  onChange: (seconds: number | undefined) => void;
  disabled: boolean;
  label: string;
  limit?: number;
  compact?: boolean;
  estimate?: number;
}) {
  const [text, setText] = useState(
    seconds ? (compact ? String(seconds) : formatDuration(seconds)) : "",
  );
  const [touched, setTouched] = useState(false);
  const id = useId();
  const parsed = parseDuration(text),
    invalid = !!text.trim() && (parsed === null || parsed > limit);
  return (
    <span
      className={cn(styles.durationField, compact && styles.compactDuration)}
    >
      <input
        aria-label={label}
        aria-invalid={(invalid && touched) || undefined}
        aria-describedby={invalid && touched ? id : undefined}
        disabled={disabled}
        inputMode="numeric"
        value={text}
        placeholder={compact ? (estimate ? `~${estimate}` : "auto") : "0:30"}
        onChange={(e) => {
          const raw = e.target.value;
          setText(raw);
          const value = parseDuration(raw);
          if (!raw.trim() || (value !== null && value <= limit))
            onChange(value && value > 0 ? value : undefined);
        }}
        onBlur={() => {
          setTouched(true);
          if (!invalid)
            setText(
              parsed ? (compact ? String(parsed) : formatDuration(parsed)) : "",
            );
        }}
      />
      {compact && (
        <span
          title={
            !seconds ? "Estimated from the spoken line" : "Planned seconds"
          }
        >
          s
        </span>
      )}
      {invalid && touched && (
        <span id={id} className={styles.durationError}>
          Use a duration up to {formatDuration(limit)}.
        </span>
      )}
    </span>
  );
}
