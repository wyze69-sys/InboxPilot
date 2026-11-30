const Summary = require("../models/Summary");

/**
 * Pick only the public summary fields expected by API callers.
 */
function toSummaryDTO(record) {
  return {
    summary: record.summary,
    keyPoints: Array.isArray(record.keyPoints) ? record.keyPoints : [],
    sentiment: record.sentiment,
  };
}

/**
 * Create a summary persistence service backed by the given model.
 * @param {Object} model - Mongoose Summary model (or compatible test double)
 */
function createSummaryService(model) {
  /**
   * Return an existing per-user summary or compute, persist, and return a new one.
   */
  async function getOrCreateSummary(userId, gmailMessageId, compute) {
    const existing = await model.findOne({ user: userId, gmailMessageId });
    if (existing) {
      return toSummaryDTO(existing);
    }

    const computed = await compute();
    if (!computed) {
      return null;
    }

    try {
      const saved = await model.create({
        user: userId,
        gmailMessageId,
        summary: computed.summary,
        keyPoints: computed.keyPoints || [],
        sentiment: computed.sentiment,
      });
      return toSummaryDTO(saved);
    } catch (error) {
      if (error && error.code === 11000) {
        const raced = await model.findOne({ user: userId, gmailMessageId });
        if (raced) {
          return toSummaryDTO(raced);
        }
      }
      throw error;
    }
  }

  return { getOrCreateSummary };
}

const { getOrCreateSummary } = createSummaryService(Summary);

module.exports = { createSummaryService, getOrCreateSummary };
