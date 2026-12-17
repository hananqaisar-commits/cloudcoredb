# Database setup

The install script builds a fresh MySQL schema in dependency order, installs the
procedures used by the API, and inserts starter IAM roles, infrastructure,
resource catalog, and billing data. It does not create or select a database.

1. Create a MySQL database and a user with permission to create tables, indexes,
   and stored procedures in it.
2. Copy the repository's `.env.example` to `.env` in the repository root and set
   `CLOUDCOREDB_DB_USER`, `CLOUDCOREDB_DB_PASSWORD`, and
   `CLOUDCOREDB_DB_NAME` for that database.
3. Install backend dependencies from the repository root, then run:

   ```sh
   python3 -m pip install -r requirements.txt
   python3 database/install_database.py
   ```

4. Start the API and frontend as described in [`../frontend/README.md`](../frontend/README.md).
5. Create the admin user interactively with `python3 database/create_default_admin.py`.

The installer uses the numbered Billing table files and module table files. The
old `schema/all_tables/1_tables.sql` is a historical schema snapshot and is not
part of the install path. The Resource module includes a project creation route,
starter flavors, and images so a new account can create a project and request a
VM.

For an existing database, first back up the database. Apply
[`migrations/2026-12-17_iam_sessions.sql`](migrations/2026-12-17_iam_sessions.sql)
once to add token hashes and expiry to the current `iam_sessions` table, then
reinstall the procedures with `python3 database/install_procedures.py`.
Existing sessions are cleared by this migration and users must sign in again.

`iam_sessions` stores only SHA-256 hashes of random bearer tokens. Tokens expire
after 12 hours and are revoked on sign-out. Email-only password reset is disabled
until a verified recovery channel exists; signed-in users can change their
password from the authenticated password endpoint.
