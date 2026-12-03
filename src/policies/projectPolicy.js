// PROJECT POLICIES: each rule is a small pure function: (context) => true | false.
// context = { user, project, membership }  (membership is null if the user is not in the project)
const isOwner = ({ user, project }) => project.owner_id === user.id;
const isMember = ({ membership }) => Boolean(membership);

module.exports = {
  'project:view': isMember,
  'project:update': isOwner,
  'project:delete': isOwner,
  'project:members:view': isMember,
  'project:members:add': isOwner,
  'project:members:remove': isOwner,
};