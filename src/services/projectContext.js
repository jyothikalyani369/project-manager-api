// Loads the data that policies need (project + the current user's membership).
const db = require('../db/database');
const HttpError = require('../utils/HttpError');

const getProject = db.prepare('SELECT * FROM projects WHERE id = ?');
const getMembership = db.prepare(
  'SELECT * FROM project_members WHERE project_id = ? AND user_id = ?'
);

function loadProjectContext(projectId, user) {
  const project = getProject.get(projectId);
  if (!project) throw new HttpError(404, 'Project not found');
  const membership = getMembership.get(projectId, user.id) || null;
  return { user, project, membership };
}

const isProjectMember = (projectId, userId) => Boolean(getMembership.get(projectId, userId));

module.exports = { loadProjectContext, isProjectMember };