const mongoose = require("mongoose");

const summarySchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    gmailMessageId: {
      type: String,
      required: true,
    },
    summary: {
      type: String,
      required: true,
    },
    keyPoints: {
      type: [String],
      default: [],
    },
    sentiment: {
      type: String,
    },
  },
  {
    timestamps: true,
  }
);

summarySchema.index({ user: 1, gmailMessageId: 1 }, { unique: true });

module.exports = mongoose.model("Summary", summarySchema);
