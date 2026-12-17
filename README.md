# CloudCoreDB

CloudCoreDB is a MySQL-backed cloud resource management demo with a FastAPI
backend and Vite frontend. Its current connected flows cover account creation
and sign-in, infrastructure inventory, project and VM allocation, and billing.

## Local setup

1. Create a MySQL database and configure a user with schema and routine privileges.
2. Copy `.env.example` to `.env` and set the database credentials.
3. Install the backend requirements and initialize a fresh database:

   ```sh
   python3 -m pip install -r requirements.txt
   python3 database/install_database.py
   python3 database/create_default_admin.py
   ```

4. In one terminal, start the API:

   ```sh
   python3 -m uvicorn backend.main:app --reload --port 8000
   ```

5. In another terminal, install and start the frontend from `frontend/`:

   ```sh
   npm install
   npm run dev
   ```

Open `http://127.0.0.1:5500/`. See [database setup](database/README.md) and
[frontend notes](frontend/README.md) for details and current feature limits.
