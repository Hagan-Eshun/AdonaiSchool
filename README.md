# AdonaiSchool
A School platform

## Administrator email messaging

The mailing workspace is in the administrator dashboard. It uses PHP, MySQL, and Resend; it does not send email from browser code. Student and parent email contacts sync from the student record only with explicit consent; teacher and non-teaching staff contacts are managed separately in the mailing directory. Admissions enquiries and job applicants are not automatically added.

### InfinityFree setup

1. Enable HTTPS and use PHP 8.1+ with PDO MySQL and cURL; confirm the server can reach `https://api.resend.com`.
2. Create a MySQL database in the InfinityFree control panel and import [`database/schema.sql`](./database/schema.sql) using phpMyAdmin. This single script creates all tables for a fresh database and applies the portal and administrator-role upgrades to the earlier schema. If upgrading an existing database, back it up first and select the correct database before importing.
3. Copy `private/config.example.php` to `private/config.php`. Fill in the database host/name/user/password from the hosting control panel, a Resend API key, a sender email on a domain verified with Resend, the public HTTPS site URL, and a long random one-time setup token. Keep `config.php` private; it is excluded from Git and the `private` directory denies web access.
4. Upload the site with the `api` and `private` folders intact. Open the site through its PHP web server, not from a `file://` URL; static-file previews cannot execute PHP or reach the APIs. Keep the site on HTTPS so the secure admin session cookie works.
5. Open the dashboard and use the one-time setup form to create the first administrator. The setup token must match the value in `private/config.php`. The first account is a Super Administrator; setup is disabled after it is created.
6. The Super Administrator creates Academic Administrator and Finance Administrator accounts from the super-admin dashboard. Academic administrators manage student and teacher work; finance administrators manage fees, payments, income and expenses; Super Administrators can access both dashboards and manage administrator accounts.
7. Student records and teacher applications are stored in MySQL and shared across authorized administrators. Existing browser-only student records are not imported automatically; register them again in the academic dashboard. Sign in to its Email messages section and select the separate student and parent email-consent checkboxes only when permission has been given. Add teacher/non-teaching staff contacts in the mailing directory only with their permission.
8. Compose a message, select one or more groups, review the recipient count, and confirm sending. Each address receives an individual email so recipients cannot see one another's addresses.

### Parent and student portals

The [parent portal](./parent-portal.html) and [student portal](./student-portal.html) use password-protected accounts. Parents sign in with an enrolled child's student email and password; siblings with the same registered parent email are shown together. Parents do not need a separate password or activation code. Students must first set up their own student portal account. Updating a student's registered parent email changes which children's accounts are linked.

Students with an active school record can set up their own account using their student ID and registered student email, then create a password; no one-time code is required. Students who already have an account sign in with their registered email and password. They can update only their email, phone and home address. Names, class, enrolment status and parent details remain staff-managed. Parents see read-only details of linked children. Student and parent portal access uses secure server-side sessions and requires the deployed PHP/MySQL backend; the local static-file preview cannot authenticate or save profiles.

### Teacher class results

When an administrator marks an applicant **Hired** in Teacher applications, the system creates an inactive teacher account and emails the applicant a one-time password setup link through Resend. The link expires after 48 hours; the teacher chooses a password on the secure portal page and is signed in automatically. Existing active accounts receive sign-in instructions and use their existing password. Passwords are never requested on applications or sent by email. Applications submitted on the careers page are stored in MySQL and available to authorized administrators on any device. Configure the public HTTPS `site_url` in `private/config.php`, and use **Resend teacher portal email** on a hired application to resend access instructions. Then open **Manage teachers** to assign the teacher's classes. Teachers sign in from **Teacher** on the portal page at [`teacher-portal.html`](./teacher-portal.html). Their class roster, subjects, terms, and results are stored in MySQL; every teacher request is checked against the account's current class assignments. Import the current [`database/schema.sql`](./database/schema.sql) to create the teacher, invite, assignment, subject, term, result, and application tables before use.

The administrator manages the student roster and registers students into classes. Teachers can add class-specific subjects, create as many named terms or semesters as needed for an academic year, and enter or revise 0–100 scores for registered students. Leaving a score blank removes that student's result for that subject and term. Teachers can view all records for their assigned class and selected term, but cannot access another class by changing browser requests.

The admissions enquiry form collects a parent/guardian name and email separately from the learner name and optional learner email. Enquiries and announcement permissions are stored in SQL, but an enquiry does not itself enroll a learner, create portal access, or add contacts to the mailing list.

### News and notices

After signing in to the dashboard's secure workspace, use the Announcements section to publish, edit or remove posts on the standalone News & notices page. Posts can include a caption and up to four JPG, PNG, GIF, WebP, MP4, WebM or MOV files (10 MB per file and 25 MB combined). Choose **Events** for upcoming school events; published posts are stored in MySQL and appear at `news.html` for all visitors. Import the current `database/schema.sql` to create or upgrade the announcements table. The server needs a writable `uploads` directory and PHP upload settings of at least `upload_max_filesize=10M`, `post_max_size=32M` and `max_file_uploads=4`.

Do not put the Resend API key or database password in HTML/JavaScript or commit `private/config.php`. A verified sender domain and valid server configuration are required before the send endpoint will deliver messages.
