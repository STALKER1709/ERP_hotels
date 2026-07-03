import { generateLicenseKey } from "./license-key.util";

describe("generateLicenseKey", () => {
  it("formats the key with the plan code prefix and four groups", () => {
    const key = generateLicenseKey("PRO");
    expect(key).toMatch(/^PRO-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  });

  it("excludes visually ambiguous characters (0, O, 1, I, L) from the random groups", () => {
    const key = generateLicenseKey("PRO");
    const randomGroups = key.replace(/^PRO-/, "");
    expect(randomGroups).not.toMatch(/[01OIL]/);
  });

  it("generates unique keys across many calls", () => {
    const keys = new Set(Array.from({ length: 200 }, () => generateLicenseKey("ENTERPRISE")));
    expect(keys.size).toBe(200);
  });
});
