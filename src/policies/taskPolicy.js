// TASK POLICIES: context = { user, project, membership, task }
// A user must be a project member for any task action. Beyond that:
const isMember = ({ membership }) => Boolean(membership);
const isOwner = ({ user, project }) => project.owner_id === user.id;
const isCreator = ({ user, task }) => task.created_by === user.id;
const isAssignee = ({ user, task }) => task.assignee_id === user.id;

module.exports = {
  'task:view': isMember,
  // Only the project owner creates (assigns) tasks and decides their priority.
  'task:create': (ctx) => isMember(ctx) && isOwner(ctx),
  // Full edit (title, description, priority, assignee): owner or whoever created the task.
  'task:update': (ctx) => isMember(ctx) && (isOwner(ctx) || isCreator(ctx)),
  // Status-only edit: additionally allowed for the assigned person.
  'task:updateStatus': (ctx) =>
    isMember(ctx) && (isOwner(ctx) || isCreator(ctx) || isAssignee(ctx)),
  'task:delete': (ctx) => isMember(ctx) && (isOwner(ctx) || isCreator(ctx)),
};