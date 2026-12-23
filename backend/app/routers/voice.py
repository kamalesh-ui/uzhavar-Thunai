import io
import os
import tempfile
from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from app.config import settings

router = APIRouter(prefix="/api/voice", tags=["voice"])

_whisper_model = None
_whisper_model_size = None

_TAMIL_AGRI_PROMPT = (
    "தக்காளி, வெங்காயம், நெல், வாழை, உருளைக்கிழங்கு, மிளகாய், கரும்பு, "
    "விலை, சந்தை, வியாபாரி, லாபம், டிராக்டர், ட்ரோன், வாடகை, "
    "விற்பனை விலை, பதிவு, ரசீது, கிலோ, மதுரை, கோயம்புத்தூர், சென்னை, திருச்சி."
)


def _get_whisper_model():
    global _whisper_model, _whisper_model_size
    model_size = settings.whisper_model_size or os.getenv("WHISPER_MODEL_SIZE", "small")
    if _whisper_model is None or _whisper_model_size != model_size:
        from faster_whisper import WhisperModel

        _whisper_model = WhisperModel(model_size, device="cpu", compute_type="int8")
        _whisper_model_size = model_size
    return _whisper_model


@router.post("/transcribe")
async def transcribe_audio(
    file: UploadFile = File(...),
    language: str = "ta",
):
    """Convert uploaded audio (webm/wav/mp3) to Tamil/English text using faster-whisper."""
    if not file.content_type or not file.content_type.startswith(("audio/", "video/webm", "application/octet-stream")):
        raise HTTPException(status_code=400, detail="Unsupported audio file type.")

    raw_bytes = await file.read()
    if len(raw_bytes) < 500:
        raise HTTPException(
            status_code=400,
            detail="Audio recording is too short or unclear. Please speak again.",
        )

    suffix = os.path.splitext(file.filename or "audio.webm")[1] or ".webm"
    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(raw_bytes)
            tmp_path = tmp.name

        model = _get_whisper_model()
        transcribe_kwargs = {
            "language": language if language in ("ta", "en") else None,
            "vad_filter": True,
            "beam_size": 5,
            "best_of": 5,
            "temperature": 0.0,
            "condition_on_previous_text": False,
        }
        if language == "ta":
            transcribe_kwargs["initial_prompt"] = _TAMIL_AGRI_PROMPT

        segments, info = model.transcribe(tmp_path, **transcribe_kwargs)
        transcript = " ".join(seg.text.strip() for seg in segments).strip()
        if not transcript:
            return {
                "text": "",
                "unclear": True,
                "message": "Speech was unclear. Please repeat your question or type it below.",
            }
        return {
            "text": transcript,
            "detected_language": info.language,
            "unclear": False,
        }
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Speech-to-text service unavailable: {exc}",
        )
    finally:
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except OSError:
                pass


class TTSRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=2000)
    language: str = Field(default="ta", pattern="^(ta|en)$")


@router.post("/tts")
async def synthesize_speech(payload: TTSRequest):
    """Convert Tamil or English text to MP3 audio using open-source edge-tts."""
    try:
        import edge_tts

        voice = "ta-IN-PallaviNeural" if payload.language == "ta" else "en-IN-NeerjaNeural"
        communicate = edge_tts.Communicate(payload.text, voice)
        audio_buffer = io.BytesIO()
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                audio_buffer.write(chunk["data"])
        audio_buffer.seek(0)
        return StreamingResponse(audio_buffer, media_type="audio/mpeg")
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Tamil TTS service unavailable: {exc}",
        )
