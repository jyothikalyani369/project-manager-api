# Project Manager API Documentation

Base URL: `http://localhost:3000`

Protected endpoints need this header:
```
Authorization: Bearer <token>
```

Success: `{ "message": "...", "data": { ... } }`
Error: `{ "error": { "message": "...", "details": [ ... ] } }`

Status codes: 200 OK, 201 Created, 400 Validation error, 401 Missing/invalid/expired/revoked token, 403 Denied by policy, 404 Not found, 409 Duplicate, 500 Server error

## 1. Authentication
| Method | Endpoint | Access | Body |
|---|---|---|---|
| POST | /api/auth/register | Public | name, email, password |
| POST | /api/auth/login | Public | email, password |
| POST | /api/auth/logout | Protected | none |
| GET | /api/auth/me | Protected | none |

Password rules: 8 to 72 characters, at least one lowercase letter, one uppercase letter and one number. Passwords are hashed with bcrypt. Logout stores the token id (jti) in a revocation table, so the same token is rejected afterwards with 401.

## 2. Projects
| Method | Endpoint | Allowed | Body |
|---|---|---|---|
| POST | /api/projects | Any logged-in user | name, description |
| GET | /api/projects | Logged-in user (own projects only) | none |
| GET | /api/projects/:projectId | Project member | none |
| PUT | /api/projects/:projectId | Owner only | name and/or description |
| DELETE | /api/projects/:projectId | Owner only | none |

## 3. Project members
| Method | Endpoint | Allowed | Body |
|---|---|---|---|
| GET | /api/projects/:projectId/members | Project member | none |
| POST | /api/projects/:projectId/members | Owner only | { "email": "user@example.com" } |
| DELETE | /api/projects/:projectId/members/:userId | Owner only | none |

## 4. Tasks
| Method | Endpoint | Allowed | Body / Query |
|---|---|---|---|
| POST | /api/projects/:projectId/tasks | Project owner | title, description, priority, status, assignee_id |
| GET | /api/projects/:projectId/tasks | Project member | Query: status, priority, assignee_id |
| GET | /api/tasks/:taskId | Project member | none |
| PUT | /api/tasks/:taskId | Owner or creator: any field. Assignee: status only | task fields |
| DELETE | /api/tasks/:taskId | Owner or task creator | none |

Statuses: todo, in_progress, completed. Priorities: low, medium, high.

## 5. Policy-based access control (PBAC)
Each action has a policy function that checks the user, the resource and the user's relationship to it (owner, member, creator, assignee), then allows or denies. Policies live in `src/policies/` and every route calls `authorize('<action>', context)`. A denied request returns 403, for example: `Forbidden: policy "project:update" denied this action`.