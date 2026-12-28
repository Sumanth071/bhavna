import base64
import time
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np

from . import database as db
from .config import (
    DEFAULT_THRESHOLD,
    DEMO_DIR,
    INTERVALS_TOTAL,
    MIN_INTERVALS_PRESENT,
    SESSIONS_DIR,
    STUDENTS_DIR,
    UPLOAD_DIR,
)
from .face_detector import get_detector
from .feature_extractor import get_extractor
from .pca_matcher import PCAModelState, draw_detections, fit_student_gallery, match_embeddings
from .preprocessing import align_perspective, enhance_face_image, generate_augmentations


def _rel_media_path(abs_path: Path) -> str:
    """Converts a path under backend/data or backend/demo_data into a /media/... URL."""
    base_data = STUDENTS_DIR.parent
    try:
        rel = abs_path.resolve().relative_to(base_data.resolve())
        return "/media/" + rel.as_posix()
    except ValueError:
        pass
    try:
        rel = abs_path.resolve().relative_to(DEMO_DIR.resolve())
        return "/demo_media/" + rel.as_posix()
    except ValueError:
        return str(abs_path)


def decode_image_bytes(raw_bytes: bytes) -> np.ndarray:
    arr = np.frombuffer(raw_bytes, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Unable to decode image bytes")
    return img


def decode_base64_image(data_url: str) -> np.ndarray:
    if "," in data_url:
        data_url = data_url.split(",", 1)[1]
    raw = base64.b64decode(data_url)
    return decode_image_bytes(raw)


def enroll_student_from_image(
    class_id: int,
    roll_no: str,
    name: str,
    email: str,
    img_bgr: np.ndarray,
    is_demo: int = 0,
    extract_vgg: bool = True,
    initial_password: Optional[str] = None,
    student_id: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Detects the primary face in the enrollment image, aligns perspective,
    generates 8 enhanced/augmented training views (Section 3, Fig. 3),
    extracts ResNet-50 (and optionally VGG-16) embeddings, and saves to SQLite.
    """
    detector = get_detector()
    extractor = get_extractor()

    faces = detector.detect(img_bgr, score_threshold=0.45)
    if faces:
        primary = max(faces, key=lambda f: f.bbox[2] * f.bbox[3])
        fallback = align_perspective(img_bgr, primary.bbox, primary.landmarks)
        aligned = extractor.align_face_canonical(img_bgr, primary.raw_det, fallback)
        aligned = cv2.resize(aligned, (224, 224), interpolation=cv2.INTER_CUBIC)
    else:
        aligned = cv2.resize(img_bgr, (224, 224), interpolation=cv2.INTER_CUBIC)

    student_folder = STUDENTS_DIR / f"class_{class_id}" / roll_no.replace(" ", "_")
    student_folder.mkdir(parents=True, exist_ok=True)

    ver = int(time.time() * 1000)
    orig_path = student_folder / "original.jpg"
    cv2.imwrite(str(orig_path), aligned, [cv2.IMWRITE_JPEG_QUALITY, 94])

    augmentations = generate_augmentations(aligned)
    aug_crops: List[np.ndarray] = []
    aug_urls: List[str] = []
    for label, aug_img in augmentations:
        aug_path = student_folder / f"aug_{label}.jpg"
        cv2.imwrite(str(aug_path), aug_img, [cv2.IMWRITE_JPEG_QUALITY, 90])
        aug_crops.append(aug_img)
        aug_urls.append(f"{_rel_media_path(aug_path)}?v={ver}")

    resnet_embs, _ = extractor.extract_batch(aug_crops, model_type="resnet50")
    vgg_embs_list: List[List[float]] = []
    if extract_vgg:
        vgg_embs, _ = extractor.extract_batch(aug_crops, model_type="vgg16")
        vgg_embs_list = vgg_embs.tolist()

    photo_url = f"{_rel_media_path(orig_path)}?v={ver}"

    if student_id is not None:
        updated = db.update_student_with_image(
            student_id=student_id,
            class_id=class_id,
            roll_no=roll_no,
            name=name,
            email=email,
            photo_path=photo_url,
            augmented_paths=aug_urls,
            resnet_embeddings=resnet_embs.tolist(),
            vgg_embeddings=vgg_embs_list,
        )
        if updated:
            return updated

    new_id = db.upsert_student(
        class_id=class_id,
        roll_no=roll_no,
        name=name,
        email=email,
        photo_path=photo_url,
        augmented_paths=aug_urls,
        resnet_embeddings=resnet_embs.tolist(),
        vgg_embeddings=vgg_embs_list,
        is_demo=is_demo,
        initial_password=initial_password,
    )
    return db.get_student(new_id)


def ensure_student_model_embeddings(
    students: List[Dict[str, Any]], model_type: str
) -> List[Dict[str, Any]]:
    """
    Lazily computes VGG-16 (4224-D) embeddings if any student lacks them.
    """
    if model_type.lower() != "vgg16":
        return students
    extractor = get_extractor()
    updated = False
    for st in students:
        existing = st.get("vgg_embeddings") or []
        needs_vgg = len(existing) == 0 or len(existing[0]) < 4000
        if needs_vgg and st.get("augmented_paths"):
            crops: List[np.ndarray] = []
            for url in st["augmented_paths"]:
                clean_url = url.split("?", 1)[0]
                rel = clean_url.replace("/media/", "", 1)
                p = STUDENTS_DIR.parent / rel
                if p.exists():
                    img = cv2.imread(str(p))
                    if img is not None:
                        crops.append(img)
            if crops:
                embs, _ = extractor.extract_batch(crops, model_type="vgg16")
                with db.get_conn() as conn:
                    import json

                    conn.execute(
                        "UPDATE students SET vgg_embeddings_json = ? WHERE id = ?",
                        (json.dumps(embs.tolist()), st["id"]),
                    )
                updated = True
    if updated and students:
        return db.list_students(students[0]["class_id"])
    return students


def analyze_single_frame(
    img_bgr: np.ndarray,
    pca_state: PCAModelState,
    model_type: str = "resnet50",
    threshold: float = DEFAULT_THRESHOLD,
    interval_label: Optional[str] = None,
    save_dir: Optional[Path] = None,
    frame_prefix: str = "frame",
) -> Dict[str, Any]:
    """
    Runs full classroom inference on one frame:
    Face Detection -> Perspective Alignment & CLAHE Enhancement ->
    ResNet-50/VGG-16 Feature Extraction -> PCA Projection -> Cosine Similarity Matching.
    """
    t_total_0 = time.perf_counter()
    detector = get_detector()
    extractor = get_extractor()

    faces = detector.detect(img_bgr, score_threshold=0.50)
    crops: List[np.ndarray] = []
    for f in faces:
        fallback = align_perspective(img_bgr, f.bbox, f.landmarks)
        aligned = extractor.align_face_canonical(img_bgr, f.raw_det, fallback)
        aligned = cv2.resize(aligned, (224, 224), interpolation=cv2.INTER_CUBIC)
        enhanced = enhance_face_image(aligned)
        crops.append(enhanced)

    if crops:
        embs, ext_ms = extractor.extract_batch(crops, model_type=model_type)
        matches = match_embeddings(embs, pca_state, threshold=threshold)
    else:
        ext_ms = 0.0
        matches = []

    detections: List[Dict[str, Any]] = []
    for idx, (face, match) in enumerate(zip(faces, matches)):
        crop_url = None
        if save_dir is not None:
            crop_file = save_dir / f"{frame_prefix}_face_{idx}.jpg"
            cv2.imwrite(str(crop_file), crops[idx], [cv2.IMWRITE_JPEG_QUALITY, 90])
            crop_url = _rel_media_path(crop_file)

        detections.append(
            {
                "face_idx": idx,
                "bbox": list(face.bbox),
                "det_confidence": round(face.confidence, 3),
                "crop_url": crop_url,
                **match,
            }
        )

    annotated = draw_detections(img_bgr, detections, interval_label=interval_label)
    total_ms = round((time.perf_counter() - t_total_0) * 1000.0, 2)

    orig_url = ""
    ann_url = ""
    if save_dir is not None:
        orig_file = save_dir / f"{frame_prefix}_orig.jpg"
        ann_file = save_dir / f"{frame_prefix}_ann.jpg"
        cv2.imwrite(str(orig_file), img_bgr, [cv2.IMWRITE_JPEG_QUALITY, 92])
        cv2.imwrite(str(ann_file), annotated, [cv2.IMWRITE_JPEG_QUALITY, 92])
        orig_url = _rel_media_path(orig_file)
        ann_url = _rel_media_path(ann_file)

    recognized_count = sum(1 for d in detections if d["matched"])
    return {
        "faces_detected": len(detections),
        "faces_recognized": recognized_count,
        "inference_ms": total_ms,
        "feature_ms": round(ext_ms, 2),
        "original_url": orig_url,
        "annotated_url": ann_url,
        "detections": detections,
    }


def save_custom_report_session(
    class_id: int,
    frames_bgr: List[np.ndarray],
    title: str,
    model_type: str = "resnet50",
    use_pca: bool = True,
    threshold: float = DEFAULT_THRESHOLD,
    min_intervals: int = 1,
    custom_statuses: Optional[Dict[int, Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """
    Saves a live-camera generated & teacher-edited attendance report to the database.
    If frames_bgr is provided, runs frame analysis for audit trail, then applies
    the teacher's edited Present/Absent statuses.
    """
    students = db.list_students(class_id)
    if not students:
        raise ValueError("No students enrolled in this class yet.")

    if frames_bgr:
        detail = run_multi_interval_session(
            class_id=class_id,
            frames_bgr=frames_bgr,
            title=title,
            model_type=model_type,
            use_pca=use_pca,
            threshold=threshold,
            min_intervals=min_intervals,
            source_mode="webcam",
        )
        session_id = detail["id"]
    else:
        session_id = db.create_session(
            class_id=class_id,
            title=title,
            model_type=model_type,
            use_pca=use_pca,
            threshold=threshold,
            intervals_total=1,
            min_intervals=1,
            source_mode="webcam",
        )
        records_payload = [
            {
                "student_id": int(st["id"]),
                "intervals_matched": 0,
                "total_intervals": 1,
                "interval_hits": [False],
                "max_similarity": 0.0,
                "avg_similarity": 0.0,
                "status": "Absent",
            }
            for st in students
        ]
        db.finalize_session(
            session_id=session_id,
            avg_inference_ms=0.0,
            pca_components=0,
            pca_variance=0.0,
            records=records_payload,
        )

    if custom_statuses:
        now = db.utc_now()
        with db.get_conn() as conn:
            for sid_str, info in custom_statuses.items():
                sid = int(sid_str)
                new_status = info.get("status", "Absent")
                manual = 1 if info.get("manual_override") else 0
                conn.execute(
                    """
                    UPDATE attendance_records
                    SET status = ?, manual_override = ?, updated_at = ?
                    WHERE session_id = ? AND student_id = ?
                    """,
                    (new_status, manual, now, session_id, sid),
                )

    return db.get_session_detail(session_id)


def run_multi_interval_session(
    class_id: int,
    frames_bgr: List[np.ndarray],
    title: str,
    model_type: str = "resnet50",
    use_pca: bool = True,
    threshold: float = DEFAULT_THRESHOLD,
    min_intervals: int = MIN_INTERVALS_PRESENT,
    source_mode: str = "quick_demo",
) -> Dict[str, Any]:
    """
    Executes the paper's 5-interval classroom attendance verification workflow:
    - Fits PCA on enrolled student database for the selected class
    - Runs multi-face detection + recognition on each captured CCTV interval
    - Marks student Present if matched in >= min_intervals (default 3 out of 5)
    """
    students = db.list_students(class_id)
    if not students:
        raise ValueError("No students enrolled in this class yet.")

    students = ensure_student_model_embeddings(students, model_type)
    pca_state = fit_student_gallery(students, model_type=model_type, use_pca=use_pca)

    intervals_total = len(frames_bgr)
    effective_min = min(min_intervals, intervals_total)

    session_id = db.create_session(
        class_id=class_id,
        title=title,
        model_type=model_type,
        use_pca=use_pca,
        threshold=threshold,
        intervals_total=intervals_total,
        min_intervals=effective_min,
        source_mode=source_mode,
    )

    session_dir = SESSIONS_DIR / f"session_{session_id}"
    session_dir.mkdir(parents=True, exist_ok=True)

    # Track per-student interval hits & similarity scores
    student_hits: Dict[int, List[bool]] = {
        int(st["id"]): [False] * intervals_total for st in students
    }
    student_sims: Dict[int, List[float]] = {int(st["id"]): [] for st in students}

    total_ms_sum = 0.0
    for idx, frame in enumerate(frames_bgr):
        res = analyze_single_frame(
            img_bgr=frame,
            pca_state=pca_state,
            model_type=model_type,
            threshold=threshold,
            interval_label=f"CCTV Interval {idx + 1}/{intervals_total}",
            save_dir=session_dir,
            frame_prefix=f"interval_{idx + 1}",
        )
        total_ms_sum += res["inference_ms"]

        db.add_session_frame(
            session_id=session_id,
            interval_idx=idx + 1,
            original_path=res["original_url"],
            annotated_path=res["annotated_url"],
            faces_detected=res["faces_detected"],
            faces_recognized=res["faces_recognized"],
            inference_ms=res["inference_ms"],
            detections=res["detections"],
        )

        for det in res["detections"]:
            sid = det.get("student_id")
            if det.get("matched") and sid in student_hits:
                student_hits[sid][idx] = True
                student_sims[sid].append(float(det["similarity"]))

    records_payload: List[Dict[str, Any]] = []
    for st in students:
        sid = int(st["id"])
        hits = student_hits[sid]
        matched_count = sum(1 for h in hits if h)
        sims = student_sims[sid]
        max_sim = round(max(sims), 4) if sims else 0.0
        avg_sim = round(sum(sims) / len(sims), 4) if sims else 0.0
        status = "Present" if matched_count >= effective_min else "Absent"
        records_payload.append(
            {
                "student_id": sid,
                "intervals_matched": matched_count,
                "total_intervals": intervals_total,
                "interval_hits": hits,
                "max_similarity": max_sim,
                "avg_similarity": avg_sim,
                "status": status,
            }
        )

    avg_inf = round(total_ms_sum / max(1, intervals_total), 2)
    db.finalize_session(
        session_id=session_id,
        avg_inference_ms=avg_inf,
        pca_components=pca_state.n_components,
        pca_variance=pca_state.retained_variance,
        records=records_payload,
    )

    detail = db.get_session_detail(session_id)
    detail["pca_analysis"] = {
        "raw_dim": pca_state.raw_dim,
        "n_components": pca_state.n_components,
        "retained_variance": pca_state.retained_variance,
        "variance_curve": pca_state.variance_curve,
    }
    return detail


def extract_video_intervals(
    video_bytes: bytes, num_frames: int = INTERVALS_TOTAL
) -> List[np.ndarray]:
    """Extracts evenly spaced frames from an uploaded CCTV video file."""
    tmp_path = UPLOAD_DIR / f"video_{uuid.uuid4().hex}.mp4"
    tmp_path.write_bytes(video_bytes)
    frames: List[np.ndarray] = []
    try:
        cap = cv2.VideoCapture(str(tmp_path))
        total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        if total <= 0:
            while len(frames) < num_frames:
                ok, frame = cap.read()
                if not ok:
                    break
                frames.append(frame)
        else:
            indices = np.linspace(0, max(0, total - 1), num=num_frames, dtype=int)
            for idx in indices:
                cap.set(cv2.CAP_PROP_POS_FRAMES, int(idx))
                ok, frame = cap.read()
                if ok and frame is not None:
                    frames.append(frame)
        cap.release()
    finally:
        if tmp_path.exists():
            tmp_path.unlink(missing_ok=True)
    return frames
