import { afterEach, describe, expect, test, vi } from "vitest";
import { dispatchVerificationEmail } from "@/lib/email/mailer";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Resend mailer configuration and failure handling", () => {
  test("reads RESEND_API_KEY and EMAIL_FROM from environment variables and sends via Resend", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_unit_dummy_key");
    vi.stubEnv("EMAIL_FROM", "HostelFlow <onboarding@resend.dev>");
    vi.stubEnv("AUTH_URL", "https://hostelflow-one.vercel.app");

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ id: "email_12345" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const res = await dispatchVerificationEmail({
      to: "owner@example.com",
      fullName: "Neha Sharma",
      rawToken: "tok_abcdef123456",
    });

    expect(res).toEqual({
      delivered: true,
      provider: "resend",
      messageId: "email_12345",
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect((init?.headers as Record<string, string>).Authorization).toBe(
      "Bearer re_unit_dummy_key",
    );
    const parsedBody = JSON.parse(String(init?.body)) as {
      from: string;
      to: string[];
      text: string;
    };
    expect(parsedBody.from).toBe("HostelFlow <onboarding@resend.dev>");
    expect(parsedBody.to).toEqual(["owner@example.com"]);
    expect(parsedBody.text).toContain(
      "https://hostelflow-one.vercel.app/verify-email?token=tok_abcdef123456",
    );
  });

  test("handles Resend HTTP rejections gracefully without throwing or leaking API keys in logs", async () => {
    const secretKey = "re_never_log_this_secret_value";
    vi.stubEnv("RESEND_API_KEY", secretKey);
    vi.stubEnv("EMAIL_FROM", "sigarsahil321@gmail.com");

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({ message: "The gmail.com domain is not verified." }),
        { status: 403, statusText: "Forbidden" },
      ),
    );

    const res = await dispatchVerificationEmail({
      to: "owner@example.com",
      fullName: "Neha Sharma",
      rawToken: "tok_123",
    });

    expect(res.delivered).toBe(false);
    expect(res.provider).toBe("resend");
    expect(res.error).toContain("403");
    const logged = warnSpy.mock.calls.flat().join(" ");
    expect(logged).not.toContain(secretKey);
  });
});
