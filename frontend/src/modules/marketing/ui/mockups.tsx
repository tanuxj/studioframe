import type { ReactNode } from "react";
import type { MockupId } from "../data";
import styles from "./mockups.module.css";

/** Small app windows drawn in HTML and CSS. They are decorative: the page text says everything they show. */

function Win({ title, children, side }: { title: string; children: ReactNode; side?: ReactNode }) {
  return (
    <div className={styles.win} aria-hidden="true">
      <div className={styles.bar}>
        <i />
        <i />
        <i />
        <span>{title}</span>
      </div>
      <div className={styles.body}>
        {side && <div className={styles.side}>{side}</div>}
        <div className={styles.main}>{children}</div>
      </div>
    </div>
  );
}

const Side = ({ items, on = 0 }: { items: string[]; on?: number }) => (
  <>
    {items.map((x, i) => (
      <div key={x} className={i === on ? styles.sideOn : undefined}>
        {x}
      </div>
    ))}
  </>
);

const SCENES = ["1  INT. KITCHEN - NIGHT", "2  EXT. GARDEN - DAWN", "3  INT. HALLWAY - DAY", "4  EXT. ROAD - DUSK"];

function Screenplay() {
  return (
    <Win title="The Long Night · Screenplay" side={<Side items={SCENES} />}>
      <div className={styles.page}>
        <p className={styles.slug}>INT. FARMHOUSE KITCHEN - NIGHT</p>
        <p>Rain hammers the window. MARA (30s) stirs a pot that is long cold.</p>
        <p className={styles.char}>MARA</p>
        <p className={styles.paren}>(quietly)</p>
        <p className={styles.dial}>He said he would be back by dark.</p>
        <p className={styles.trans}>CUT TO:</p>
      </div>
    </Win>
  );
}

function Av() {
  const rows = [
    ["Wide of the harbour at sunrise", "Gulls, soft waves"],
    ["Product on the quay, slow push in", "VO: Built for the long haul."],
    ["Close on the founder, smiling", "Music swells"],
  ];
  return (
    <Win title="Harbour Spot · AV script">
      <div className={styles.av}>
        <b>Video</b>
        <b>Audio</b>
        {rows.flat().map((t, i) => (
          <span key={i}>{t}</span>
        ))}
      </div>
    </Win>
  );
}

function Docs() {
  return (
    <Win title="Treatment · Docs">
      <div className={styles.doc}>
        <h4>Treatment</h4>
        <div className={styles.tool}>
          <b>B</b>
          <i>I</i>
          <u>U</u>
          <span>H1</span>
          <span>• List</span>
        </div>
        <p>A quiet thriller set over one night in a farmhouse, told through what is not said.</p>
        <p className={styles.faint}>Tone: patient, wet, close. References: slow cinema, rainy road movies.</p>
        <p className={styles.faint}>Locations: farmhouse, garden, the long road.</p>
      </div>
    </Win>
  );
}

const TAGS: [string, string][] = [
  ["Cast", "#fbc8d4"],
  ["Props", "#d6c5ff"],
  ["Wardrobe", "#ffe2a8"],
  ["VFX", "#c6e3ff"],
  ["Set", "#c9f0c4"],
];
function Tagger() {
  return (
    <Win title="Breakdown · Scene 1">
      <div className={styles.tags}>
        {TAGS.map(([n, c]) => (
          <span key={n} style={{ background: c }}>
            {n}
          </span>
        ))}
      </div>
      <p className={styles.script}>
        <mark style={{ background: "#fbc8d4" }}>MARA</mark> stirs a <mark style={{ background: "#d6c5ff" }}>cold pot</mark> by the <mark style={{ background: "#c9f0c4" }}>wood stove</mark>. Her <mark style={{ background: "#ffe2a8" }}>wet coat</mark> hangs behind the door.
      </p>
      <div className={styles.chips}>
        <span>4 elements in this scene</span>
        <span>Review suggestions (2)</span>
      </div>
    </Win>
  );
}

