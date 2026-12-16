import { z } from "zod";
import { AppError } from "@/server/errors";
import { parse } from "@/server/validation";
import { getSequelize } from "@/server/database/connection";
import { PrivateCharacterNote } from "@/server/database/models/private-character-note";
import { getScript } from "./service";

export const PRIVATE_NOTE_FIELDS = [
  "writing",
  "research",
  "ideas",
  "observations",
  "alternatives",
] as const;
export type PersonalCharacterNotes = Partial<
  Record<(typeof PRIVATE_NOTE_FIELDS)[number], string>
>;
const schema = z.object({
  characterId: z.string().min(1).max(100),
  baseVersion: z.number().int().nonnegative(),
  notes: z
    .object({
      writing: z.string().max(30000).optional(),
      research: z.string().max(30000).optional(),
      ideas: z.string().max(30000).optional(),
      observations: z.string().max(30000).optional(),
      alternatives: z.string().max(30000).optional(),
    })
    .strict(),
});
export async function listPrivateCharacterNotes(
  userId: string,
  organizationId: string,
  scriptId: string,
) {
  const script = await getScript(userId, organizationId, scriptId);
  if (script.kind !== "screenplay")
    throw new AppError(
      "validation",
      "Character Studio belongs to a screenplay.",
    );
  const rows = await PrivateCharacterNote.findAll({
    where: { userId, organizationId, scriptId },
    limit: 500,
  });
  return Object.fromEntries(
    rows.map((row) => [
      row.characterId,
      { notes: row.notes, version: row.version },
    ]),
  );
}
export async function savePrivateCharacterNotes(
  userId: string,
  organizationId: string,
  scriptId: string,
  input: unknown,
) {
  const script = await getScript(userId, organizationId, scriptId);
  if (script.kind !== "screenplay")
    throw new AppError(
      "validation",
      "Character Studio belongs to a screenplay.",
    );
  const data = parse(schema, input);
  return getSequelize().transaction(async (t) => {
    // Serialize creation and version checks for this writer's screenplay notebook.
    await getSequelize().query(
      "SELECT pg_advisory_xact_lock(hashtextextended(:key, 0))",
      { replacements: { key: `${userId}:${scriptId}` }, transaction: t },
    );
    const row = await PrivateCharacterNote.findOne({
      where: {
        userId,
        organizationId,
        scriptId,
        characterId: data.characterId,
      },
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    if ((row?.version ?? 0) !== data.baseVersion)
      throw new AppError(
        "conflict",
        "These private notes changed in another tab. Your text is kept here; copy it before reloading.",
      );
    if (row) {
      await row.update(
        { notes: data.notes, version: row.version + 1 },
        { transaction: t },
      );
      return { notes: row.notes, version: row.version };
    }
    if (
      (await PrivateCharacterNote.count({
        where: { userId, scriptId },
        transaction: t,
      })) >= 500
    )
      throw new AppError(
        "validation",
        "This notebook has reached its character limit.",
      );
    const created = await PrivateCharacterNote.create(
      {
        userId,
        organizationId,
        scriptId,
        characterId: data.characterId,
        notes: data.notes,
      },
      { transaction: t },
    );
    return { notes: created.notes, version: created.version };
  });
}
