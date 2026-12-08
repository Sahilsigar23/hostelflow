import { CredentialsSignin } from "@auth/core/errors";
import type { NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { verifyPassword } from "@/lib/auth/password";
import { db } from "@/lib/db";
import { loginSchema } from "@/lib/validations/auth";
import {
  assertLoginNotRateLimited,
  clearLoginFailures,
  extractClientIpFromHeaders,
  LoginThrottleError,
  recordFailedLoginAttempt,
} from "@/modules/auth/rate-limit";

export class RateLimitedCredentialsError extends CredentialsSignin {
  code = "rate_limited";
}

export class AccountLockedCredentialsError extends CredentialsSignin {
  code = "account_locked";
}

export class EmailUnverifiedCredentialsError extends CredentialsSignin {
  code = "email_unverified";
}

export function isEmailVerificationRequired(): boolean {
  return (
    process.env.NODE_ENV === "production" ||
    process.env.REQUIRE_EMAIL_VERIFICATION === "true"
  );
}

async function resolveAuthorizeClientIp(request?: Request): Promise<string> {
  const fromReq = extractClientIpFromHeaders(request?.headers);
  if (fromReq !== "unknown") {
    return fromReq;
  }
  try {
    const { headers } = await import("next/headers");
    const hdrs = await headers();
    return extractClientIpFromHeaders(hdrs);
  } catch {
    return "unknown";
  }
}

export const authConfig: NextAuthConfig = {
  trustHost: true,
  session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 24 * 7, // 7 days
  },
  pages: {
    signIn: "/login",
  },
  providers: [
    Credentials({
      name: "Email and Password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, request) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) {
          return null;
        }

        const email = parsed.data.email;
        const ip = await resolveAuthorizeClientIp(request);
        const now = new Date();

        try {
          await assertLoginNotRateLimited({ email, ip, now });
        } catch (err) {
          if (err instanceof LoginThrottleError) {
            throw new RateLimitedCredentialsError();
          }
          throw err;
        }

        const user = await db.user.findUnique({
          where: { email },
          select: {
            id: true,
            email: true,
            name: true,
            passwordHash: true,
            sessionVersion: true,
            emailVerified: true,
            lockedUntil: true,
          },
        });

        if (user?.lockedUntil && user.lockedUntil > now) {
          throw new AccountLockedCredentialsError();
        }

        if (!user || !user.passwordHash) {
          const outcome = await recordFailedLoginAttempt({ email, ip, now });
          if (outcome.rateLimitedSeconds > 0) {
            throw new RateLimitedCredentialsError();
          }
          return null;
        }

        const valid = await verifyPassword(
          parsed.data.password,
          user.passwordHash,
        );
        if (!valid) {
          const outcome = await recordFailedLoginAttempt({
            email,
            ip,
            userId: user.id,
            now,
          });
          if (outcome.lockedSeconds > 0) {
            throw new AccountLockedCredentialsError();
          }
          if (outcome.rateLimitedSeconds > 0) {
            throw new RateLimitedCredentialsError();
          }
          return null;
        }

        if (isEmailVerificationRequired() && !user.emailVerified) {
          throw new EmailUnverifiedCredentialsError();
        }

        await clearLoginFailures({ email, userId: user.id });

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          sessionVersion: user.sessionVersion,
        };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.userId = user.id;
        token.sessionVersion = user.sessionVersion;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user && token.userId) {
        session.user.id = token.userId;
        session.user.sessionVersion = token.sessionVersion ?? 0;
      }
      return session;
    },
  },
};
