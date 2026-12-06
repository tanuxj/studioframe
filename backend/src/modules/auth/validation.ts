import { z } from "zod";

const email = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Enter your email.")
  .max(254, "That email is too long.")
  .pipe(z.email("Enter a valid email address."));

export const passwordRule = z
  .string()
  .min(10, "Use at least 10 characters.")
  .max(128, "Use at most 128 characters.");

export const signUpSchema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(100, "Use at most 100 characters."),
  email,
  password: passwordRule,
});

export const signInSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password.").max(128),
});

export const emailOnlySchema = z.object({ email });
export const resetPasswordSchema = z.object({ token: z.string().min(1), password: passwordRule });

export const emailRule = email;

export { parse } from "@/server/validation";
