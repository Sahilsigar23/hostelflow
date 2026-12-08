import { afterEach, describe, expect, test, vi } from "vitest";
import { resolveDemoLoginConfig } from "@/lib/auth/demo-config";
import {
  isEmailVerificationRequired,
  isResendConfigured,
} from "@/lib/auth/policy";
import {
  computeProgressiveLockoutSeconds,
  extractClientIpFromHeaders,
} from "@/modules/auth/rate-limit";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Auth rate-limit helpers and demo-login gating", () => {
  test("progressive lockout escalates with consecutive failures", () => {
    expect(computeProgressiveLockoutSeconds(1)).toBe(0);
    expect(computeProgressiveLockoutSeconds(4)).toBe(0);
    expect(computeProgressiveLockoutSeconds(5)).toBe(60);
    expect(computeProgressiveLockoutSeconds(6)).toBe(60);
    expect(computeProgressiveLockoutSeconds(7)).toBe(300);
    expect(computeProgressiveLockoutSeconds(9)).toBe(300);
    expect(computeProgressiveLockoutSeconds(10)).toBe(900);
  });

  test("extractClientIpFromHeaders handles proxy headers safely", () => {
    expect(
      extractClientIpFromHeaders(
        new Headers({
          "x-real-ip": "198.51.100.12",
          "x-forwarded-for": "10.0.0.1, 198.51.100.12",
        }),
      ),
    ).toBe("198.51.100.12");

    expect(
      extractClientIpFromHeaders(
        new Headers({
          "x-forwarded-for": "203.0.113.45:54321, 10.0.0.2",
        }),
      ),
    ).toBe("203.0.113.45");

    expect(
      extractClientIpFromHeaders(
        new Headers({ "x-forwarded-for": "not an ip!" }),
      ),
    ).toBe("unknown");

    expect(extractClientIpFromHeaders(null)).toBe("unknown");
  });

  test("demo login config is strictly disabled in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_DEMO_LOGIN", "true");
    expect(resolveDemoLoginConfig()).toEqual({});

    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("ENABLE_DEMO_LOGIN", "false");
    expect(resolveDemoLoginConfig()).toEqual({});

    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("ENABLE_DEMO_LOGIN", "true");
    const enabled = resolveDemoLoginConfig();
    expect(enabled.demoAccounts?.length).toBeGreaterThan(0);
    expect(enabled.demoPassword).toBeTruthy();
  });

  test("email verification is disabled unless explicitly enabled and (in production) Resend is configured", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("REQUIRE_EMAIL_VERIFICATION", "false");
    vi.stubEnv("RESEND_API_KEY", "");
    expect(isResendConfigured()).toBe(false);
    expect(isEmailVerificationRequired()).toBe(false);

    // Even if REQUIRE_EMAIL_VERIFICATION=true in production, block enforcement until RESEND_API_KEY is set
    vi.stubEnv("REQUIRE_EMAIL_VERIFICATION", "true");
    vi.stubEnv("RESEND_API_KEY", "");
    expect(isEmailVerificationRequired()).toBe(false);

    // Configured in production with Resend + flag enabled -> enforces verification
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    expect(isResendConfigured()).toBe(true);
    expect(isEmailVerificationRequired()).toBe(true);

    // Explicit flag in test environment works without external Resend key
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("REQUIRE_EMAIL_VERIFICATION", "true");
    expect(isEmailVerificationRequired()).toBe(true);
  });
});
