from fastapi.testclient import TestClient

from main import app

client = TestClient(app)


def test_blank_pdf_endpoint() -> None:
    response = client.get("/pdf/blank")
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    assert response.content.startswith(b"%PDF")


def test_generate_pdf_endpoint() -> None:
    response = client.post(
        "/pdf/generate",
        json={
            "content": {"title": "Ignored for now"},
            "page_size": "A4",
            "orientation": "portrait",
            "filename": "generated.pdf",
        },
    )
    assert response.status_code == 200
    assert response.content.startswith(b"%PDF")
