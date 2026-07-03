import { Injectable } from "@nestjs/common";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * HMAC-SHA256 utilise pour empreinte de secrets opaques (refresh tokens,
 * cles de licence) : on ne stocke jamais la valeur en clair en base, on ne
 * conserve que l'empreinte pour verification par comparaison temps constant.
 */
@Injectable()
export class HmacService {
  hash(secret: string, value: string): string {
    return createHmac("sha256", secret).update(value).digest("hex");
  }

  verify(secret: string, value: string, expectedHash: string): boolean {
    const actual = Buffer.from(this.hash(secret, value), "hex");
    const expected = Buffer.from(expectedHash, "hex");
    if (actual.length !== expected.length) {
      return false;
    }
    return timingSafeEqual(actual, expected);
  }

  generateOpaqueToken(byteLength = 32): string {
    return randomBytes(byteLength).toString("base64url");
  }
}
