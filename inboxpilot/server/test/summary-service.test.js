const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { createSummaryService } = require("../services/summaryService");

function createFakeModel() {
  const records = [];

  return {
    records,
    async findOne(query) {
      return (
        records.find(
          (doc) =>
            String(doc.user) === String(query.user) &&
            doc.gmailMessageId === query.gmailMessageId
        ) || null
      );
    },
    async create(data) {
      const duplicate = records.find(
        (doc) =>
          String(doc.user) === String(data.user) &&
          doc.gmailMessageId === data.gmailMessageId
      );
      if (duplicate) {
        const err = new Error("Duplicate key");
        err.code = 11000;
        throw err;
      }
      const saved = {
        _id: `rec_${records.length + 1}`,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...data,
      };
      records.push(saved);
      return saved;
    },
  };
}

describe("createSummaryService", () => {
  it("computes once, saves, and returns summary fields on first call", async () => {
    const model = createFakeModel();
    const { getOrCreateSummary } = createSummaryService(model);
    let computeCalls = 0;

    const result = await getOrCreateSummary("user-a", "msg-1", async () => {
      computeCalls += 1;
      return {
        summary: "Quarterly budget approved.",
        keyPoints: ["Budget signed off", "Q2 kickoff Monday"],
        sentiment: "positive",
      };
    });

    assert.equal(computeCalls, 1);
    assert.equal(model.records.length, 1);
    assert.deepEqual(result, {
      summary: "Quarterly budget approved.",
      keyPoints: ["Budget signed off", "Q2 kickoff Monday"],
      sentiment: "positive",
    });
  });

  it("reuses the saved summary on subsequent calls without recomputing", async () => {
    const model = createFakeModel();
    const { getOrCreateSummary } = createSummaryService(model);
    let computeCalls = 0;

    const compute = async () => {
      computeCalls += 1;
      return {
        summary: "First run summary.",
        keyPoints: ["Point A"],
        sentiment: "neutral",
      };
    };

    const first = await getOrCreateSummary("user-a", "msg-1", compute);
    const second = await getOrCreateSummary("user-a", "msg-1", compute);

    assert.equal(computeCalls, 1);
    assert.equal(model.records.length, 1);
    assert.deepEqual(second, first);
  });

  it("isolates summaries across different user accounts for the same gmailMessageId", async () => {
    const model = createFakeModel();
    const { getOrCreateSummary } = createSummaryService(model);
    let computeCalls = 0;

    const resA = await getOrCreateSummary("user-a", "shared-msg", async () => {
      computeCalls += 1;
      return {
        summary: "Summary for account A",
        keyPoints: ["A1"],
        sentiment: "neutral",
      };
    });

    const resB = await getOrCreateSummary("user-b", "shared-msg", async () => {
      computeCalls += 1;
      return {
        summary: "Summary for account B",
        keyPoints: ["B1"],
        sentiment: "urgent",
      };
    });

    assert.equal(computeCalls, 2);
    assert.equal(model.records.length, 2);
    assert.equal(resA.summary, "Summary for account A");
    assert.equal(resB.summary, "Summary for account B");

    const resAAgain = await getOrCreateSummary("user-a", "shared-msg", async () => {
      computeCalls += 1;
      return { summary: "Should not run", keyPoints: [], sentiment: "neutral" };
    });
    assert.equal(computeCalls, 2);
    assert.deepEqual(resAAgain, resA);
  });

  it("returns null and saves nothing when compute returns null, allowing later recompute", async () => {
    const model = createFakeModel();
    const { getOrCreateSummary } = createSummaryService(model);
    let computeCalls = 0;

    const first = await getOrCreateSummary("user-a", "empty-msg", async () => {
      computeCalls += 1;
      return null;
    });

    assert.equal(first, null);
    assert.equal(model.records.length, 0);

    const second = await getOrCreateSummary("user-a", "empty-msg", async () => {
      computeCalls += 1;
      return {
        summary: "Now available.",
        keyPoints: ["Body loaded"],
        sentiment: "neutral",
      };
    });

    assert.equal(computeCalls, 2);
    assert.equal(model.records.length, 1);
    assert.deepEqual(second, {
      summary: "Now available.",
      keyPoints: ["Body loaded"],
      sentiment: "neutral",
    });
  });

  it("propagates errors thrown by compute and saves nothing", async () => {
    const model = createFakeModel();
    const { getOrCreateSummary } = createSummaryService(model);

    await assert.rejects(
      () =>
        getOrCreateSummary("user-a", "err-msg", async () => {
          throw new Error("GEMINI_API_KEY is not configured.");
        }),
      /GEMINI_API_KEY is not configured\./
    );

    assert.equal(model.records.length, 0);
  });

  it("returns the existing record if create hits a duplicate-key race (code 11000)", async () => {
    const base = createFakeModel();
    let findCount = 0;
    const racingModel = {
      async findOne(query) {
        findCount += 1;
        if (findCount === 1) {
          return null;
        }
        return base.findOne(query);
      },
      async create(data) {
        await base.create({
          user: data.user,
          gmailMessageId: data.gmailMessageId,
          summary: "Winner summary",
          keyPoints: ["Winner point"],
          sentiment: "positive",
        });
        const err = new Error("E11000 duplicate key error");
        err.code = 11000;
        throw err;
      },
    };

    const { getOrCreateSummary } = createSummaryService(racingModel);
    const result = await getOrCreateSummary("user-a", "race-msg", async () => ({
      summary: "Loser summary",
      keyPoints: ["Loser point"],
      sentiment: "neutral",
    }));

    assert.deepEqual(result, {
      summary: "Winner summary",
      keyPoints: ["Winner point"],
      sentiment: "positive",
    });
  });
});
