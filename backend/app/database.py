import hashlib
import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from .config import DB_PATH


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


@contextmanager
def get_conn():
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db() -> None:
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS classes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                code TEXT NOT NULL UNIQUE,
                name TEXT NOT NULL,
                department TEXT NOT NULL,
                faculty TEXT NOT NULL,
                room TEXT NOT NULL,
                schedule TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS students (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
                roll_no TEXT NOT NULL,
                name TEXT NOT NULL,
                email TEXT DEFAULT '',
                photo_path TEXT NOT NULL,
                augmented_paths_json TEXT DEFAULT '[]',
                resnet_embeddings_json TEXT DEFAULT '[]',
                vgg_embeddings_json TEXT DEFAULT '[]',
                is_demo INTEGER DEFAULT 0,
                created_at TEXT NOT NULL,
                UNIQUE(class_id, roll_no)
            );

            CREATE TABLE IF NOT EXISTS sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
                title TEXT NOT NULL,
                model_type TEXT NOT NULL,
                use_pca INTEGER NOT NULL DEFAULT 1,
                threshold REAL NOT NULL DEFAULT 0.40,
                intervals_total INTEGER NOT NULL DEFAULT 5,
                min_intervals INTEGER NOT NULL DEFAULT 3,
                source_mode TEXT NOT NULL DEFAULT 'quick_demo',
                status TEXT NOT NULL DEFAULT 'completed',
                avg_inference_ms REAL DEFAULT 0.0,
                pca_components INTEGER DEFAULT 0,
                pca_variance REAL DEFAULT 0.0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS session_frames (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
                interval_idx INTEGER NOT NULL,
                original_path TEXT NOT NULL,
                annotated_path TEXT NOT NULL,
                faces_detected INTEGER NOT NULL DEFAULT 0,
                faces_recognized INTEGER NOT NULL DEFAULT 0,
                inference_ms REAL NOT NULL DEFAULT 0.0,
                detections_json TEXT NOT NULL DEFAULT '[]',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS attendance_records (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
                student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
                intervals_matched INTEGER NOT NULL DEFAULT 0,
                total_intervals INTEGER NOT NULL DEFAULT 5,
                interval_hits_json TEXT NOT NULL DEFAULT '[]',
                max_similarity REAL NOT NULL DEFAULT 0.0,
                avg_similarity REAL NOT NULL DEFAULT 0.0,
                status TEXT NOT NULL DEFAULT 'Absent',
                manual_override INTEGER NOT NULL DEFAULT 0,
                updated_at TEXT NOT NULL,
                UNIQUE(session_id, student_id)
            );

            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                full_name TEXT NOT NULL,
                role TEXT NOT NULL,
                class_id INTEGER,
                last_login_at TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS role_permissions (
                role TEXT PRIMARY KEY,
                is_enabled INTEGER NOT NULL DEFAULT 1,
                allowed_tabs_json TEXT NOT NULL DEFAULT '[]',
                can_change_password INTEGER NOT NULL DEFAULT 1,
                updated_at TEXT NOT NULL
            );
            """
        )

        # Safe migrations for existing databases
        migrations = [
            "ALTER TABLE sessions ADD COLUMN is_submitted INTEGER NOT NULL DEFAULT 0",
            "ALTER TABLE sessions ADD COLUMN submitted_at TEXT DEFAULT ''",
            "ALTER TABLE sessions ADD COLUMN submitted_by TEXT DEFAULT ''",
            "ALTER TABLE students ADD COLUMN password_hash TEXT DEFAULT ''",
            "ALTER TABLE students ADD COLUMN initial_password TEXT DEFAULT 'student123'",
            "ALTER TABLE students ADD COLUMN last_login_at TEXT DEFAULT ''",
            "ALTER TABLE users ADD COLUMN last_login_at TEXT DEFAULT ''",
        ]
        for sql in migrations:
            try:
                conn.execute(sql)
            except sqlite3.OperationalError:
                pass

        existing_rp = conn.execute("SELECT COUNT(*) FROM role_permissions").fetchone()[0]
        if existing_rp == 0:
            now_rp = utc_now()
            default_rps = [
                ("admin", 1, json.dumps(["dashboard", "users", "students", "class_reports", "register", "analytics"]), 0, now_rp),
                ("hod", 1, json.dumps(["class_reports", "register"]), 1, now_rp),
                ("teacher", 1, json.dumps(["dashboard", "live", "register", "students"]), 1, now_rp),
                ("student", 1, json.dumps(["student_portal"]), 1, now_rp),
            ]
            conn.executemany(
                """
                INSERT INTO role_permissions (role, is_enabled, allowed_tabs_json, can_change_password, updated_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                default_rps,
            )

        existing_users = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        if existing_users == 0:
            now_u = utc_now()
            def _h(pw: str) -> str:
                return hashlib.sha256(f"smartattend:{pw}".encode()).hexdigest()

            seed_users = [
                ("admin@campus.edu", _h("admin123"), "System Administrator", "admin", None, now_u),
                ("hod@campus.edu", _h("hod123"), "Dr. R. Subba Rao", "hod", None, now_u),
                ("teacher@campus.edu", _h("teacher123"), "Prof. S. Lakshmi Narayana", "teacher", 1, now_u),
            ]
            conn.executemany(
                """
                INSERT INTO users (username, password_hash, full_name, role, class_id, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                seed_users,
            )

        existing = conn.execute("SELECT COUNT(*) FROM classes").fetchone()[0]
        if existing == 0:
            now = utc_now()
            seed_classes = [
                (
                    "CS-301",
                    "Software Engineering & Design",
                    "Computer Science & Engineering",
                    "Prof. S. Lakshmi Narayana",
                    "LH-304",
                    "Mon-Fri · 09:30 AM - 10:30 AM",
                    now,
                ),
                (
                    "CS-302",
                    "Database Management Systems",
                    "Computer Science & Engineering",
                    "Prof. R. Venkatesh",
                    "LAB-201",
                    "Tue/Thu · 02:00 PM - 04:00 PM",
                    now,
                ),
                (
                    "CS-401",
                    "Cloud & Distributed Systems",
                    "Computer Science & Engineering",
                    "Dr. K. Padmavathi",
                    "LH-402",
                    "Mon/Wed/Fri · 11:30 AM - 12:30 PM",
                    now,
                ),
            ]
            conn.executemany(
                """
                INSERT INTO classes (code, name, department, faculty, room, schedule, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                seed_classes,
            )


def list_classes() -> List[Dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT c.*,
                   (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id) AS student_count,
                   (SELECT COUNT(*) FROM sessions sess WHERE sess.class_id = c.id) AS session_count
            FROM classes c
            ORDER BY c.id ASC
            """
        ).fetchall()
        return [dict(r) for r in rows]


def get_class(class_id: int) -> Optional[Dict[str, Any]]:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM classes WHERE id = ?", (class_id,)).fetchone()
        return dict(row) if row else None


def list_students(class_id: Optional[int] = None) -> List[Dict[str, Any]]:
    with get_conn() as conn:
        if class_id is not None:
            rows = conn.execute(
                "SELECT * FROM students WHERE class_id = ? ORDER BY roll_no ASC",
                (class_id,),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM students ORDER BY class_id ASC, roll_no ASC"
            ).fetchall()
        result = []
        for r in rows:
            d = dict(r)
            d["augmented_paths"] = json.loads(d.pop("augmented_paths_json") or "[]")
            d["resnet_embeddings"] = json.loads(d.pop("resnet_embeddings_json") or "[]")
            d["vgg_embeddings"] = json.loads(d.pop("vgg_embeddings_json") or "[]")
            result.append(d)
        return result


def get_student(student_id: int) -> Optional[Dict[str, Any]]:
    with get_conn() as conn:
        r = conn.execute("SELECT * FROM students WHERE id = ?", (student_id,)).fetchone()
        if not r:
            return None
        d = dict(r)
        d["augmented_paths"] = json.loads(d.pop("augmented_paths_json") or "[]")
        d["resnet_embeddings"] = json.loads(d.pop("resnet_embeddings_json") or "[]")
        d["vgg_embeddings"] = json.loads(d.pop("vgg_embeddings_json") or "[]")
        return d


def upsert_student(
    class_id: int,
    roll_no: str,
    name: str,
    email: str,
    photo_path: str,
    augmented_paths: List[str],
    resnet_embeddings: List[List[float]],
    vgg_embeddings: List[List[float]],
    is_demo: int = 0,
    initial_password: Optional[str] = None,
) -> int:
    now = utc_now()
    with get_conn() as conn:
        existing = conn.execute(
            "SELECT id FROM students WHERE class_id = ? AND roll_no = ?",
            (class_id, roll_no),
        ).fetchone()
        if existing:
            conn.execute(
                """
                UPDATE students
                SET name = ?, email = ?, photo_path = ?, augmented_paths_json = ?,
                    resnet_embeddings_json = ?, vgg_embeddings_json = ?, is_demo = ?
                WHERE id = ?
                """,
                (
                    name,
                    email,
                    photo_path,
                    json.dumps(augmented_paths),
                    json.dumps(resnet_embeddings),
                    json.dumps(vgg_embeddings),
                    is_demo,
                    existing["id"],
                ),
            )
            return int(existing["id"])
        pw_plain = (initial_password or "student123").strip() or "student123"
        pw_hash = _hash_pw(pw_plain)
        cur = conn.execute(
            """
            INSERT INTO students (
                class_id, roll_no, name, email, photo_path, augmented_paths_json,
                resnet_embeddings_json, vgg_embeddings_json, is_demo,
                password_hash, initial_password, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                class_id,
                roll_no,
                name,
                email,
                photo_path,
                json.dumps(augmented_paths),
                json.dumps(resnet_embeddings),
                json.dumps(vgg_embeddings),
                is_demo,
                pw_hash,
                pw_plain,
                now,
            ),
        )
        return int(cur.lastrowid)


def update_student_with_image(
    student_id: int,
    class_id: int,
    roll_no: str,
    name: str,
    email: str,
    photo_path: str,
    augmented_paths: List[str],
    resnet_embeddings: List[List[float]],
    vgg_embeddings: List[List[float]],
) -> Optional[Dict[str, Any]]:
    with get_conn() as conn:
        conn.execute(
            """
            UPDATE students
            SET class_id = ?, roll_no = ?, name = ?, email = ?, photo_path = ?,
                augmented_paths_json = ?, resnet_embeddings_json = ?, vgg_embeddings_json = ?
            WHERE id = ?
            """,
            (
                class_id,
                roll_no.strip(),
                name.strip(),
                email.strip(),
                photo_path,
                json.dumps(augmented_paths),
                json.dumps(resnet_embeddings),
                json.dumps(vgg_embeddings),
                student_id,
            ),
        )
        row = conn.execute("SELECT * FROM students WHERE id = ?", (student_id,)).fetchone()
        if not row:
            return None
        d = dict(row)
        d["augmented_paths"] = json.loads(d.pop("augmented_paths_json") or "[]")
        d["resnet_embeddings"] = json.loads(d.pop("resnet_embeddings_json") or "[]")
        d["vgg_embeddings"] = json.loads(d.pop("vgg_embeddings_json") or "[]")
        return d


def enroll_existing_students_to_class(
    target_class_id: int, student_ids: List[int]
) -> int:
    """Copies existing student records into target_class_id if not already enrolled."""
    if not student_ids:
        return 0
    now = utc_now()
    added = 0
    with get_conn() as conn:
        for sid in student_ids:
            src = conn.execute("SELECT * FROM students WHERE id = ?", (sid,)).fetchone()
            if not src:
                continue
            exists = conn.execute(
                "SELECT id FROM students WHERE class_id = ? AND roll_no = ?",
                (target_class_id, src["roll_no"]),
            ).fetchone()
            if exists:
                continue
            conn.execute(
                """
                INSERT INTO students (
                    class_id, roll_no, name, email, photo_path, augmented_paths_json,
                    resnet_embeddings_json, vgg_embeddings_json, is_demo,
                    password_hash, initial_password, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    target_class_id,
                    src["roll_no"],
                    src["name"],
                    src["email"],
                    src["photo_path"],
                    src["augmented_paths_json"],
                    src["resnet_embeddings_json"],
                    src["vgg_embeddings_json"],
                    src["is_demo"],
                    src["password_hash"] or _hash_pw("student123"),
                    src["initial_password"] or "student123",
                    now,
                ),
            )
            added += 1
    return added


def delete_student(student_id: int) -> bool:
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM students WHERE id = ?", (student_id,))
        return cur.rowcount > 0


def create_session(
    class_id: int,
    title: str,
    model_type: str,
    use_pca: bool,
    threshold: float,
    intervals_total: int,
    min_intervals: int,
    source_mode: str,
) -> int:
    now = utc_now()
    with get_conn() as conn:
        cur = conn.execute(
            """
            INSERT INTO sessions (
                class_id, title, model_type, use_pca, threshold,
                intervals_total, min_intervals, source_mode, status, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'running', ?)
            """,
            (
                class_id,
                title,
                model_type,
                1 if use_pca else 0,
                threshold,
                intervals_total,
                min_intervals,
                source_mode,
                now,
            ),
        )
        return int(cur.lastrowid)


def add_session_frame(
    session_id: int,
    interval_idx: int,
    original_path: str,
    annotated_path: str,
    faces_detected: int,
    faces_recognized: int,
    inference_ms: float,
    detections: List[Dict[str, Any]],
) -> int:
    now = utc_now()
    with get_conn() as conn:
        cur = conn.execute(
            """
            INSERT INTO session_frames (
                session_id, interval_idx, original_path, annotated_path,
                faces_detected, faces_recognized, inference_ms, detections_json, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                session_id,
                interval_idx,
                original_path,
                annotated_path,
                faces_detected,
                faces_recognized,
                inference_ms,
                json.dumps(detections),
                now,
            ),
        )
        return int(cur.lastrowid)


def finalize_session(
    session_id: int,
    avg_inference_ms: float,
    pca_components: int,
    pca_variance: float,
    records: List[Dict[str, Any]],
) -> None:
    now = utc_now()
    with get_conn() as conn:
        conn.execute(
            """
            UPDATE sessions
            SET status = 'completed',
                avg_inference_ms = ?,
                pca_components = ?,
                pca_variance = ?
            WHERE id = ?
            """,
            (avg_inference_ms, pca_components, pca_variance, session_id),
        )
        for rec in records:
            conn.execute(
                """
                INSERT INTO attendance_records (
                    session_id, student_id, intervals_matched, total_intervals,
                    interval_hits_json, max_similarity, avg_similarity, status,
                    manual_override, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
                ON CONFLICT(session_id, student_id) DO UPDATE SET
                    intervals_matched = excluded.intervals_matched,
                    total_intervals = excluded.total_intervals,
                    interval_hits_json = excluded.interval_hits_json,
                    max_similarity = excluded.max_similarity,
                    avg_similarity = excluded.avg_similarity,
                    status = excluded.status,
                    updated_at = excluded.updated_at
                """,
                (
                    session_id,
                    rec["student_id"],
                    rec["intervals_matched"],
                    rec["total_intervals"],
                    json.dumps(rec["interval_hits"]),
                    rec["max_similarity"],
                    rec["avg_similarity"],
                    rec["status"],
                    now,
                ),
            )


def list_sessions(class_id: Optional[int] = None) -> List[Dict[str, Any]]:
    with get_conn() as conn:
        sql = """
            SELECT s.*, c.code AS class_code, c.name AS class_name,
                   (SELECT COUNT(*) FROM attendance_records ar WHERE ar.session_id = s.id AND ar.status = 'Present') AS present_count,
                   (SELECT COUNT(*) FROM attendance_records ar WHERE ar.session_id = s.id) AS total_students
            FROM sessions s
            JOIN classes c ON c.id = s.class_id
        """
        params: tuple = ()
        if class_id is not None:
            sql += " WHERE s.class_id = ?"
            params = (class_id,)
        sql += " ORDER BY s.id DESC"
        rows = conn.execute(sql, params).fetchall()
        return [dict(r) for r in rows]


def get_session_detail(session_id: int) -> Optional[Dict[str, Any]]:
    with get_conn() as conn:
        row = conn.execute(
            """
            SELECT s.*, c.code AS class_code, c.name AS class_name, c.room AS room, c.faculty AS faculty
            FROM sessions s
            JOIN classes c ON c.id = s.class_id
            WHERE s.id = ?
            """,
            (session_id,),
        ).fetchone()
        if not row:
            return None
        session = dict(row)
        frames = conn.execute(
            "SELECT * FROM session_frames WHERE session_id = ? ORDER BY interval_idx ASC",
            (session_id,),
        ).fetchall()
        session["frames"] = []
        for f in frames:
            fd = dict(f)
            fd["detections"] = json.loads(fd.pop("detections_json") or "[]")
            session["frames"].append(fd)

        records = conn.execute(
            """
            SELECT ar.*, st.roll_no, st.name AS student_name, st.photo_path, st.email
            FROM attendance_records ar
            JOIN students st ON st.id = ar.student_id
            WHERE ar.session_id = ?
            ORDER BY st.roll_no ASC
            """,
            (session_id,),
        ).fetchall()
        session["records"] = []
        for r in records:
            rd = dict(r)
            rd["interval_hits"] = json.loads(rd.pop("interval_hits_json") or "[]")
            session["records"].append(rd)
        return session


def toggle_attendance_override(record_id: int, status: str) -> Optional[Dict[str, Any]]:
    now = utc_now()
    with get_conn() as conn:
        sess = conn.execute(
            """
            SELECT s.is_submitted
            FROM attendance_records ar
            JOIN sessions s ON s.id = ar.session_id
            WHERE ar.id = ?
            """,
            (record_id,),
        ).fetchone()
        if not sess:
            return None
        if sess["is_submitted"] == 1:
            raise PermissionError(
                "This attendance report has been submitted and locked. No further changes are allowed."
            )
        conn.execute(
            """
            UPDATE attendance_records
            SET status = ?, manual_override = 1, updated_at = ?
            WHERE id = ?
            """,
            (status, now, record_id),
        )
        row = conn.execute(
            "SELECT * FROM attendance_records WHERE id = ?", (record_id,)
        ).fetchone()
        return dict(row) if row else None


def submit_session(session_id: int, submitted_by: str) -> Optional[Dict[str, Any]]:
    now = utc_now()
    with get_conn() as conn:
        cur = conn.execute(
            """
            UPDATE sessions
            SET is_submitted = 1, submitted_at = ?, submitted_by = ?
            WHERE id = ?
            """,
            (now, submitted_by, session_id),
        )
        if cur.rowcount == 0:
            return None
    return get_session_detail(session_id)


def create_class(
    code: str, name: str, department: str, faculty: str, room: str, schedule: str
) -> Dict[str, Any]:
    now = utc_now()
    with get_conn() as conn:
        cur = conn.execute(
            """
            INSERT INTO classes (code, name, department, faculty, room, schedule, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (code.strip(), name.strip(), department.strip(), faculty.strip(), room.strip(), schedule.strip(), now),
        )
        cid = int(cur.lastrowid)
        row = conn.execute("SELECT * FROM classes WHERE id = ?", (cid,)).fetchone()
        return dict(row)


def delete_class(class_id: int) -> bool:
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM classes WHERE id = ?", (class_id,))
        return cur.rowcount > 0


def update_class(
    class_id: int,
    code: str,
    name: str,
    department: str,
    faculty: str,
    room: str,
    schedule: str,
) -> Optional[Dict[str, Any]]:
    with get_conn() as conn:
        conn.execute(
            """
            UPDATE classes
            SET code = ?, name = ?, department = ?, faculty = ?, room = ?, schedule = ?
            WHERE id = ?
            """,
            (
                code.strip(),
                name.strip(),
                department.strip(),
                faculty.strip(),
                room.strip(),
                schedule.strip(),
                class_id,
            ),
        )
        row = conn.execute("SELECT * FROM classes WHERE id = ?", (class_id,)).fetchone()
        return dict(row) if row else None


def update_student_meta(
    student_id: int,
    class_id: int,
    roll_no: str,
    name: str,
    email: str,
) -> Optional[Dict[str, Any]]:
    with get_conn() as conn:
        conn.execute(
            """
            UPDATE students
            SET class_id = ?, roll_no = ?, name = ?, email = ?
            WHERE id = ?
            """,
            (class_id, roll_no.strip(), name.strip(), email.strip(), student_id),
        )
        row = conn.execute("SELECT * FROM students WHERE id = ?", (student_id,)).fetchone()
        return dict(row) if row else None


def delete_session(session_id: int) -> bool:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT is_submitted FROM sessions WHERE id = ?", (session_id,)
        ).fetchone()
        if not row:
            return False
        if row["is_submitted"] == 1:
            raise PermissionError(
                "Submitted attendance reports are locked and cannot be deleted."
            )
        cur = conn.execute("DELETE FROM sessions WHERE id = ?", (session_id,))
        return cur.rowcount > 0


def get_dashboard_summary(class_id: Optional[int] = None) -> Dict[str, Any]:
    with get_conn() as conn:
        classes = conn.execute(
            """
            SELECT c.*,
                   (SELECT COUNT(*) FROM students st WHERE st.class_id = c.id) AS student_count,
                   (SELECT COUNT(*) FROM sessions s WHERE s.class_id = c.id) AS session_count
            FROM classes c
            ORDER BY c.id ASC
            """
        ).fetchall()

        class_breakdown = []
        for c in classes:
            cid = c["id"]
            agg = conn.execute(
                """
                SELECT COUNT(*) AS total_marks,
                       SUM(CASE WHEN ar.status = 'Present' THEN 1 ELSE 0 END) AS present_marks,
                       AVG(s.avg_inference_ms) AS avg_ms
                FROM attendance_records ar
                JOIN sessions s ON s.id = ar.session_id
                WHERE s.class_id = ?
                """,
                (cid,),
            ).fetchone()
            tot_m = agg["total_marks"] or 0
            pres_m = agg["present_marks"] or 0
            rate = round((pres_m / tot_m) * 100.0, 1) if tot_m > 0 else 0.0
            class_breakdown.append(
                {
                    "id": cid,
                    "code": c["code"],
                    "name": c["name"],
                    "faculty": c["faculty"],
                    "room": c["room"],
                    "schedule": c["schedule"],
                    "student_count": c["student_count"],
                    "session_count": c["session_count"],
                    "attendance_rate": rate,
                    "avg_inference_ms": round(float(agg["avg_ms"] or 0.0), 1),
                }
            )

        sess_where = "WHERE s.class_id = ?" if class_id is not None else ""
        sess_params = (class_id,) if class_id is not None else ()

        overall_row = conn.execute(
            f"""
            SELECT COUNT(DISTINCT s.id) AS sessions_count,
                   COUNT(ar.id) AS total_records,
                   SUM(CASE WHEN ar.status = 'Present' THEN 1 ELSE 0 END) AS present_records,
                   AVG(s.avg_inference_ms) AS avg_ms
            FROM sessions s
            LEFT JOIN attendance_records ar ON ar.session_id = s.id
            {sess_where}
            """,
            sess_params,
        ).fetchone()

        stu_count_sql = (
            "SELECT COUNT(*) FROM students WHERE class_id = ?"
            if class_id is not None
            else "SELECT COUNT(*) FROM students"
        )
        total_students = conn.execute(stu_count_sql, sess_params).fetchone()[0]

        tot_rec = overall_row["total_records"] or 0
        pres_rec = overall_row["present_records"] or 0
        overall_rate = round((pres_rec / tot_rec) * 100.0, 1) if tot_rec > 0 else 0.0

        recent_sessions = conn.execute(
            f"""
            SELECT s.id, s.class_id, c.code AS class_code, c.name AS class_name,
                   s.title, s.model_type, s.use_pca, s.source_mode,
                   s.avg_inference_ms, s.created_at,
                   (SELECT COUNT(*) FROM attendance_records ar WHERE ar.session_id = s.id AND ar.status = 'Present') AS present_count,
                   (SELECT COUNT(*) FROM attendance_records ar WHERE ar.session_id = s.id) AS total_students
            FROM sessions s
            JOIN classes c ON c.id = s.class_id
            {sess_where}
            ORDER BY s.id DESC
            LIMIT 8
            """,
            sess_params,
        ).fetchall()

        low_att_rows = conn.execute(
            f"""
            SELECT st.id, st.roll_no, st.name, st.photo_path, c.code AS class_code,
                   COUNT(ar.id) AS sessions_attended_total,
                   SUM(CASE WHEN ar.status = 'Present' THEN 1 ELSE 0 END) AS present_count
            FROM students st
            JOIN classes c ON c.id = st.class_id
            LEFT JOIN attendance_records ar ON ar.student_id = st.id
            {"WHERE st.class_id = ?" if class_id is not None else ""}
            GROUP BY st.id
            HAVING sessions_attended_total > 0
            """,
            sess_params,
        ).fetchall()

        low_attendance_alerts = []
        for row in low_att_rows:
            tot_s = row["sessions_attended_total"] or 0
            pres_s = row["present_count"] or 0
            pct = round((pres_s / tot_s) * 100.0, 1) if tot_s > 0 else 100.0
            if pct < 75.0:
                low_attendance_alerts.append(
                    {
                        "student_id": row["id"],
                        "roll_no": row["roll_no"],
                        "name": row["name"],
                        "photo_path": row["photo_path"],
                        "class_code": row["class_code"],
                        "present_count": pres_s,
                        "total_sessions": tot_s,
                        "attendance_pct": pct,
                    }
                )
        low_attendance_alerts.sort(key=lambda x: x["attendance_pct"])

        return {
            "kpis": {
                "total_classes": len(classes),
                "total_students": total_students,
                "total_sessions": overall_row["sessions_count"] or 0,
                "overall_attendance_rate": overall_rate,
                "avg_inference_ms": round(float(overall_row["avg_ms"] or 0.0), 1),
            },
            "class_breakdown": class_breakdown,
            "recent_sessions": [dict(r) for r in recent_sessions],
            "low_attendance_alerts": low_attendance_alerts,
        }


def get_student_attendance_history(student_id: int) -> Optional[Dict[str, Any]]:
    with get_conn() as conn:
        stu = conn.execute(
            """
            SELECT st.*, c.code AS class_code, c.name AS class_name, c.faculty AS faculty
            FROM students st
            JOIN classes c ON c.id = st.class_id
            WHERE st.id = ?
            """,
            (student_id,),
        ).fetchone()
        if not stu:
            return None

        rows = conn.execute(
            """
            SELECT ar.*, s.title AS session_title, s.model_type, s.source_mode,
                   s.created_at AS session_date, c.code AS class_code
            FROM attendance_records ar
            JOIN sessions s ON s.id = ar.session_id
            JOIN classes c ON c.id = s.class_id
            WHERE ar.student_id = ?
            ORDER BY s.id DESC
            """,
            (student_id,),
        ).fetchall()

        history = []
        present_cnt = 0
        for r in rows:
            d = dict(r)
            d["interval_hits"] = json.loads(d.pop("interval_hits_json") or "[]")
            if d["status"] == "Present":
                present_cnt += 1
            history.append(d)

        total_sess = len(history)
        pct = round((present_cnt / total_sess) * 100.0, 1) if total_sess > 0 else 0.0
        return {
            "student": {
                "id": stu["id"],
                "roll_no": stu["roll_no"],
                "name": stu["name"],
                "email": stu["email"],
                "photo_path": stu["photo_path"],
                "class_id": stu["class_id"],
                "class_code": stu["class_code"],
                "class_name": stu["class_name"],
                "faculty": stu["faculty"],
            },
            "summary": {
                "total_sessions": total_sess,
                "present_count": present_cnt,
                "absent_count": total_sess - present_cnt,
                "attendance_pct": pct,
            },
            "history": history,
        }


def authenticate_user(
    identifier: str, password: str, expected_role: Optional[str] = None
) -> Dict[str, Any]:
    """
    Authenticates a user or student, enforces role-based login selection,
    checks role_permissions.is_enabled, and updates last_login_at.
    Raises ValueError or PermissionError with descriptive message on failure.
    """
    ident = identifier.strip().lower()
    pw_hash = _hash_pw(password)
    now = utc_now()

    with get_conn() as conn:
        # Check staff users table first
        u = conn.execute(
            "SELECT id, username, password_hash, full_name, role, class_id FROM users WHERE LOWER(username) = ?",
            (ident,),
        ).fetchone()
        if u and u["password_hash"] == pw_hash:
            actual_role = u["role"]
            if expected_role and actual_role != expected_role:
                raise PermissionError(
                    f"Access denied: This account belongs to '{actual_role}', not '{expected_role}'."
                )
            rp = conn.execute(
                "SELECT is_enabled FROM role_permissions WHERE role = ?",
                (actual_role,),
            ).fetchone()
            if rp and rp["is_enabled"] == 0:
                raise PermissionError(
                    f"Login for '{actual_role}' role is currently disabled by System Administrator."
                )
            conn.execute("UPDATE users SET last_login_at = ? WHERE id = ?", (now, u["id"]))
            return {
                "id": u["id"],
                "username": u["username"],
                "full_name": u["full_name"],
                "role": actual_role,
                "class_id": u["class_id"],
                "student_id": None,
            }

        # Check enrolled students
        st = conn.execute(
            "SELECT id, roll_no, name, email, class_id, password_hash FROM students WHERE LOWER(roll_no) = ? OR LOWER(email) = ?",
            (ident, ident),
        ).fetchone()
        if st:
            stored_hash = st["password_hash"] or _hash_pw("student123")
            if stored_hash == pw_hash:
                if expected_role and expected_role != "student":
                    raise PermissionError(
                        f"Access denied: This account belongs to 'student', not '{expected_role}'."
                    )
                rp = conn.execute(
                    "SELECT is_enabled FROM role_permissions WHERE role = 'student'"
                ).fetchone()
                if rp and rp["is_enabled"] == 0:
                    raise PermissionError(
                        "Login for 'student' role is currently disabled by System Administrator."
                    )
                conn.execute(
                    "UPDATE students SET last_login_at = ? WHERE id = ?",
                    (now, st["id"]),
                )
                return {
                    "id": 1000 + int(st["id"]),
                    "username": st["roll_no"],
                    "full_name": st["name"],
                    "role": "student",
                    "class_id": st["class_id"],
                    "student_id": st["id"],
                }

    raise ValueError("Invalid credentials. Check your email/roll number and password.")


def get_class_reports(class_id: Optional[int] = None) -> List[Dict[str, Any]]:
    """
    Returns comprehensive class-wise attendance reports and student-level
    attendance summaries for HOD and Admin reporting views.
    """
    with get_conn() as conn:
        if class_id is not None:
            classes = conn.execute(
                "SELECT * FROM classes WHERE id = ? ORDER BY id ASC", (class_id,)
            ).fetchall()
        else:
            classes = conn.execute("SELECT * FROM classes ORDER BY id ASC").fetchall()

        reports: List[Dict[str, Any]] = []
        for c in classes:
            cid = c["id"]
            sess_info = conn.execute(
                """
                SELECT COUNT(*) AS session_count,
                       MAX(created_at) AS last_session_at
                FROM sessions
                WHERE class_id = ?
                """,
                (cid,),
            ).fetchone()

            stu_rows = conn.execute(
                """
                SELECT st.id, st.roll_no, st.name, st.email, st.photo_path,
                       COUNT(ar.id) AS total_sessions,
                       SUM(CASE WHEN ar.status = 'Present' THEN 1 ELSE 0 END) AS present_count
                FROM students st
                LEFT JOIN attendance_records ar ON ar.student_id = st.id
                WHERE st.class_id = ?
                GROUP BY st.id
                ORDER BY st.roll_no ASC
                """,
                (cid,),
            ).fetchall()

            students_summary = []
            total_marks = 0
            total_present = 0
            below_75 = 0
            for sr in stu_rows:
                tot = sr["total_sessions"] or 0
                pres = sr["present_count"] or 0
                pct = round((pres / tot) * 100.0, 1) if tot > 0 else 0.0
                total_marks += tot
                total_present += pres
                if tot > 0 and pct < 75.0:
                    below_75 += 1
                students_summary.append(
                    {
                        "student_id": sr["id"],
                        "roll_no": sr["roll_no"],
                        "name": sr["name"],
                        "email": sr["email"],
                        "photo_path": sr["photo_path"],
                        "total_sessions": tot,
                        "present_count": pres,
                        "absent_count": tot - pres,
                        "attendance_pct": pct,
                        "eligible": tot == 0 or pct >= 75.0,
                    }
                )

            class_rate = (
                round((total_present / total_marks) * 100.0, 1)
                if total_marks > 0
                else 0.0
            )
            reports.append(
                {
                    "id": cid,
                    "code": c["code"],
                    "name": c["name"],
                    "department": c["department"],
                    "faculty": c["faculty"],
                    "room": c["room"],
                    "schedule": c["schedule"],
                    "student_count": len(students_summary),
                    "session_count": sess_info["session_count"] or 0,
                    "last_session_at": sess_info["last_session_at"],
                    "attendance_rate": class_rate,
                    "below_75_count": below_75,
                    "students": students_summary,
                }
            )
        return reports


def _hash_pw(password: str) -> str:
    return hashlib.sha256(f"smartattend:{password}".encode()).hexdigest()


def list_users() -> List[Dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT u.id, u.username, u.full_name, u.role, u.class_id,
                   u.last_login_at, u.created_at,
                   c.code AS class_code, c.name AS class_name
            FROM users u
            LEFT JOIN classes c ON c.id = u.class_id
            ORDER BY u.id ASC
            """
        ).fetchall()
        return [dict(r) for r in rows]


def list_student_accounts() -> List[Dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT st.id, st.roll_no, st.name, st.email, st.class_id,
                   st.initial_password, st.last_login_at, st.created_at,
                   c.code AS class_code, c.name AS class_name
            FROM students st
            JOIN classes c ON c.id = st.class_id
            ORDER BY c.id ASC, st.roll_no ASC
            """
        ).fetchall()
        return [dict(r) for r in rows]


def reset_student_password(student_id: int, new_password: str) -> bool:
    pw = new_password.strip()
    if not pw:
        raise ValueError("New password cannot be empty.")
    with get_conn() as conn:
        cur = conn.execute(
            "UPDATE students SET password_hash = ?, initial_password = ? WHERE id = ?",
            (_hash_pw(pw), pw, student_id),
        )
        return cur.rowcount > 0


def change_user_password(
    username: str,
    role: str,
    current_password: str,
    new_password: str,
    student_id: Optional[int] = None,
) -> None:
    if role not in ("hod", "teacher", "student"):
        raise PermissionError(
            "Self-service password change is enabled only for HOD, Teacher, and Student accounts."
        )
    if not new_password.strip() or len(new_password.strip()) < 4:
        raise ValueError("New password must be at least 4 characters.")

    with get_conn() as conn:
        rp = conn.execute(
            "SELECT can_change_password FROM role_permissions WHERE role = ?",
            (role,),
        ).fetchone()
        if rp and rp["can_change_password"] == 0:
            raise PermissionError(
                f"Password change is currently disabled for '{role}' by System Administrator."
            )

        curr_hash = _hash_pw(current_password)
        new_hash = _hash_pw(new_password.strip())

        if role == "student":
            st = conn.execute(
                "SELECT id, password_hash FROM students WHERE id = ? OR LOWER(roll_no) = ?",
                (student_id or -1, username.strip().lower()),
            ).fetchone()
            if not st:
                raise ValueError("Student account not found.")
            stored = st["password_hash"] or _hash_pw("student123")
            if stored != curr_hash:
                raise ValueError("Current password is incorrect.")
            conn.execute(
                "UPDATE students SET password_hash = ?, initial_password = ? WHERE id = ?",
                (new_hash, new_password.strip(), st["id"]),
            )
        else:
            u = conn.execute(
                "SELECT id, password_hash FROM users WHERE LOWER(username) = ? AND role = ?",
                (username.strip().lower(), role),
            ).fetchone()
            if not u:
                raise ValueError("User account not found.")
            if u["password_hash"] != curr_hash:
                raise ValueError("Current password is incorrect.")
            conn.execute(
                "UPDATE users SET password_hash = ? WHERE id = ?",
                (new_hash, u["id"]),
            )


def get_role_permissions() -> Dict[str, Dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM role_permissions").fetchall()
        res: Dict[str, Dict[str, Any]] = {}
        for r in rows:
            res[r["role"]] = {
                "role": r["role"],
                "is_enabled": bool(r["is_enabled"]),
                "allowed_tabs": json.loads(r["allowed_tabs_json"] or "[]"),
                "can_change_password": bool(r["can_change_password"]),
                "updated_at": r["updated_at"],
            }
        return res


def update_role_permission(
    role: str,
    is_enabled: bool,
    allowed_tabs: List[str],
    can_change_password: bool,
) -> Dict[str, Any]:
    now = utc_now()
    if role == "admin":
        is_enabled = True
        if "users" not in allowed_tabs:
            allowed_tabs = list(allowed_tabs) + ["users"]
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO role_permissions (role, is_enabled, allowed_tabs_json, can_change_password, updated_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(role) DO UPDATE SET
                is_enabled = excluded.is_enabled,
                allowed_tabs_json = excluded.allowed_tabs_json,
                can_change_password = excluded.can_change_password,
                updated_at = excluded.updated_at
            """,
            (role, 1 if is_enabled else 0, json.dumps(allowed_tabs), 1 if can_change_password else 0, now),
        )
    return get_role_permissions()[role]


def create_user(
    username: str,
    password: str,
    full_name: str,
    role: str,
    class_id: Optional[int] = None,
) -> Dict[str, Any]:
    now = utc_now()
    with get_conn() as conn:
        cur = conn.execute(
            """
            INSERT INTO users (username, password_hash, full_name, role, class_id, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (username.strip().lower(), _hash_pw(password), full_name.strip(), role, class_id, now),
        )
        uid = int(cur.lastrowid)
        row = conn.execute(
            "SELECT id, username, full_name, role, class_id, created_at FROM users WHERE id = ?",
            (uid,),
        ).fetchone()
        return dict(row)


def update_user(
    user_id: int,
    username: str,
    full_name: str,
    role: str,
    class_id: Optional[int] = None,
    password: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    with get_conn() as conn:
        if password:
            conn.execute(
                """
                UPDATE users
                SET username = ?, password_hash = ?, full_name = ?, role = ?, class_id = ?
                WHERE id = ?
                """,
                (username.strip().lower(), _hash_pw(password), full_name.strip(), role, class_id, user_id),
            )
        else:
            conn.execute(
                """
                UPDATE users
                SET username = ?, full_name = ?, role = ?, class_id = ?
                WHERE id = ?
                """,
                (username.strip().lower(), full_name.strip(), role, class_id, user_id),
            )
        row = conn.execute(
            "SELECT id, username, full_name, role, class_id, created_at FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()
        return dict(row) if row else None


def delete_user(user_id: int) -> bool:
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM users WHERE id = ?", (user_id,))
        return cur.rowcount > 0
