import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getTasks, setTaskDone, deleteTask } from "../services/tasks.js";

export default function Tasks() {
  const navigate = useNavigate();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    loadTasks();
  }, []);

  async function loadTasks() {
    setLoading(true);
    setError(null);
    try {
      const data = await getTasks();
      setTasks(data.tasks || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleToggleDone(task) {
    setError(null);
    try {
      const updated = await setTaskDone(task.id, !task.done);
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDelete(taskId) {
    setError(null);
    try {
      await deleteTask(taskId);
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) {
    return <div className="email-detail-loading">Loading tasks...</div>;
  }

  return (
    <div className="email-detail">
      <header className="email-detail-header tasks-page-header">
        <button className="btn-back" onClick={() => navigate("/dashboard")}>
          &larr; Back to Inbox
        </button>
        <h1 className="tasks-page-title">My Tasks</h1>
      </header>

      <div className="email-content">
        {error && (
          <div className="ai-error">
            <p>{error}</p>
          </div>
        )}

        {tasks.length === 0 ? (
          <p className="ai-no-tasks">No tasks yet.</p>
        ) : (
          <table className="ai-tasks-table">
            <thead>
              <tr>
                <th>Done</th>
                <th>Task</th>
                <th>Deadline</th>
                <th>Priority</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((t) => (
                <tr key={t.id}>
                  <td>
                    <input
                      type="checkbox"
                      checked={Boolean(t.done)}
                      onChange={() => handleToggleDone(t)}
                    />
                  </td>
                  <td>
                    <Link
                      to={`/emails/${t.gmailMessageId}`}
                      className={`task-email-link${t.done ? " task-done" : ""}`}
                    >
                      {t.title}
                    </Link>
                  </td>
                  <td>{t.deadline || "—"}</td>
                  <td>
                    <span className={`priority-badge priority-${t.priority}`}>
                      {t.priority}
                    </span>
                  </td>
                  <td>
                    <button
                      className="btn-delete-task"
                      onClick={() => handleDelete(t.id)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
