import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

/**
 * Real Web Crypto API E2EE tests matching src/lib/e2ee.ts
 * (ECDH P-256 + HKDF-SHA256 + AES-256-GCM).
 * Runs natively in Node 26 using globalThis.crypto.subtle.
 */

const E2EE_PREFIX = 'e2ee:v1:';
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytesToBase64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64');
}

function base64ToBytes(b64: string): Uint8Array {
  return new Uint8Array(Buffer.from(b64, 'base64'));
}

function orderE2EEContext(buyerId: string, sellerId: string): string {
  return [buyerId, sellerId].sort().join(':');
}

async function generateEcdhKeyPair() {
  const kp = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits'],
  );
  return {
    privateKey: kp.privateKey,
    publicKey: kp.publicKey,
    pubJwk: await crypto.subtle.exportKey('jwk', kp.publicKey),
    privJwk: await crypto.subtle.exportKey('jwk', kp.privateKey),
  };
}

async function deriveSharedAesKey(
  myPrivJwk: JsonWebKey,
  peerPubJwk: JsonWebKey,
  contextId: string,
): Promise<CryptoKey> {
  const privKey = await crypto.subtle.importKey(
    'jwk',
    myPrivJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    ['deriveBits'],
  );
  const pubKey = await crypto.subtle.importKey(
    'jwk',
    peerPubJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  );
  const sharedBits = await crypto.subtle.deriveBits(
    { name: 'ECDH', public: pubKey },
    privKey,
    256,
  );
  const hkdfKey = await crypto.subtle.importKey('raw', sharedBits, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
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

async function encryptOrderText(
  plaintext: string,
  myPrivJwk: JsonWebKey,
  peerPubJwk: JsonWebKey,
  contextId: string,
): Promise<string> {
  const key = await deriveSharedAesKey(myPrivJwk, peerPubJwk, contextId);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(plaintext));
  return `${E2EE_PREFIX}${bytesToBase64(iv)}:${bytesToBase64(new Uint8Array(ct))}`;
}

async function decryptOrderText(
  payload: string,
  myPrivJwk: JsonWebKey,
  peerPubJwk: JsonWebKey,
  contextId: string,
): Promise<string> {
  assert.ok(payload.startsWith(E2EE_PREFIX), 'Payload must start with e2ee:v1:');
  const [ivB64, ctB64] = payload.slice(E2EE_PREFIX.length).split(':');
  const key = await deriveSharedAesKey(myPrivJwk, peerPubJwk, contextId);
  const pt = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(ivB64) },
    key,
    base64ToBytes(ctB64),
  );
  return decoder.decode(pt);
}

describe('Order Messages & Notes E2EE (ECDH P-256 + HKDF-SHA256 + AES-256-GCM)', () => {
  const buyerId = '00000000-0000-4000-a000-000000000001';
  const sellerId = '00000000-0000-4000-a000-000000000002';

  it('encrypts from buyer and decrypts accurately on seller device', async () => {
    const buyer = await generateEcdhKeyPair();
    const seller = await generateEcdhKeyPair();
    const ctx = orderE2EEContext(buyerId, sellerId);

    const secretBrief = 'Build landing page for our campus hackathon. Figma password: BlueTiger#99';
    const ciphertext = await encryptOrderText(secretBrief, buyer.privJwk, seller.pubJwk, ctx);

    assert.ok(ciphertext.startsWith('e2ee:v1:'));
    assert.equal(ciphertext.includes('BlueTiger'), false, 'Ciphertext must not leak plaintext');

    const decryptedBySeller = await decryptOrderText(ciphertext, seller.privJwk, buyer.pubJwk, ctx);
    assert.equal(decryptedBySeller, secretBrief);

    // Buyer can also decrypt their own sent message using their private key + seller's public key
    const decryptedByBuyer = await decryptOrderText(ciphertext, buyer.privJwk, seller.pubJwk, ctx);
    assert.equal(decryptedByBuyer, secretBrief);
  });

  it('produces unique ciphertexts for identical plaintexts (fresh random 12-byte IV)', async () => {
    const buyer = await generateEcdhKeyPair();
    const seller = await generateEcdhKeyPair();
    const ctx = orderE2EEContext(buyerId, sellerId);

    const c1 = await encryptOrderText('Same note twice', buyer.privJwk, seller.pubJwk, ctx);
    const c2 = await encryptOrderText('Same note twice', buyer.privJwk, seller.pubJwk, ctx);
    assert.notEqual(c1, c2);
  });

  it('blocks a third-party eavesdropper from decrypting order notes', async () => {
    const buyer = await generateEcdhKeyPair();
    const seller = await generateEcdhKeyPair();
    const attacker = await generateEcdhKeyPair();
    const ctx = orderE2EEContext(buyerId, sellerId);

    const ciphertext = await encryptOrderText('Confidential requirements', buyer.privJwk, seller.pubJwk, ctx);

    await assert.rejects(
      () => decryptOrderText(ciphertext, attacker.privJwk, buyer.pubJwk, ctx),
      'Attacker private key must fail AES-GCM decryption',
    );
  });

  it('rejects tampered ciphertext via AES-GCM authentication tag', async () => {
    const buyer = await generateEcdhKeyPair();
    const seller = await generateEcdhKeyPair();
    const ctx = orderE2EEContext(buyerId, sellerId);

    const ciphertext = await encryptOrderText('Deliver by Friday 5pm', buyer.privJwk, seller.pubJwk, ctx);
    const [prefix, version, ivB64, ctB64] = ciphertext.split(':');
    const ctBytes = base64ToBytes(ctB64);
    ctBytes[0] ^= 0xff; // flip a bit
    const tampered = `${prefix}:${version}:${ivB64}:${bytesToBase64(ctBytes)}`;

    await assert.rejects(
      () => decryptOrderText(tampered, seller.privJwk, buyer.pubJwk, ctx),
      'Tampered ciphertext must fail authentication check',
    );
  });

  it('fails decryption if order context (HKDF salt) mismatches', async () => {
    const buyer = await generateEcdhKeyPair();
    const seller = await generateEcdhKeyPair();

    const ciphertext = await encryptOrderText(
      'Private order brief',
      buyer.privJwk,
      seller.pubJwk,
      orderE2EEContext(buyerId, sellerId),
    );

    await assert.rejects(
      () => decryptOrderText(ciphertext, seller.privJwk, buyer.pubJwk, 'wrong-context-salt'),
    );
  });
});
