import { z } from "zod";
import { AppError } from "@/server/errors";
import { parse } from "@/server/validation";
import { authorize, isUuid } from "@/server/permissions/authorize";
import { Project } from "@/server/database/models/project";
import { CharacterNote } from "@/server/database/models/script";

const MAX_NOTES_PER_PROJECT = 500;
const setSchema = z.object({
  name: z.string({ error: "Name the character." }).trim().min(1, "Name the character.").max(60, "Use at most 60 characters."),
  notes: z.string({ error: "Write the note." }).trim().max(4000, "Use at most 4000 characters."),
});

/** Cues are matched in capitals, as the editor prints them, so ARJUN and Arjun share one note. */
export const noteKey = (name: string) => name.trim().replace(/\s+/g, " ").toUpperCase();

async function projectFor(organizationId: string, projectId: string): Promise<Project> {
  const p = isUuid(projectId) ? await Project.findOne({ where: { id: projectId, organizationId } }) : null;
  if (!p) throw new AppError("not_found", "Project not found.");
  return p;
}

/** Every character note in the project, by character name. */
export async function listCharacterNotes(userId: string, organizationId: string, projectId: string): Promise<Record<string, string>> {
  await authorize(userId, "script:view", organizationId);
  await projectFor(organizationId, projectId);
  const rows = await CharacterNote.findAll({ where: { organizationId, projectId }, order: [["name", "ASC"]], limit: MAX_NOTES_PER_PROJECT });
  return Object.fromEntries(rows.map((r) => [r.name, r.notes]));
}

/** Save a character's note; an empty note removes it. */
export async function setCharacterNote(userId: string, organizationId: string, projectId: string, input: unknown): Promise<{ name: string; notes: string }> {
  await authorize(userId, "script:edit", organizationId);
  const d = parse(setSchema, input);
  const p = await projectFor(organizationId, projectId);
  if (p.archivedAt) throw new AppError("conflict", "This project is archived. Restore it to edit notes.");
  const name = noteKey(d.name);
  const existing = await CharacterNote.findOne({ where: { organizationId, projectId, name } });
  if (!d.notes) {
    await existing?.destroy();
    return { name, notes: "" };
  }
  if (existing) await existing.update({ notes: d.notes, updatedBy: userId });
  else {
    if ((await CharacterNote.count({ where: { organizationId, projectId } })) >= MAX_NOTES_PER_PROJECT) throw new AppError("validation", "This project has the maximum number of character notes.");
    await CharacterNote.create({ organizationId, projectId, name, notes: d.notes, updatedBy: userId });
  }
  return { name, notes: d.notes };
}