const STRIPS: [string, string, string][] = [
  ["Sc 1 · INT. KITCHEN - NIGHT", "2/8 · 30 min", "#cfd3ff"],
  ["Sc 4 · EXT. ROAD - DUSK", "1 4/8 · 1h", "#ffe3b8"],
  ["Sc 7 · INT. HALLWAY - DAY", "3/8 · 20 min", "#fff3a8"],
  ["Sc 9 · EXT. GARDEN - DAWN", "5/8 · 40 min", "#cdeccb"],
];
function Stripboard() {
  return (
    <Win title="Stripboard · Day 1">
      <div className={styles.day}>
        <span>Day 1 · Mon 12 May</span>
        <span>Call 07:00</span>
      </div>
      {STRIPS.map(([a, b, c]) => (
        <div key={a} className={styles.strip} style={{ background: c }}>
          <span>{a}</span>
          <span>{b}</span>
        </div>
      ))}
    </Win>
  );
}

function Reports() {
  const rows = [
    ["Props", "Cold pot", "1, 3"],
    ["Wardrobe", "Wet coat", "1, 2, 4"],
    ["Vehicles", "Pickup truck", "4"],
    ["Set dressing", "Wood stove", "1, 3"],
  ];
  return (
    <Win title="Reports · Elements">
      <div className={styles.table}>
        <b>Category</b>
        <b>Element</b>
        <b>Scenes</b>
        {rows.flat().map((t, i) => (
          <span key={i}>{t}</span>
        ))}
      </div>
    </Win>
  );
}

function Moodboard() {
  const swatches = ["#27303f", "#7c8aa5", "#d9c7a3", "#a35d4a", "#e8e3d9"];
  return (
    <Win title="Look · Mood board">
      <div className={styles.mood}>
        <div style={{ background: "linear-gradient(135deg,#3b4a63,#1c2431)", gridRow: "span 2" }} />
        <div style={{ background: "linear-gradient(135deg,#d9c7a3,#a88b5a)" }} />
        <div className={styles.note}>Wet streets, one warm light</div>
        <div style={{ background: "linear-gradient(135deg,#a35d4a,#5a2a22)" }} />
        <div className={styles.sw}>
          {swatches.map((s) => (
            <i key={s} style={{ background: s }} />
          ))}
        </div>
      </div>
    </Win>
  );
}

function Shotlist() {
  const rows = [
    ["1A", "Wide", "Eye level", "Push in", "24mm"],
    ["1B", "MCU", "Low", "Static", "50mm"],
    ["1C", "CU", "Eye level", "Handheld", "85mm"],
    ["2A", "Wide", "High", "Crane down", "18mm"],
  ];
  return (
    <Win title="Shot list · Scene 1">
      <div className={styles.shots}>
        {["Shot", "Size", "Angle", "Move", "Lens"].map((h) => (
          <b key={h}>{h}</b>
        ))}
        {rows.flat().map((t, i) => (
          <span key={i}>{t}</span>
        ))}
      </div>
    </Win>
  );
}

function Storyboard() {
  return (
    <Win title="Storyboard · Sequence 1">
      <div className={styles.frames}>
        {["Wide, rain on glass", "Mara at the stove", "Close on the pot", "Door handle turns", "Empty chair", "Headlights outside"].map((c, i) => (
          <figure key={c}>
            <div style={{ background: `linear-gradient(${120 + i * 20}deg,#e9e4fb,#d3c8f6)` }}>
              <svg viewBox="0 0 80 50" aria-hidden="true">
                <path d={`M5 40 L25 ${20 + (i % 3) * 4} L45 38 L75 ${18 + (i % 2) * 6}`} fill="none" stroke="#6d4aff" strokeWidth="1.5" />
              </svg>
            </div>
            <figcaption>
              {i + 1}. {c}
            </figcaption>
          </figure>
        ))}
      </div>
    </Win>
  );
}

function Contacts() {
  const rows: [string, string, string][] = [
    ["Robin Vale", "Cast · Bob", "RV"],
    ["Amelia Ford", "Cast · Amy", "AF"],
    ["Dana Lee", "Crew · Gaffer", "DL"],
    ["Eli Ross", "Crew · Editor", "ER"],
  ];
  return (
    <Win title="Contacts">
      <div className={styles.search}>Search cast and crew</div>
      {rows.map(([n, r, i]) => (
        <div key={n} className={styles.person}>
          <i>{i}</i>
          <span>
            <b>{n}</b>
            {r}
          </span>
        </div>
      ))}
    </Win>
  );
}

