"use server";

import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { signIn, signOut } from "@/lib/auth";
import { db } from "@/lib/db";
import { getUserAccessSummary } from "@/lib/permissions";
import { loginSchema, signupSchema } from "@/lib/validations/auth";
import {
  ConflictError,
  registerOwnerWithOrganization,
} from "@/modules/auth/service";

export interface AuthActionState {
  error?: string;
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

  try {
    await registerOwnerWithOrganization(parsed.data);
  } catch (err) {
    if (err instanceof ConflictError) {
      return { error: err.message };
    }
    throw err;
  }

  await signIn("credentials", {
    email: parsed.data.email,
    password: parsed.data.password,
    redirect: false,
  });

  redirect("/overview");
}

export async function logoutAction(): Promise<void> {
  await signOut({ redirect: false });
  redirect("/login");
}
