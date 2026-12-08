import type { Metadata } from "next";
import { SignupForm } from "@/app/(auth)/signup/signup-form";
import { AuthShell } from "@/components/layout/auth-shell";

export const metadata: Metadata = {
  title: "Create organization | HostelFlow",
};

export default function SignupPage() {
  return (
    <AuthShell
      eyebrow="A fresh start"
      title="Build a more welcoming way to live."
      description="Set up your organization and first property, then bring your rooms, residents, and daily operations together in one calm workspace."
    >
      <SignupForm />
    </AuthShell>
  );
}
