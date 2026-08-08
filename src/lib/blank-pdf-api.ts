type BlankPdfRequest = {
  title: string;
  content: string;
  filename: string;
};

const DEFAULT_TIMEOUT_MS = 5000;

function getApiBaseUrl() {
  return process.env.BLANK_PDF_API_URL?.replace(/\/+$/, "");
}

export async function generateBlankPdfFromApi(request: BlankPdfRequest) {
  const apiBaseUrl = getApiBaseUrl();
  if (!apiBaseUrl) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

  try {
    const response = await fetch(`${apiBaseUrl}/pdf/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content: {
          title: request.title,
          body: request.content,
        },
        page_size: "A4",
        orientation: "portrait",
        filename: request.filename,
      }),
      signal: controller.signal,
    });

    if (!response.ok) return null;

    const arrayBuffer = await response.arrayBuffer();
    return Buffer.from(arrayBuffer);
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
