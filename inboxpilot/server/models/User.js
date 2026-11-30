const mongoose = require("mongoose");
const { encrypt, decrypt } = require("../utils/tokenCrypto");

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    name: {
      type: String,
      trim: true,
    },
    picture: {
      type: String,
    },
    gmail: {
      accessToken: { type: String },
      refreshToken: { type: String },
      expiryDate: { type: Number },
      scope: { type: String },
      connectedAt: { type: Date },
    },
    lastLogin: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// Encrypt tokens before saving
userSchema.pre("save", function () {
  if (this.isModified("gmail.accessToken") && this.gmail.accessToken) {
    this.gmail.accessToken = encrypt(this.gmail.accessToken);
  }
  if (this.isModified("gmail.refreshToken") && this.gmail.refreshToken) {
    this.gmail.refreshToken = encrypt(this.gmail.refreshToken);
  }
});

// Instance method to get decrypted tokens
userSchema.methods.getDecryptedTokens = function () {
  return {
    access_token: decrypt(this.gmail.accessToken),
    refresh_token: decrypt(this.gmail.refreshToken),
    expiry_date: this.gmail.expiryDate,
    scope: this.gmail.scope,
  };
};

// Static method to find or create user from Google OAuth
userSchema.statics.findOrCreateFromGoogle = async function (profile, tokens) {
  let user = await this.findOne({ email: profile.emailAddress });

  const updateData = {
    email: profile.emailAddress,
    lastLogin: new Date(),
    gmail: {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiryDate: tokens.expiry_date,
      scope: tokens.scope,
      connectedAt: new Date(),
    },
  };

  if (profile.name) updateData.name = profile.name;
  if (profile.picture) updateData.picture = profile.picture;

  if (user) {
    // Update existing user - set fields directly to trigger pre-save encryption
    user.gmail.accessToken = tokens.access_token;
    if (tokens.refresh_token) {
      user.gmail.refreshToken = tokens.refresh_token;
    }
    user.gmail.expiryDate = tokens.expiry_date;
    user.gmail.scope = tokens.scope;
    user.gmail.connectedAt = new Date();
    user.lastLogin = new Date();
    if (profile.name) user.name = profile.name;
    if (profile.picture) user.picture = profile.picture;
    await user.save();
  } else {
    user = await this.create(updateData);
  }

  return user;
};

module.exports = mongoose.model("User", userSchema);
