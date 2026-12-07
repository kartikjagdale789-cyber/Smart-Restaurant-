import crypto from 'node:crypto';
import { env } from '../config/env.js';

function getEncryptionKey() {
  return crypto.createHash('sha256').update(env.jwtSecret).digest();
}

/**
 * Generates a cryptographically strong URL-safe random token.
 */
export function generateSecureToken(bytes = 24) {
  return crypto.randomBytes(bytes).toString('base64url');
}

/**
 * Computes a deterministic SHA-256 hash of a raw token for indexed DB lookups.
 */
export function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

/**
 * Encrypts a raw QR token with AES-256-GCM so authorized admins can retrieve
 * printable QR codes without storing plaintext tokens in MongoDB.
 */
export function encryptToken(rawToken) {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(rawToken, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptToken(encryptedPayload) {
  if (!encryptedPayload) return null;
  const parts = encryptedPayload.split(':');
  if (parts.length !== 3) return null;
  const [ivHex, tagHex, dataHex] = parts;
  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}
