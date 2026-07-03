import { Injectable } from "@nestjs/common";
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const SCRYPT_KEY_LENGTH = 64;
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;

interface ScryptOptions {
  N: number;
  r: number;
  p: number;
}

function scryptAsync(
  password: string,
  salt: Buffer,
  keylen: number,
  options: ScryptOptions,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keylen, options, (error, derivedKey) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(derivedKey);
    });
  });
}

/**
 * Hachage de mot de passe avec scrypt (natif Node.js, sans dependance
 * compilee). Parametres alignes sur les recommandations OWASP pour scrypt.
 * Format de stockage : scrypt$N$r$p$salt$hash (tout en hexadecimal).
 */
@Injectable()
export class PasswordService {
  async hash(plainPassword: string): Promise<string> {
    const salt = randomBytes(16);
    const derivedKey = await scryptAsync(plainPassword, salt, SCRYPT_KEY_LENGTH, {
      N: SCRYPT_N,
      r: SCRYPT_R,
      p: SCRYPT_P,
    });

    return [
      "scrypt",
      SCRYPT_N,
      SCRYPT_R,
      SCRYPT_P,
      salt.toString("hex"),
      derivedKey.toString("hex"),
    ].join("$");
  }

  async verify(plainPassword: string, storedHash: string): Promise<boolean> {
    const parts = storedHash.split("$");
    if (parts.length !== 6 || parts[0] !== "scrypt") {
      return false;
    }
    const [, nStr, rStr, pStr, saltHex, hashHex] = parts;
    const n = Number(nStr);
    const r = Number(rStr);
    const p = Number(pStr);
    const salt = Buffer.from(saltHex, "hex");
    const expected = Buffer.from(hashHex, "hex");

    const derivedKey = await scryptAsync(plainPassword, salt, expected.length, {
      N: n,
      r,
      p,
    });

    if (derivedKey.length !== expected.length) {
      return false;
    }
    return timingSafeEqual(derivedKey, expected);
  }
}
