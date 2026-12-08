"use server";

import { AuthError, CredentialsSignin } from "next-auth";
import { redirect } from "next/navigation";
import { signIn, signOut } from "@/lib/auth";
import { db } from "@/lib/db";
import { getUserAccessSummary } from "@/lib/permissions";
import { loginSchema, signupSchema } from "@/lib/validations/auth";
import {
  ConflictError,
  registerOwnerWithOrganization,
  resendEmailVerification,
} from "@/modules/auth/service";

export interface AuthActionState {
  error?: string;
  success?: string;
  unverifiedEmail?: string;
  previewUrl?: string;
  fieldErrors?: Record<string, string[]>;
}

export async function loginAction(
  _prevState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const raw = {
    email: formData.get("email"),
    password: formData.get("password"),
  };

  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      error: "Please check your email and password.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirect: false,
    });
  } catch (err) {
    if (err instanceof CredentialsSignin) {
      if (err.code === "rate_limited") {
        return {
          error:
            "Too many failed login attempts. Please wait a few minutes before trying again.",
        };
      }
      if (err.code === "account_locked") {
        return {
          error:
            "Account temporarily locked due to repeated failed attempts. Please wait and try again.",
        };
      }
      if (err.code === "email_unverified") {
        return {
          error:
            "Please verify your email address before signing in. You can request a new verification link.",
          unverifiedEmail: parsed.data.email,
        };
      }
      return { error: "Invalid email or password." };
    }
    if (err instanceof AuthError) {
      return { error: "Invalid email or password." };
    }
    throw err;
  }

  const user = await db.user.findUnique({
    where: { email: parsed.data.email },
    select: {
      id: true,
      email: true,
      name: true,
      sessionVersion: true,
    },
  });

  if (!user || !user.email) {
    return { error: "Account could not be loaded." };
  }

  const access = await getUserAccessSummary({
    id: user.id,
    email: user.email,
    name: user.name,
    sessionVersion: user.sessionVersion,
  });

  if (access.staffMembership) {
    redirect("/overview");
  }
  if (access.residentProfile) {
    redirect("/portal");
  }

  return {
    error:
      "Your account does not have an active hostel staff membership or resident portal link.",
  };
}

export async function signupAction(
  _prevState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const raw = {
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    password: formData.get("password"),
    organizationName: formData.get("organizationName"),
    mode: formData.get("mode"),
    propertyName: formData.get("propertyName"),
    city: formData.get("city"),
    state: formData.get("state"),
    postalCode: formData.get("postalCode"),
  };

  const parsed = signupSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      error: "Please fix the highlighted fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  let created;
  try {
    created = await registerOwnerWithOrganization(parsed.data);
  } catch (err) {
    if (err instanceof ConflictError) {
      return { error: err.message };
    }
    throw err;
  }

  if (created.requiresEmailVerification) {
    const query = new URLSearchParams({
      pending: "1",
      email: parsed.data.email,
    });
    if (!created.emailDelivered && created.emailDeliveryError) {
      query.set("delivery", "failed");
    }
    if (
      created.verificationPreviewUrl &&
      process.env.NODE_ENV !== "production"
    ) {
      query.set("preview", created.verificationPreviewUrl);
    }
    redirect(`/verify-email?${query.toString()}`);
  }

  await signIn("credentials", {
    email: parsed.data.email,
    password: parsed.data.password,
    redirect: false,
  });

  redirect("/overview");
}

export async function resendVerificationAction(
  _prevState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  if (!email) {
    return { error: "Enter the email address used to sign up." };
  }

  const res = await resendEmailVerification(email);
  if (res.sent && !res.delivered && res.error) {
    return {
      error:
        "We generated a fresh verification token, but the email provider could not deliver it right now. Please try again in a moment.",
    };
  }
  return {
    success:
      "If that account exists and is unverified, a new verification link has been issued.",
    previewUrl:
      process.env.NODE_ENV !== "production" ? res.previewUrl : undefined,
  };
}

export async function logoutAction(): Promise<void> {
  await signOut({ redirect: false });
  redirect("/login");
}
