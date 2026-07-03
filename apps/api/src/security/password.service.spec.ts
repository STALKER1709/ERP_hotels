import { PasswordService } from "./password.service";

describe("PasswordService", () => {
  const service = new PasswordService();

  it("hashes a password and verifies it successfully", async () => {
    const hash = await service.hash("SuperSecret123!");
    expect(hash.startsWith("scrypt$")).toBe(true);
    await expect(service.verify("SuperSecret123!", hash)).resolves.toBe(true);
  });

  it("rejects an incorrect password", async () => {
    const hash = await service.hash("SuperSecret123!");
    await expect(service.verify("WrongPassword!", hash)).resolves.toBe(false);
  });

  it("produces a different hash each time (random salt)", async () => {
    const hashA = await service.hash("SuperSecret123!");
    const hashB = await service.hash("SuperSecret123!");
    expect(hashA).not.toEqual(hashB);
  });

  it("rejects a malformed stored hash instead of throwing", async () => {
    await expect(service.verify("anything", "not-a-valid-hash")).resolves.toBe(false);
  });
});