function Calendar() {
  const ev: Record<number, [string, string]> = { 3: ["Scout", "#cfeee0"], 8: ["Rehearsal", "#ffe3b8"], 12: ["Shoot day 1", "#fbd0d8"], 13: ["Shoot day 2", "#fbd0d8"], 19: ["Wrap", "#d6c5ff"] };
  return (
    <Win title="Calendar · May">
      <div className={styles.cal}>
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <b key={i}>{d}</b>
        ))}
        {Array.from({ length: 21 }, (_, i) => i + 1).map((d) => (
          <div key={d}>
            <small>{d}</small>
            {ev[d] && <span style={{ background: ev[d][1] }}>{ev[d][0]}</span>}
          </div>
        ))}
      </div>
    </Win>
  );
}

function Tasks() {
  const cols: [string, string[]][] = [
    ["To do", ["Book the van", "Permit for the road"]],
    ["In progress", ["Cast the neighbour", "Lock the script"]],
    ["Done", ["Scout the farmhouse"]],
  ];
  return (
    <Win title="Task board">
      <div className={styles.kanban}>
        {cols.map(([t, items]) => (
          <div key={t}>
            <b>
              {t} · {items.length}
            </b>
            {items.map((x) => (
              <p key={x}>
                {x}
                <small>Due 14 May</small>
              </p>
            ))}
          </div>
        ))}
      </div>
    </Win>
  );
}

function Callsheet() {
  return (
    <Win title="Call sheet · Day 1">
      <div className={styles.cs}>
        <div className={styles.csHead}>
          <b>The Long Night</b>
          <span>Mon 12 May · Day 1 of 12</span>
        </div>
        <div className={styles.csFacts}>
          <span>
            <small>Crew call</small>07:00
          </span>
          <span>
            <small>Shooting call</small>08:00
          </span>
          <span>
            <small>Est. wrap</small>18:30
          </span>
        </div>
        <div className={styles.csRow}>Sc 1 · INT. FARMHOUSE KITCHEN · 08:00</div>
        <div className={styles.csRow}>Sc 3 · INT. HALLWAY · 11:30</div>
        <div className={styles.csNote}>Nearest hospital: St Mary&apos;s, 12 min</div>
      </div>
    </Win>
  );
}

function Distribution() {
  const rows: [string, string, string][] = [
    ["Robin Vale", "Confirmed", "ok"],
    ["Amelia Ford", "Viewed", "warn"],
    ["Dana Lee", "Sent", "grey"],
    ["Eli Ross", "Confirmed", "ok"],
  ];
  return (
    <Win title="Distribution · Day 1">
      <div className={styles.recips}>
        {rows.map(([n, s, t]) => (
          <div key={n}>
            <span>{n}</span>
            <em className={styles[t]}>{s}</em>
          </div>
        ))}
      </div>
    </Win>
  );
}

function Analytics() {
  const bars = [40, 62, 55, 78, 70, 90, 84];
  return (
    <Win title="Analytics · Production">
      <div className={styles.kpis}>
        <span>
          <small>Scenes shot</small>18 / 42
        </span>
        <span>
          <small>On budget</small>94%
        </span>
        <span>
          <small>Confirmed</small>11 / 14
        </span>
      </div>
      <div className={styles.chart}>
        {bars.map((h, i) => (
          <i key={i} style={{ height: `${h}%` }} />
        ))}
      </div>
    </Win>
  );
}

const MAP: Record<MockupId, () => ReactNode> = { screenplay: Screenplay, av: Av, docs: Docs, tagger: Tagger, stripboard: Stripboard, reports: Reports, moodboard: Moodboard, shotlist: Shotlist, storyboard: Storyboard, contacts: Contacts, calendar: Calendar, tasks: Tasks, callsheet: Callsheet, distribution: Distribution, analytics: Analytics };

export function Mockup({ id }: { id: MockupId }) {
  const C = MAP[id];
  return <C />;
}
