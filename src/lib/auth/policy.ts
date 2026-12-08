export function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

/**
 * Mandatory email verification is enforced ONLY when explicitly enabled via
 * REQUIRE_EMAIL_VERIFICATION="true" and, in production, once Resend delivery
 * (RESEND_API_KEY) is configured and verified.
 */
export function isEmailVerificationRequired(): boolean {
  if (process.env.REQUIRE_EMAIL_VERIFICATION !== "true") {
    return false;
  }
  if (process.env.NODE_ENV === "production") {
    return isResendConfigured();
  }
  return true;
}
