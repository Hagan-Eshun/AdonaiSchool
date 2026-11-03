# AdonaiSchool
A School platform

## Administrator email messaging

The mailing workspace is in the administrator dashboard. It uses PHP, MySQL, and Resend; it does not send email from browser code. Student and parent email contacts sync from the student record only with explicit consent; teacher and non-teaching staff contacts are managed separately in the mailing directory. Admissions enquiries and job applicants are not automatically added.

### InfinityFree setup

1. Enable HTTPS and use PHP 8.1+ with PDO MySQL and cURL; confirm the server can reach `https://api.resend.com`.
2. Create a MySQL database in the InfinityFree control panel and import [`database/schema.sql`](./database/schema.sql) using phpMyAdmin. This single script creates all tables for a fresh database and applies the portal upgrades to the earlier mailing schema. If upgrading an existing database, back it up first and select the correct database before importing.
3. Copy `private/config.example.php` to `private/config.php`. Fill in the database host/name/user/password from the hosting control panel, a Resend API key, a sender email on a domain verified with Resend, and a long random one-time setup token. Keep `config.php` private; it is excluded from Git and the `private` directory denies web access.
4. Upload the site with the `api` and `private` folders intact. Keep the site on HTTPS so the secure admin session cookie works.
5. Open the dashboard and use the one-time setup form to create the first administrator. The setup token must match the value in `private/config.php`. Once the admin account exists, setup is disabled.
6. Sign in to the dashboard's Email messages section. Edit each student record to sync it to MySQL; select the separate email-consent checkboxes only when permission has been given. Student and parent emails, names, phone details and the parent's registered email are stored separately. Existing browser-only records must be edited and saved after deployment. Add teacher/non-teaching staff contacts in the mailing directory only with their permission.
7. Compose a message, select one or more groups, review the recipient count, and confirm sending. Each address receives an individual email so recipients cannot see one another's addresses.

### Parent and student portals

The [parent portal](./parent-portal.html) and [student portal](./student-portal.html) use separate password-protected accounts. After the admin mailing workspace is set up and signed in, save an enrolled student record in the dashboard. Use its Portal access controls to issue a one-time parent and/or student activation code. Codes are valid for 48 hours and are shown once; deliver them privately to the registered address holder. Parent accounts are linked to all enrolled records with the same registered parent email, so siblings can appear together. Updating that parent email in the school record changes which account is linked.

Students activate with the email on their school record and can update only their email, phone and home address. The email is also their sign-in name. Names, class, enrolment status and parent details remain staff-managed. Parents see read-only details of linked children. Student and parent portal access uses secure server-side sessions and requires the deployed PHP/MySQL backend; the local static-file preview cannot authenticate or save profiles.

The admissions enquiry form collects a parent/guardian name and email separately from the learner name and optional learner email. Enquiries and announcement permissions are stored in SQL, but an enquiry does not itself enroll a learner, create portal access, or add contacts to the mailing list.

### Homepage news and events

After signing in to the dashboard's secure workspace, use the Announcements section to publish, edit or remove homepage posts. Choose **Events** for upcoming school events; published posts are stored in MySQL and appear in the public homepage News & notices section for all visitors. Import the current `database/schema.sql` to create the shared announcements table.

Do not put the Resend API key or database password in HTML/JavaScript or commit `private/config.php`. A verified sender domain and valid server configuration are required before the send endpoint will deliver messages.
