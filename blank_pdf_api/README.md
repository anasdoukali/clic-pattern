# Blank PDF API

A small free/self-hosted FastAPI service that returns a one-page blank PDF.
It also includes a POST endpoint that already accepts JSON from another API,
so content generation can be added later without changing the integration URL.

## 1. Install

```bash
python -m venv .venv
source .venv/bin/activate        # macOS/Linux
# .venv\\Scripts\\activate       # Windows PowerShell
pip install -r requirements.txt
```

## 2. Start the API

```bash
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Open the interactive documentation at:

```text
http://127.0.0.1:8000/docs
```

## 3. Get a blank PDF

Browser or GET request:

```text
http://127.0.0.1:8000/pdf/blank
```

Using curl:

```bash
curl -o blank.pdf http://127.0.0.1:8000/pdf/blank
```

## 4. Call it from your other API

Your other API can send JSON to `POST /pdf/generate`:

```bash
curl -X POST http://127.0.0.1:8000/pdf/generate \
  -H "Content-Type: application/json" \
  -d '{
    "content": {
      "title": "Future title",
      "items": ["Future item 1", "Future item 2"]
    },
    "page_size": "A4",
    "orientation": "portrait",
    "filename": "result.pdf"
  }' \
  -o result.pdf
```

The `content` object is currently accepted but intentionally not printed, so
the returned PDF is blank. Later, the drawing logic can read
`request.content` and place the supplied elements on the page.

## 5. Connect it to this website

Start this FastAPI service on port `8000`, then set the website environment
variable:

```bash
BLANK_PDF_API_URL=http://127.0.0.1:8000
```

The Next.js website uses this URL from
`src/app/api/projects/[id]/pdf/route.ts`. When the variable is set, PDF
preview and download requests call `POST /pdf/generate`. If the Python API is
not configured or unavailable, the website falls back to its local PDF
generator.

## Main endpoints

- `GET /` - health check
- `GET /pdf/blank` - one blank A4 portrait PDF page
- `POST /pdf/generate` - accepts external JSON and returns a blank PDF
- `GET /docs` - interactive Swagger documentation
