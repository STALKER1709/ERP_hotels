import { HmacService } from "./hmac.service";

describe("HmacService", () => {
  const service = new HmacService();
  const secret = "test-secret-key-of-sufficient-length";

  it("verifies a value against its own hash", () => {
    const hash = service.hash(secret, "license-key-plain-value");
    expect(service.verify(secret, "license-key-plain-value", hash)).toBe(true);
  });

  it("rejects a tampered value", () => {
    const hash = service.hash(secret, "license-key-plain-value");
    expect(service.verify(secret, "license-key-tampered-value", hash)).toBe(false);
  });

  it("rejects when the secret differs", () => {
    const hash = service.hash(secret, "license-key-plain-value");
    expect(service.verify("a-different-secret", "license-key-plain-value", hash)).toBe(false);
  });

  it("generates opaque tokens of the expected length and uniqueness", () => {
    const tokenA = service.generateOpaqueToken();
    const tokenB = service.generateOpaqueToken();
    expect(tokenA).not.toEqual(tokenB);
    expect(tokenA.length).toBeGreaterThan(30);
  });
});
