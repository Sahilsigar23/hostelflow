import type { Metadata } from "next";
import { LoginForm } from "@/app/(auth)/login/login-form";
import { AuthSplitShell } from "@/components/layout/auth-split-shell";

export const metadata: Metadata = {
  title: "Sign in | HostelFlow",
};

export default function LoginPage() {
  return (
    <AuthSplitShell>
      <LoginForm />
    </AuthSplitShell>
  );
}
