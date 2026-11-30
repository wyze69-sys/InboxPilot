const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { parseRawMessage } = require("../services/gmailService");

const FIXTURES_DIR = path.join(__dirname, "fixtures");
const DEFAULT_META = {
  id: "m1",
  threadId: "t1",
  labelIds: ["INBOX", "UNREAD"],
};

function loadRawFixture(filename) {
  const bytes = fs.readFileSync(path.join(FIXTURES_DIR, filename));
  return bytes.toString("base64url");
}

describe("parseRawMessage", () => {
  it("decodes UTF-8 quoted-printable characters, equals signs, and soft line breaks", async () => {
    const raw = loadRawFixture("qp-utf8.eml");
    const result = await parseRawMessage(raw, DEFAULT_META);

    assert.equal(result.id, "m1");
    assert.equal(result.threadId, "t1");
    assert.equal(result.snippet, "");
    assert.equal(result.from, '"Alice" <alice@example.com>');
    assert.equal(result.to, '"Bob" <bob@example.com>');
    assert.equal(result.subject, "Quoted-printable check");
    assert.equal(result.date, "Mon, 15 Jan 2024 09:30:00 +0000");
    assert.deepEqual(result.labelIds, ["INBOX", "UNREAD"]);
    assert.equal(result.isUnread, true);

    assert.ok(result.body.includes("Here\u2019s the equation: x = 42."));
    assert.ok(result.body.includes("soft line break cleanly."));
    assert.ok(!result.body.includes("=E2"));
    assert.ok(!result.body.includes("=3D"));
  });

  it("decodes windows-1252 base64 curly quotes, accented letters, and euro sign", async () => {
    const raw = loadRawFixture("win1252-base64.eml");
    const result = await parseRawMessage(raw, DEFAULT_META);

    assert.equal(result.body, "\u201CIt\u2019s a caf\u00E9 for \u20AC5.\u201D");
  });

  it("extracts readable text from html-only multipart/alternative with entities and paragraph breaks", async () => {
    const raw = loadRawFixture("html-only.eml");
    const result = await parseRawMessage(raw, DEFAULT_META);

    assert.ok(result.body.includes("First paragraph\u2019s note \u2019 update \u2014 R&D."));
    assert.match(result.body, /Second paragraph\s+details here\./);
    assert.ok(!result.body.includes("&rsquo;"));
    assert.ok(!result.body.includes("&#"));
    assert.ok(!result.body.includes("&nbsp;"));
    assert.ok(!result.body.includes("&amp;"));
    assert.match(result.body, /\r?\n\r?\n/);
  });

  it("extracts the alternative body and excludes text/plain attachments in nested multipart/mixed", async () => {
    const raw = loadRawFixture("nested-mixed.eml");
    const result = await parseRawMessage(raw, DEFAULT_META);

    assert.ok(result.body.includes("PRIMARY_BODY_MARKER: Please review the quarterly summary."));
    assert.ok(!result.body.includes("ATTACHMENT_MARKER"));
  });

  it("preserves emojis and literal equals/entity sequences in plain UTF-8 text", async () => {
    const raw = loadRawFixture("plain-utf8.eml");
    const result = await parseRawMessage(raw, DEFAULT_META);

    assert.equal(result.body, "Launch ready \uD83D\uDE80 Keep A=B &amp; untouched.");
  });

  it("returns empty body with metadata when sizeEstimate exceeds 10,000,000", async () => {
    const raw = loadRawFixture("plain-utf8.eml");
    const result = await parseRawMessage(raw, {
      ...DEFAULT_META,
      sizeEstimate: 10_000_001,
    });

    assert.deepEqual(result, {
      id: "m1",
      threadId: "t1",
      snippet: "",
      from: "",
      to: "",
      subject: "",
      date: "",
      labelIds: ["INBOX", "UNREAD"],
      isUnread: true,
      body: "",
    });
  });
});
