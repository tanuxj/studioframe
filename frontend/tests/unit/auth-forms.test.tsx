// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

const signUp = vi.fn();
const signIn = vi.fn();
const verify = vi.fn();
vi.mock("@/modules/auth/actions", () => ({
  signUpAction: (...a: unknown[]) => signUp(...a),
  signInAction: (...a: unknown[]) => signIn(...a),
  verifyEmailAction: (...a: unknown[]) => verify(...a),
  forgotPasswordAction: vi.fn(),
  resetPasswordAction: vi.fn(),
}));

import { SignInForm, SignUpForm, VerifyEmailForm } from "@/modules/auth/ui/forms";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("SignUpForm", () => {
  it("uses the right autocomplete hints so password managers behave", () => {
    render(<SignUpForm />);
    expect(screen.getByLabelText("Password")).toHaveAttribute("autocomplete", "new-password");
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
    expect(screen.getByLabelText("Email")).toHaveAttribute("autocomplete", "email");
  });

  it("shows server field errors next to the field and keeps what was typed", async () => {
    signUp.mockResolvedValue({ error: "Use at least 10 characters.", fields: { password: "Use at least 10 characters." }, values: { name: "Ada", email: "ada@example.com" } });
    render(<SignUpForm />);
    await userEvent.type(screen.getByLabelText("Your name"), "Ada");
    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "short");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() => expect(screen.getByLabelText("Password")).toHaveAttribute("aria-invalid", "true"));
    expect(screen.getByLabelText("Password")).toHaveAccessibleDescription("Use at least 10 characters.");
    expect(screen.getByLabelText("Email")).toHaveValue("ada@example.com");
    expect(screen.queryByRole("alert")).toBeNull(); // field-level message, not duplicated in a banner
    const formData = signUp.mock.calls[0][1] as FormData;
    expect(formData.get("email")).toBe("ada@example.com");
  });
});

describe("SignInForm", () => {
  it("shows a general failure as an announced alert", async () => {
    signIn.mockResolvedValue({ error: "Incorrect email or password.", values: { email: "ada@example.com" } });
    render(<SignInForm />);
    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "whatever-password");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Incorrect email or password.");
  });

  it("links to password reset and sign up", () => {
    render(<SignInForm />);
    expect(screen.getByRole("link", { name: "Forgot your password?" })).toHaveAttribute("href", "/forgot-password");
    expect(screen.getByRole("link", { name: "Create an account" })).toHaveAttribute("href", "/sign-up");
  });

  it("confirms a finished password reset", () => {
    render(<SignInForm resetDone />);
    expect(screen.getByRole("status")).toHaveTextContent("Password updated");
  });
});

describe("VerifyEmailForm", () => {
  it("requires a click to confirm and then offers to continue", async () => {
    verify.mockResolvedValue({ notice: "Your email is confirmed." });
    render(<VerifyEmailForm token="abc" />);
    expect(verify).not.toHaveBeenCalled(); // rendering alone never consumes the token
    await userEvent.click(screen.getByRole("button", { name: "Confirm my email" }));
    expect(await screen.findByText("Your email is confirmed.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Continue to StudioFrame" })).toHaveAttribute("href", "/home");
    expect((verify.mock.calls[0][1] as FormData).get("token")).toBe("abc");
  });
});
