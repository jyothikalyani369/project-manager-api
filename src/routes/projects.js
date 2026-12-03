const express = require('express');
const { z } = require('zod');
const db = require('../db/database');
const HttpError = require('../utils/HttpError');
const { authenticate } = require('../middleware/auth');
const { validate, idParam } = require('../middleware/validate');
const { authorize } = require('../policies');
const { loadProjectContext } = require('../services/projectContext');

const router = express.Router();
router.use(authenticate); // every project route needs a valid JWT

const createSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(150),
  description: z.string().trim().max(2000).default(''),
});
const updateSchema = z
  .object({
    name: z.string().trim().min(1).max(150),
    description: z.string().trim().max(2000),
  })
  .partial()
  .refine((o) => Object.keys(o).length > 0, 'Provide at least one field to update');
const addMemberSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('Invalid email address')),
});

const membersOf = (projectId) =>
  db
    .prepare(
      `SELECT u.id, u.name, u.email, m.role, m.added_at
       FROM project_members m JOIN users u ON u.id = m.user_id
       WHERE m.project_id = ? ORDER BY m.added_at, u.id`
    )
    .all(projectId);

// POST /api/projects: any authenticated user; creator becomes the owner
router.post('/', validate(createSchema), (req, res) => {
  const { name, description } = req.body;
  const create = db.transaction(() => {
    const info = db
      .prepare('INSERT INTO projects (name, description, owner_id) VALUES (?, ?, ?)')
      .run(name, description, req.user.id);
    db.prepare(
      "INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, 'owner')"
    ).run(info.lastInsertRowid, req.user.id);
    return info.lastInsertRowid;
  });
  const id = create();
  res.status(201).json({ message: 'Project created', data: db.prepare('SELECT * FROM projects WHERE id = ?').get(id) });
});

// GET /api/projects: projects where I am owner or member
router.get('/', (req, res) => {
  const rows = db
    .prepare(
      `SELECT p.*, m.role AS my_role,
        (SELECT COUNT(*) FROM project_members WHERE project_id = p.id) AS member_count,
        (SELECT COUNT(*) FROM tasks WHERE project_id = p.id) AS task_count
       FROM projects p JOIN project_members m ON m.project_id = p.id
       WHERE m.user_id = ? ORDER BY p.created_at DESC, p.id DESC`
    )
    .all(req.user.id);
  res.json({ data: rows });
});

// GET /api/projects/:projectId
router.get('/:projectId', (req, res) => {
  const ctx = loadProjectContext(idParam(req, 'projectId'), req.user);
  authorize('project:view', ctx);
  res.json({ data: { ...ctx.project, my_role: ctx.membership.role, members: membersOf(ctx.project.id) } });
});

// PUT /api/projects/:projectId: owner only
router.put('/:projectId', validate(updateSchema), (req, res) => {
  const ctx = loadProjectContext(idParam(req, 'projectId'), req.user);
  authorize('project:update', ctx);
  const name = req.body.name ?? ctx.project.name;
  const description = req.body.description ?? ctx.project.description;
  db.prepare("UPDATE projects SET name = ?, description = ?, updated_at = datetime('now') WHERE id = ?").run(
    name,
    description,
    ctx.project.id
  );
  res.json({ message: 'Project updated', data: db.prepare('SELECT * FROM projects WHERE id = ?').get(ctx.project.id) });
});

// DELETE /api/projects/:projectId: owner only (members and tasks are removed by ON DELETE CASCADE)
router.delete('/:projectId', (req, res) => {
  const ctx = loadProjectContext(idParam(req, 'projectId'), req.user);
  authorize('project:delete', ctx);
  db.prepare('DELETE FROM projects WHERE id = ?').run(ctx.project.id);
  res.json({ message: 'Project deleted' });
});

// ---- Members ----

// GET /api/projects/:projectId/members
router.get('/:projectId/members', (req, res) => {
  const ctx = loadProjectContext(idParam(req, 'projectId'), req.user);
  authorize('project:members:view', ctx);
  res.json({ data: membersOf(ctx.project.id) });
});

// POST /api/projects/:projectId/members: owner only, body: { email }
router.post('/:projectId/members', validate(addMemberSchema), (req, res) => {
  const ctx = loadProjectContext(idParam(req, 'projectId'), req.user);
  authorize('project:members:add', ctx);

  const target = db.prepare('SELECT id, name, email FROM users WHERE email = ?').get(req.body.email);
  if (!target) throw new HttpError(404, 'No registered user with that email');

  const exists = db
    .prepare('SELECT 1 FROM project_members WHERE project_id = ? AND user_id = ?')
    .get(ctx.project.id, target.id);
  if (exists) throw new HttpError(409, 'User is already a member of this project');

  db.prepare("INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, 'member')").run(
    ctx.project.id,
    target.id
  );
  res.status(201).json({ message: 'Member added', data: { ...target, role: 'member' } });
});

// DELETE /api/projects/:projectId/members/:userId: owner only; owner cannot be removed
router.delete('/:projectId/members/:userId', (req, res) => {
  const ctx = loadProjectContext(idParam(req, 'projectId'), req.user);
  authorize('project:members:remove', ctx);
  const userId = idParam(req, 'userId');

  if (userId === ctx.project.owner_id) throw new HttpError(400, 'The project owner cannot be removed');

  const remove = db.transaction(() => {
    const info = db
      .prepare('DELETE FROM project_members WHERE project_id = ? AND user_id = ?')
      .run(ctx.project.id, userId);
    if (info.changes === 0) throw new HttpError(404, 'User is not a member of this project');
    // their tasks become unassigned
    db.prepare('UPDATE tasks SET assignee_id = NULL WHERE project_id = ? AND assignee_id = ?').run(
      ctx.project.id,
      userId
    );
  });
  remove();
  res.json({ message: 'Member removed. Their tasks are now unassigned.' });
});

module.exports = router;