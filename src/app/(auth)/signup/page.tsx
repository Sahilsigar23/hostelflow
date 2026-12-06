import type { Metadata } from "next";
import { SignupForm } from "@/app/(auth)/signup/signup-form";
import { AuthSplitShell } from "@/components/layout/auth-split-shell";

export const metadata: Metadata = {
  title: "Create organization | HostelFlow",
};

export default function SignupPage() {
  return (
    <AuthSplitShell>
      <SignupForm />
    </AuthSplitShell>
  );
}
