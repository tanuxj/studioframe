"use client";

import {
  useCallback,
  useLayoutEffect,
  useRef,
  type TextareaHTMLAttributes,
} from "react";
import { Textarea } from "./field";

/** Keeps existing and newly typed text visible, within the caller's CSS height limits. */
export function AutoGrowingTextarea({
  value,
  rows = 3,
  style,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const control = useRef<HTMLTextAreaElement>(null);
  const fit = useCallback(() => {
    const element = control.current;
    if (!element) return;
    element.style.height = "auto";
    const computed = getComputedStyle(element);
    const borders =
      parseFloat(computed.borderTopWidth) +
      parseFloat(computed.borderBottomWidth);
    element.style.height = `${element.scrollHeight + (Number.isFinite(borders) ? borders : 0)}px`;
  }, []);
  useLayoutEffect(() => {
    fit();
  }, [value, fit]);
  useLayoutEffect(() => {
    const element = control.current;
    if (!element) return;
    let width = element.clientWidth;
    const observer = new ResizeObserver(() => {
      if (element.clientWidth === width) return;
      width = element.clientWidth;
      fit();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [fit]);
  return (
    <Textarea
      {...props}
      ref={control}
      value={value}
      rows={rows}
      style={{ resize: "none", overflowY: "auto", ...style }}
    />
  );
}
