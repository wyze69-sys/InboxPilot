process.env.TOKEN_ENCRYPTION_KEY = "test-encryption-secret";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

const { encrypt, decrypt } = require("../utils/tokenCrypto");

describe("tokenCrypto", () => {
  it("encrypts with v2 AES-256-GCM format and decrypts back to plaintext", () => {
    const plaintext = "a-refresh-token-value";
    const stored = encrypt(plaintext);

    assert.ok(stored.startsWith("v2:"));
    assert.ok(!stored.includes(plaintext));
    assert.equal(decrypt(stored), plaintext);
  });

  it("produces unique ciphertexts for identical plaintexts using random salt and IV", () => {
    const plaintext = "same-secret-token";
    const first = encrypt(plaintext);
    const second = encrypt(plaintext);

    assert.notEqual(first, second);
    assert.equal(decrypt(first), plaintext);
    assert.equal(decrypt(second), plaintext);
  });

  it("decrypts legacy AES-256-CBC tokens encrypted with static salt", () => {
    const plaintext = "legacy-access-token";
    const key = crypto.scryptSync("test-encryption-secret", "salt", 32);
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv("aes-256-cbc", key, iv);
    let encrypted = cipher.update(plaintext, "utf8", "hex");
    encrypted += cipher.final("hex");
    const legacyStored = `${iv.toString("hex")}:${encrypted}`;

    assert.equal(decrypt(legacyStored), plaintext);
  });

  it("throws when v2 ciphertext is tampered with", () => {
    const stored = encrypt("sensitive-refresh-token");
    const parts = stored.split(":");
    const firstChar = parts[4][0];
    parts[4] = (firstChar === "a" ? "b" : "a") + parts[4].slice(1);
    const tampered = parts.join(":");

    assert.throws(() => decrypt(tampered));
  });

  it("returns null for null inputs", () => {
    assert.equal(encrypt(null), null);
    assert.equal(decrypt(null), null);
  });
});
