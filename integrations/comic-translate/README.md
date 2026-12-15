# SCHOLI Comic Translate integration
Status: design and source provenance only; no translation worker is deployed.

Upstream: https://github.com/ogkalu2/comic-translate
Uploaded archive revision: 8977b91a4f7a40c3917c5a268e9e7d78e1d818da
Upstream source license: Apache-2.0. Preserve LICENSE and applicable notices when distributing code; audit model weights, fonts and dependencies separately.

The uploaded pipeline/main_pipeline.py constructs ComicTranslatePipeline(main_page), which binds detection, OCR, inpainting, translation and batch handlers to desktop state. requirements.txt includes PySide6 and ONNX Runtime. Do not import the desktop application into Vercel or expose its account/auth services.

## Worker contract (proposed)
Authenticated private job creation, authorized image upload, explicit source and target language, bounded image dimensions and bytes, isolated temporary storage, asynchronous job status, original and translated image retrieval, deletion and expiry. No arbitrary remote URL ingestion. Never expose provider credentials. Paid providers require explicit allowance; no automatic paid fallback.

## Release gates
Extract a headless adapter from the actual upstream handlers; audit model and font terms; run OCR and translation fixtures on authorized sample images; verify tenant isolation, resource limits and deletion; connect the web UI only after worker verification. Keep this feature disabled until these gates pass.
