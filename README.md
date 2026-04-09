# Taskfinity — Backend API

A Node.js + PostgreSQL backend for the Taskfinity global freelance platform.

---

## Project Structure

```
taskfinity/
├── server/
│   ├── config/
│   │   └── db.js                  # PostgreSQL connection
│   ├── controllers/
│   │   ├── authController.js      # Signup, login, profile
│   │   ├── jobsController.js      # Jobs & applications
│   │   ├── freelancerController.js# Freelancer profiles
│   │   ├── messagesController.js  # Messaging system
│   │   └── reviewsController.js   # Ratings & reviews
│   ├── middleware/
│   │   ├── auth.js                # JWT protection
│   │   └── errorHandler.js        # Global error handling
│   ├── routes/
│   │   ├── auth.js
│   │   ├── jobs.js
│   │   ├── freelancers.js
│   │   ├── messages.js
│   │   └── reviews.js
│   ├── .env.example               # Copy to .env and fill in values
│   ├── index.js                   # Main entry point
│   └── package.json
├── database/
│   └── schema.sql                 # All database tables
└── client/
    └── taskfinity.html            # Frontend website
```

---

## Setup Instructions

### Step 1 — Install PostgreSQL & Node.js
- Node.js: https://nodejs.org (LTS version)
- PostgreSQL: https://postgresql.org/download

### Step 2 — Create the database

Open terminal and connect to PostgreSQL:
```bash
psql -U postgres
```

Run these commands:
```sql
CREATE DATABASE taskfinity;
\c taskfinity
\i path/to/database/schema.sql
```

### Step 3 — Configure environment

```bash
cd server
cp .env.example .env
```

Open `.env` and fill in your PostgreSQL password and a secret JWT key.

### Step 4 — Install dependencies

```bash
cd server
npm install
```

### Step 5 — Start the server

```bash
npm run dev
```

You should see:
```
🚀 Taskfinity server running on port 5000
✅ Connected to PostgreSQL database
```

---

## API Endpoints

### Auth
| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| POST | `/api/auth/signup` | Public | Register new user |
| POST | `/api/auth/login` | Public | Login, returns JWT |
| GET | `/api/auth/me` | Private | Get current user |
| PUT | `/api/auth/update-password` | Private | Change password |

### Jobs
| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| GET | `/api/jobs` | Public | Browse all open jobs |
| GET | `/api/jobs/:id` | Public | Get a single job |
| POST | `/api/jobs` | Client only | Post a new job |
| PUT | `/api/jobs/:id` | Client only | Update your job |
| DELETE | `/api/jobs/:id` | Client only | Delete your job |
| POST | `/api/jobs/:id/apply` | Freelancer only | Apply to a job |
| GET | `/api/jobs/:id/applications` | Client only | View applications |
| PUT | `/api/jobs/:id/applications/:appId` | Client only | Accept/reject application |

### Freelancers
| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| GET | `/api/freelancers` | Public | Browse freelancers |
| GET | `/api/freelancers/:id` | Public | Get freelancer profile |
| PUT | `/api/freelancers/profile` | Freelancer only | Update own profile |
| GET | `/api/freelancers/my-applications` | Freelancer only | My applications |

### Messages
| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| GET | `/api/messages/conversations` | Private | All conversations |
| GET | `/api/messages/:userId` | Private | Chat with a user |
| POST | `/api/messages/:userId` | Private | Send a message |
| GET | `/api/messages/unread/count` | Private | Unread count |

### Reviews
| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| GET | `/api/reviews/user/:userId` | Public | Get user's reviews |
| POST | `/api/reviews` | Private | Submit a review |

---

## Authentication

All protected routes require a Bearer token in the Authorization header:

```
Authorization: Bearer your_jwt_token_here
```

You get the token from the signup or login response.

---

## Testing with curl

**Sign up:**
```bash
curl -X POST http://localhost:5000/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"full_name":"John Doe","email":"john@test.com","password":"password123","role":"freelancer"}'
```

**Login:**
```bash
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"john@test.com","password":"password123"}'
```

**Browse jobs:**
```bash
curl http://localhost:5000/api/jobs
```

**Post a job (client token required):**
```bash
curl -X POST http://localhost:5000/api/jobs \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{"title":"React Developer","description":"Build a dashboard","budget_min":500,"budget_max":1000,"budget_type":"fixed","skills_required":["React","TypeScript"]}'
```

---

## Next Steps

1. Connect the frontend HTML to these API endpoints
2. Add PayPal / Stripe payment integration
3. Add MPESA (Daraja API) integration
4. Deploy backend to Railway or Render
5. Deploy frontend to Vercel
