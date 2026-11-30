import apiFetch from "./api.js";

/**
 * Fetch all saved tasks for the current user.
 * Returns: { tasks: [{ id, title, deadline, priority, done, gmailMessageId, createdAt }] }
 */
export async function getTasks() {
  return apiFetch("/tasks");
}

/**
 * Update completion status for a task.
 * Returns the updated task DTO.
 */
export async function setTaskDone(id, done) {
  return apiFetch(`/tasks/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ done }),
  });
}

/**
 * Delete a task by ID.
 * Returns: { deleted: true }
 */
export async function deleteTask(id) {
  return apiFetch(`/tasks/${id}`, { method: "DELETE" });
}
