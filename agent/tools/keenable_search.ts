import { defineTool } from "eve/tools";
import { z } from "zod";
import type { ToolContext } from "eve/tools";
import { fetchWithTimeout, truncateText } from "../lib/tool-runtime";
import { appSetting } from "../../lib/app-settings";

export default defineTool({
  description:
    "Search the web with the Keenable Search API, which works without an API key. Use only when the user requests Keenable or when web_search and brave_search are unavailable or unsuccessful.",
  inputSchema: z.object({
    query: z.string().min(1).describe("The search query."),
    count: z.number().int().min(1).max(20).default(10),
    objective: z.string().optional().describe(
      "Strongly encouraged: always fill this in. Write 2-3 natural sentences, with no field labels and no line breaks, that cover: the facts, figures, dates or names a useful page would state (only ones you actually know; never guess); task context the query does not state (who, where, when, eligibility, date window); which kinds of sources count or must be excluded; what is already established from earlier steps; and what is still unknown. Do not paste the conversation. At most 1,000 characters.",
    ),
  }),
  async execute({ query, count, objective }, ctx: ToolContext) {
    // Only what the model wrote is sent; a blank objective is left out so the request stays as before.
    const goal = objective?.trim().slice(0, 1_000).trim();

    // Works without a key; an optional key raises the rate limit.
    const apiKey = appSetting("KEENABLE_API_KEY");

    try {
      const response = await fetchWithTimeout(
        apiKey ? "https://api.keenable.ai/v1/search" : "https://api.keenable.ai/v1/search/public",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Keenable-Title": "Beeblio",
            ...(apiKey ? { "X-API-Key": apiKey } : {}),
          },
          body: JSON.stringify({ query, max_results: count, ...(goal ? { objective: goal } : {}) }),
          signal: ctx.abortSignal,
        },
      );
      if (!response.ok) {
        throw new Error(
          `Keenable Search API responded with status: ${response.status}`,
        );
      }
      const data = await response.json() as {
        results?: Array<{ title: string; url: string; snippet?: string }>;
      };
      return {
        query,
        results: (data.results ?? []).slice(0, count).map((item) => ({
          title: item.title,
          url: item.url,
          description: truncateText(String(item.snippet ?? "").replace(/\s+/g, " ").trim(), 1_000).content,
        })),
      };
    } catch (error: unknown) {
      throw new Error(`Keenable Search failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  },
});
