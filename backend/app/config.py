from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
UPLOAD_DIR = DATA_DIR / "uploads"
STUDENTS_DIR = DATA_DIR / "students"
SESSIONS_DIR = DATA_DIR / "sessions"
MODELS_DIR = BASE_DIR / "models"
DEMO_DIR = BASE_DIR / "demo_data"
DB_PATH = DATA_DIR / "attendance.db"

for _d in (DATA_DIR, UPLOAD_DIR, STUDENTS_DIR, SESSIONS_DIR, MODELS_DIR, DEMO_DIR):
    _d.mkdir(parents=True, exist_ok=True)

DEFAULT_THRESHOLD = 0.65
PCA_VARIANCE_RATIO = 0.95
INTERVALS_TOTAL = 5
MIN_INTERVALS_PRESENT = 3

YUNET_MODEL_URL = (
    "https://github.com/opencv/opencv_zoo/raw/main/models/"
    "face_detection_yunet/face_detection_yunet_2023mar.onnx"
)
YUNET_MODEL_PATH = MODELS_DIR / "face_detection_yunet_2023mar.onnx"
SFACE_ONNX_URL = (
    "https://github.com/opencv/opencv_zoo/raw/main/models/"
    "face_recognition_sface/face_recognition_sface_2021dec.onnx"
)
SFACE_ONNX_PATH = MODELS_DIR / "face_recognition_sface_2021dec.onnx"
RESNET50_ONNX_URL = (
    "https://github.com/onnx/models/raw/main/validated/vision/"
    "classification/resnet/model/resnet50-v2-7.onnx"
)
RESNET50_ONNX_PATH = MODELS_DIR / "resnet50-v2-7.onnx"
VGG16_ONNX_URL = (
    "https://github.com/onnx/models/raw/main/validated/vision/"
    "classification/vgg/model/vgg16-12-int8.onnx"
)
VGG16_ONNX_PATH = MODELS_DIR / "vgg16-12-int8.onnx"

PROJECT_INFO = {
    "title": "Real-Time Smart Attendance System for Classrooms Using Multi-Face Recognition",
    "institution": "Seshadri Rao Gudlavalleru Engineering College",
    "department": "Artificial Intelligence and Data Science",
    "team": [
        {"name": "M. Bhavana", "roll_no": "23481A54A4"},
        {"name": "M. SnehaVarshita", "roll_no": "24485A5410"},
        {"name": "K. Aditya", "roll_no": "23481A5476"},
        {"name": "K. Abhilash", "roll_no": "23481A5472"},
    ],
    "paper_reference": "Patel et al., Procedia Computer Science 258 (2025) 3031–3041",
}

PAPER_BENCHMARKS = [
    {
        "model": "VGG-16 with PCA",
        "key": "vgg16_pca",
        "accuracy": 0.878,
        "precision": 0.929,
        "recall": 0.897,
        "f1_score": 0.913,
        "confusion_matrix": {"tn": 10, "fp": 2, "fn": 3, "tp": 26},
    },
    {
        "model": "VGG-16 without PCA",
        "key": "vgg16_raw",
        "accuracy": 0.829,
        "precision": 0.893,
        "recall": 0.862,
        "f1_score": 0.877,
        "confusion_matrix": {"tn": 9, "fp": 3, "fn": 4, "tp": 25},
    },
    {
        "model": "ResNet-50 with PCA",
        "key": "resnet50_pca",
        "accuracy": 0.927,
        "precision": 0.964,
        "recall": 0.931,
        "f1_score": 0.947,
        "confusion_matrix": {"tn": 11, "fp": 1, "fn": 2, "tp": 27},
    },
    {
        "model": "ResNet-50 without PCA",
        "key": "resnet50_raw",
        "accuracy": 0.927,
        "precision": 0.929,
        "recall": 0.929,
        "f1_score": 0.929,
        "confusion_matrix": {"tn": 11, "fp": 2, "fn": 2, "tp": 26},
    },
]
