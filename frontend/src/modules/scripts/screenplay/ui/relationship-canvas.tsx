"use client";

import { useRef, useState, type PointerEvent } from "react";
import {
  ArrowUpRight,
  Hand,
  Link2,
  Maximize,
  Minus,
  Plus,
  X,
} from "lucide-react";
import type { CharacterRelationship } from "@/modules/scripts/screenplay/workspace-model";
import styles from "./relationship-canvas.module.css";

type Point = { x: number; y: number };
type Character = { id: string; name: string };
const bounded = (n: number) => Math.max(-10000, Math.min(10000, Math.round(n)));

export function RelationshipCanvas({
  characters,
  active,
  relationships,
  layout,
  editable,
  onLayout,
  onConnect,
  onOpen,
  onEdit,
}: {
  characters: Character[];
  active: string;
  relationships: CharacterRelationship[];
  layout: Record<string, Point>;
  editable: boolean;
  onLayout: (id: string, point: Point) => void;
  onConnect: (from: string, to: string) => void;
  onOpen: (name: string) => void;
  onEdit: (id: string) => void;
}) {
  const surface = useRef<HTMLDivElement>(null);
  const gesture = useRef<{
    id?: string;
    start: Point;
    origin: Point;
    moved: boolean;
  } | null>(null);
  const [camera, setCamera] = useState({ x: 0, y: 0, zoom: 1 });
  const [moving, setMoving] = useState<{ id: string; point: Point } | null>(
    null,
  );
  const [connecting, setConnecting] = useState<string | null>(null);
  const [panning, setPanning] = useState(false);
  const ordered = characters;
  const points = new Map(
    ordered.map((c, i) => {
      const columns = Math.max(3, Math.ceil(Math.sqrt(ordered.length)));
      const initial = {
        x:
          (i % columns) * 240 -
          ((Math.min(columns, ordered.length) - 1) * 240) / 2,
        y:
          Math.floor(i / columns) * 160 -
          ((Math.ceil(ordered.length / columns) - 1) * 160) / 2,
      };
      return [
        c.id,
        moving?.id === c.id ? moving.point : (layout[c.id] ?? initial),
      ];
    }),
  );
  const byName = new Map(characters.map((c) => [c.name, c]));
  const start = (event: PointerEvent<HTMLDivElement>, id?: string) => {
    if (event.button !== 0 || (id && !editable)) return;
    if ((event.target as Element).closest("button, a, input")) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = {
      id,
      start: { x: event.clientX, y: event.clientY },
      origin: id ? points.get(id)! : camera,
      moved: false,
    };
    if (!id) setPanning(true);
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g) return;
    const dx = event.clientX - g.start.x,
      dy = event.clientY - g.start.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) g.moved = true;
    if (g.id)
      setMoving({
        id: g.id,
        point: {
          x: bounded(g.origin.x + dx / camera.zoom),
          y: bounded(g.origin.y + dy / camera.zoom),
        },
      });
    else setCamera((c) => ({ ...c, x: g.origin.x + dx, y: g.origin.y + dy }));
  };
  const finish = (cancelled = false) => {
    const g = gesture.current;
    if (!cancelled && g?.id && g.moved && moving) onLayout(g.id, moving.point);
    gesture.current = null;
    setMoving(null);
    setPanning(false);
  };
  const zoom = (delta: number) =>
    setCamera((c) => ({
      ...c,
      zoom: Math.max(0.02, Math.min(2, c.zoom * (delta > 0 ? 1.2 : 1 / 1.2))),
    }));
  const fit = () => {
    const values = [...points.values()];
    if (!values.length || !surface.current) return;
    const xs = values.map((p) => p.x),
      ys = values.map((p) => p.y);
    const minX = Math.min(...xs),
      maxX = Math.max(...xs),
      minY = Math.min(...ys),
      maxY = Math.max(...ys);
    const { width, height } = surface.current.getBoundingClientRect();
    const scale = Math.max(
      0.02,
      Math.min(
        1,
        (width - 80) / (maxX - minX + 180),
        (height - 100) / (maxY - minY + 80),
      ),
    );
    setCamera({
      x: (-(minX + maxX) / 2) * scale,
      y: (-(minY + maxY) / 2) * scale,
      zoom: scale,
    });
  };
  const connect = (name: string) => {
    if (connecting && connecting !== name) {
      onConnect(connecting, name);
      setConnecting(null);
    } else setConnecting(connecting === name ? null : name);
  };
  return (
    <section className={styles.canvas} aria-label="Relationship canvas">
      <div className={styles.toolbar}>
        <span>
          <Hand size={15} /> Relationship canvas{" "}
          <small>
            {characters.length} characters · {relationships.length} connections
          </small>
        </span>
        <div className={styles.controls}>
          <button
            type="button"
            onClick={() => zoom(-0.1)}
            aria-label="Zoom out"
            disabled={camera.zoom <= 0.02}
          >
            <Minus size={15} />
          </button>
          <span aria-live="polite">{Math.round(camera.zoom * 100)}%</span>
          <button
            type="button"
            onClick={() => zoom(0.1)}
            aria-label="Zoom in"
            disabled={camera.zoom >= 2}
          >
            <Plus size={15} />
          </button>
          <button type="button" onClick={fit} aria-label="Fit all characters">
            <Maximize size={15} />
          </button>
        </div>
      </div>
      <div
        ref={surface}
        className={styles.surface}
        data-panning={panning}
        onPointerDown={(e) => start(e)}
        onPointerMove={move}
        onPointerUp={() => finish()}
        onPointerCancel={() => finish(true)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setConnecting(null);
        }}
      >
        <div
          className={styles.world}
          style={{
            transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})`,
          }}
        >
          <svg className={styles.edges} aria-hidden="true">
            {relationships.map((r) => {
              const from = byName.get(r.from),
                to = byName.get(r.to);
              if (!from || !to) return null;
              const a = points.get(from.id)!,
                b = points.get(to.id)!;
              return (
                <path
                  key={r.id}
                  d={`M ${a.x} ${a.y} C ${a.x} ${(a.y + b.y) / 2}, ${b.x} ${(a.y + b.y) / 2}, ${b.x} ${b.y}`}
                />
              );
            })}
          </svg>
          {relationships.map((r) => {
            const from = byName.get(r.from),
              to = byName.get(r.to);
            if (!from || !to) return null;
            const a = points.get(from.id)!,
              b = points.get(to.id)!;
            return (
              <button
                type="button"
                key={r.id}
                className={styles.edgeLabel}
                style={{ left: (a.x + b.x) / 2, top: (a.y + b.y) / 2 }}
                onClick={() => onEdit(r.id)}
                title={`${r.from} → ${r.to}: ${r.label || r.type}`}
                aria-label={`Edit relationship between ${r.from} and ${r.to}`}
              >
                {r.label || r.type || "Connection"}
              </button>
            );
          })}
          {ordered.map((c) => {
            const p = points.get(c.id)!;
            return (
              <div
                key={c.id}
                className={styles.node}
                data-character={c.name}
                data-active={c.name === active}
                data-connecting={connecting === c.name}
                style={{ left: p.x, top: p.y }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  start(e, c.id);
                }}
              >
                <div
                  className={styles.nodeGrip}
                  role={editable ? "button" : undefined}
                  tabIndex={editable ? 0 : undefined}
                  aria-label={`Move ${c.name}. Use arrow keys to reposition.`}
                  onKeyDown={(e) => {
                    if (
                      !editable ||
                      ![
                        "ArrowUp",
                        "ArrowDown",
                        "ArrowLeft",
                        "ArrowRight",
                      ].includes(e.key)
                    )
                      return;
                    e.preventDefault();
                    const step = e.shiftKey ? 40 : 10;
                    onLayout(c.id, {
                      x: bounded(
                        p.x +
                          (e.key === "ArrowRight"
                            ? step
                            : e.key === "ArrowLeft"
                              ? -step
                              : 0),
                      ),
                      y: bounded(
                        p.y +
                          (e.key === "ArrowDown"
                            ? step
                            : e.key === "ArrowUp"
                              ? -step
                              : 0),
                      ),
                    });
                  }}
                >
                  <span className={styles.avatar}>{c.name[0]}</span>
                  <strong>{c.name}</strong>
                </div>
                <button
                  type="button"
                  className={styles.profile}
                  onClick={() => onOpen(c.name)}
                  aria-label={`Open ${c.name}'s profile`}
                >
                  <ArrowUpRight size={14} />
                </button>
                {editable && (
                  <button
                    type="button"
                    className={styles.connector}
                    aria-label={`${connecting && connecting !== c.name ? "Connect to" : "Connect from"} ${c.name}`}
                    aria-pressed={connecting === c.name}
                    onClick={() => connect(c.name)}
                  >
                    <Link2 size={13} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <div className={styles.hint} aria-live="polite">
        {connecting ? (
          <>
            <Link2 size={13} /> Connecting from {connecting}. Choose another
            character’s connection handle.
            <button
              type="button"
              onClick={() => setConnecting(null)}
              aria-label="Cancel connection"
            >
              <X size={14} />
            </button>
          </>
        ) : (
          <>
            {editable
              ? "Drag characters to arrange · Link handles to connect · Arrow keys to move a focused card"
              : "Drag the canvas to explore"}
            <span>Drag empty space to pan</span>
          </>
        )}
      </div>
    </section>
  );
}
