import { AuthCard } from "@/modules/auth/ui/auth-card";
import { ForgotPasswordForm } from "@/modules/auth/ui/forms";

export const metadata = { title: "Reset password · StudioFrame" };

export default function ForgotPasswordPage() {
  return (
    <AuthCard title="Reset your password" subtitle="We will email you a link to choose a new one.">
      <ForgotPasswordForm />
    </AuthCard>
  );
}
