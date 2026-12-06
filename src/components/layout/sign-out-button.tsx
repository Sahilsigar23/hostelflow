"use client";

import { LogOut } from "lucide-react";
import { useFormStatus } from "react-dom";
import { logoutAction } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      variant="ghost"
      size="sm"
      disabled={pending}
      className="w-full justify-start text-muted-foreground hover:text-foreground"
    >
      <LogOut className="size-4" />
      <span>{pending ? "Signing out..." : "Sign out"}</span>
    </Button>
  );
}

export function SignOutButton() {
  return (
    <form action={logoutAction}>
      <SubmitButton />
    </form>
  );
}
