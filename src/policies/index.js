// Central policy registry. Every route calls authorize('<action>', context).
const HttpError = require('../utils/HttpError');

const registry = {
  ...require('./projectPolicy'),
  ...require('./taskPolicy'),
};

const can = (action, ctx) => {
  const rule = registry[action];
  if (!rule) throw new Error(`Unknown policy: ${action}`);
  return rule(ctx) === true;
};

const authorize = (action, ctx) => {
  if (!can(action, ctx)) {
    throw new HttpError(403, `Forbidden: policy "${action}" denied this action`);
  }
};

module.exports = { can, authorize };