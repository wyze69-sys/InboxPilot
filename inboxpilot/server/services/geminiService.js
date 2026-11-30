const { GoogleGenAI, Type } = require("@google/genai");

const DEFAULT_MODEL = "gemini-2.5-flash";
const MAX_BODY_CHARS = 20000;
const REQUEST_TIMEOUT_MS = 30000;
const RETRY_DELAY_MS = 1000;
const ALLOWED_SENTIMENTS = new Set(["positive", "negative", "neutral", "urgent"]);

const SUMMARY_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING },
    keyPoints: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    sentiment: {
      type: Type.STRING,
      format: "enum",
      enum: ["positive", "negative", "neutral", "urgent"],
    },
  },
  required: ["summary", "keyPoints", "sentiment"],
};

const TASKS_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    tasks: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          task: { type: Type.STRING },
          deadline: { type: Type.STRING, nullable: true },
          priority: { type: Type.STRING },
        },
        required: ["task", "deadline", "priority"],
      },
    },
  },
  required: ["tasks"],
};

/**
 * Build options for the Gemini client configured to use the v1beta API.
 */
function buildClientOptions(apiKey) {
  return { apiKey, httpOptions: { apiVersion: "v1beta" } };
}

/**
 * Initialize the Gemini client.
 */
function getClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }
  return new GoogleGenAI(buildClientOptions(apiKey));
}

function getModelName() {
  return process.env.GEMINI_MODEL || DEFAULT_MODEL;
}

/**
 * Cap the email body length sent to the model.
 */
function truncateBody(body) {
  if (typeof body !== "string") {
    return "";
  }
  if (body.length <= MAX_BODY_CHARS) {
    return body;
  }
  return body.slice(0, MAX_BODY_CHARS);
}

/**
 * Run an async function with a timeout.
 */
function withTimeout(fn, ms) {
  let timerId;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      reject(new Error(`AI request timed out after ${ms}ms.`));
    }, ms);
  });

  return Promise.race([Promise.resolve().then(() => fn()), timeoutPromise]).finally(() => {
    clearTimeout(timerId);
  });
}

/**
 * Detect Gemini API rate-limit errors.
 */
function isRateLimitError(error) {
  if (!error) return false;
  if (error.status === 429) return true;
  const message = typeof error.message === "string" ? error.message : "";
  return message.includes("429") || message.includes("RESOURCE_EXHAUSTED");
}

function isTimeoutError(error) {
  if (!error) return false;
  const message = typeof error.message === "string" ? error.message : "";
  return message.toLowerCase().includes("timed out");
}

/**
 * Run fn(), retrying once after ~1s on rate-limit or timeout errors.
 */
async function withRetry(fn) {
  try {
    return await fn();
  } catch (error) {
    if (!isRateLimitError(error) && !isTimeoutError(error)) {
      throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    return fn();
  }
}

/**
 * Validate parsed summary JSON against the expected shape.
 */
function validateSummaryResult(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Failed to parse AI response: summary result must be an object.");
  }
  if (typeof value.summary !== "string" || value.summary.trim().length === 0) {
    throw new Error("Failed to parse AI response: summary must be a non-empty string.");
  }
  if (
    !Array.isArray(value.keyPoints) ||
    !value.keyPoints.every((point) => typeof point === "string")
  ) {
    throw new Error("Failed to parse AI response: keyPoints must be an array of strings.");
  }
  if (typeof value.sentiment !== "string" || !ALLOWED_SENTIMENTS.has(value.sentiment)) {
    throw new Error("Failed to parse AI response: sentiment is invalid.");
  }
  return value;
}

/**
 * Validate parsed task-extraction JSON against the expected shape.
 */
function validateTasksResult(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Failed to parse AI response: tasks result must be an object.");
  }
  if (!Array.isArray(value.tasks)) {
    throw new Error("Failed to parse AI response: tasks must be an array.");
  }

  const normalizedTasks = value.tasks.map((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error("Failed to parse AI response: each task item must be an object.");
    }
    if (typeof item.task !== "string" || item.task.trim().length === 0) {
      throw new Error("Failed to parse AI response: task must be a non-empty string.");
    }

    const deadline = item.deadline === undefined ? null : item.deadline;
    if (deadline !== null && typeof deadline !== "string") {
      throw new Error("Failed to parse AI response: deadline must be a string or null.");
    }
    if (typeof item.priority !== "string") {
      throw new Error("Failed to parse AI response: priority must be a string.");
    }

    return {
      ...item,
      deadline,
    };
  });

  return {
    ...value,
    tasks: normalizedTasks,
  };
}

