const Task = require("../models/Task");

const VALID_PRIORITIES = new Set(["high", "medium", "low"]);

function normalizePriority(priority) {
  return VALID_PRIORITIES.has(priority) ? priority : "medium";
}

function toTimestamp(value) {
  return value ? new Date(value).getTime() : 0;
}

/**
 * Pick only the public task fields expected by API callers.
 */
function toTaskDTO(doc) {
  return {
    id: String(doc._id),
    title: doc.title,
    deadline: doc.deadline ?? null,
    priority: doc.priority,
    done: Boolean(doc.done),
    gmailMessageId: doc.gmailMessageId,
    createdAt: doc.createdAt,
  };
}

/**
 * Create a task persistence service backed by the given model.
 * @param {Object} model - Mongoose Task model (or compatible test double)
 */
function createTaskService(model) {
  /**
   * Return existing per-user tasks for an email or compute, persist, and return them.
   */
  async function getOrCreateTasks(userId, gmailMessageId, compute) {
    const existing = await model.find({ user: userId, gmailMessageId });
    if (existing.length > 0) {
      return [...existing]
        .sort((a, b) => toTimestamp(a.createdAt) - toTimestamp(b.createdAt))
        .map(toTaskDTO);
    }

    const computed = await compute();
    if (!computed) {
      return null;
    }

    const items = Array.isArray(computed.tasks) ? computed.tasks : [];
    if (items.length === 0) {
      return [];
    }

    const created = [];
    for (const item of items) {
      const saved = await model.create({
        user: userId,
        gmailMessageId,
        title: item.task,
        deadline: item.deadline || null,
        priority: normalizePriority(item.priority),
        done: false,
      });
      created.push(saved);
    }

    return [...created]
      .sort((a, b) => toTimestamp(a.createdAt) - toTimestamp(b.createdAt))
      .map(toTaskDTO);
  }

  /**
   * List all tasks belonging to a user, newest first.
   */
  async function listTasks(userId) {
    const docs = await model.find({ user: userId });
    return [...docs]
      .sort((a, b) => toTimestamp(b.createdAt) - toTimestamp(a.createdAt))
      .map(toTaskDTO);
  }

  /**
   * Update completion status for a user-owned task.
   */
  async function setTaskDone(userId, taskId, done) {
    const doc = await model.findOne({ _id: taskId, user: userId });
    if (!doc) {
      return null;
    }

    doc.done = done;
    await doc.save();
    return toTaskDTO(doc);
  }

  /**
   * Delete a user-owned task. Returns true if a document was deleted.
   */
  async function deleteTask(userId, taskId) {
    const result = await model.deleteOne({ _id: taskId, user: userId });
    return Boolean(result && result.deletedCount > 0);
  }

  return { getOrCreateTasks, listTasks, setTaskDone, deleteTask };
}

const { getOrCreateTasks, listTasks, setTaskDone, deleteTask } = createTaskService(Task);

module.exports = {
  createTaskService,
  getOrCreateTasks,
  listTasks,
  setTaskDone,
  deleteTask,
};
