import { send } from "./http";

export const signUp = (input: unknown) => send<{ user: { id: string } }>("POST", "/auth/sign-up", input);
export const signIn = (input: unknown) => send<{ user: { id: string } }>("POST", "/auth/sign-in", input);
export const signOut = () => send<void>("POST", "/auth/sign-out");
export const requestPasswordReset = (input: unknown) => send<void>("POST", "/auth/forgot-password", input);
export const resetPassword = (input: unknown) => send<void>("POST", "/auth/reset-password", input);
export const verifyEmail = (token: string) => send<void>("POST", "/auth/verify-email", { token });
export const resendVerification = () => send<void>("POST", "/auth/resend-verification");
