import threading
import urllib.request
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple

import cv2
import numpy as np

from .config import YUNET_MODEL_PATH, YUNET_MODEL_URL


@dataclass
class DetectedFace:
    bbox: Tuple[int, int, int, int]  # (x, y, w, h)
    confidence: float
    landmarks: Optional[Dict[str, Tuple[float, float]]] = None
    raw_det: Optional[np.ndarray] = None


class MultiFaceDetector:
    """
    Real-time multi-face detector using OpenCV YuNet ONNX (fast, accurate on small/angled
    classroom faces + 5-point landmarks for perspective correction).
    """

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._yunet_ready = False
        self._ensure_yunet()
        self._haar = None
        if hasattr(cv2, "CascadeClassifier") and hasattr(cv2, "data"):
            self._haar = cv2.CascadeClassifier(
                cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
            )

    def _ensure_yunet(self) -> None:
        if YUNET_MODEL_PATH.exists() and YUNET_MODEL_PATH.stat().st_size > 50_000:
            self._yunet_ready = True
            return
        try:
            urllib.request.urlretrieve(YUNET_MODEL_URL, str(YUNET_MODEL_PATH))
            if YUNET_MODEL_PATH.exists() and YUNET_MODEL_PATH.stat().st_size > 50_000:
                self._yunet_ready = True
        except Exception:
            self._yunet_ready = False

    def detect(
        self, img_bgr: np.ndarray, score_threshold: float = 0.55
    ) -> List[DetectedFace]:
        if img_bgr is None or img_bgr.size == 0:
            return []

        h, w = img_bgr.shape[:2]
        faces: List[DetectedFace] = []

        if self._yunet_ready:
            try:
                with self._lock:
                    detector = cv2.FaceDetectorYN.create(
                        model=str(YUNET_MODEL_PATH),
                        config="",
                        input_size=(w, h),
                        score_threshold=score_threshold,
                        nms_threshold=0.3,
                        top_k=100,
                    )
                    _, raw = detector.detect(img_bgr)
                if raw is not None:
                    for det in raw:
                        fx, fy, fw, fh = [int(round(v)) for v in det[:4]]
                        fx = max(0, fx)
                        fy = max(0, fy)
                        fw = min(w - fx, max(1, fw))
                        fh = min(h - fy, max(1, fh))
                        if fw < 18 or fh < 18:
                            continue
                        landmarks = {
                            "right_eye": (float(det[4]), float(det[5])),
                            "left_eye": (float(det[6]), float(det[7])),
                            "nose": (float(det[8]), float(det[9])),
                            "mouth_right": (float(det[10]), float(det[11])),
                            "mouth_left": (float(det[12]), float(det[13])),
                        }
                        faces.append(
                            DetectedFace(
                                bbox=(fx, fy, fw, fh),
                                confidence=float(det[14]),
                                landmarks=landmarks,
                                raw_det=det.copy(),
                            )
                        )
                if faces:
                    faces.sort(key=lambda f: (f.bbox[1] // 60, f.bbox[0]))
                    return faces
            except Exception:
                pass

        if self._haar is not None:
            gray = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY)
            gray = cv2.equalizeHist(gray)
            rects = self._haar.detectMultiScale(
                gray, scaleFactor=1.1, minNeighbors=5, minSize=(28, 28)
            )
            for (fx, fy, fw, fh) in rects:
                faces.append(
                    DetectedFace(
                        bbox=(int(fx), int(fy), int(fw), int(fh)),
                        confidence=0.85,
                        landmarks=None,
                    )
                )
            faces.sort(key=lambda f: (f.bbox[1] // 60, f.bbox[0]))
        return faces

    @property
    def backend_name(self) -> str:
        return "Live Vision Engine" if self._yunet_ready else "Standard Vision Engine"


_detector_instance: Optional[MultiFaceDetector] = None


def get_detector() -> MultiFaceDetector:
    global _detector_instance
    if _detector_instance is None:
        _detector_instance = MultiFaceDetector()
    return _detector_instance
