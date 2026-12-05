import { clock } from "@/modules/callsheets/model";
import type { CallSheetView } from "@/modules/callsheets/service";
import styles from "./callsheet.module.css";

/** The call sheet as paper: the live preview, the printout and what recipients open on their phones. */
export function CallSheetDocument({ sheet }: { sheet: CallSheetView }) {
  const c = sheet.content;
  const env = [c.weather ? `Weather: ${c.weather}` : null, c.sunrise ? `Sunrise ${clock(c.sunrise)}` : null, c.sunset ? `Sunset ${clock(c.sunset)}` : null].filter(Boolean).join(" · ");
  const phones = c.castCalls.some((x) => x.phone);
  return (
    <article className={styles.sheet} aria-label={`Call sheet: ${sheet.title}`}>
      <header className={styles.head}>
        <h1>{sheet.projectTitle}</h1>
        <p className={styles.sub}>{sheet.title}</p>
        {sheet.status === "draft" && <span className={styles.draft}>Draft: not yet published</span>}
      </header>
      <div className={styles.facts}>
        {[
          ["Shooting date", sheet.shootDate ?? "—"],
          ["Day", sheet.dayNumber ? `Day ${sheet.dayNumber}` : "—"],
          ["General call", clock(sheet.generalCall)],
          ["Shooting call", clock(c.shootingCall)],
          ["Est. wrap", clock(c.wrapEstimate)],
        ].map(([k, v]) => (
          <div key={k} className={styles.fact}>
            <span>{k}</span>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      {env && <p className={styles.env}>{env}</p>}

      {c.locations.length > 0 && (
        <section>
          <h2>Locations</h2>
          {c.locations.map((l, i) => (
            <div key={i} className={styles.loc}>
              <strong>{l.name}</strong>
              {l.address && <span>{l.address}</span>}
              {l.parking && <span className={styles.muted}>Parking: {l.parking}</span>}
              {l.notes && <span className={styles.muted}>{l.notes}</span>}
            </div>
          ))}
        </section>
      )}

      {c.scenes.length > 0 && (
        <section>
          <h2>Schedule</h2>
          <table className={styles.tbl}>
            <thead>
              <tr>
                <th>Time</th>
                <th>Scene</th>
                <th>Heading</th>
                <th>Cast</th>
                <th>Pages</th>
              </tr>
            </thead>
            <tbody>
              {c.scenes.map((s, i) => (
                <tr key={s.blockId ?? i}>
                  <td className={styles.num} data-label="Time">
                    {clock(s.time)}
                  </td>
                  <td data-label="Scene">{s.number ?? i + 1}</td>
                  <td>
                    <strong>{s.heading}</strong>
                    {s.notes && <div className={styles.muted}>{s.notes}</div>}
                  </td>
                  <td data-label="Cast">{s.cast.join(", ") || "—"}</td>
                  <td data-label="Pages">{s.pages ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {c.breaks.length > 0 && (
        <section>
          <h2>Meals and moves</h2>
          <table className={styles.tbl}>
            <tbody>
              {c.breaks.map((b, i) => (
                <tr key={i}>
                  <td className={styles.num}>{clock(b.time)}</td>
                  <td>{b.label}</td>
                  <td className={styles.muted}>{b.minutes ? `${b.minutes} min` : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {c.castCalls.length > 0 && (
        <section>
          <h2>Cast</h2>
          <table className={styles.tbl}>
            <thead>
              <tr>
                <th>Name</th>
                <th>Character</th>
                <th>Call</th>
                <th>On set</th>
                {phones && <th>Phone</th>}
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {c.castCalls.map((x, i) => (
                <tr key={i}>
                  <td>
                    <strong>{x.name}</strong>
                  </td>
                  <td data-label="Character">{x.character ?? "—"}</td>
                  <td className={styles.num} data-label="Call">
                    {clock(x.call)}
                  </td>
                  <td className={styles.num} data-label="On set">
                    {clock(x.ready)}
                  </td>
                  {phones && <td data-label="Phone">{x.phone ?? "—"}</td>}
                  <td>{x.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {sheet.sensitiveHidden && <p className={styles.muted}>Cast phone numbers are not shown for your role.</p>}

      {c.crewCalls.length > 0 && (
        <section>
          <h2>Crew calls</h2>
          <table className={styles.tbl}>
            <tbody>
              {c.crewCalls.map((x, i) => (
                <tr key={i}>
                  <td>
                    <strong>{x.department}</strong>
                  </td>
                  <td className={styles.num}>{clock(x.call)}</td>
                  <td>{x.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {c.departmentNotes.length > 0 && (
        <section>
          <h2>Department notes</h2>
          {c.departmentNotes.map((n, i) => (
            <p key={i}>
              <strong>{n.department}:</strong> {n.note}
            </p>
          ))}
        </section>
      )}
      {(c.safety.hospital || c.safety.emergencyContacts || c.safety.notes) && (
        <section>
          <h2>Safety and emergency</h2>
          {c.safety.hospital && <p>Nearest hospital: {c.safety.hospital}</p>}
          {c.safety.emergencyContacts && <p className={styles.pre}>Emergency contacts: {c.safety.emergencyContacts}</p>}
          {c.safety.notes && <p className={styles.pre}>{c.safety.notes}</p>}
        </section>
      )}
      {c.productionNotes && (
        <section>
          <h2>Production notes</h2>
          <p className={styles.pre}>{c.productionNotes}</p>
        </section>
      )}
      {c.specialInstructions && (
        <section>
          <h2>Special instructions</h2>
          <p className={styles.pre}>{c.specialInstructions}</p>
        </section>
      )}
      {sheet.attachments.length > 0 && (
        <section>
          <h2>Attachments</h2>
          <ul>
            {sheet.attachments.map((a) => (
              <li key={a.id}>
                <a href={`/api/projects/${sheet.projectId}/files/${a.id}/download`} target="_blank" rel="noreferrer">
                  {a.title}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