/**
 * Summarize an email body.
 * Returns structured JSON: { summary, keyPoints, sentiment }
 */
async function summarizeEmail(emailBody, subject) {
  const ai = getClient();
  const cappedBody = truncateBody(emailBody);

  const prompt = `You are an email summarization assistant. Summarize the following email concisely.

Rules:
- Only use information explicitly present in the email. Do not invent or assume details.
- Keep the summary factual and brief (2-4 sentences).
- Identify 1-5 key points as a list.
- Assess the overall sentiment as one of: positive, negative, neutral, urgent.

Email Subject: ${subject || "(no subject)"}

Email Body:
${cappedBody}

Respond ONLY with valid JSON in this exact format (no markdown, no code fences):
{
  "summary": "Brief 2-4 sentence summary",
  "keyPoints": ["point 1", "point 2"],
  "sentiment": "positive|negative|neutral|urgent"
}`;

  const response = await withRetry(() =>
    withTimeout(
      () =>
        ai.models.generateContent({
          model: getModelName(),
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            responseSchema: SUMMARY_SCHEMA,
          },
        }),
      REQUEST_TIMEOUT_MS
    )
  );
  const text = (response.text || "").trim();
  return validateSummaryResult(parseJSON(text));
}

/**
 * Extract tasks, deadlines, and priorities from an email.
 * Returns structured JSON: { tasks: [{ task, deadline, priority }] }
 */
async function extractTasks(emailBody, subject) {
  const ai = getClient();
  const cappedBody = truncateBody(emailBody);

  const prompt = `You are a task extraction assistant. Extract actionable tasks from the following email.

Rules:
- Only extract tasks that are explicitly mentioned or clearly implied in the email.
- Do not invent tasks that are not present in the email content.
- For each task, identify a deadline if one is mentioned (otherwise use null).
- Assign priority: high, medium, or low based on language urgency.
- If no tasks are found, return an empty tasks array.

Email Subject: ${subject || "(no subject)"}

Email Body:
${cappedBody}

Respond ONLY with valid JSON in this exact format (no markdown, no code fences):
{
  "tasks": [
    {
      "task": "Description of the task",
      "deadline": "deadline if mentioned or null",
      "priority": "high|medium|low"
    }
  ]
}`;

  const response = await withRetry(() =>
    withTimeout(
      () =>
        ai.models.generateContent({
          model: getModelName(),
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            responseSchema: TASKS_SCHEMA,
          },
        }),
      REQUEST_TIMEOUT_MS
    )
  );
  const text = (response.text || "").trim();
  return validateTasksResult(parseJSON(text));
}

/**
 * Generate an AI suggested reply for an email.
 * Returns plain text reply suggestion. User must review before using.
 */
async function suggestReply(emailBody, subject, senderName) {
  const ai = getClient();
  const cappedBody = truncateBody(emailBody);

  const prompt = `You are an email reply assistant. Generate a professional, helpful reply suggestion for the following email.

Rules:
- This is a SUGGESTION only. The user will review, edit, and decide whether to use it.
- Do not include any fake details, names, dates, or information not present in the original email.
- Keep the tone professional and courteous.
- Keep it concise (3-8 sentences).
- Do not add a signature or sign-off name — the user will add their own.
- Do not reference sending the email. This is only a suggested reply text for the user to review.

Original Email From: ${senderName || "the sender"}
Original Subject: ${subject || "(no subject)"}

Original Email Body:
${cappedBody}

Write ONLY the suggested reply text (plain text, no JSON, no markdown formatting):`;

  const response = await withRetry(() =>
    withTimeout(
      () =>
        ai.models.generateContent({
          model: getModelName(),
          contents: prompt,
        }),
      REQUEST_TIMEOUT_MS
    )
  );
  return (response.text || "").trim();
}

/**
 * Parse JSON from Gemini response, handling common issues like code fences.
 */
function parseJSON(text) {
  // Strip markdown code fences if present
  let cleaned = text;
  if (cleaned.startsWith("```json")) {
    cleaned = cleaned.slice(7);
  } else if (cleaned.startsWith("```")) {
    cleaned = cleaned.slice(3);
  }
  if (cleaned.endsWith("```")) {
    cleaned = cleaned.slice(0, -3);
  }
  cleaned = cleaned.trim();

  try {
    return JSON.parse(cleaned);
  } catch (err) {
    throw new Error(`Failed to parse AI response as JSON: ${err.message}`);
  }
}

module.exports = {
  summarizeEmail,
  extractTasks,
  suggestReply,
  buildClientOptions,
  parseJSON,
  validateSummaryResult,
  validateTasksResult,
  truncateBody,
  withRetry,
  withTimeout,
  isRateLimitError,
};
