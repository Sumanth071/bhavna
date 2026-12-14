from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np

from .config import PCA_VARIANCE_RATIO


@dataclass
class SVD_PCA:
    """Exact PCA via SVD (NumPy), matching sklearn.decomposition.PCA."""

    mean_: np.ndarray
    components_: np.ndarray  # [k, D]
    explained_variance_ratio_: np.ndarray

    def transform(self, X: np.ndarray) -> np.ndarray:
        return (X - self.mean_) @ self.components_.T


@dataclass
class PCAModelState:
    pca: Optional[SVD_PCA]
    mean_vec: np.ndarray
    n_components: int
    raw_dim: int
    retained_variance: float
    variance_curve: List[Dict[str, float]]
    student_ids: List[int]
    student_meta: Dict[int, Dict[str, Any]]
    gallery_vectors: np.ndarray
    gallery_student_ids: List[int]
    centroid_vectors: np.ndarray
    centroid_student_ids: List[int]


def _l2_normalize(mat: np.ndarray) -> np.ndarray:
    norms = np.linalg.norm(mat, axis=-1, keepdims=True) + 1e-8
    return mat / norms


def fit_student_gallery(
    students: List[Dict[str, Any]],
    model_type: str = "resnet50",
    use_pca: bool = True,
) -> PCAModelState:
    """
    Fits PCA via SVD (retaining 95% variance) on all enrolled students' augmented
    embeddings and computes centered, normalized feature banks for cosine similarity.
    """
    key = model_type.lower()
    raw_dim = 4224 if key == "vgg16" else (128 if key == "sface" else 2176)

    all_vecs: List[np.ndarray] = []
    gallery_sids: List[int] = []
    student_meta: Dict[int, Dict[str, Any]] = {}
    per_student_vecs: Dict[int, List[np.ndarray]] = {}

    for st in students:
        if key == "vgg16":
            embs = st.get("vgg_embeddings") or []
        elif key == "sface":
            # First 128 dims of resnet_embeddings hold the normalized SFace features
            raw_r = st.get("resnet_embeddings") or []
            embs = []
            for v in raw_r:
                s = np.asarray(v[:128], dtype=np.float32)
                s = s / (np.linalg.norm(s) + 1e-8)
                embs.append(s.tolist())
        else:
            embs = st.get("resnet_embeddings") or []
        if not embs:
            continue
        sid = int(st["id"])
        student_meta[sid] = {
            "id": sid,
            "roll_no": st["roll_no"],
            "name": st["name"],
            "photo_path": st["photo_path"],
        }
        per_student_vecs[sid] = []
        for v in embs:
            arr = np.asarray(v, dtype=np.float32)
            all_vecs.append(arr)
            gallery_sids.append(sid)
            per_student_vecs[sid].append(arr)

    if not all_vecs:
        return PCAModelState(
            pca=None,
            mean_vec=np.zeros((raw_dim,), dtype=np.float32),
            n_components=0,
            raw_dim=raw_dim,
            retained_variance=0.0,
            variance_curve=[],
            student_ids=[],
            student_meta={},
            gallery_vectors=np.zeros((0, raw_dim), dtype=np.float32),
            gallery_student_ids=[],
            centroid_vectors=np.zeros((0, raw_dim), dtype=np.float32),
            centroid_student_ids=[],
        )

    X = np.vstack(all_vecs).astype(np.float64)  # [N, D]
    mean_vec = X.mean(axis=0)
    n_samples, n_features = X.shape

    pca_obj: Optional[SVD_PCA] = None
    variance_curve: List[Dict[str, float]] = []
    retained_var = 1.0
    n_comp = n_features

    if n_samples >= 2:
        Xc = X - mean_vec
        _, S, Vt = np.linalg.svd(Xc, full_matrices=False)
        explained_var = (S ** 2) / max(1, n_samples - 1)
        total_var = float(np.sum(explained_var))
        var_ratio = explained_var / (total_var if total_var > 0 else 1.0)
        cum_var = np.cumsum(var_ratio)

        total_k = len(cum_var)
        step = max(1, total_k // 35)
        indices = list(range(0, total_k, step))
        if (total_k - 1) not in indices:
            indices.append(total_k - 1)
        for idx in indices:
            variance_curve.append(
                {
                    "components": int(idx + 1),
                    "variance_pct": round(float(min(1.0, cum_var[idx])) * 100.0, 2),
                }
            )

        if use_pca:
            k_95 = int(np.searchsorted(cum_var, PCA_VARIANCE_RATIO) + 1)
            k_95 = max(1, min(k_95, total_k))
            pca_obj = SVD_PCA(
                mean_=mean_vec.astype(np.float32),
                components_=Vt[:k_95].astype(np.float32),
                explained_variance_ratio_=var_ratio[:k_95].astype(np.float32),
            )
            X_proj = pca_obj.transform(X.astype(np.float32))
            n_comp = k_95
            retained_var = float(min(1.0, np.sum(var_ratio[:k_95])))
        else:
            X_proj = Xc.astype(np.float32)
    else:
        X_proj = X.astype(np.float32)

    X_proj_norm = _l2_normalize(X_proj)

    centroid_list: List[np.ndarray] = []
    centroid_sids: List[int] = []
    for sid in per_student_vecs:
        idxs = [i for i, gsid in enumerate(gallery_sids) if gsid == sid]
        centroid = X_proj_norm[idxs].mean(axis=0)
        centroid = centroid / (np.linalg.norm(centroid) + 1e-8)
        centroid_list.append(centroid)
        centroid_sids.append(sid)

    centroid_mat = np.vstack(centroid_list).astype(np.float32)

    return PCAModelState(
        pca=pca_obj,
        mean_vec=mean_vec.astype(np.float32),
        n_components=n_comp,
        raw_dim=n_features,
        retained_variance=round(retained_var * 100.0, 2),
        variance_curve=variance_curve,
        student_ids=list(student_meta.keys()),
        student_meta=student_meta,
        gallery_vectors=X_proj_norm,
        gallery_student_ids=gallery_sids,
        centroid_vectors=centroid_mat,
        centroid_student_ids=centroid_sids,
    )


def match_embeddings(
    query_embeddings: np.ndarray,
    state: PCAModelState,
    threshold: float = 0.40,
) -> List[Dict[str, Any]]:
    """
    Projects query embeddings into PCA (or centered) space and matches against
    enrolled student centroids + augmented gallery using Cosine Similarity.
    """
    if query_embeddings.shape[0] == 0 or state.centroid_vectors.shape[0] == 0:
        return [
            {
                "matched": False,
                "student_id": None,
                "name": "Unknown",
                "roll_no": "-",
                "similarity": 0.0,
                "top_candidates": [],
            }
            for _ in range(query_embeddings.shape[0])
        ]

    if state.pca is not None:
        q_proj = state.pca.transform(query_embeddings).astype(np.float32)
    elif len(state.gallery_student_ids) >= 2:
        q_proj = (query_embeddings - state.mean_vec).astype(np.float32)
    else:
        q_proj = query_embeddings.astype(np.float32)

    q_norm = _l2_normalize(q_proj)

    centroid_sims = q_norm @ state.centroid_vectors.T
    gallery_sims = q_norm @ state.gallery_vectors.T

    results: List[Dict[str, Any]] = []
    for qi in range(q_norm.shape[0]):
        per_student_scores: List[Tuple[int, float]] = []
        for si, sid in enumerate(state.centroid_student_ids):
            c_sim = float(centroid_sims[qi, si])
            g_indices = [
                gi for gi, gsid in enumerate(state.gallery_student_ids) if gsid == sid
            ]
            g_max = float(np.max(gallery_sims[qi, g_indices])) if g_indices else c_sim
            blended = 0.65 * c_sim + 0.35 * g_max
            per_student_scores.append((sid, blended))

        per_student_scores.sort(key=lambda item: item[1], reverse=True)
        best_sid, best_score = per_student_scores[0]
        display_score = round(max(0.0, min(1.0, best_score)), 4)

        top_candidates = [
            {
                "student_id": sid,
                "name": state.student_meta[sid]["name"],
                "roll_no": state.student_meta[sid]["roll_no"],
                "similarity": round(max(0.0, min(1.0, sc)), 4),
            }
            for sid, sc in per_student_scores[:3]
        ]

        if best_score >= threshold:
            meta = state.student_meta[best_sid]
            results.append(
                {
                    "matched": True,
                    "student_id": best_sid,
                    "name": meta["name"],
                    "roll_no": meta["roll_no"],
                    "similarity": display_score,
                    "top_candidates": top_candidates,
                }
            )
        else:
            results.append(
                {
                    "matched": False,
                    "student_id": None,
                    "name": "Unknown",
                    "roll_no": "-",
                    "similarity": display_score,
                    "top_candidates": top_candidates,
                }
            )

    return results


def draw_detections(
    img_bgr: np.ndarray,
    detections: List[Dict[str, Any]],
    interval_label: Optional[str] = None,
) -> np.ndarray:
    """
    Draws clean bounding boxes and identity labels onto the classroom frame.
    Green = Recognized, Red = Unknown.
    """
    canvas = img_bgr.copy()
    h_img, w_img = canvas.shape[:2]
    scale = max(0.5, min(1.1, w_img / 1000.0))
    thickness = max(2, int(round(2.5 * scale)))

    for det in detections:
        x, y, w, h = det["bbox"]
        matched = det.get("matched", False)
        color = (34, 197, 94) if matched else (68, 68, 239)
        cv2.rectangle(canvas, (x, y), (x + w, y + h), color, thickness)

        cl = max(8, min(w, h) // 4)
        for cx, cy, dx, dy in [
            (x, y, 1, 1),
            (x + w, y, -1, 1),
            (x, y + h, 1, -1),
            (x + w, y + h, -1, -1),
        ]:
            cv2.line(canvas, (cx, cy), (cx + dx * cl, cy), color, thickness + 1)
            cv2.line(canvas, (cx, cy), (cx, cy + dy * cl), color, thickness + 1)

        label = (
            f"{det['name']} ({det['similarity']:.2f})"
            if matched
            else f"Unknown ({det['similarity']:.2f})"
        )
        font = cv2.FONT_HERSHEY_SIMPLEX
        font_scale = 0.52 * scale
        (tw, th), _ = cv2.getTextSize(label, font, font_scale, 1)
        ly = max(th + 10, y - 6)
        cv2.rectangle(canvas, (x, ly - th - 8), (x + tw + 10, ly + 4), color, -1)
        cv2.putText(
            canvas,
            label,
            (x + 5, ly - 3),
            font,
            font_scale,
            (255, 255, 255),
            1,
            cv2.LINE_AA,
        )

    if interval_label:
        cv2.rectangle(canvas, (12, 12), (285, 44), (15, 23, 42), -1)
        cv2.putText(
            canvas,
            interval_label,
            (20, 34),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.58,
            (248, 250, 252),
            1,
            cv2.LINE_AA,
        )
    return canvas
