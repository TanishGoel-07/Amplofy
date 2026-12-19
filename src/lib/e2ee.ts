/**
 * End-to-End Encryption (E2EE) for Order Messages & Order Notes.
 * Uses browser-native Web Crypto API: ECDH (P-256) + HKDF-SHA256 + AES-256-GCM.
 *
 * Scope: Applied ONLY to order inquiry_message and order_notes.body.
 * Payment data is never encrypted here — handled exclusively by the payment gateway & server verification.
 */

import { supabase } from '@/lib/supabase';

const E2EE_PREFIX = 'e2ee:v1:';
const PRIV_KEY_STORAGE_PREFIX = 'amplofy_e2ee_priv_v1_';
const PUB_KEY_STORAGE_PREFIX = 'amplofy_e2ee_pub_v1_';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function isEncryptedPayload(text?: string | null): boolean {
  return Boolean(text && text.startsWith(E2EE_PREFIX));
}

export function orderE2EEContext(buyerId: string, sellerId: string): string {
  return [buyerId, sellerId].sort().join(':');
}

/**
 * Ensures the signed-in user has an ECDH P-256 keypair on this device
 * and publishes the public JWK to profiles.e2ee_public_key.
 */
export async function ensureUserE2EEKeyPair(userId: string): Promise<JsonWebKey | null> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) return null;

  try {
    const privStorageKey = `${PRIV_KEY_STORAGE_PREFIX}${userId}`;
    const pubStorageKey = `${PUB_KEY_STORAGE_PREFIX}${userId}`;

    const existingPrivRaw = localStorage.getItem(privStorageKey);
    const existingPubRaw = localStorage.getItem(pubStorageKey);

    if (existingPrivRaw && existingPubRaw) {
      const pubJwk = JSON.parse(existingPubRaw) as JsonWebKey;
      // Ensure DB has the public key (non-blocking if already synced)
      void supabase
        .from('profiles')
        .update({ e2ee_public_key: pubJwk })
        .eq('id', userId);
      return pubJwk;
    }

    const keyPair = await window.crypto.subtle.generateKey(
      { name: 'ECDH', namedCurve: 'P-256' },
      true,
      ['deriveBits'],
    );

    const [privJwk, pubJwk] = await Promise.all([
      window.crypto.subtle.exportKey('jwk', keyPair.privateKey),
      window.crypto.subtle.exportKey('jwk', keyPair.publicKey),
    ]);

    localStorage.setItem(privStorageKey, JSON.stringify(privJwk));
    localStorage.setItem(pubStorageKey, JSON.stringify(pubJwk));

    await supabase
      .from('profiles')
      .update({ e2ee_public_key: pubJwk })
      .eq('id', userId);

    return pubJwk;
  } catch (err) {
    console.warn('E2EE keypair setup skipped:', err);
    return null;
  }
}

async function loadLocalPrivateKey(userId: string): Promise<CryptoKey | null> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) return null;
  const raw = localStorage.getItem(`${PRIV_KEY_STORAGE_PREFIX}${userId}`);
  if (!raw) return null;
  const jwk = JSON.parse(raw) as JsonWebKey;
  return window.crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    ['deriveBits'],
  );
}

async function deriveOrderAesKey(
  myUserId: string,
  peerPublicJwk: JsonWebKey,
  contextId: string,
): Promise<CryptoKey | null> {
  const privateKey = await loadLocalPrivateKey(myUserId);
  if (!privateKey) return null;

  const peerPublicKey = await window.crypto.subtle.importKey(
    'jwk',
    peerPublicJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  );

  const sharedBits = await window.crypto.subtle.deriveBits(
    { name: 'ECDH', public: peerPublicKey },
    privateKey,
    256,
  );

  const hkdfKey = await window.crypto.subtle.importKey(
    'raw',
    sharedBits,
    'HKDF',
    false,
    ['deriveKey'],
  );

  return window.crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: encoder.encode(`amplofy-order-e2ee-v1:${contextId}`),
      info: encoder.encode('order-messages-and-notes'),
    },
    hkdfKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/**
 * Encrypts plaintext for a counterparty using ECDH + HKDF-SHA256 + AES-256-GCM.
 * If peerPublicJwk is unavailable (e.g. recipient hasn't initialized E2EE yet),
 * falls back safely with { ciphertext: plaintext, isEncrypted: false }.
 */
export async function encryptOrderText(
  plaintext: string,
  myUserId: string,
  peerPublicJwk: JsonWebKey | null | undefined,
  contextId: string,
): Promise<{ ciphertext: string; isEncrypted: boolean }> {
  if (!plaintext.trim() || !peerPublicJwk || !window.crypto?.subtle) {
    return { ciphertext: plaintext, isEncrypted: false };
  }

  try {
    const aesKey = await deriveOrderAesKey(myUserId, peerPublicJwk, contextId);
    if (!aesKey) {
      return { ciphertext: plaintext, isEncrypted: false };
    }

    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const encryptedBuffer = await window.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      aesKey,
      encoder.encode(plaintext),
    );

    const payload = `${E2EE_PREFIX}${bytesToBase64(iv)}:${bytesToBase64(new Uint8Array(encryptedBuffer))}`;
    return { ciphertext: payload, isEncrypted: true };
  } catch (err) {
    console.warn('Order E2EE encryption fallback:', err);
    return { ciphertext: plaintext, isEncrypted: false };
  }
}

/**
 * Decrypts an `e2ee:v1:...` payload using the derived ECDH+HKDF AES-256-GCM key.
 */
export async function decryptOrderText(
  payload: string,
  myUserId: string,
  peerPublicJwk: JsonWebKey | null | undefined,
  contextId: string,
): Promise<string> {
  if (!isEncryptedPayload(payload)) return payload;
  if (!peerPublicJwk || !window.crypto?.subtle) {
    return '[Encrypted message — recipient key unavailable on this device]';
  }

  try {
    const stripped = payload.slice(E2EE_PREFIX.length);
    const [ivB64, ctB64] = stripped.split(':');
    if (!ivB64 || !ctB64) return payload;

    const aesKey = await deriveOrderAesKey(myUserId, peerPublicJwk, contextId);
    if (!aesKey) {
      return '[Encrypted message — private key not found on this device]';
    }

    const iv = base64ToBytes(ivB64);
    const ciphertext = base64ToBytes(ctB64);
    const decryptedBuffer = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      aesKey,
      ciphertext,
    );

    return decoder.decode(decryptedBuffer);
  } catch (err) {
    console.warn('Order E2EE decryption failed:', err);
    return '[Encrypted message — unable to decrypt on this device]';
  }
}

/**
 * Helper to fetch a user's published E2EE public key from profiles.
 */
export async function fetchUserPublicKey(userId: string): Promise<JsonWebKey | null> {
  if (!userId) return null;
  const { data } = await supabase
    .from('profiles')
    .select('e2ee_public_key')
    .eq('id', userId)
    .maybeSingle();
  return (data?.e2ee_public_key as JsonWebKey | null) ?? null;
}
