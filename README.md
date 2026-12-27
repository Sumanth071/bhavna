# SmartAttend — Campus Attendance & Monitoring Portal

An automated classroom attendance, monitoring, and reporting web platform with role-based workspaces (`Admin`, `HOD`, `Teacher`, `Student`), live webcam detection, 5-interval verification, full CRUD management, and a built-in Quick Demo.

## Role Workspaces & Modules
- **Admin** (`admin@campus.edu` / `admin123`):
  - **Overview**: Institution-wide attendance KPIs, class summaries, low-attendance alerts.
  - **Users & Roles**: Full CRUD for Admin, HOD, and Teacher accounts.
  - **Classes & Students**: Full CRUD for classrooms and enrolled student profiles.
  - **Class Reports & Attendance Reports**: Inspect, override, delete sessions, print, and export CSVs.
  - **System Performance**: Internal engine telemetry and scan quality diagnostics.
- **HOD** (`hod@campus.edu` / `hod123`):
  - **Class Reports & Attendance Reports**: Read-only department monitoring, student eligibility (`>= 75%`), print, and CSV export.
- **Teacher** (`teacher@campus.edu` / `teacher123`):
  - **Dashboard**, **Take Attendance** (Live Camera, Quick Demo, Photo/Video Upload), **Attendance Reports** (audit, override, delete session, export CSV), and **Students** (Student CRUD & webcam enrollment).
- **Student** (Roll No e.g. `24CS101` / `student123`):
  - **My Attendance**: Personal attendance percentage, eligibility status, and lecture-by-lecture verification logs.

## Setup & Run (Fresh Clone)
1. **Backend setup**:
   ```powershell
   python -m venv backend\.venv
   backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
   ```
2. **Frontend build**:
   ```powershell
   npm install --prefix frontend
   npm run build --prefix frontend
   ```
3. **Start the app** (runtime model weights auto-download into `backend/models/` on first use):
   ```bat
   run_demo.bat
   ```
   Open `http://127.0.0.1:8000` in your browser.
