import { z } from "zod";
import { ROLES, type Role } from "@/server/permissions/defaults";

const email = z.string().trim().toLowerCase().min(1, "Enter an email address.").max(254).pipe(z.email("Enter a valid email address."));
const role = z.enum(ROLES as unknown as [Role, ...Role[]], { error: "Choose a role." });

export const organizationSchema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(80, "Use at most 80 characters."),
});

export const inviteSchema = z.object({
  email,
  role: role.refine((r) => r !== "owner", "Invite people with another role, then make them an owner from the members list."),
});

export const roleSchema = z.object({ role });
