"""Image text extraction via Groq Vision (OpenAI-compatible API).

Port of the legacy ocr_service Groq path. Optional: when GROQ_API_KEY is
unset, image uploads are stored without text (extraction_error explains why).
"""

import base64
import logging

from openai import AsyncOpenAI

from app.core.config import Settings

logger = logging.getLogger(__name__)

_OCR_PROMPT = (
    "Extract ALL text content from this image. Return only the extracted text, "
    "preserving structure (headings, lists, tables as plain text). "
    "If the image contains no text, return an empty response."
)

_MIME_BY_EXTENSION = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png"}


def is_configured(settings: Settings) -> bool:
    return bool(settings.groq_api_key)


async def extract_image_text(
    content: bytes, extension: str, settings: Settings
) -> tuple[str, str | None]:
    """Returns (text, error). Mirrors the document extractor contract."""
    if not is_configured(settings):
        return "", "OCR unavailable: GROQ_API_KEY not configured"

    mime = _MIME_BY_EXTENSION.get(extension, "image/png")
    data_url = f"data:{mime};base64,{base64.b64encode(content).decode()}"

    client = AsyncOpenAI(
        base_url=settings.groq_base_url, api_key=settings.groq_api_key, timeout=120.0
    )
    try:
        response = await client.chat.completions.create(
            model=settings.groq_vision_model,
            messages=[
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": _OCR_PROMPT},
                        {"type": "image_url", "image_url": {"url": data_url}},
                    ],
                }
            ],
            max_tokens=4096,
            temperature=0.0,
        )
        text = (response.choices[0].message.content or "").strip()
        return text, None
    except Exception as exc:
        logger.warning("Groq Vision OCR failed: %s", exc)
        return "", f"OCR failed: {exc}"
