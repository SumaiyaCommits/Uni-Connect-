# Uni-Connect

Uni-Connect is a university portal built for the CSE327 group project at North South University (NSU). It connects **students**, **faculty**, **counsellors** and **admins** in one web app:

- Students find research projects and apply, book counselling sessions, and share course materials.
- Faculty publish research projects and review the applications.
- Counsellors manage booking requests and session notes.
- Admins approve new faculty and counsellor accounts and look after the portal.

## Features by role

| Role | What they can do |
|---|---|
| **Student** | Sign up and keep a profile. Browse research projects and apply, withdraw an application, and message the faculty about it. Book a counselling session by date and time slot, cancel it, and rate it after the session has started. Upload and download course materials, grouped by course, and chat in each course's chat. |
| **Faculty** | Create and manage research projects. Review applications, accept or reject them, message students, and export applications to a CSV file. |
| **Counsellor** | Set working days and office hours. See booking requests in sections (awaiting review, approved, on hold, rejected, cancelled) and approve, reject or hold them. Write session notes and see the average rating. |
| **Admin** | Approve or remove accounts, see portal totals, and review or delete messages in the course chats. |

Everyone gets in-app notifications (the bell icon) and can reset a forgotten password by email.

**Good to know**
- Students can sign up freely. Faculty and counsellor accounts must be approved by an admin before they can log in.
- Passwords are stored as bcrypt hashes, never as plain text.
- Double-booking is prevented by the database: only one active booking can exist for a counsellor, date and time slot.

## Tech stack

- Next.js 16 (App Router) and React 19
- MongoDB with Mongoose
- Tailwind CSS
- Login with a signed session cookie (`jose`), passwords hashed with `bcryptjs`
- Nodemailer for password-reset emails (optional)

## Run it on your computer

You need **Node.js 22 or newer** and **MongoDB** (the free Community Server, running locally).

1. **Get the code and install the packages**

   ```bash
   git clone https://github.com/SumaiyaCommits/Uni-Connect-.git
   cd Uni-Connect-
   npm install
   ```

2. **Create a file called `.env.local`** in the project's top folder with these two lines:

   ```
   MONGODB_URI=mongodb://127.0.0.1:27017/uni_connect
   AUTH_SECRET=put-a-long-random-text-here-at-least-16-characters
   ```

   `AUTH_SECRET` can be any long random text. To generate one:

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

   `.env.local` is private. It is ignored by git, so never commit it.

3. **Make sure MongoDB is running**, then add the sample accounts:

   ```bash
   npm run seed
   ```

4. **Start the app**

   ```bash
   npm run dev
   ```

5. Open <http://localhost:3000> and log in with one of the accounts below.

### Optional: real emails

Without email settings, the "forgot password" link is printed in the terminal instead of being emailed. To send real emails, add these lines to `.env.local`:

```
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=your-account
SMTP_PASS=your-password
MAIL_FROM="UniConnect <no-reply@example.com>"
```

## Demo accounts

Created by `npm run seed`. They are sample accounts for testing only.

| Role | Email | Password |
|---|---|---|
| Admin | `admin@uni.edu` | `admin12345` |
| Student | `student@uni.edu` | `student123` |
| Student | `student2@uni.edu` | `student2123` |
| Faculty | `faculty@uni.edu` | `faculty123` |
| Counsellor | `counsellor@uni.edu` | `counsellor123` |
| Counsellor | `farhan@uni.edu` | `counsellor123` |
| Counsellor | `nadia@uni.edu` | `counsellor123` |

## Useful commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the app for development |
| `npm run build` then `npm start` | Build and run the production version |
| `npm run seed` | Add or update the sample accounts (safe to run again) |
| `npm run make-admin -- "Full Name" email@uni.edu "password"` | Create a new admin account (admins cannot sign up on the website; the password needs 8+ characters) |

## Project structure

```
src/
  app/
    one_*                  Login, register, forgot and reset password pages
    two_student_portal/    Student pages (projects, applications, counselling, course materials)
    three_faculty_portal/  Faculty pages (create project, review applications)
    four_counsellor_portal/ Counsellor pages (appointments, account)
    five_admin_portal/     Admin pages (dashboard, users, course chats)
    api/                   Server routes (login, projects, applications, appointments, materials, ...)
    components/            Shared UI (notification bell, account settings, ...)
  models/                  Database models (User, Project, Application, Appointment, Material, ...)
  lib/                     Shared logic (sessions, validation, counselling rules, email, ...)
  proxy.ts                 Keeps each role inside its own portal
scripts/                   seed.mjs and make-admin.mjs
```

## Team

| Area | Member |
|---|---|
| Authentication, accounts and profiles | Aaron Ahmed |
| Research projects, applications and messaging | Ushrika Mostafa Mou |
| Counselling and appointments | Sumaiya Basher Riyana |
| Admin, notifications, materials and reporting | Sariardi Al Rafi |