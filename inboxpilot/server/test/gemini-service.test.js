const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const {
  buildClientOptions,
  parseJSON,
  validateSummaryResult,
  validateTasksResult,
  truncateBody,
  withRetry,
  withTimeout,
} = require("../services/geminiService");

describe("geminiService helpers", () => {
  it("validateSummaryResult accepts valid summaries and rejects invalid ones with expected prefix", () => {
    const valid = {
      summary: "Project review scheduled for Tuesday.",
      keyPoints: ["Review slides", "Confirm attendees"],
      sentiment: "neutral",
    };
    assert.deepEqual(validateSummaryResult(valid), valid);

    const invalidCases = [
      { ...valid, summary: "" },
      { ...valid, summary: undefined },
      { ...valid, keyPoints: "not-an-array" },
      { ...valid, keyPoints: ["ok", 42] },
      { ...valid, sentiment: "excited" },
    ];

    for (const invalid of invalidCases) {
      assert.throws(
        () => validateSummaryResult(invalid),
        (err) => err instanceof Error && err.message.startsWith("Failed to parse AI response")
      );
    }
  });

  it("validateTasksResult accepts valid tasks, normalizes missing deadline to null, and rejects invalid shapes", () => {
    const valid = validateTasksResult({
      tasks: [
        { task: "Send budget", deadline: "Friday", priority: "high" },
        { task: "Follow up", priority: "low" },
      ],
    });

    assert.deepEqual(valid, {
      tasks: [
        { task: "Send budget", deadline: "Friday", priority: "high" },
        { task: "Follow up", deadline: null, priority: "low" },
      ],
    });

    assert.throws(
      () => validateTasksResult({ tasks: "none" }),
      (err) => err instanceof Error && err.message.startsWith("Failed to parse AI response")
    );

    assert.throws(
      () =>
        validateTasksResult({
          tasks: [{ task: "   ", deadline: null, priority: "medium" }],
        }),
      (err) => err instanceof Error && err.message.startsWith("Failed to parse AI response")
    );
  });

  it("truncateBody leaves short bodies unchanged and caps bodies longer than 20000 chars", () => {
    const shortBody = "Hello team, quick update.";
    assert.equal(truncateBody(shortBody), shortBody);

    const longBody = "a".repeat(25000);
    const truncated = truncateBody(longBody);
    assert.equal(truncated.length, 20000);
    assert.equal(truncated, "a".repeat(20000));
  });

  it("parseJSON parses JSON wrapped in ```json fences", () => {
    const fenced = '```json\n{"summary":"Done","keyPoints":["A"],"sentiment":"positive"}\n```';
    assert.deepEqual(parseJSON(fenced), {
      summary: "Done",
      keyPoints: ["A"],
      sentiment: "positive",
    });
  });

  it("withRetry retries once on 429 rate limits and does not retry non-429 errors", async () => {
    let callsSuccess = 0;
    const recovered = await withRetry(async () => {
      callsSuccess += 1;
      if (callsSuccess === 1) {
        const err = new Error("Too many requests");
        err.status = 429;
        throw err;
      }
      return "ok";
    });
    assert.equal(recovered, "ok");
    assert.equal(callsSuccess, 2);

    let callsFailTwice = 0;
    await assert.rejects(
      () =>
        withRetry(async () => {
          callsFailTwice += 1;
          const err = new Error("429 RESOURCE_EXHAUSTED");
          err.status = 429;
          throw err;
        }),
      /429/
    );
    assert.equal(callsFailTwice, 2);

    let callsNonRetry = 0;
    await assert.rejects(
      () =>
        withRetry(async () => {
          callsNonRetry += 1;
          throw new Error("Bad request");
        }),
      /Bad request/
    );
    assert.equal(callsNonRetry, 1);
  });

  it("withTimeout resolves fast calls and rejects stalled calls with a timeout error", async () => {
    const fast = await withTimeout(async () => "done", 100);
    assert.equal(fast, "done");

    await assert.rejects(
      () => withTimeout(() => new Promise(() => {}), 10),
      /timed out/i
    );
  });

  it("buildClientOptions configures apiKey and v1beta apiVersion", () => {
    const options = buildClientOptions("test-key");
    assert.equal(options.apiKey, "test-key");
    assert.equal(options.httpOptions.apiVersion, "v1beta");
  });
});
