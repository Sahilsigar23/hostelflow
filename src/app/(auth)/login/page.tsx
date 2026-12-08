import type { Metadata } from "next";
import { LoginForm } from "@/app/(auth)/login/login-form";
import { AuthShell } from "@/components/layout/auth-shell";
import { resolveDemoLoginConfig } from "@/lib/auth/demo-config";

export const metadata: Metadata = {
  title: "Sign in | HostelFlow",
};

export default function LoginPage() {
  const demo = resolveDemoLoginConfig();

  return (
    <AuthShell
      eyebrow="Welcome back"
      title="Your place runs better when everything has a place."
      description="Sign in to pick up where you left off — with your team, your residents, and every important detail right where you need it."
    >
      <LoginForm
        demoAccounts={demo.demoAccounts}
        demoPassword={demo.demoPassword}
      />
    </AuthShell>
  );
}
