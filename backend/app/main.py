import csv
import io
from pathlib import Path
from typing import List, Optional

import cv2
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from . import database as db
from .config import (
    DATA_DIR,
    DEFAULT_THRESHOLD,
    DEMO_DIR,
    INTERVALS_TOTAL,
    MIN_INTERVALS_PRESENT,
    PAPER_BENCHMARKS,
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


class CreateClassRequest(BaseModel):
    code: str
    name: str
    department: str = "Artificial Intelligence & Data Science"
    faculty: str
    room: str = "CCTV-LH-101"
    schedule: str = "Mon-Fri · 10:00 AM - 11:00 AM"


class LoginRequest(BaseModel):
    username: str
    password: str


@app.post("/api/auth/login")
def api_login(req: LoginRequest) -> dict:
    user = db.authenticate_user(req.username, req.password)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid credentials. Try admin@srgec.edu.in / admin123, faculty@srgec.edu.in / faculty123, or roll no + student123.")
    return {"user": user}


@app.get("/api/health")
def health() -> dict:
    detector = get_detector()
    extractor = get_extractor()
    return {
        "status": "ok",
        "detector": detector.backend_name,
        "device": str(extractor.device),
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
def api_create_class(req: CreateClassRequest) -> dict:
    try:
        return db.create_class(
            code=req.code,
            name=req.name,
            department=req.department,
            faculty=req.faculty,
            room=req.room,
            schedule=req.schedule,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not create class: {exc}")


@app.delete("/api/classes/{class_id}")
def api_delete_class(class_id: int) -> dict:
    ok = db.delete_class(class_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Class not found")
    return {"deleted": True, "id": class_id}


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


@app.delete("/api/students/{student_id}")
def api_delete_student(student_id: int) -> dict:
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

    model_names = {"resnet50": "ResNet-50", "vgg16": "VGG-16", "sface": "SFace CNN"}
    model_label = model_names.get(req.model_type.lower(), req.model_type)
    pca_label = "+ PCA" if req.use_pca else "(Raw)"
    title = req.title or f"CCTV Quick Demo · {model_label} {pca_label}"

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


@app.get("/api/sessions/{session_id}/export")
def api_export_session_csv(session_id: int):
    detail = db.get_session_detail(session_id)
    if not detail:
        raise HTTPException(status_code=404, detail="Session not found")

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "Session ID",
            "Class Code",
            "Class Name",
            "Model",
            "PCA Enabled",
            "Roll No",
            "Student Name",
            "Intervals Matched",
            "Total Intervals",
            "Max Cosine Similarity",
            "Avg Cosine Similarity",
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
                detail["model_type"],
                "Yes" if detail["use_pca"] else "No",
                rec["roll_no"],
                rec["student_name"],
                rec["intervals_matched"],
                rec["total_intervals"],
                rec["max_similarity"],
                rec["avg_similarity"],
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


@app.patch("/api/attendance/{record_id}")
def api_override_attendance(record_id: int, req: OverrideRequest) -> dict:
    if req.status not in ("Present", "Absent"):
        raise HTTPException(status_code=400, detail="Status must be Present or Absent")
    updated = db.toggle_attendance_override(record_id, req.status)
    if not updated:
        raise HTTPException(status_code=404, detail="Record not found")
    return updated


@app.get("/api/analytics")
def api_analytics(class_id: int = 1, model_type: str = "resnet50") -> dict:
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
        "paper_benchmarks": PAPER_BENCHMARKS,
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
