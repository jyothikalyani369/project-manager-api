# Project Manager API

REST API for managing projects and tasks. Users register and log in with JWT authentication, and every action is checked by a policy-based access control (PBAC) layer.

## Tech stack
Node.js, Express 5, SQLite (better-sqlite3), JWT (jsonwebtoken), bcryptjs, zod, dotenv

## Features
- Authentication: register, login, logout, protected APIs, bcrypt hashing, JWT validation
- Projects: create, view, update, delete, add and remove members
- Tasks: create, view, update, delete, filter by status and priority
- Policy-based authorization (no fixed roles)

## Project structure
```
src/
  config/env.js             environment config
  db/database.js            SQLite connection and tables
  middleware/               auth.js (JWT), validate.js (zod), errorHandler.js
  policies/                 projectPolicy.js, taskPolicy.js, index.js
  services/projectContext.js
  routes/                   auth.js, projects.js, tasks.js
  utils/HttpError.js
  app.js
  server.js
postman/                    Postman collection
docs/                       API documentation
screenshots/                proof of working APIs
```

## Request flow
route, authenticate (JWT), validate (zod), load project and membership, authorize (policy), database, JSON response

## Database tables
users, projects, project_members, tasks, revoked_tokens (used for logout)

## Setup
```
npm install
copy .env.example .env
npm run dev
```
Open http://localhost:3000/health to check the server. Set your own JWT_SECRET in `.env`.

## Environment variables
| Variable | Description | Default |
|---|---|---|
| PORT | Server port | 3000 |
| JWT_SECRET | Secret used to sign tokens (required) | none |
| JWT_EXPIRES_IN | Token lifetime | 1h |
| DB_FILE | SQLite file path | data.db |

## Documentation and testing
- API docs: `docs/API_DOCUMENTATION.md`
- Postman collection: `postman/Project-Manager-API.postman_collection.json`
- Screenshots: `screenshots/`

## Security
bcrypt hashed passwords, JWT with expiry and unique id, logout revokes the token, zod input validation, parameterized SQL queries, secrets in `.env` (git-ignored).