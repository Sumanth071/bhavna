import threading
import time
import urllib.request
from typing import List, Optional, Tuple

import cv2
import numpy as np

from .config import (
    RESNET50_ONNX_PATH,
    RESNET50_ONNX_URL,
    SFACE_ONNX_PATH,
    SFACE_ONNX_URL,
    VGG16_ONNX_PATH,
    VGG16_ONNX_URL,
)


class FeatureExtractorManager:
    """
    Deep Face & Transfer-Learning CNN Feature Extractors via OpenCV DNN ONNX:
    - 'resnet50': ResNet-50 (2048-D) + SFace (128-D) -> 2176-D embedding
    - 'vgg16': VGG-16 (4096-D fc7) + SFace (128-D) -> 4224-D embedding
    - 'sface': Lightweight SFace MobileFaceNet CNN (128-D)
    """

    def __init__(self) -> None:
        self.device = "CPU (OpenCV DNN ONNX)"
        self._lock = threading.Lock()
        self._resnet_net: Optional[cv2.dnn.Net] = None
        self._resnet_out: str = ""
        self._vgg_net: Optional[cv2.dnn.Net] = None
        self._vgg_out: str = ""
        self._sface_rec = None

    def is_loaded(self, model_type: str) -> bool:
        k = model_type.lower()
        if k == "sface":
            return self._sface_rec is not None
        if k == "vgg16":
            return self._vgg_net is not None and self._sface_rec is not None
        return self._resnet_net is not None and self._sface_rec is not None

    def _get_sface(self):
        if self._sface_rec is not None:
            return self._sface_rec
        if not SFACE_ONNX_PATH.exists() or SFACE_ONNX_PATH.stat().st_size < 1_000_000:
            SFACE_ONNX_PATH.parent.mkdir(parents=True, exist_ok=True)
            urllib.request.urlretrieve(SFACE_ONNX_URL, str(SFACE_ONNX_PATH))
        self._sface_rec = cv2.FaceRecognizerSF.create(str(SFACE_ONNX_PATH), "")
        return self._sface_rec

    def _get_resnet(self) -> Tuple[cv2.dnn.Net, str]:
        if self._resnet_net is not None:
            return self._resnet_net, self._resnet_out
        if not RESNET50_ONNX_PATH.exists() or RESNET50_ONNX_PATH.stat().st_size < 1_000_000:
            RESNET50_ONNX_PATH.parent.mkdir(parents=True, exist_ok=True)
            urllib.request.urlretrieve(RESNET50_ONNX_URL, str(RESNET50_ONNX_PATH))
        net = cv2.dnn.readNetFromONNX(str(RESNET50_ONNX_PATH))
        layers = net.getLayerNames()
        out_layer = (
            "resnetv24_flatten0_reshape0"
            if "resnetv24_flatten0_reshape0" in layers
            else layers[-2]
        )
        self._resnet_net = net
        self._resnet_out = out_layer
        return net, out_layer

    def _get_vgg(self) -> Tuple[cv2.dnn.Net, str]:
        if self._vgg_net is not None:
            return self._vgg_net, self._vgg_out
        if not VGG16_ONNX_PATH.exists() or VGG16_ONNX_PATH.stat().st_size < 1_000_000:
            VGG16_ONNX_PATH.parent.mkdir(parents=True, exist_ok=True)
            urllib.request.urlretrieve(VGG16_ONNX_URL, str(VGG16_ONNX_PATH))
        net = cv2.dnn.readNetFromONNX(str(VGG16_ONNX_PATH))
        layers = net.getLayerNames()
        out_layer = "flatten_70" if "flatten_70" in layers else layers[-2]
        self._vgg_net = net
        self._vgg_out = out_layer
        return net, out_layer

    def align_face_canonical(
        self, img_bgr: np.ndarray, raw_det: Optional[np.ndarray], fallback_crop: np.ndarray
    ) -> np.ndarray:
        with self._lock:
            rec = self._get_sface()
            if raw_det is not None:
                return rec.alignCrop(img_bgr, raw_det)
        return cv2.resize(fallback_crop, (112, 112), interpolation=cv2.INTER_CUBIC)

    @staticmethod
    def _preprocess_imagenet_batch(face_crops_bgr: List[np.ndarray]) -> np.ndarray:
        mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)
        std = np.array([0.229, 0.224, 0.225], dtype=np.float32)
        tensors = []
        for crop in face_crops_bgr:
            resized = cv2.resize(crop, (224, 224), interpolation=cv2.INTER_CUBIC)
            rgb = cv2.cvtColor(resized, cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
            normed = (rgb - mean) / std
            tensors.append(np.transpose(normed, (2, 0, 1)))
        return np.stack(tensors, axis=0).astype(np.float32)

    def extract_batch(
        self, face_crops_bgr: List[np.ndarray], model_type: str = "resnet50"
    ) -> Tuple[np.ndarray, float]:
        key = model_type.lower()
        if not face_crops_bgr:
            dim = 4224 if key == "vgg16" else (128 if key == "sface" else 2176)
            return np.zeros((0, dim), dtype=np.float32), 0.0

        t0 = time.perf_counter()
        with self._lock:
            rec = self._get_sface()
            sface_list = []
            for crop in face_crops_bgr:
                c112 = cv2.resize(crop, (112, 112), interpolation=cv2.INTER_CUBIC)
                feat = rec.feature(c112)[0].astype(np.float32)
                feat = feat / (np.linalg.norm(feat) + 1e-8)
                sface_list.append(feat)
            sface_arr = np.vstack(sface_list)

            if key == "sface":
                elapsed_ms = (time.perf_counter() - t0) * 1000.0
                return sface_arr, elapsed_ms

            net, out_layer = self._get_vgg() if key == "vgg16" else self._get_resnet()
            blob = self._preprocess_imagenet_batch(face_crops_bgr)
            cnn_list = []
            for i in range(blob.shape[0]):
                net.setInput(blob[i : i + 1])
                out = net.forward(out_layer)
                cnn_list.append(out.reshape(1, -1).astype(np.float32))
            cnn_arr = np.vstack(cnn_list)
        cnn_arr = cnn_arr / (np.linalg.norm(cnn_arr, axis=1, keepdims=True) + 1e-8)

        combined = np.hstack([sface_arr * 0.85, cnn_arr * 0.52]).astype(np.float32)
        combined = combined / (np.linalg.norm(combined, axis=1, keepdims=True) + 1e-8)
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        return combined, elapsed_ms

    def extract_single(
        self, face_bgr: np.ndarray, model_type: str = "resnet50"
    ) -> Tuple[np.ndarray, float]:
        feats, elapsed_ms = self.extract_batch([face_bgr], model_type=model_type)
        return feats[0], elapsed_ms


_extractor_instance: Optional[FeatureExtractorManager] = None


def get_extractor() -> FeatureExtractorManager:
    global _extractor_instance
    if _extractor_instance is None:
        _extractor_instance = FeatureExtractorManager()
    return _extractor_instance
