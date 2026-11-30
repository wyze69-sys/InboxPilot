const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { createTaskService } = require("../services/taskService");

function createFakeTaskModel() {
  const records = [];
  let seq = 0;

  function wrap(doc) {
    return doc;
  }

  return {
    records,
    async find(query) {
      return records
        .filter((doc) => {
          if (query.user !== undefined && String(doc.user) !== String(query.user)) {
            return false;
          }
          if (query.gmailMessageId !== undefined && doc.gmailMessageId !== query.gmailMessageId) {
            return false;
          }
          return true;
        })
        .map(wrap);
    },
    async findOne(query) {
      const match = records.find(
        (doc) =>
          String(doc._id) === String(query._id) &&
          String(doc.user) === String(query.user)
      );
      return match ? wrap(match) : null;
    },
    async create(data) {
      seq += 1;
      const doc = {
        _id: `task_${seq}`,
        deadline: null,
        priority: "medium",
        done: false,
        createdAt: new Date(1_700_000_000_000 + seq * 1000),
        updatedAt: new Date(1_700_000_000_000 + seq * 1000),
        ...data,
        async save() {
          this.updatedAt = new Date();
          return this;
        },
      };
      records.push(doc);
      return wrap(doc);
    },
    async deleteOne(query) {
      const index = records.findIndex(
        (doc) =>
          String(doc._id) === String(query._id) &&
          String(doc.user) === String(query.user)
      );
      if (index === -1) {
        return { deletedCount: 0 };
      }
      records.splice(index, 1);
      return { deletedCount: 1 };
    },
  };
}

describe("createTaskService", () => {
  it("computes once on first extraction, saves every task, maps task->title, and normalizes priority", async () => {
    const model = createFakeTaskModel();
    const { getOrCreateTasks } = createTaskService(model);
    let computeCalls = 0;

    const tasks = await getOrCreateTasks("user-a", "msg-1", async () => {
      computeCalls += 1;
      return {
        tasks: [
          { task: "Send Q2 report", deadline: "Friday 5pm", priority: "high" },
          { task: "Check typos", deadline: null, priority: "urgent-ish" },
        ],
      };
    });

    assert.equal(computeCalls, 1);
    assert.equal(model.records.length, 2);
    assert.equal(tasks.length, 2);

    assert.equal(tasks[0].id, "task_1");
    assert.equal(tasks[0].title, "Send Q2 report");
    assert.equal(tasks[0].deadline, "Friday 5pm");
    assert.equal(tasks[0].priority, "high");
    assert.equal(tasks[0].done, false);
    assert.equal(tasks[0].gmailMessageId, "msg-1");
    assert.ok(tasks[0].createdAt instanceof Date);

    assert.equal(tasks[1].id, "task_2");
    assert.equal(tasks[1].title, "Check typos");
    assert.equal(tasks[1].deadline, null);
    assert.equal(tasks[1].priority, "medium");
    assert.equal(tasks[1].done, false);
  });

  it("returns saved tasks on second extraction without recomputing or duplicating", async () => {
    const model = createFakeTaskModel();
    const { getOrCreateTasks } = createTaskService(model);
    let computeCalls = 0;

    const compute = async () => {
      computeCalls += 1;
      return {
        tasks: [{ task: "Review contract", deadline: "Tomorrow", priority: "low" }],
      };
    };

    const first = await getOrCreateTasks("user-a", "msg-1", compute);
    const second = await getOrCreateTasks("user-a", "msg-1", compute);

    assert.equal(computeCalls, 1);
    assert.equal(model.records.length, 1);
    assert.deepEqual(second, first);
  });

  it("isolates tasks across user accounts for the same gmailMessageId", async () => {
    const model = createFakeTaskModel();
    const { getOrCreateTasks, listTasks } = createTaskService(model);
    let computeCalls = 0;

    const tasksA = await getOrCreateTasks("user-a", "shared-msg", async () => {
      computeCalls += 1;
      return {
        tasks: [{ task: "Account A task", deadline: null, priority: "medium" }],
      };
    });

    const tasksB = await getOrCreateTasks("user-b", "shared-msg", async () => {
      computeCalls += 1;
      return {
        tasks: [{ task: "Account B task", deadline: "Next week", priority: "high" }],
      };
    });

    assert.equal(computeCalls, 2);
    assert.notEqual(tasksA[0].id, tasksB[0].id);

    const listA = await listTasks("user-a");
    const listB = await listTasks("user-b");

    assert.equal(listA.length, 1);
    assert.equal(listA[0].id, tasksA[0].id);
    assert.equal(listA[0].title, "Account A task");

    assert.equal(listB.length, 1);
    assert.equal(listB[0].id, tasksB[0].id);
    assert.equal(listB[0].title, "Account B task");
    assert.ok(!listB.some((t) => t.id === tasksA[0].id));
  });

  it("returns null or empty without saving when compute returns null/empty, and propagates thrown errors", async () => {
    const model = createFakeTaskModel();
    const { getOrCreateTasks } = createTaskService(model);

    const nullResult = await getOrCreateTasks("user-a", "empty-msg", async () => null);
    assert.equal(nullResult, null);
    assert.equal(model.records.length, 0);

    const emptyResult = await getOrCreateTasks("user-a", "no-tasks-msg", async () => ({ tasks: [] }));
    assert.deepEqual(emptyResult, []);
    assert.equal(model.records.length, 0);

    await assert.rejects(
      () =>
        getOrCreateTasks("user-a", "err-msg", async () => {
          throw new Error("GEMINI_API_KEY is not configured.");
        }),
      /GEMINI_API_KEY is not configured\./
    );
    assert.equal(model.records.length, 0);
  });

  it("updates done state only for the task owner via setTaskDone", async () => {
    const model = createFakeTaskModel();
    const { getOrCreateTasks, setTaskDone, listTasks } = createTaskService(model);

    const [created] = await getOrCreateTasks("user-a", "msg-1", async () => ({
      tasks: [{ task: "Follow up", deadline: null, priority: "medium" }],
    }));

    const doneTrue = await setTaskDone("user-a", created.id, true);
    assert.equal(doneTrue.done, true);

    const nonOwnerAttempt = await setTaskDone("user-b", created.id, false);
    assert.equal(nonOwnerAttempt, null);

    const stillTrue = await listTasks("user-a");
    assert.equal(stillTrue[0].done, true);

    const doneFalse = await setTaskDone("user-a", created.id, false);
    assert.equal(doneFalse.done, false);
  });

  it("deletes a task only for its owner via deleteTask", async () => {
    const model = createFakeTaskModel();
    const { getOrCreateTasks, deleteTask, listTasks } = createTaskService(model);

    const [created] = await getOrCreateTasks("user-a", "msg-1", async () => ({
      tasks: [{ task: "Archive receipt", deadline: null, priority: "low" }],
    }));

    const nonOwnerDelete = await deleteTask("user-b", created.id);
    assert.equal(nonOwnerDelete, false);
    assert.equal((await listTasks("user-a")).length, 1);

    const ownerDelete = await deleteTask("user-a", created.id);
    assert.equal(ownerDelete, true);
    assert.equal((await listTasks("user-a")).length, 0);
  });
});
