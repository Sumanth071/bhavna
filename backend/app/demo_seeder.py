from pathlib import Path
from typing import List, Tuple

import cv2
import numpy as np

from . import database as db
from .config import DEMO_DIR
from .pipeline import enroll_student_from_image

DEMO_STUDENTS = [
    {
        "roll_no": "23481A54A4",
        "name": "M. Bhavana",
        "email": "bhavana.23481a54a4@srgec.edu.in",
        "file": "student_1.png",
    },
    {
        "roll_no": "24485A5410",
        "name": "M. SnehaVarshita",
        "email": "snehavarshita.24485a5410@srgec.edu.in",
        "file": "student_2.png",
    },
    {
        "roll_no": "23481A5476",
        "name": "K. Aditya",
        "email": "aditya.23481a5476@srgec.edu.in",
        "file": "student_3.png",
    },
    {
        "roll_no": "23481A5472",
        "name": "K. Abhilash",
        "email": "abhilash.23481a5472@srgec.edu.in",
        "file": "student_4.png",
    },
    {
        "roll_no": "23481A5488",
        "name": "P. Sai Kiran",
        "email": "saikiran.23481a5488@srgec.edu.in",
        "file": "student_5.png",
    },
    {
        "roll_no": "23481A5495",
        "name": "R. Divya",
        "email": "divya.23481a5495@srgec.edu.in",
        "file": "student_6.png",
    },
]


