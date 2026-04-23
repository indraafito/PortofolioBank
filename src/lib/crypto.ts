/**
 * End-to-End Encryption for messages.
 *
 * Per-user RSA-OAEP keypair (2048-bit). Public key stored on profile.
 * Private key stored in IndexedDB (non-extractable preferred), cached in memory for the session.
 *
 * Each message:
 *   - encrypted with a fresh AES-GCM key
 *   - that AES key is wrapped twice (for sender + recipient public keys)
 *   - stored as base64 JSON in `ciphertext_for_sender` / `ciphertext_for_recipient`
 *
 * The server NEVER sees plaintext or symmetric key.
 */

const DB_NAME = "portobank-e2ee";
const STORE = "keys";
const PRIV_KEY_ID = "self-private";

const subtle = () => {
  if (typeof crypto === "undefined" || !crypto.subtle) {
    throw new Error("Web Crypto API not available in this environment");
  }
  return crypto.subtle;
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const r = tx.objectStore(STORE).get(key);
    r.onsuccess = () => resolve((r.result as T) ?? null);
    r.onerror = () => reject(r.error);
  });
}

async function idbSet(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbDel(key: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

const RSA_ALGO: RsaHashedKeyGenParams = {
  name: "RSA-OAEP",
  modulusLength: 2048,
  publicExponent: new Uint8Array([1, 0, 1]),
  hash: "SHA-256",
};

const AES_PARAMS = { name: "AES-GCM", length: 256 } as const;

function bufToB64(buf: ArrayBuffer | Uint8Array): string {
  const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
  return btoa(s);
}

function b64ToBuf(b64: string): ArrayBuffer {
  const s = atob(b64);
  const buf = new ArrayBuffer(s.length);
  const u = new Uint8Array(buf);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return buf;
}

let memoizedPrivateKey: CryptoKey | null = null;

export async function ensureKeypair(): Promise<{ publicKeyJwk: string }> {
  let stored = await idbGet<{ privateJwk: JsonWebKey; publicJwk: JsonWebKey }>(PRIV_KEY_ID);
  if (!stored) {
    const pair = await subtle().generateKey(RSA_ALGO, true, ["encrypt", "decrypt"]);
    const privateJwk = await subtle().exportKey("jwk", pair.privateKey);
    const publicJwk = await subtle().exportKey("jwk", pair.publicKey);
    stored = { privateJwk, publicJwk };
    await idbSet(PRIV_KEY_ID, stored);
    memoizedPrivateKey = pair.privateKey;
  }
  return { publicKeyJwk: JSON.stringify(stored.publicJwk) };
}

export async function getPrivateKey(): Promise<CryptoKey> {
  if (memoizedPrivateKey) return memoizedPrivateKey;
  const stored = await idbGet<{ privateJwk: JsonWebKey }>(PRIV_KEY_ID);
  if (!stored) throw new Error("No private key found. Initialize encryption first.");
  memoizedPrivateKey = await subtle().importKey(
    "jwk",
    stored.privateJwk,
    { name: "RSA-OAEP", hash: "SHA-256" },
    true,
    ["decrypt"],
  );
  return memoizedPrivateKey;
}

export async function clearLocalKey() {
  memoizedPrivateKey = null;
  await idbDel(PRIV_KEY_ID);
}

async function importPublicKey(publicKeyJwkStr: string): Promise<CryptoKey> {
  const jwk = JSON.parse(publicKeyJwkStr) as JsonWebKey;
  return subtle().importKey("jwk", jwk, { name: "RSA-OAEP", hash: "SHA-256" }, false, ["encrypt"]);
}

interface EnvelopeJson {
  k: string; // wrapped AES key (base64)
  iv: string; // base64
  c: string; // ciphertext base64
}

async function buildEnvelope(plaintext: string, recipientPubJwk: string): Promise<string> {
  const aesKey = await subtle().generateKey(AES_PARAMS, true, ["encrypt", "decrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await subtle().encrypt(
    { name: "AES-GCM", iv },
    aesKey,
    new TextEncoder().encode(plaintext),
  );
  const rawAes = await subtle().exportKey("raw", aesKey);
  const recipientKey = await importPublicKey(recipientPubJwk);
  const wrapped = await subtle().encrypt({ name: "RSA-OAEP" }, recipientKey, rawAes);
  const env: EnvelopeJson = { k: bufToB64(wrapped), iv: bufToB64(iv), c: bufToB64(ct) };
  return JSON.stringify(env);
}

export async function encryptMessage(
  plaintext: string,
  recipientPubJwk: string,
  senderPubJwk: string,
): Promise<{ ciphertext_for_sender: string; ciphertext_for_recipient: string }> {
  const [forRecipient, forSender] = await Promise.all([
    buildEnvelope(plaintext, recipientPubJwk),
    buildEnvelope(plaintext, senderPubJwk),
  ]);
  return { ciphertext_for_sender: forSender, ciphertext_for_recipient: forRecipient };
}

export async function decryptEnvelope(envJson: string): Promise<string> {
  const env = JSON.parse(envJson) as EnvelopeJson;
  const priv = await getPrivateKey();
  const rawAes = await subtle().decrypt({ name: "RSA-OAEP" }, priv, b64ToBuf(env.k));
  const aesKey = await subtle().importKey("raw", rawAes, AES_PARAMS, false, ["decrypt"]);
  const pt = await subtle().decrypt({ name: "AES-GCM", iv: b64ToBuf(env.iv) }, aesKey, b64ToBuf(env.c));
  return new TextDecoder().decode(pt);
}
