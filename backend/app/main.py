import csv
import io
from pathlib import Path
from typing import Any, Dict, List, Optional

import cv2
from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from . import database as db
from .config import (
    DATA_DIR,
    DEFAULT_THRESHOLD,
    DEMO_DIR,
    ENGINE_PROFILES,
    INTERVALS_TOTAL,
    MIN_INTERVALS_PRESENT,
    PROJECT_INFO,
)
from .demo_seeder import ensure_demo_seeded, get_demo_cctv_frames
from .face_detector import get_detector
from .feature_extractor import get_extractor
from .pca_matcher import fit_student_gallery
from .pipeline import (
    analyze_single_frame,
    decode_base64_image,
    decode_image_bytes,
    enroll_student_from_image,
    ensure_student_model_embeddings,
    extract_video_intervals,
    run_multi_interval_session,
    save_custom_report_session,
)

app = FastAPI(
    title="SmartAttend AI — Real-Time Classroom Multi-Face Attendance API",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/media", StaticFiles(directory=str(DATA_DIR)), name="media")
app.mount("/demo_media", StaticFiles(directory=str(DEMO_DIR)), name="demo_media")


@app.on_event("startup")
def on_startup() -> None:
    db.init_db()
    ensure_demo_seeded()


class QuickDemoRequest(BaseModel):
    class_id: int = 1
    model_type: str = "resnet50"
    use_pca: bool = True
    threshold: float = DEFAULT_THRESHOLD
    min_intervals: int = MIN_INTERVALS_PRESENT
    title: Optional[str] = None


class WebcamFrameRequest(BaseModel):
    class_id: int = 1
    image_base64: str
    model_type: str = "resnet50"
    use_pca: bool = True
    threshold: float = DEFAULT_THRESHOLD


class WebcamSessionRequest(BaseModel):
    class_id: int = 1
    frames_base64: List[str]
    model_type: str = "resnet50"
    use_pca: bool = True
    threshold: float = DEFAULT_THRESHOLD
    min_intervals: int = MIN_INTERVALS_PRESENT
    title: Optional[str] = None


class OverrideRequest(BaseModel):
    status: str


class EnrollBase64Request(BaseModel):
    class_id: int = 1
    roll_no: str
    name: str
    email: str = ""
    image_base64: str
    initial_password: str = "student123"


class CreateClassRequest(BaseModel):
    code: str
    name: str
    department: str = "Artificial Intelligence & Data Science"
    faculty: str
    room: str = "CCTV-LH-101"
    schedule: str = "Mon-Fri · 10:00 AM - 11:00 AM"
    student_ids: Optional[List[int]] = None


class EnrollExistingRequest(BaseModel):
    student_ids: List[int]


class LoginRequest(BaseModel):
    username: str
    password: str
    role: Optional[str] = None


class ChangePasswordRequest(BaseModel):
    username: str
    role: str
    student_id: Optional[int] = None
    current_password: str
    new_password: str


class ResetStudentPasswordRequest(BaseModel):
    new_password: str


class RolePermissionUpdateRequest(BaseModel):
    is_enabled: bool
    allowed_tabs: List[str]
    can_change_password: bool


class SaveReportRequest(BaseModel):
    class_id: int = 1
    title: str
    frames_base64: List[str] = []
    model_type: str = "resnet50"
    use_pca: bool = True
    threshold: float = DEFAULT_THRESHOLD
    min_intervals: int = 1
    custom_statuses: Dict[str, Dict[str, Any]] = {}


class UserCreateRequest(BaseModel):
    username: str
    password: str
    full_name: str
    role: str
    class_id: Optional[int] = None


class UserUpdateRequest(BaseModel):
    username: str
    full_name: str
    role: str
    class_id: Optional[int] = None
    password: Optional[str] = None


class StudentUpdateRequest(BaseModel):
    class_id: int
    roll_no: str
    name: str
    email: str = ""
    image_base64: Optional[str] = None


def _require_role(x_user_role: Optional[str], allowed: tuple) -> None:
    if x_user_role and x_user_role.lower() not in allowed:
        raise HTTPException(
            status_code=403,
            detail=f"Permission denied for role '{x_user_role}'.",
        )


@app.post("/api/auth/login")
def api_login(req: LoginRequest) -> dict:
    try:
        user = db.authenticate_user(req.username, req.password, expected_role=req.role)
        perms = db.get_role_permissions()
        return {"user": user, "role_permissions": perms.get(user["role"], {})}
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=401, detail=str(exc))


