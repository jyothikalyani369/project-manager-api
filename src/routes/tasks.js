// Mounted at /api. Tasks live inside a project.
const express = require('express');
const { z } = require('zod');
const db = require('../db/database');
const HttpError = require('../utils/HttpError');
const { authenticate } = require('../middleware/auth');
const { validate, idParam } = require('../middleware/validate');
const { authorize, can } = require('../policies');
const { loadProjectContext, isProjectMember } = require('../services/projectContext');

const router = express.Router();
router.use(authenticate);

const STATUS = ['todo', 'in_progress', 'completed'];
const PRIORITY = ['low', 'medium', 'high'];

const createSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  description: z.string().trim().max(5000).default(''),
  priority: z.enum(PRIORITY).default('medium'),
  status: z.enum(STATUS).default('todo'),
  assignee_id: z.number().int().positive().nullable().default(null),
});
const updateSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().max(5000),
    priority: z.enum(PRIORITY),
    status: z.enum(STATUS),
    assignee_id: z.number().int().positive().nullable(),
  })
  .partial()
  .refine((o) => Object.keys(o).length > 0, 'Provide at least one field to update');
const listQuerySchema = z.object({
  status: z.enum(STATUS).optional(),
  priority: z.enum(PRIORITY).optional(),
  assignee_id: z.coerce.number().int().positive().optional(),
});

const TASK_SELECT = `SELECT t.*, u.name AS assignee_name
                     FROM tasks t LEFT JOIN users u ON u.id = t.assignee_id`;
const getTask = (id) => db.prepare(`${TASK_SELECT} WHERE t.id = ?`).get(id);

// Loads a task + the project context for the current user
function loadTaskContext(taskId, user) {
  const task = getTask(taskId);
  if (!task) throw new HttpError(404, 'Task not found');
  const ctx = loadProjectContext(task.project_id, user);
  return { ...ctx, task };
}

function assertAssigneeIsMember(projectId, assigneeId) {
  if (assigneeId != null && !isProjectMember(projectId, assigneeId)) {
    throw new HttpError(400, 'Assignee must be a member of this project');
  }
}

// POST /api/projects/:projectId/tasks
router.post('/projects/:projectId/tasks', validate(createSchema), (req, res) => {
  const ctx = loadProjectContext(idParam(req, 'projectId'), req.user);
  authorize('task:create', ctx);
  const { title, description, priority, status, assignee_id } = req.body;
  assertAssigneeIsMember(ctx.project.id, assignee_id);

  const info = db
    .prepare(
      `INSERT INTO tasks (project_id, title, description, status, priority, assignee_id, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(ctx.project.id, title, description, status, priority, assignee_id, req.user.id);
  res.status(201).json({ message: 'Task created', data: getTask(info.lastInsertRowid) });
});

// GET /api/projects/:projectId/tasks?status=&priority=&assignee_id=
router.get('/projects/:projectId/tasks', validate(listQuerySchema, 'query'), (req, res) => {
  const ctx = loadProjectContext(idParam(req, 'projectId'), req.user);
  authorize('task:view', ctx);

  const { status, priority, assignee_id } = req.validatedQuery;
  const where = ['t.project_id = ?'];
  const params = [ctx.project.id];
  if (status) { where.push('t.status = ?'); params.push(status); }
  if (priority) { where.push('t.priority = ?'); params.push(priority); }
  if (assignee_id) { where.push('t.assignee_id = ?'); params.push(assignee_id); }

  const rows = db
    .prepare(
      `${TASK_SELECT} WHERE ${where.join(' AND ')}
       ORDER BY CASE t.priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, t.id`
    )
    .all(...params);
  res.json({ data: rows });
});

// GET /api/tasks/:taskId
router.get('/tasks/:taskId', (req, res) => {
  const ctx = loadTaskContext(idParam(req, 'taskId'), req.user);
  authorize('task:view', ctx);
  res.json({ data: ctx.task });
});

// PUT /api/tasks/:taskId
router.put('/tasks/:taskId', validate(updateSchema), (req, res) => {
  const ctx = loadTaskContext(idParam(req, 'taskId'), req.user);

  if (!can('task:update', ctx)) {
    // Not owner/creator: the assignee may still update the STATUS only.
    authorize('task:updateStatus', ctx);
    const forbidden = Object.keys(req.body).filter((k) => k !== 'status');
    if (forbidden.length) {
      throw new HttpError(403, `Forbidden: you can only update "status" on this task (not: ${forbidden.join(', ')})`);
    }
  }

  const next = { ...ctx.task, ...req.body };
  if ('assignee_id' in req.body) assertAssigneeIsMember(ctx.project.id, next.assignee_id);

  db.prepare(
    `UPDATE tasks SET title = ?, description = ?, status = ?, priority = ?, assignee_id = ?,
     updated_at = datetime('now') WHERE id = ?`
  ).run(next.title, next.description, next.status, next.priority, next.assignee_id, ctx.task.id);

  res.json({ message: 'Task updated', data: getTask(ctx.task.id) });
});

// DELETE /api/tasks/:taskId
router.delete('/tasks/:taskId', (req, res) => {
  const ctx = loadTaskContext(idParam(req, 'taskId'), req.user);
  authorize('task:delete', ctx);
  db.prepare('DELETE FROM tasks WHERE id = ?').run(ctx.task.id);
  res.json({ message: 'Task deleted' });
});

module.exports = router;