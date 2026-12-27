export function knowledgeHistoryPreview(answer: string): string {
  const markdown = answer.trim();
  return markdown.length > 180 ? `${markdown.slice(0, 179).trimEnd()}…` : markdown;
}
