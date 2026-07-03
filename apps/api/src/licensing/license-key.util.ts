import { randomInt } from "node:crypto";

/** Alphabet sans caracteres ambigus (pas de 0/O, 1/I/L) pour saisie manuelle. */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const GROUP_LENGTH = 4;
const GROUP_COUNT = 4;

/**
 * Genere une cle d'activation lisible par un humain, ex: ESSENTIEL-7K4P-QX2M-9RTN-VB3H
 * La cle en clair n'est jamais persistee : seul son empreinte HMAC l'est.
 */
export function generateLicenseKey(planCode: string): string {
  const groups: string[] = [];
  for (let g = 0; g < GROUP_COUNT; g += 1) {
    let group = "";
    for (let i = 0; i < GROUP_LENGTH; i += 1) {
      group += ALPHABET[randomInt(ALPHABET.length)];
    }
    groups.push(group);
  }
  return `${planCode}-${groups.join("-")}`;
}
