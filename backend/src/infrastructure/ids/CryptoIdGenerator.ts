import { randomInt, randomUUID } from 'node:crypto';
import { IdGenerator } from '../../application/ports/IdGenerator';

/**
 * Alfabeto sin caracteres ambiguos (0/O, 1/I/L): el código de reserva lo
 * lee y dicta una persona, así se evitan confusiones.
 */
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const CODE_LENGTH = 6;

/**
 * Implementación del puerto IdGenerator con el módulo `crypto` nativo de
 * Node (sin dependencias externas). `randomInt` es criptográficamente
 * seguro, a diferencia de Math.random, así que los códigos no son
 * predecibles por alguien que quiera adivinar boletos ajenos.
 *
 * 31^6 ≈ 887 millones de combinaciones: suficiente para la demo. En
 * producción se validaría unicidad contra la base de datos.
 */
export class CryptoIdGenerator implements IdGenerator {
  generateId(): string {
    return randomUUID();
  }

  generateReservationCode(): string {
    let code = '';
    for (let i = 0; i < CODE_LENGTH; i++) {
      code += ALPHABET[randomInt(ALPHABET.length)];
    }
    return `RES-${code}`;
  }
}
