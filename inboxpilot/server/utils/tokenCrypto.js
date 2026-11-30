const crypto = require("crypto");

function getSecret() {
  return process.env.TOKEN_ENCRYPTION_KEY || process.env.JWT_SECRET;
}

/**
 * Encrypt a plaintext token using AES-256-GCM with a random salt and IV.
 * Output format: v2:<saltHex>:<ivHex>:<tagHex>:<cipherHex>
 */
function encrypt(text) {
  if (!text) return null;

  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(getSecret(), salt, 32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);

  let encrypted = cipher.update(text, "utf8", "hex");
  encrypted += cipher.final("hex");
  const tag = cipher.getAuthTag();

  return `v2:${salt.toString("hex")}:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted}`;
}

/**
 * Decrypt either the v2 AES-256-GCM format or legacy AES-256-CBC format.
 */
function decrypt(stored) {
  if (!stored) return null;

  if (stored.startsWith("v2:")) {
    const parts = stored.split(":");
    if (parts.length !== 5) {
      throw new Error("Invalid v2 encrypted token format.");
    }
    const [, saltHex, ivHex, tagHex, cipherHex] = parts;
    const key = crypto.scryptSync(getSecret(), Buffer.from(saltHex, "hex"), 32);
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivHex, "hex"));
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));

    let decrypted = decipher.update(cipherHex, "hex", "utf8");
    decrypted += decipher.final("utf8");
    return decrypted;
  }

  // Legacy AES-256-CBC format (<ivHex>:<cipherHex> with static "salt")
  const key = crypto.scryptSync(getSecret(), "salt", 32);
  const [ivHex, encrypted] = stored.split(":");
  const iv = Buffer.from(ivHex, "hex");
  const decipher = crypto.createDecipheriv("aes-256-cbc", key, iv);

  let decrypted = decipher.update(encrypted, "hex", "utf8");
  decrypted += decipher.final("utf8");
  return decrypted;
}

module.exports = { encrypt, decrypt };
