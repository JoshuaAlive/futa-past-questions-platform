# FUTA Digital Past Questions Platform (DigitalPQ)

A fast, mobile-first web platform where Federal University of Technology Akure (FUTA) students (200L–500L) browse, preview, download, and contribute past questions, test questions, and course materials organised by School, Department, Level, Semester, and Academic Session.

## Architecture & Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | Next.js 14 (App Router, React, TypeScript), Tailwind CSS, Lucide Icons |
| **Backend** | NestJS (Node.js / TypeScript), REST API with Validation & Guards |
| **Database** | PostgreSQL with Prisma ORM |
| **Cache / OTP / Queue** | Redis (with automatic in-memory fallback for local zero-config dev) |
| **File Storage & CDN** | Cloudinary CDN + `pdf-lib` multi-image-to-PDF combiner (with local static fallback) |
| **Email** | Resend transactional emails via background queue |
| **Authentication** | JWT Access + Refresh Tokens, Google OAuth 2.0, Email 6-digit OTP |

---

## Core Functional Requirements Implemented

1. **Authentication & Security (FR-1 to FR-7)**
   - Student registration with full name, email, matric number, school, department, level (200–500), and password.
   - 6-digit hashed Email OTP (10-minute expiry, 5 max attempts, 60-second resend cooldown).
   - Google OAuth 2.0 sign-in with automatic email verification and mandatory profile completion (`matricNumber`, `schoolId`, `departmentId`, `level`).
   - Forgot password (OTP reset) & Change password.
   - Rate limiting, account lockout after 5 failed login attempts, and RBAC guards (`STUDENT`, `CLASS_REP`, `ADMIN`).

2. **Seeded Academic Hierarchy (FR-8 to FR-9)**
   - Pre-seeded FUTA Schools (`SOC`, `SEET`, `SEMS`, `SAAT`, `SET`, `SLS`, `SPS`, `SHHT`), Departments, 200L–500L Courses (with code, level, semester, credit units), and Admin account.
   - Full Admin CRUD for Schools, Departments, and Courses from the dashboard.

3. **Browsing, Search, Preview & Bookmarks (FR-10 to FR-15)**
   - Filter by School, Department, Level (200–500), Semester (First/Second), and Session (`2024/2025`, `2023/2024`, etc.).
   - Search by course code (e.g., `CSC 301`) or course title.
   - Grouped course tabs (**Past Questions**, **Test Questions**, **Course Materials**) sorted newest session first.
   - In-browser PDF & image preview modal, direct CDN download, course bookmarks, and recent download history.
   - Paginated list endpoints with Redis caching.

4. **Class Rep Authorisation (FR-16 to FR-20)**
   - Students submit a Class Rep Request with matric number, phone, department, level, session, optional ID/appointment proof file, and note.
   - One pending request per student; rejected students can resubmit.
   - Admin review queue to approve/reject with optional reason (triggers background email notification) or revoke Class Rep status at any time.

5. **Class Rep Uploads & Duplicate Detection (FR-21 to FR-26)**
   - Supports `PAST_QUESTION`, `TEST_QUESTION` (with optional test number), and `COURSE_MATERIAL` (with required title).
   - Accepts PDF, JPG, PNG, DOCX, PPTX up to 10 MB; multiple images can be combined automatically into a single PDF.
   - **SHA-256 Hash Duplicate Detection**: Blocks identical files and points the uploader to the existing item.
   - **Metadata Uniqueness**: Enforces uniqueness on `courseId + session + semester + type` for Past Questions (with Admin override option).
   - Immediate publication + Class Rep upload management (edit metadata / delete own uploads).

6. **Content Safety & Moderation (FR-27 to FR-30)**
   - Report action on every item (`WRONG_COURSE`, `WRONG_FILE`, `INAPPROPRIATE`, `SPAM`).
   - **Auto-Hide Threshold**: Items reaching 3 distinct user reports are automatically set to `HIDDEN` pending admin review.
   - Admin takedown, report dismissal, uploader rights suspension, and full audit logging (uploader ID, timestamp, IP address).

---

## Quick Start

### 1. Start PostgreSQL & Redis (Optional via Docker)
```bash
docker compose up -d
```

### 2. Backend Setup (`backend/`)
```bash
cd backend
cp .env.example .env
npm install
npx prisma generate
npx prisma db push
npm run prisma:seed
npm run start:dev
```
The NestJS API runs on `http://localhost:4000/api`.

### 3. Frontend Setup (`frontend/`)
```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```
The Next.js web app runs on `http://localhost:3000`.

### Portals & Routes
- **Student & Class Rep Portal**: `http://localhost:3000/` (Sign In / Sign Up first; Class Reps automatically see **Upload Materials** once approved)
- **Admin Portal**: `http://localhost:3000/admin` (Strictly isolated for `ADMIN` users; configured via `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `backend/.env`)

### Live Deployment & Hosting Note
- **Live App**: `https://futa-studyhub.vercel.app`
- **Backend API**: `https://futa-past-questions-platform.onrender.com`

> **Hosting Note:** The backend API is currently deployed on Render's free tier, which spins down after periods of inactivity. If the live demo takes 30–60 seconds to respond on your first visit, the server is simply waking up—subsequent requests will load quickly.
