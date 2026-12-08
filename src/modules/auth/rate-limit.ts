import { db } from "@/lib/db";

const IP_FAILURE_WINDOW_MS = 15 * 60 * 1000;
const IP_MAX_FAILURES = 15;
const IP_BLOCK_MS = 15 * 60 * 1000;

const EMAIL_FAILURE_WINDOW_MS = 15 * 60 * 1000;
const EMAIL_MAX_FAILURES = 10;
const EMAIL_BLOCK_MS = 5 * 60 * 1000;

export class LoginThrottleError extends Error {
  readonly code: "rate_limited" | "account_locked";
  readonly retryAfterSeconds: number;

  constructor(
    code: "rate_limited" | "account_locked",
    retryAfterSeconds: number,
    message: string,
  ) {
    super(message);
    this.name = "LoginThrottleError";
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function computeProgressiveLockoutSeconds(
  failedAttempts: number,
): number {
  if (failedAttempts < 5) return 0;
  if (failedAttempts <= 6) return 60; // 1 minute
  if (failedAttempts <= 9) return 300; // 5 minutes
  return 900; // 15 minutes
}

function readHeaderValue(
  headerSource:
    Headers | Record<string, string | string[] | undefined> | null | undefined,
  name: string,
): string | null {
  if (!headerSource) return null;
  if (typeof (headerSource as Headers).get === "function") {
    return (headerSource as Headers).get(name);
  }
  const record = headerSource as Record<string, string | string[] | undefined>;
  const raw = record[name] ?? record[name.toLowerCase()];
  if (Array.isArray(raw)) return raw[0] ?? null;
  return raw ?? null;
}

function sanitizeIpToken(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const candidate = raw.split(",")[0]?.trim().toLowerCase() ?? "";
  if (!candidate) return null;
  // Strip IPv4 :port if present
  const cleaned = candidate.replace(/^(\d+\.\d+\.\d+\.\d+):\d+$/, "$1");
  if (/^[0-9a-f.:]{3,64}$/i.test(cleaned)) {
    return cleaned;
  }
  return null;
}

/**
 * Extracts client IP from trusted reverse-proxy headers (Vercel / standard proxies).
 * Prefers platform-injected single-IP headers before falling back to x-forwarded-for.
 */
export function extractClientIpFromHeaders(
  headerSource?: Headers | Record<string, string | string[] | undefined> | null,
): string {
  const realIp = sanitizeIpToken(readHeaderValue(headerSource, "x-real-ip"));
  if (realIp) return realIp;

  const vercelFwd = sanitizeIpToken(
    readHeaderValue(headerSource, "x-vercel-forwarded-for"),
  );
  if (vercelFwd) return vercelFwd;

  const cfIp = sanitizeIpToken(
    readHeaderValue(headerSource, "cf-connecting-ip"),
  );
  if (cfIp) return cfIp;

  const xff = sanitizeIpToken(readHeaderValue(headerSource, "x-forwarded-for"));
  if (xff) return xff;

  return "unknown";
}

async function isBucketBlocked(key: string, now: Date): Promise<number> {
  const bucket = await db.authRateLimit.findUnique({
    where: { key },
    select: { blockedUntil: true },
  });
  if (bucket?.blockedUntil && bucket.blockedUntil > now) {
    return Math.max(
      1,
      Math.ceil((bucket.blockedUntil.getTime() - now.getTime()) / 1000),
    );
  }
  return 0;
}

async function incrementRateLimitBucketAtomic(params: {
  key: string;
  windowMs: number;
  maxAttempts: number;
  blockMs: number;
  now: Date;
}): Promise<{ attempts: number; blockedUntil: Date | null }> {
  const id = `rl_${crypto.randomUUID()}`;
  const windowCutoff = new Date(params.now.getTime() - params.windowMs);
  const nextBlockedUntil = new Date(params.now.getTime() + params.blockMs);

  const rows = await db.$queryRaw<
    Array<{ attempts: number; blockedUntil: Date | null }>
  >`
    INSERT INTO "AuthRateLimit" ("id", "key", "attempts", "windowStart", "blockedUntil", "updatedAt")
    VALUES (${id}, ${params.key}, 1, ${params.now}, NULL, ${params.now})
    ON CONFLICT ("key") DO UPDATE SET
      "attempts" = CASE
        WHEN "AuthRateLimit"."blockedUntil" IS NOT NULL AND "AuthRateLimit"."blockedUntil" > ${params.now}
          THEN "AuthRateLimit"."attempts"
        WHEN "AuthRateLimit"."windowStart" < ${windowCutoff}
          THEN 1
        ELSE "AuthRateLimit"."attempts" + 1
      END,
      "windowStart" = CASE
        WHEN "AuthRateLimit"."blockedUntil" IS NOT NULL AND "AuthRateLimit"."blockedUntil" > ${params.now}
          THEN "AuthRateLimit"."windowStart"
        WHEN "AuthRateLimit"."windowStart" < ${windowCutoff}
          THEN ${params.now}
        ELSE "AuthRateLimit"."windowStart"
      END,
      "blockedUntil" = CASE
        WHEN "AuthRateLimit"."blockedUntil" IS NOT NULL AND "AuthRateLimit"."blockedUntil" > ${params.now}
          THEN "AuthRateLimit"."blockedUntil"
        WHEN (
          CASE
            WHEN "AuthRateLimit"."windowStart" < ${windowCutoff} THEN 1
            ELSE "AuthRateLimit"."attempts" + 1
          END
        ) >= ${params.maxAttempts}
          THEN ${nextBlockedUntil}
        ELSE NULL
      END,
      "updatedAt" = ${params.now}
    RETURNING "attempts", "blockedUntil"
  `;

  return rows[0] ?? { attempts: 1, blockedUntil: null };
}

export async function assertLoginNotRateLimited(params: {
  email: string;
  ip: string;
  now?: Date;
}): Promise<void> {
  const now = params.now ?? new Date();
  const normalizedEmail = params.email.trim().toLowerCase();

  if (params.ip !== "unknown") {
    const ipRetry = await isBucketBlocked(`ip:${params.ip}`, now);
    if (ipRetry > 0) {
      throw new LoginThrottleError(
        "rate_limited",
        ipRetry,
        `Too many login attempts from this network. Try again in ${Math.ceil(ipRetry / 60)} minute(s).`,
      );
    }
  }

  const emailRetry = await isBucketBlocked(`email:${normalizedEmail}`, now);
  if (emailRetry > 0) {
    throw new LoginThrottleError(
      "rate_limited",
      emailRetry,
      `Too many login attempts for this account. Try again in ${Math.ceil(emailRetry / 60)} minute(s).`,
    );
  }
}

export async function recordFailedLoginAttempt(params: {
  email: string;
  ip: string;
  userId?: string;
  now?: Date;
}): Promise<{
  lockedSeconds: number;
  rateLimitedSeconds: number;
}> {
  const now = params.now ?? new Date();
  const normalizedEmail = params.email.trim().toLowerCase();
  let rateLimitedSeconds = 0;
  let lockedSeconds = 0;

  if (params.ip !== "unknown") {
    const ipBucket = await incrementRateLimitBucketAtomic({
      key: `ip:${params.ip}`,
      windowMs: IP_FAILURE_WINDOW_MS,
      maxAttempts: IP_MAX_FAILURES,
      blockMs: IP_BLOCK_MS,
      now,
    });
    if (ipBucket.blockedUntil && ipBucket.blockedUntil > now) {
      rateLimitedSeconds = Math.max(
        rateLimitedSeconds,
        Math.ceil((ipBucket.blockedUntil.getTime() - now.getTime()) / 1000),
      );
    }
  }

  const emailBucket = await incrementRateLimitBucketAtomic({
    key: `email:${normalizedEmail}`,
    windowMs: EMAIL_FAILURE_WINDOW_MS,
    maxAttempts: EMAIL_MAX_FAILURES,
    blockMs: EMAIL_BLOCK_MS,
    now,
  });
  if (emailBucket.blockedUntil && emailBucket.blockedUntil > now) {
    rateLimitedSeconds = Math.max(
      rateLimitedSeconds,
      Math.ceil((emailBucket.blockedUntil.getTime() - now.getTime()) / 1000),
    );
  }

  if (params.userId) {
    const updatedUsers = await db.$queryRaw<
      Array<{ failedLoginAttempts: number; lockedUntil: Date | null }>
    >`
      UPDATE "User"
      SET
        "failedLoginAttempts" = "failedLoginAttempts" + 1,
        "lockedUntil" = CASE
          WHEN ("failedLoginAttempts" + 1) >= 10 THEN ${new Date(now.getTime() + 900_000)}
          WHEN ("failedLoginAttempts" + 1) >= 7 THEN ${new Date(now.getTime() + 300_000)}
          WHEN ("failedLoginAttempts" + 1) >= 5 THEN ${new Date(now.getTime() + 60_000)}
          ELSE "lockedUntil"
        END,
        "updatedAt" = ${now}
      WHERE "id" = ${params.userId}
      RETURNING "failedLoginAttempts", "lockedUntil"
    `;
    const u = updatedUsers[0];
    if (u?.lockedUntil && u.lockedUntil > now) {
      lockedSeconds = Math.max(
        1,
        Math.ceil((u.lockedUntil.getTime() - now.getTime()) / 1000),
      );
    }
  }

  return { lockedSeconds, rateLimitedSeconds };
}

export async function clearLoginFailures(params: {
  email: string;
  userId: string;
}): Promise<void> {
  const normalizedEmail = params.email.trim().toLowerCase();
  await Promise.all([
    db.user.update({
      where: { id: params.userId },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    }),
    db.authRateLimit.deleteMany({
      where: { key: `email:${normalizedEmail}` },
    }),
  ]);
}