@app.post("/api/auth/change-password")
def api_change_password(req: ChangePasswordRequest) -> dict:
    try:
        db.change_user_password(
            username=req.username,
            role=req.role,
            current_password=req.current_password,
            new_password=req.new_password,
            student_id=req.student_id,
        )
        return {"updated": True}
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.get("/api/roles/permissions")
def api_get_role_permissions() -> dict:
    return db.get_role_permissions()


@app.put("/api/roles/permissions/{role_name}")
def api_update_role_permission(
    role_name: str,
    req: RolePermissionUpdateRequest,
    x_user_role: Optional[str] = Header(default=None),
) -> dict:
    _require_role(x_user_role, ("admin",))
    if role_name not in ("admin", "hod", "teacher", "student"):
        raise HTTPException(status_code=400, detail="Invalid role name")
    return db.update_role_permission(
        role=role_name,
        is_enabled=req.is_enabled,
        allowed_tabs=req.allowed_tabs,
        can_change_password=req.can_change_password,
    )


@app.get("/api/health")
def health() -> dict:
    detector = get_detector()
    extractor = get_extractor()
    return {
        "status": "ok",
        "detector": detector.backend_name,
        "device": "CPU Acceleration",
        "resnet50_loaded": extractor.is_loaded("resnet50"),
        "vgg16_loaded": extractor.is_loaded("vgg16"),
        "sface_loaded": extractor.is_loaded("sface"),
        "project": PROJECT_INFO,
    }


@app.get("/api/dashboard")
def api_dashboard(class_id: Optional[int] = None) -> dict:
    return db.get_dashboard_summary(class_id=class_id)


@app.get("/api/classes")
def api_list_classes() -> list:
    return db.list_classes()


@app.post("/api/classes")
def api_create_class(
    req: CreateClassRequest, x_user_role: Optional[str] = Header(default=None)
) -> dict:
    _require_role(x_user_role, ("admin",))
    try:
        cls = db.create_class(
            code=req.code,
            name=req.name,
            department=req.department,
            faculty=req.faculty,
            room=req.room,
            schedule=req.schedule,
        )
        if req.student_ids:
            db.enroll_existing_students_to_class(cls["id"], req.student_ids)
        return cls
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not create class: {exc}")


@app.post("/api/classes/{class_id}/enroll-existing")
def api_enroll_existing_to_class(
    class_id: int,
    req: EnrollExistingRequest,
    x_user_role: Optional[str] = Header(default=None),
) -> dict:
    _require_role(x_user_role, ("admin",))
    if not db.get_class(class_id):
        raise HTTPException(status_code=404, detail="Class not found")
    added = db.enroll_existing_students_to_class(class_id, req.student_ids)
    return {"added": added, "class_id": class_id}


