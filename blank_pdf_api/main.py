from __future__ import annotations

from io import BytesIO
from typing import Any, Literal

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from reportlab.lib.pagesizes import A4, LETTER, landscape
from reportlab.pdfgen import canvas

app = FastAPI(
    title="Blank PDF API",
    version="1.0.0",
    description="A free, self-hosted API that returns a blank PDF page.",
)

# Useful when your other API or frontend runs on another domain.
# Replace ["*"] with specific domains before a public production deployment.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


class PDFRequest(BaseModel):
    """Payload your other API can send.

    `content` is accepted now so the integration contract is ready.
    This first version intentionally creates a blank PDF.
    """

    content: dict[str, Any] | None = Field(
        default=None,
        description="Future PDF content supplied by your other API.",
    )
    page_size: Literal["A4", "LETTER"] = "A4"
    orientation: Literal["portrait", "landscape"] = "portrait"
    filename: str = "blank.pdf"


def create_blank_pdf(
    page_size: Literal["A4", "LETTER"] = "A4",
    orientation: Literal["portrait", "landscape"] = "portrait",
) -> BytesIO:
    selected_size = A4 if page_size == "A4" else LETTER
    if orientation == "landscape":
        selected_size = landscape(selected_size)

    buffer = BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=selected_size)
    pdf.showPage()  # Adds one completely blank page.
    pdf.save()
    buffer.seek(0)
    return buffer


def pdf_response(buffer: BytesIO, filename: str) -> StreamingResponse:
    safe_filename = filename if filename.lower().endswith(".pdf") else f"{filename}.pdf"
    return StreamingResponse(
        buffer,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{safe_filename}"',
            "Cache-Control": "no-store",
        },
    )


@app.get("/")
def health_check() -> dict[str, str]:
    return {
        "status": "ok",
        "blank_pdf": "/pdf/blank",
        "interactive_docs": "/docs",
    }


@app.get("/pdf/blank", response_class=StreamingResponse)
def get_blank_pdf() -> StreamingResponse:
    """Download one blank A4 portrait page."""
    return pdf_response(create_blank_pdf(), "blank.pdf")


@app.post("/pdf/generate", response_class=StreamingResponse)
def generate_pdf(request: PDFRequest) -> StreamingResponse:
    """Accept data from another API and return a PDF.

    Version 1 returns a blank page. Later, use request.content to draw text,
    tables, images, or other elements on the PDF.
    """
    buffer = create_blank_pdf(request.page_size, request.orientation)
    return pdf_response(buffer, request.filename)
