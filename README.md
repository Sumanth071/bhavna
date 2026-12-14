# bhavna

# SmartAttend AI — Real-Time Smart Attendance System for Classrooms Using Multi-Face Recognition

**Seshadri Rao Gudlavalleru Engineering College — Artificial Intelligence & Data Science**  
Team: M. Bhavana (23481A54A4), M. SnehaVarshita (24485A5410), K. Aditya (23481A5476), K. Abhilash (23481A5472)

## Implemented Architecture
1. **Multi-Face Detection**: OpenCV YuNet CNN (`face_detection_yunet_2023mar.onnx`) with 5-point facial landmarks.
2. **Preprocessing & Data Augmentation**:
   - Canonical eye-landmark perspective alignment (`alignCrop`)
   - CLAHE illumination correction + unsharp sharpening
   - 8 augmented variants per enrolled student (brightness, ±10° rotation, horizontal flip, scale zoom, Gaussian noise, perspective tilt)
3. **Deep Feature Extraction**:
   - **ResNet-50 + SFace** (`resnet50-v2-7.onnx` 2048-D + `face_recognition_sface_2021dec.onnx` 128-D = 2176-D)
   - **VGG-16 + SFace** (`vgg16-12-int8.onnx` 4096-D + `face_recognition_sface_2021dec.onnx` 128-D = 4224-D)
   - **SFace Fast-CNN** (128-D lightweight face embedding mode)
4. **Dimensionality Reduction & Matching**:
   - SVD-based Principal Component Analysis (**PCA**) retaining 95% variance
   - Mean-centered L2-normalized **Cosine Similarity** matching
5. **5-Interval Verification Rule**:
   - Captures 5 classroom CCTV / webcam intervals and marks a student **Present** when verified in `>= 3/5` intervals (configurable).
6. **Role-Based Access & Live Dashboard**:
   - **Admin / HOD**: `admin@srgec.edu.in` / `admin123` (institution dashboard, class CRUD, student management, model analytics)
   - **Faculty**: `faculty@srgec.edu.in` / `faculty123` (live webcam detection, 1-click Quick CCTV Demo, register & CSV export)
   - **Student Portal**: Roll number (e.g. `23481A54A4`) / `student123` (personal attendance %, 5-interval verification logs)

## Setup & Run (Fresh Clone)
1. **Backend setup**:
   ```powershell
   python -m venv backend\.venv
   backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
   ```
2. **Frontend build**:
   ```powershell
   npm install --prefix frontend
   npm run build --prefix frontend
   ```
3. **Start the app** (ONNX models auto-download into `backend/models/` on first use):
   ```bat
   run_demo.bat
   ```
   Open `http://127.0.0.1:8000` in your browser.