@app.put("/api/classes/{class_id}")
def api_update_class(
    class_id: int,
    req: CreateClassRequest,
    x_user_role: Optional[str] = Header(default=None),
) -> dict:
    _require_role(x_user_role, ("admin",))
    try:
        updated = db.update_class(
            class_id=class_id,
            code=req.code,
            name=req.name,
            department=req.department,
            faculty=req.faculty,
            room=req.room,
            schedule=req.schedule,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not update class: {exc}")
    if not updated:
        raise HTTPException(status_code=404, detail="Class not found")
    return updated


@app.delete("/api/classes/{class_id}")
def api_delete_class(
    class_id: int, x_user_role: Optional[str] = Header(default=None)
) -> dict:
    _require_role(x_user_role, ("admin",))
    ok = db.delete_class(class_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Class not found")
    return {"deleted": True, "id": class_id}


@app.get("/api/users")
def api_list_users(x_user_role: Optional[str] = Header(default=None)) -> list:
    _require_role(x_user_role, ("admin",))
    return db.list_users()


@app.post("/api/users")
def api_create_user(
    req: UserCreateRequest, x_user_role: Optional[str] = Header(default=None)
) -> dict:
    _require_role(x_user_role, ("admin",))
    if req.role not in ("admin", "hod", "teacher"):
        raise HTTPException(status_code=400, detail="Role must be admin, hod, or teacher")
    try:
        return db.create_user(
            username=req.username,
            password=req.password,
            full_name=req.full_name,
            role=req.role,
            class_id=req.class_id,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not create user: {exc}")


@app.put("/api/users/{user_id}")
def api_update_user(
    user_id: int,
    req: UserUpdateRequest,
    x_user_role: Optional[str] = Header(default=None),
) -> dict:
    _require_role(x_user_role, ("admin",))
    if req.role not in ("admin", "hod", "teacher"):
        raise HTTPException(status_code=400, detail="Role must be admin, hod, or teacher")
    try:
        updated = db.update_user(
            user_id=user_id,
            username=req.username,
            full_name=req.full_name,
            role=req.role,
            class_id=req.class_id,
            password=req.password or None,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not update user: {exc}")
    if not updated:
        raise HTTPException(status_code=404, detail="User not found")
    return updated


@app.delete("/api/users/{user_id}")
def api_delete_user(
    user_id: int, x_user_role: Optional[str] = Header(default=None)
) -> dict:
    _require_role(x_user_role, ("admin",))
    ok = db.delete_user(user_id)
    if not ok:
        raise HTTPException(status_code=404, detail="User not found")
    return {"deleted": True, "id": user_id}


@app.get("/api/students/accounts")
def api_list_student_accounts(
    x_user_role: Optional[str] = Header(default=None),
) -> list:
    _require_role(x_user_role, ("admin",))
    return db.list_student_accounts()


@app.post("/api/students/{student_id}/reset-password")
def api_reset_student_password(
    student_id: int,
    req: ResetStudentPasswordRequest,
    x_user_role: Optional[str] = Header(default=None),
) -> dict:
    _require_role(x_user_role, ("admin",))
    try:
        ok = db.reset_student_password(student_id, req.new_password)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if not ok:
        raise HTTPException(status_code=404, detail="Student not found")
    return {"reset": True, "student_id": student_id}


@app.get("/api/students/{student_id}/attendance")
def api_student_attendance(student_id: int) -> dict:
    data = db.get_student_attendance_history(student_id)
    if not data:
        raise HTTPException(status_code=404, detail="Student not found")
    return data


@app.get("/api/students")
def api_list_students(class_id: Optional[int] = None) -> list:
    students = db.list_students(class_id)
    # Strip raw float embedding arrays from list response for lightweight payload
    cleaned = []
    for st in students:
        cleaned.append(
            {
                "id": st["id"],
                "class_id": st["class_id"],
                "roll_no": st["roll_no"],
                "name": st["name"],
                "email": st["email"],
                "photo_path": st["photo_path"],
                "augmented_paths": st["augmented_paths"],
                "has_resnet": len(st["resnet_embeddings"]) > 0,
                "has_vgg": len(st["vgg_embeddings"]) > 0,
                "augmentation_count": len(st["augmented_paths"]),
                "is_demo": st["is_demo"],
                "created_at": st["created_at"],
            }
        )
    return cleaned


@app.post("/api/students/enroll")
async def api_enroll_student_upload(
    class_id: int = Form(1),
    roll_no: str = Form(...),
    name: str = Form(...),
    email: str = Form(""),
    initial_password: str = Form("student123"),
    file: UploadFile = File(...),
) -> dict:
    raw = await file.read()
    img = decode_image_bytes(raw)
    st = enroll_student_from_image(
        class_id=class_id,
        roll_no=roll_no.strip(),
        name=name.strip(),
        email=email.strip(),
        img_bgr=img,
        is_demo=0,
        extract_vgg=False,
        initial_password=initial_password,
    )
    return {
        "id": st["id"],
        "class_id": st["class_id"],
        "roll_no": st["roll_no"],
        "name": st["name"],
        "email": st["email"],
        "photo_path": st["photo_path"],
        "augmented_paths": st["augmented_paths"],
        "augmentation_count": len(st["augmented_paths"]),
    }


@app.post("/api/students/enroll-webcam")
def api_enroll_student_webcam(req: EnrollBase64Request) -> dict:
    img = decode_base64_image(req.image_base64)
    st = enroll_student_from_image(
        class_id=req.class_id,
        roll_no=req.roll_no.strip(),
        name=req.name.strip(),
        email=req.email.strip(),
        img_bgr=img,
        is_demo=0,
        extract_vgg=False,
        initial_password=req.initial_password,
    )
    return {
        "id": st["id"],
        "class_id": st["class_id"],
        "roll_no": st["roll_no"],
        "name": st["name"],
        "email": st["email"],
        "photo_path": st["photo_path"],
        "augmented_paths": st["augmented_paths"],
        "augmentation_count": len(st["augmented_paths"]),
    }


@app.put("/api/students/{student_id}")
def api_update_student(
    student_id: int,
    req: StudentUpdateRequest,
    x_user_role: Optional[str] = Header(default=None),
) -> dict:
    _require_role(x_user_role, ("admin", "teacher"))
    existing = db.get_student(student_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Student not found")

    if req.image_base64:
        img = decode_base64_image(req.image_base64)
        st = enroll_student_from_image(
            class_id=req.class_id,
            roll_no=req.roll_no.strip(),
            name=req.name.strip(),
            email=req.email.strip(),
            img_bgr=img,
            is_demo=existing.get("is_demo", 0),
            extract_vgg=False,
            student_id=student_id,
        )
        return {
            "id": st["id"],
            "class_id": st["class_id"],
            "roll_no": st["roll_no"],
            "name": st["name"],
            "email": st["email"],
            "photo_path": st["photo_path"],
            "augmented_paths": st["augmented_paths"],
            "augmentation_count": len(st["augmented_paths"]),
        }

    try:
        updated = db.update_student_meta(
            student_id=student_id,
            class_id=req.class_id,
            roll_no=req.roll_no,
            name=req.name,
            email=req.email,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not update student: {exc}")
    if not updated:
        raise HTTPException(status_code=404, detail="Student not found")
    return updated


@app.delete("/api/students/{student_id}")
def api_delete_student(
    student_id: int, x_user_role: Optional[str] = Header(default=None)
) -> dict:
    _require_role(x_user_role, ("admin", "teacher"))
    ok = db.delete_student(student_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Student not found")
    return {"deleted": True, "id": student_id}


@app.post("/api/attendance/quick-demo")
def api_quick_demo(req: QuickDemoRequest) -> dict:
    cls = db.get_class(req.class_id)
    if not cls:
        raise HTTPException(status_code=404, detail="Class not found")

    frames = get_demo_cctv_frames()
    if not frames:
        raise HTTPException(status_code=500, detail="Demo CCTV frames unavailable")

    profile_names = {
        "resnet50": "High Accuracy",
        "vgg16": "Deep Scan",
        "sface": "Fast Scan",
    }
    mode_label = profile_names.get(req.model_type.lower(), "Standard")
    title = req.title or f"Classroom CCTV Scan · {mode_label}"

    return run_multi_interval_session(
        class_id=req.class_id,
        frames_bgr=frames,
        title=title,
        model_type=req.model_type,
        use_pca=req.use_pca,
        threshold=req.threshold,
        min_intervals=req.min_intervals,
        source_mode="quick_demo",
    )


@app.post("/api/attendance/recognize-frame")
def api_recognize_webcam_frame(req: WebcamFrameRequest) -> dict:
    students = db.list_students(req.class_id)
    if not students:
        raise HTTPException(status_code=400, detail="No students enrolled in class")
    students = ensure_student_model_embeddings(students, req.model_type)
    pca_state = fit_student_gallery(
        students, model_type=req.model_type, use_pca=req.use_pca
    )
    img = decode_base64_image(req.image_base64)
    res = analyze_single_frame(
        img_bgr=img,
        pca_state=pca_state,
        model_type=req.model_type,
        threshold=req.threshold,
        interval_label="Live Camera Feed",
        save_dir=None,
    )
    return {
        **res,
        "pca_components": pca_state.n_components,
        "pca_variance": pca_state.retained_variance,
    }


@app.post("/api/attendance/webcam-session")
def api_webcam_session(req: WebcamSessionRequest) -> dict:
    if not req.frames_base64:
        raise HTTPException(status_code=400, detail="At least 1 frame required")
    frames = [decode_base64_image(b64) for b64 in req.frames_base64]
    title = req.title or f"Live Camera Session ({len(frames)} Intervals)"
    return run_multi_interval_session(
        class_id=req.class_id,
        frames_bgr=frames,
        title=title,
        model_type=req.model_type,
        use_pca=req.use_pca,
        threshold=req.threshold,
        min_intervals=req.min_intervals,
        source_mode="webcam",
    )


@app.post("/api/attendance/save-report")
def api_save_custom_report(
    req: SaveReportRequest,
    x_user_role: Optional[str] = Header(default=None),
) -> dict:
    _require_role(x_user_role, ("admin", "teacher"))
    frames = [decode_base64_image(b64) for b64 in req.frames_base64] if req.frames_base64 else []
    try:
        return save_custom_report_session(
            class_id=req.class_id,
            frames_bgr=frames,
            title=req.title,
            model_type=req.model_type,
            use_pca=req.use_pca,
            threshold=req.threshold,
            min_intervals=req.min_intervals,
            custom_statuses=req.custom_statuses,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/attendance/upload")
async def api_upload_attendance(
    class_id: int = Form(1),
    model_type: str = Form("resnet50"),
    use_pca: bool = Form(True),
    threshold: float = Form(DEFAULT_THRESHOLD),
    min_intervals: int = Form(MIN_INTERVALS_PRESENT),
    files: List[UploadFile] = File(...),
) -> dict:
    if not files:
        raise HTTPException(status_code=400, detail="Please upload image(s) or a video")

    frames_bgr = []
    source_mode = "image_upload"
    for f in files:
        raw = await f.read()
        fname = (f.filename or "").lower()
        if fname.endswith((".mp4", ".avi", ".mov", ".mkv", ".webm")):
            source_mode = "video_upload"
            extracted = extract_video_intervals(raw, num_frames=INTERVALS_TOTAL)
            frames_bgr.extend(extracted)
        else:
            frames_bgr.append(decode_image_bytes(raw))

    if not frames_bgr:
        raise HTTPException(status_code=400, detail="No valid frames extracted")

    # If user uploaded a single classroom photo, duplicate/evaluate 1 interval
    eff_min = min(min_intervals, len(frames_bgr))
    return run_multi_interval_session(
        class_id=class_id,
        frames_bgr=frames_bgr,
        title=f"Uploaded Classroom Feed ({len(frames_bgr)} Frame{'s' if len(frames_bgr) > 1 else ''})",
        model_type=model_type,
        use_pca=use_pca,
        threshold=threshold,
        min_intervals=eff_min,
        source_mode=source_mode,
    )


@app.get("/api/sessions")
def api_list_sessions(class_id: Optional[int] = None) -> list:
    return db.list_sessions(class_id)


@app.get("/api/sessions/{session_id}")
def api_get_session(session_id: int) -> dict:
    detail = db.get_session_detail(session_id)
    if not detail:
        raise HTTPException(status_code=404, detail="Session not found")
    return detail


@app.get("/api/reports/classes")
def api_class_reports(class_id: Optional[int] = None) -> list:
    return db.get_class_reports(class_id=class_id)


@app.get("/api/classes/{class_id}/export")
def api_export_class_csv(class_id: int):
    reports = db.get_class_reports(class_id=class_id)
    if not reports:
        raise HTTPException(status_code=404, detail="Class not found")
    cls = reports[0]
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "Class Code",
            "Class Name",
            "Faculty",
            "Roll No",
            "Student Name",
            "Present Sessions",
            "Total Sessions",
            "Attendance %",
            "Eligibility (>=75%)",
        ]
    )
    for st in cls["students"]:
        writer.writerow(
            [
                cls["code"],
                cls["name"],
                cls["faculty"],
                st["roll_no"],
                st["name"],
                st["present_count"],
                st["total_sessions"],
                st["attendance_pct"],
                "Eligible" if st["eligible"] else "Below 75%",
            ]
        )
    buf.seek(0)
    filename = f"class_report_{cls['code']}.csv"
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@app.get("/api/sessions/{session_id}/export")
def api_export_session_csv(session_id: int):
    detail = db.get_session_detail(session_id)
    if not detail:
        raise HTTPException(status_code=404, detail="Session not found")

    profile_map = {
        "resnet50": "High Accuracy",
        "vgg16": "Deep Scan",
        "sface": "Fast Scan",
    }
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "Session ID",
            "Class Code",
            "Class Name",
            "Scan Profile",
            "Roll No",
            "Student Name",
            "Intervals Verified",
            "Total Intervals",
            "Match Confidence",
            "Status",
            "Manual Override",
            "Timestamp",
        ]
    )
    for rec in detail["records"]:
        writer.writerow(
            [
                detail["id"],
                detail["class_code"],
                detail["class_name"],
                profile_map.get(detail["model_type"], "Standard"),
                rec["roll_no"],
                rec["student_name"],
                rec["intervals_matched"],
                rec["total_intervals"],
                rec["max_similarity"],
                rec["status"],
                "Yes" if rec["manual_override"] else "No",
                rec["updated_at"],
            ]
        )

    buf.seek(0)
    filename = f"attendance_{detail['class_code']}_session_{session_id}.csv"
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@app.post("/api/sessions/{session_id}/submit")
def api_submit_session(
    session_id: int,
    x_user_role: Optional[str] = Header(default=None),
) -> dict:
    _require_role(x_user_role, ("admin", "teacher"))
    submitted_by = x_user_role or "teacher"
    detail = db.submit_session(session_id, submitted_by=submitted_by)
    if not detail:
        raise HTTPException(status_code=404, detail="Session not found")
    return detail


@app.delete("/api/sessions/{session_id}")
def api_delete_session(
    session_id: int, x_user_role: Optional[str] = Header(default=None)
) -> dict:
    _require_role(x_user_role, ("admin", "teacher"))
    try:
        ok = db.delete_session(session_id)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    if not ok:
        raise HTTPException(status_code=404, detail="Session not found")
    return {"deleted": True, "id": session_id}


@app.patch("/api/attendance/{record_id}")
def api_override_attendance(
    record_id: int,
    req: OverrideRequest,
    x_user_role: Optional[str] = Header(default=None),
) -> dict:
    _require_role(x_user_role, ("admin", "teacher"))
    if req.status not in ("Present", "Absent"):
        raise HTTPException(status_code=400, detail="Status must be Present or Absent")
    try:
        updated = db.toggle_attendance_override(record_id, req.status)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    if not updated:
        raise HTTPException(status_code=404, detail="Record not found")
    return updated


@app.get("/api/analytics")
def api_analytics(
    class_id: int = 1,
    model_type: str = "resnet50",
    x_user_role: Optional[str] = Header(default=None),
) -> dict:
    _require_role(x_user_role, ("admin",))
    students = db.list_students(class_id)
    students = ensure_student_model_embeddings(students, model_type)
    pca_state = fit_student_gallery(students, model_type=model_type, use_pca=True)
    sessions = db.list_sessions(class_id)
    return {
        "class_id": class_id,
        "model_type": model_type,
        "live_pca": {
            "total_samples": len(pca_state.gallery_student_ids),
            "enrolled_students": len(pca_state.student_ids),
            "raw_dim": pca_state.raw_dim,
            "n_components": pca_state.n_components,
            "retained_variance": pca_state.retained_variance,
            "variance_curve": pca_state.variance_curve,
        },
        "engine_profiles": ENGINE_PROFILES,
        "recent_sessions": sessions[:10],
    }


@app.get("/api/demo/frames")
def api_demo_frames() -> list:
    """Returns URLs of the 5 demo CCTV classroom frames for preview."""
    frames_dir = DEMO_DIR / "cctv_frames"
    if not frames_dir.exists():
        return []
    files = sorted(frames_dir.glob("interval_*.jpg"))
    return [
        {"interval": idx + 1, "url": f"/demo_media/cctv_frames/{f.name}"}
        for idx, f in enumerate(files)
    ]


FRONTEND_DIST = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"
if FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/")
    def serve_spa_root():
        return FileResponse(str(FRONTEND_DIST / "index.html"))

    @app.get("/{full_path:path}")
    def serve_spa_fallback(full_path: str):
        candidate = FRONTEND_DIST / full_path
        if candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(FRONTEND_DIST / "index.html"))
