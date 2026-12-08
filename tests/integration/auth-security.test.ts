import crypto from "node:crypto";
import { afterAll, afterEach, describe, expect, test, vi } from "vitest";
import {
  AccountLockedCredentialsError,
  authConfig,
  EmailUnverifiedCredentialsError,
  RateLimitedCredentialsError,
} from "@/lib/auth/config";
import { db } from "@/lib/db";
import {
  hashVerificationToken,
  registerOwnerWithOrganization,
  resendEmailVerification,
  verifyEmailToken,
} from "@/modules/auth/service";

const createdOrgIds: string[] = [];
const createdUserIds: string[] = [];
const rateLimitKeysToClean: string[] = [];

// Extract the actual Credentials authorize handler
type AuthorizeFn = (
  credentials: Record<string, unknown>,
  request: Request,
) => Promise<unknown>;

function getAuthorize(): AuthorizeFn {
  const provider = authConfig.providers[0] as unknown as {
    options?: { authorize?: AuthorizeFn };
    authorize?: AuthorizeFn;
  };
  const fn = provider.options?.authorize ?? provider.authorize;
  if (!fn) {
    throw new Error("Could not resolve Credentials authorize function");
  }
  return fn;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

afterAll(async () => {
  if (createdOrgIds.length > 0) {
    await db.organization.deleteMany({
      where: { id: { in: createdOrgIds } },
    });
  }
  if (createdUserIds.length > 0) {
    await db.user.deleteMany({
      where: { id: { in: createdUserIds } },
    });
  }
  if (rateLimitKeysToClean.length > 0) {
    await db.authRateLimit.deleteMany({
      where: { key: { in: rateLimitKeysToClean } },
    });
  }
  await db.$disconnect();
});

describe("Auth security: rate limiting, progressive lockout, and email verification", () => {
  test("Credentials.authorize enforces progressive account lockout and clears on valid sign-in", async () => {
    const email = `lockout-${Date.now()}@example.in`;
    const created = await registerOwnerWithOrganization(
      {
        fullName: "Lockout Test",
        email,
        password: "ValidPassword#2026",
        organizationName: `Lockout Org ${Date.now()}`,
        mode: "PG",
        propertyName: "Lockout Prop",
        city: "Bengaluru",
        state: "Karnataka",
        postalCode: "560001",
      },
      { requireEmailVerification: false },
    );
    createdOrgIds.push(created.organizationId);
    createdUserIds.push(created.userId);
    rateLimitKeysToClean.push(`email:${email}`);

    const authorize = getAuthorize();
    const ipBase = "198.51.100";

    // First 4 failures return null without locking
    for (let i = 1; i <= 4; i++) {
      const ip = `${ipBase}.${10 + i}`;
      rateLimitKeysToClean.push(`ip:${ip}`);
      const req = new Request(
        "http://localhost:3000/api/auth/callback/credentials",
        {
          headers: { "x-real-ip": ip },
        },
      );
      const res = await authorize({ email, password: "wrong-password" }, req);
      expect(res).toBeNull();
    }

    // 5th failure triggers progressive lockout
    const ip5 = `${ipBase}.15`;
    rateLimitKeysToClean.push(`ip:${ip5}`);
    await expect(
      authorize(
        { email, password: "wrong-password" },
        new Request("http://localhost:3000/api/auth/callback/credentials", {
          headers: { "x-real-ip": ip5 },
        }),
      ),
    ).rejects.toThrow(AccountLockedCredentialsError);

    // Even valid password is rejected while locked
    const ip6 = `${ipBase}.16`;
    rateLimitKeysToClean.push(`ip:${ip6}`);
    await expect(
      authorize(
        { email, password: "ValidPassword#2026" },
        new Request("http://localhost:3000/api/auth/callback/credentials", {
          headers: { "x-real-ip": ip6 },
        }),
      ),
    ).rejects.toThrow(AccountLockedCredentialsError);

    // Simulate lock window elapsed -> valid password succeeds and resets counters
    await db.user.update({
      where: { id: created.userId },
      data: { lockedUntil: new Date(Date.now() - 1000) },
    });

    const user = await authorize(
      { email, password: "ValidPassword#2026" },
      new Request("http://localhost:3000/api/auth/callback/credentials", {
        headers: { "x-real-ip": `${ipBase}.17` },
      }),
    );
    expect(user).toMatchObject({ id: created.userId, email });

    const refreshed = await db.user.findUniqueOrThrow({
      where: { id: created.userId },
      select: { failedLoginAttempts: true, lockedUntil: true },
    });
    expect(refreshed.failedLoginAttempts).toBe(0);
    expect(refreshed.lockedUntil).toBeNull();
  });

  test("Credentials.authorize enforces per-IP throttling across unknown emails", async () => {
    const authorize = getAuthorize();
    const attackerIp = `203.0.113.${Math.floor(Math.random() * 200) + 10}`;
    rateLimitKeysToClean.push(`ip:${attackerIp}`);

    for (let i = 0; i < 14; i++) {
      const unknownEmail = `nobody-${Date.now()}-${i}@example.in`;
      rateLimitKeysToClean.push(`email:${unknownEmail}`);
      const res = await authorize(
        { email: unknownEmail, password: "bad" },
        new Request("http://localhost:3000/api/auth/callback/credentials", {
          headers: { "x-real-ip": attackerIp },
        }),
      );
      expect(res).toBeNull();
    }

    // 15th failure hits IP threshold
    const email15 = `nobody-${Date.now()}-15@example.in`;
    rateLimitKeysToClean.push(`email:${email15}`);
    await expect(
      authorize(
        { email: email15, password: "bad" },
        new Request("http://localhost:3000/api/auth/callback/credentials", {
          headers: { "x-real-ip": attackerIp },
        }),
      ),
    ).rejects.toThrow(RateLimitedCredentialsError);

    // Next attempt from that IP is immediately blocked
    await expect(
      authorize(
        { email: `nobody-${Date.now()}-16@example.in`, password: "bad" },
        new Request("http://localhost:3000/api/auth/callback/credentials", {
          headers: { "x-real-ip": attackerIp },
        }),
      ),
    ).rejects.toThrow(RateLimitedCredentialsError);
  });

  test("Email verification blocks unverified login and verifies token once", async () => {
    vi.stubEnv("REQUIRE_EMAIL_VERIFICATION", "true");
    const email = `verify-${Date.now()}@example.in`;
    const created = await registerOwnerWithOrganization(
      {
        fullName: "Verify Owner",
        email,
        password: "VerifyPass#2026",
        organizationName: `Verify Org ${Date.now()}`,
        mode: "PRIVATE_HOSTEL",
        propertyName: "Verify Hostel",
        city: "Pune",
        state: "Maharashtra",
        postalCode: "411001",
      },
      { requireEmailVerification: true },
    );
    createdOrgIds.push(created.organizationId);
    createdUserIds.push(created.userId);
    rateLimitKeysToClean.push(`email:${email}`);

    expect(created.requiresEmailVerification).toBe(true);
    const dbUserBefore = await db.user.findUniqueOrThrow({
      where: { id: created.userId },
      select: { emailVerified: true },
    });
    expect(dbUserBefore.emailVerified).toBeNull();

    const authorize = getAuthorize();
    const req = new Request(
      "http://localhost:3000/api/auth/callback/credentials",
      {
        headers: { "x-real-ip": "198.51.100.99" },
      },
    );

    await expect(
      authorize({ email, password: "VerifyPass#2026" }, req),
    ).rejects.toThrow(EmailUnverifiedCredentialsError);

    // Issue a known token to verify the token lifecycle
    const rawToken = crypto.randomBytes(32).toString("hex");
    await db.emailVerificationToken.create({
      data: {
        userId: created.userId,
        tokenHash: hashVerificationToken(rawToken),
        expiresAt: new Date(Date.now() + 60_000),
      },
    });

    const verified = await verifyEmailToken(rawToken);
    expect(verified.email).toBe(email);

    // Reusing the same token must fail
    await expect(verifyEmailToken(rawToken)).rejects.toThrow(
      /already been used/i,
    );

    // Now login succeeds
    const authed = await authorize({ email, password: "VerifyPass#2026" }, req);
    expect(authed).toMatchObject({ id: created.userId, email });
  });

  test("Expired verification token fails, provider failure degrades gracefully, and resend recovers verification", async () => {
    vi.stubEnv("REQUIRE_EMAIL_VERIFICATION", "true");
    vi.stubEnv("RESEND_API_KEY", "re_test_mock_key");
    vi.stubEnv("EMAIL_FROM", "HostelFlow <onboarding@resend.dev>");

    // Simulate Resend temporary outage during signup
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ message: "Provider temporary error" }), {
        status: 503,
        statusText: "Service Unavailable",
      }),
    );

    const email = `verify-recover-${Date.now()}@example.in`;
    const created = await registerOwnerWithOrganization(
      {
        fullName: "Resend Recover",
        email,
        password: "RecoverPass#2026",
        organizationName: `Recover Org ${Date.now()}`,
        mode: "PG",
        propertyName: "Recover Hostel",
        city: "Pune",
        state: "Maharashtra",
        postalCode: "411001",
      },
      { requireEmailVerification: true },
    );
    createdOrgIds.push(created.organizationId);
    createdUserIds.push(created.userId);
    rateLimitKeysToClean.push(`email:${email}`);

    expect(created.requiresEmailVerification).toBe(true);
    expect(created.emailDelivered).toBe(false);
    expect(created.emailDeliveryError).toContain("503");

    // Expired token is rejected
    const expiredRaw = crypto.randomBytes(32).toString("hex");
    await db.emailVerificationToken.create({
      data: {
        userId: created.userId,
        tokenHash: hashVerificationToken(expiredRaw),
        expiresAt: new Date(Date.now() - 60_000),
      },
    });
    await expect(verifyEmailToken(expiredRaw)).rejects.toThrow(/expired/i);

    // Resend recovers when Resend returns 200 OK
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ id: "email_resend_ok" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const resent = await resendEmailVerification(email);
    expect(resent.sent).toBe(true);
    expect(resent.delivered).toBe(true);
  });
});