def _composite_person(
    bg: np.ndarray,
    portrait: np.ndarray,
    center_xy: Tuple[int, int],
    target_size: Tuple[int, int],
    angle_deg: float = 0.0,
    brightness_delta: int = 0,
    flip: bool = False,
) -> None:
    """Blends a student portrait naturally onto a classroom seat using a feathered mask."""
    tw, th = target_size
    p = cv2.resize(portrait, (tw, th), interpolation=cv2.INTER_CUBIC)
    if flip:
        p = cv2.flip(p, 1)
    if brightness_delta != 0:
        p = cv2.convertScaleAbs(p, alpha=1.0, beta=brightness_delta)
    if abs(angle_deg) > 0.2:
        mat = cv2.getRotationMatrix2D((tw / 2.0, th / 2.0), angle_deg, 1.0)
        p = cv2.warpAffine(p, mat, (tw, th), borderMode=cv2.BORDER_REPLICATE)

    # Create smooth elliptical alpha mask (keeps face + shoulders, fades background edges)
    mask = np.zeros((th, tw), dtype=np.float32)
    cv2.ellipse(
        mask,
        (int(tw * 0.5), int(th * 0.56)),
        (int(tw * 0.41), int(th * 0.44)),
        0,
        0,
        360,
        1.0,
        -1,
    )
    mask = cv2.GaussianBlur(mask, (21, 21), 8.0)
    mask_3 = np.repeat(mask[:, :, None], 3, axis=2)

    cx, cy = center_xy
    x1 = max(0, cx - tw // 2)
    y1 = max(0, cy - th // 2)
    x2 = min(bg.shape[1], x1 + tw)
    y2 = min(bg.shape[0], y1 + th)

    pw = x2 - x1
    ph = y2 - y1
    if pw <= 0 or ph <= 0:
        return

    roi = bg[y1:y2, x1:x2].astype(np.float32)
    fg = p[:ph, :pw].astype(np.float32)
    m = mask_3[:ph, :pw]
    blended = fg * m + roi * (1.0 - m)
    bg[y1:y2, x1:x2] = np.clip(blended, 0, 255).astype(np.uint8)


def build_demo_cctv_frames(force: bool = False) -> List[Path]:
    frames_dir = DEMO_DIR / "cctv_frames"
    frames_dir.mkdir(parents=True, exist_ok=True)
    existing = sorted(frames_dir.glob("interval_*.jpg"))
    if len(existing) == 5 and not force:
        return existing

    bg_path = DEMO_DIR / "classroom_bg.png"
    portraits_dir = DEMO_DIR / "portraits"
    if not bg_path.exists():
        # Create clean synthetic classroom background fallback if image missing
        base_bg = np.full((720, 1280, 3), (218, 212, 204), dtype=np.uint8)
        for ry in [260, 410, 560]:
            cv2.rectangle(base_bg, (80, ry), (1200, ry + 55), (120, 82, 52), -1)
    else:
        raw_bg = cv2.imread(str(bg_path))
        base_bg = cv2.resize(raw_bg, (1280, 720), interpolation=cv2.INTER_CUBIC)

    portraits = {}
    for st in DEMO_STUDENTS:
        p_path = portraits_dir / st["file"]
        if p_path.exists():
            portraits[st["file"]] = cv2.imread(str(p_path))
    visitor_path = portraits_dir / "unknown_visitor.png"
    if visitor_path.exists():
        portraits["unknown_visitor.png"] = cv2.imread(str(visitor_path))

    # Seat layout in the classroom (center_x, center_y, width, height)
    seats = {
        "front_left": (275, 455, 195, 225),
        "front_mid": (640, 450, 195, 225),
        "front_right": (1005, 455, 195, 225),
        "back_left": (360, 275, 155, 180),
        "back_mid": (640, 270, 155, 180),
        "back_right": (925, 275, 155, 180),
    }

    # 5-interval attendance scenario:
    # - student_1 (Bhavana): 5/5 intervals -> Present
    # - student_2 (SnehaVarshita): 4/5 intervals -> Present
    # - student_3 (Aditya): 5/5 intervals -> Present
    # - student_4 (Abhilash): 3/5 intervals -> Present (exact 3/5 threshold demo!)
    # - student_5 (Sai Kiran): 1/5 intervals -> Absent (below 3/5 threshold!)
    # - student_6 (Divya): 0/5 intervals -> Absent
    # - unknown_visitor: appears in intervals 1, 2, 4 -> rejected as Unknown
    schedule = [
        {
            "front_left": ("student_1.png", -4, 6, False),
            "front_mid": ("student_2.png", 3, -4, False),
            "front_right": ("student_3.png", -3, 4, False),
            "back_left": ("student_4.png", 5, -8, False),
            "back_mid": ("student_5.png", -4, 5, False),
            "back_right": ("unknown_visitor.png", 2, -5, False),
        },
        {
            "front_left": ("student_1.png", 4, -5, True),
            "front_mid": ("student_2.png", -3, 8, False),
            "front_right": ("student_3.png", 5, -3, False),
            "back_right": ("unknown_visitor.png", -4, 6, True),
        },
        {
            "front_left": ("student_1.png", -2, 10, False),
            "front_right": ("student_3.png", 2, -6, True),
            "back_left": ("student_4.png", -5, 4, False),
        },
        {
            "front_left": ("student_1.png", 3, -6, False),
            "front_mid": ("student_2.png", 4, 4, True),
            "front_right": ("student_3.png", -4, 8, False),
            "back_left": ("student_4.png", 3, -4, True),
            "back_right": ("unknown_visitor.png", 3, -4, False),
        },
        {
            "front_left": ("student_1.png", -3, 4, True),
            "front_mid": ("student_2.png", -2, -5, False),
            "front_right": ("student_3.png", 4, 5, False),
        },
    ]

    output_paths: List[Path] = []
    rng = np.random.default_rng(123)
    for idx, assignments in enumerate(schedule, start=1):
        frame = base_bg.copy()
        # Subtle interval-wide classroom lighting variation
        light_shift = [-6, 4, -10, 8, 0][idx - 1]
        frame = cv2.convertScaleAbs(frame, alpha=1.0, beta=light_shift)

        for seat_key, (p_file, ang, bright, do_flip) in assignments.items():
            if p_file not in portraits or portraits[p_file] is None:
                continue
            cx, cy, tw, th = seats[seat_key]
            _composite_person(
                frame,
                portraits[p_file],
                (cx, cy),
                (tw, th),
                angle_deg=ang,
                brightness_delta=bright,
                flip=do_flip,
            )

        # Subtle CCTV compression/sensor grain
        noise = rng.normal(0, 2.5, frame.shape).astype(np.float32)
        frame = np.clip(frame.astype(np.float32) + noise, 0, 255).astype(np.uint8)

        # CCTV camera stamp (top-right)
        stamp = f"CCTV-LH304 | 09:{10 * idx:02d} AM | INT {idx}/5"
        cv2.rectangle(frame, (940, 12), (1268, 44), (15, 23, 42), -1)
        cv2.putText(
            frame,
            stamp,
            (952, 34),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.55,
            (148, 163, 184),
            1,
            cv2.LINE_AA,
        )

        out_path = frames_dir / f"interval_{idx}.jpg"
        cv2.imwrite(str(out_path), frame, [cv2.IMWRITE_JPEG_QUALITY, 92])
        output_paths.append(out_path)

    return output_paths


def get_demo_cctv_frames() -> List[np.ndarray]:
    paths = build_demo_cctv_frames(force=False)
    frames = []
    for p in paths:
        img = cv2.imread(str(p))
        if img is not None:
            frames.append(img)
    return frames


def ensure_demo_seeded() -> None:
    """Seeds demo students for Class 1 (AIDS-3A) if none exist yet."""
    existing = db.list_students(class_id=1)
    if existing:
        build_demo_cctv_frames(force=False)
        return

    portraits_dir = DEMO_DIR / "portraits"
    for st in DEMO_STUDENTS:
        p_path = portraits_dir / st["file"]
        if not p_path.exists():
            continue
        img = cv2.imread(str(p_path))
        if img is None:
            continue
        enroll_student_from_image(
            class_id=1,
            roll_no=st["roll_no"],
            name=st["name"],
            email=st["email"],
            img_bgr=img,
            is_demo=1,
            extract_vgg=False,  # ResNet-50 fast enroll; VGG-16 extracted lazily if selected
        )

    build_demo_cctv_frames(force=True)
