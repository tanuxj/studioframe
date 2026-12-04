import { z } from "zod";

const MB = 1024 * 1024;

/** Allow-list per purpose. SVG is deliberately absent everywhere (scriptable). */
export const UPLOAD_RULES = {
  project_cover: { types: ["image/jpeg", "image/png", "image/webp"], maxBytes: 5 * MB },
  document: { types: ["application/pdf", "text/plain", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"], maxBytes: 25 * MB },
  media: {
    types: ["image/jpeg", "image/png", "image/webp", "image/gif", "video/mp4", "video/quicktime", "video/webm", "audio/mpeg", "audio/wav", "audio/mp4"],
    maxBytes: 500 * MB,
  },
} as const;

export type UploadPurpose = keyof typeof UPLOAD_RULES;
export const PURPOSES = Object.keys(UPLOAD_RULES) as [UploadPurpose, ...UploadPurpose[]];

export const uploadIntentSchema = z
  .object({
    purpose: z.enum(PURPOSES, { error: "Choose what this file is for." }),
    fileName: z.string({ error: "File name is required." }).trim().min(1, "File name is required.").max(200, "File name is too long."),
    contentType: z.string({ error: "File type is required." }).trim().toLowerCase(),
    size: z.number({ error: "File size is required." }).int().positive("The file is empty."),
  })
  .superRefine((v, ctx) => {
    const rule = UPLOAD_RULES[v.purpose];
    if (!(rule.types as readonly string[]).includes(v.contentType)) {
      ctx.addIssue({ code: "custom", path: ["contentType"], message: "This file type is not allowed here." });
    }
    if (v.size > rule.maxBytes) {
      ctx.addIssue({ code: "custom", path: ["size"], message: `The file is too large (limit ${Math.round(rule.maxBytes / MB)} MB).` });
    }
  });
