"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";
import styles from "./toast.module.css";

type Tone = "success" | "error" | "info";
type Toast = { id: number; tone: Tone; text: string };
type Api = { show: (text: string, tone?: Tone) => void };

const ToastContext = createContext<Api | null>(null);
const MAX_VISIBLE = 3;
const LIFETIME_MS = 5000;

/** Small messages that confirm something happened and go away on their own. Errors stay a little longer. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(0);

  const dismiss = useCallback((id: number) => setToasts((all) => all.filter((t) => t.id !== id)), []);
  const show = useCallback(
    (text: string, tone: Tone = "success") => {
      const id = ++next.current;
      setToasts((all) => [...all.slice(-(MAX_VISIBLE - 1)), { id, tone, text }]);
      setTimeout(() => dismiss(id), tone === "error" ? LIFETIME_MS * 2 : LIFETIME_MS);
    },
    [dismiss],
  );
  const api = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className={styles.region} role="region" aria-label="Notifications">
        {toasts.map((t) => (
          <div key={t.id} className={cn(styles.toast, styles[t.tone])} role={t.tone === "error" ? "alert" : "status"} data-testid="toast">
            <span>{t.text}</span>
            <button type="button" className={styles.close} aria-label="Dismiss" onClick={() => dismiss(t.id)}>
              ×
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/** `useToast().show("Saved")`. Outside a provider it does nothing, so a component can be used anywhere. */
export function useToast(): Api {
  return useContext(ToastContext) ?? { show: () => {} };
}
