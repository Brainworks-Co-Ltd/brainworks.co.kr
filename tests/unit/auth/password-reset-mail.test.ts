import { afterEach, describe, expect, it, vi } from "vitest";
import { createPasswordResetMailPort } from "@/server/infrastructure/password-reset-mail";
import { createSmtpTransport } from "@/server/infrastructure/ses-mail";

describe("비밀번호 재설정 메일 포트", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("운영 환경에서 메일 설정이 없어도 만들어지고 보낼 때만 실패한다", async () => {
    vi.stubEnv("APP_ENV", "production");
    vi.stubEnv("SMTP_FROM", "");

    const port = createPasswordResetMailPort();

    await expect(
      port.sendPasswordReset({ to: "admin@example.com", url: "https://example.com/reset" }),
    ).rejects.toMatchObject({ code: "DEPENDENCY_UNAVAILABLE" });
  });

  it("SMTP_USER가 비면 로그인 없이 보내고, 아이디만 있고 비밀번호가 없으면 막는다", () => {
    vi.stubEnv("SMTP_HOST", "mx.example.com");
    vi.stubEnv("SMTP_PORT", "25");
    vi.stubEnv("SMTP_USER", "");
    vi.stubEnv("SMTP_PASSWORD", "");
    expect((createSmtpTransport() as unknown as { options: { auth?: unknown } }).options.auth).toBeUndefined();

    vi.stubEnv("SMTP_USER", "someone@example.com");
    expect(() => createSmtpTransport()).toThrow();
  });
});
