export interface VerificationEmailDispatchResult {
  delivered: boolean;
  provider: "resend" | "dev-preview";
  messageId?: string;
  previewUrl?: string;
  error?: string;
}

export async function dispatchVerificationEmail(params: {
  to: string;
  fullName: string;
  rawToken: string;
}): Promise<VerificationEmailDispatchResult> {
  const baseUrl = (
    process.env.AUTH_URL ||
    process.env.NEXTAUTH_URL ||
    "http://localhost:3000"
  ).replace(/\/$/, "");
  const verifyUrl = `${baseUrl}/verify-email?token=${encodeURIComponent(params.rawToken)}`;

  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail =
    process.env.EMAIL_FROM?.trim() || "HostelFlow <onboarding@resend.dev>";

  if (resendApiKey) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [params.to],
          subject: "Verify your HostelFlow account email",
          text: `Hi ${params.fullName},\n\nVerify your HostelFlow workspace email by opening:\n${verifyUrl}\n\nThis link expires in 24 hours.\n`,
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        id?: string;
        message?: string;
      };

      if (!res.ok) {
        const safeError = `Email delivery failed (${res.status}): ${payload.message || res.statusText || "Provider rejected request"}`;
        console.warn(`[HostelFlow email] ${safeError} for ${params.to}`);
        return {
          delivered: false,
          provider: "resend",
          error: safeError,
        };
      }

      return {
        delivered: true,
        provider: "resend",
        messageId: payload.id,
      };
    } catch (err) {
      const safeError =
        err instanceof Error ? err.message : "Email provider unreachable";
      console.warn(
        `[HostelFlow email] Resend dispatch error for ${params.to}: ${safeError}`,
      );
      return {
        delivered: false,
        provider: "resend",
        error: safeError,
      };
    }
  }

  if (process.env.NODE_ENV !== "production") {
    console.info(
      `[HostelFlow dev verification link for ${params.to}]: ${verifyUrl}`,
    );
    return {
      delivered: false,
      provider: "dev-preview",
      previewUrl: verifyUrl,
    };
  }

  console.warn(
    `Verification email provider (RESEND_API_KEY) not configured in production for ${params.to}.`,
  );
  return {
    delivered: false,
    provider: "dev-preview",
    error: "Verification email provider not configured.",
  };
}
