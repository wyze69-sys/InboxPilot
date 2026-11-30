const express = require("express");
const authenticate = require("../middleware/auth");
const { getTasks, updateTaskDone, removeTask } = require("../controllers/tasksController");

const router = express.Router();

// All task routes require authentication
router.use(authenticate);

// GET /api/tasks
router.get("/", getTasks);

// PATCH /api/tasks/:id
router.patch("/:id", updateTaskDone);

// DELETE /api/tasks/:id
router.delete("/:id", removeTask);

module.exports = router;
