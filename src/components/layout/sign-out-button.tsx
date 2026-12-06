"use client";

import { LogOut } from "lucide-react";
import { useFormStatus } from "react-dom";
import { logoutAction } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function SubmitButton({ className }: { className?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      variant="ghost"
      size="sm"
      disabled={pending}
      className={cn(
        "w-full justify-start text-muted-foreground hover:text-foreground",
        className,
      )}
    >
      <LogOut className="size-4 shrink-0" />
      <span>{pending ? "Signing out..." : "Sign out"}</span>
    </Button>
  );
}

export function SignOutButton({ className }: { className?: string }) {
  return (
    <form action={logoutAction}>
      <SubmitButton className={className} />
    </form>
  );
}
