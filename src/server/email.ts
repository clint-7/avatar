/** Minimal email delivery hook (Resend). Optional: without RESEND_API_KEY reset links are returned in dev mode. */
export async function sendEmail(input: { to: string; subject: string; html: string }): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || "AVATAR <onboarding@resend.dev>",
        to: [input.to],
        subject: input.subject,
        html: input.html,
      }),
    });
    return response.ok;
  } catch (error) {
    console.error("[ascend:email] send failed", error instanceof Error ? error.message : error);
    return false;
  }
}
