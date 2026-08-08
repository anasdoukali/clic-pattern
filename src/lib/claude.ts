type ClaudeRevisionInput = {
  title: string;
  instructions: string;
  imageNames: string[];
  templateName: string;
  previousContent: string;
  revisionComment: string;
};

type ClaudeRevisionOutput = {
  pdfContent: string;
  summary: string;
  provider: "claude" | "local";
};

type AnthropicTextBlock = {
  type: "text";
  text: string;
};

type AnthropicMessageResponse = {
  content?: Array<AnthropicTextBlock | { type: string }>;
};

const anthropicVersion = "2023-06-01";
const defaultClaudeModel = "claude-sonnet-4-20250514";

function extractText(response: AnthropicMessageResponse) {
  return response.content
    ?.filter((block): block is AnthropicTextBlock => block.type === "text" && "text" in block)
    .map((block) => block.text)
    .join("\n")
    .trim();
}

function parseClaudeJson(text: string) {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;

  try {
    return JSON.parse(match[0]) as { pdfContent?: string; summary?: string };
  } catch {
    return null;
  }
}

export async function revisePdfWithClaude(input: ClaudeRevisionInput): Promise<ClaudeRevisionOutput | null> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": anthropicVersion,
    },
    body: JSON.stringify({
      model: process.env.CLAUDE_MODEL ?? defaultClaudeModel,
      max_tokens: 1800,
      system:
        "You are the CLIC PATTERN revision assistant for textile pattern documentation. " +
        "Revise the PDF source content according to the user feedback. " +
        "Return only valid JSON with keys pdfContent and summary.",
      messages: [
        {
          role: "user",
          content: [
            `Project: ${input.title}`,
            `Template: ${input.templateName}`,
            `Image files provided: ${input.imageNames.join(", ")}`,
            `Original AI instructions:\n${input.instructions}`,
            `Current PDF source content:\n${input.previousContent}`,
            `User revision request:\n${input.revisionComment}`,
            "Create the updated PDF source content and a short human-readable summary of what changed.",
          ].join("\n\n"),
        },
      ],
    }),
  });

  if (!response.ok) return null;

  const message = (await response.json()) as AnthropicMessageResponse;
  const text = extractText(message);
  if (!text) return null;

  const parsed = parseClaudeJson(text);
  if (!parsed?.pdfContent || !parsed.summary) return null;

  return {
    pdfContent: parsed.pdfContent,
    summary: parsed.summary,
    provider: "claude",
  };
}
