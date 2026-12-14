import math
from typing import Dict, List, Optional, Tuple

import cv2
import numpy as np


def enhance_face_image(img_bgr: np.ndarray) -> np.ndarray:
    """
    Illumination correction + contrast & sharpness enhancement (Section 3, Paper):
    1. Convert BGR -> LAB and apply CLAHE on L-channel for uneven classroom lighting.
    2. Subtle unsharp mask for sharper facial landmarks on CCTV crops.
    """
    if img_bgr is None or img_bgr.size == 0:
        return img_bgr

    lab = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2LAB)
    l_ch, a_ch, b_ch = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=2.2, tileGridSize=(4, 4))
    l_eq = clahe.apply(l_ch)
    merged = cv2.merge((l_eq, a_ch, b_ch))
    enhanced = cv2.cvtColor(merged, cv2.COLOR_LAB2BGR)

    # Unsharp mask for crisp edges on low-res CCTV faces
    blurred = cv2.GaussianBlur(enhanced, (0, 0), sigmaX=1.2)
    sharpened = cv2.addWeighted(enhanced, 1.25, blurred, -0.25, 0)
    return np.clip(sharpened, 0, 255).astype(np.uint8)


def align_perspective(
    img_bgr: np.ndarray,
    bbox: Tuple[int, int, int, int],
    landmarks: Optional[Dict[str, Tuple[float, float]]] = None,
    output_size: Tuple[int, int] = (224, 224),
) -> np.ndarray:
    """
    Crop and correct perspective / roll angle using detected eye landmarks
    (Section 3: 'corrected for perspective projection').
    Falls back to padded square crop if landmarks are unavailable.
    """
    h_img, w_img = img_bgr.shape[:2]
    x, y, w, h = bbox

    if landmarks and "right_eye" in landmarks and "left_eye" in landmarks:
        rx, ry = landmarks["right_eye"]
        lx, ly = landmarks["left_eye"]
        dx = lx - rx
        dy = ly - ry
        if abs(dx) > 4:
            angle = math.degrees(math.atan2(dy, dx))
            # Clamp extreme spurious angles
            if abs(angle) <= 40:
                eye_center = ((rx + lx) / 2.0, (ry + ly) / 2.0)
                rot_mat = cv2.getRotationMatrix2D(eye_center, angle, 1.0)
                rotated = cv2.warpAffine(
                    img_bgr,
                    rot_mat,
                    (w_img, h_img),
                    flags=cv2.INTER_CUBIC,
                    borderMode=cv2.BORDER_REPLICATE,
                )
                return _crop_with_margin(rotated, bbox, output_size, margin=0.04)

    return _crop_with_margin(img_bgr, bbox, output_size, margin=0.04)


def _crop_with_margin(
    img_bgr: np.ndarray,
    bbox: Tuple[int, int, int, int],
    output_size: Tuple[int, int],
    margin: float = 0.04,
) -> np.ndarray:
    h_img, w_img = img_bgr.shape[:2]
    x, y, w, h = bbox
    pad_w = int(w * margin)
    pad_h = int(h * margin)
    x1 = max(0, x - pad_w)
    y1 = max(0, y - pad_h)
    x2 = min(w_img, x + w + pad_w)
    y2 = min(h_img, y + h + pad_h)
    crop = img_bgr[y1:y2, x1:x2]
    if crop.size == 0:
        crop = img_bgr
    return cv2.resize(crop, output_size, interpolation=cv2.INTER_CUBIC)


def generate_augmentations(face_bgr: np.ndarray) -> List[Tuple[str, np.ndarray]]:
    """
    Generates labeled dataset augmentations matching Section 3 & Fig. 3 of Patel et al.:
    - Original Enhanced (CLAHE + Unsharp)
    - Brightness & Contrast Boost
    - Rotation +10 deg
    - Rotation -10 deg
    - Horizontal Flip
    - Scale / Center Zoom
    - Controlled Gaussian Noise
    - Perspective Tilt
    """
    base = enhance_face_image(cv2.resize(face_bgr, (224, 224), interpolation=cv2.INTER_CUBIC))
    h, w = base.shape[:2]
    center = (w / 2.0, h / 2.0)

    augmented: List[Tuple[str, np.ndarray]] = [("enhanced", base)]

    # 1. Brightness/contrast jitter (simulates projector/window glare)
    bright = cv2.convertScaleAbs(base, alpha=1.14, beta=14)
    augmented.append(("illumination", bright))

    # 2. Rotation +10 deg
    m_pos = cv2.getRotationMatrix2D(center, 10, 1.0)
    rot_pos = cv2.warpAffine(base, m_pos, (w, h), borderMode=cv2.BORDER_REFLECT_101)
    augmented.append(("rot_pos10", rot_pos))

    # 3. Rotation -10 deg
    m_neg = cv2.getRotationMatrix2D(center, -10, 1.0)
    rot_neg = cv2.warpAffine(base, m_neg, (w, h), borderMode=cv2.BORDER_REFLECT_101)
    augmented.append(("rot_neg10", rot_neg))

    # 4. Horizontal flip
    flipped = cv2.flip(base, 1)
    augmented.append(("h_flip", flipped))

    # 5. Center zoom (1.14x scale)
    margin = int(w * 0.07)
    zoomed = cv2.resize(
        base[margin : h - margin, margin : w - margin],
        (w, h),
        interpolation=cv2.INTER_CUBIC,
    )
    augmented.append(("scaled", zoomed))

    # 6. Controlled Gaussian noise
    rng = np.random.default_rng(seed=42)
    noise = rng.normal(0, 8.0, base.shape)
    noisy = np.clip(base.astype(np.float32) + noise, 0, 255).astype(np.uint8)
    augmented.append(("noisy", noisy))

    # 7. Perspective tilt (simulates overhead classroom CCTV angle)
    src_pts = np.float32([[0, 0], [w, 0], [w, h], [0, h]])
    dst_pts = np.float32([[10, 6], [w - 10, 6], [w - 2, h - 4], [2, h - 4]])
    p_mat = cv2.getPerspectiveTransform(src_pts, dst_pts)
    persp = cv2.warpPerspective(base, p_mat, (w, h), borderMode=cv2.BORDER_REFLECT_101)
    augmented.append(("perspective", persp))

    return augmented
