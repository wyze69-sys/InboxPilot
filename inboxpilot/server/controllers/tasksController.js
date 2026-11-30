const { listTasks, setTaskDone, deleteTask } = require("../services/taskService");

/**
 * GET /api/tasks
 * List all saved tasks for the authenticated user.
 */
async function getTasks(req, res) {
  try {
    const tasks = await listTasks(req.user._id);
    res.json({ tasks });
  } catch (error) {
    console.error("getTasks error:", error.message);
    res.status(500).json({ error: "Failed to load tasks." });
  }
}

/**
 * PATCH /api/tasks/:id
 * Toggle completion state for a user-owned task.
 */
async function updateTaskDone(req, res) {
  try {
    if (!req.body || typeof req.body.done !== "boolean") {
      return res.status(400).json({ error: "done must be a boolean." });
    }

    const task = await setTaskDone(req.user._id, req.params.id, req.body.done);
    if (!task) {
      return res.status(404).json({ error: "Task not found." });
    }

    res.json(task);
  } catch (error) {
    if (error.name === "CastError") {
      return res.status(404).json({ error: "Task not found." });
    }
    console.error("updateTaskDone error:", error.message);
    res.status(500).json({ error: "Failed to update task." });
  }
}

/**
 * DELETE /api/tasks/:id
 * Delete a user-owned task.
 */
async function removeTask(req, res) {
  try {
    const deleted = await deleteTask(req.user._id, req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: "Task not found." });
    }

    res.json({ deleted: true });
  } catch (error) {
    if (error.name === "CastError") {
      return res.status(404).json({ error: "Task not found." });
    }
    console.error("removeTask error:", error.message);
    res.status(500).json({ error: "Failed to delete task." });
  }
}

module.exports = { getTasks, updateTaskDone, removeTask };
