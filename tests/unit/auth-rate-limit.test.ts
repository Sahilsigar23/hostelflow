import { afterEach, describe, expect, test, vi } from "vitest";
import { resolveDemoLoginConfig } from "@/lib/auth/demo-config";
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
});
