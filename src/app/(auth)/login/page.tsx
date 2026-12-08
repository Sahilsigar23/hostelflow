import type { Metadata } from "next";
import { LoginForm } from "@/app/(auth)/login/login-form";
import { AuthShell } from "@/components/layout/auth-shell";

export const metadata: Metadata = {
  title: "Sign in | HostelFlow",
};

export default function LoginPage() {
  return (
    <AuthShell
      eyebrow="Welcome back"
      title="Your place runs better when everything has a place."
      description="Sign in to pick up where you left off — with your team, your residents, and every important detail right where you need it."
    >
      <LoginForm />
    </AuthShell>
  );
}
