const mongoose = require("mongoose");

const taskSchema = new mongoose.Schema(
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
    title: {
      type: String,
      required: true,
    },
    deadline: {
      type: String,
      default: null,
    },
    priority: {
      type: String,
      enum: ["high", "medium", "low"],
      default: "medium",
    },
    done: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

taskSchema.index({ user: 1, gmailMessageId: 1 });

module.exports = mongoose.model("Task", taskSchema);
