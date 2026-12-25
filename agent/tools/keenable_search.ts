import { defineTool } from "eve/tools";
import { z } from "zod";
import type { ToolContext } from "eve/tools";
import { fetchWithTimeout, truncateText } from "../lib/tool-runtime";
import { appSetting } from "../../lib/app-settings";

/** Opt-in: KEENABLE_SEND_OBJECTIVE is on, 1, true or yes. */
const sendObjective = () => /^(on|1|true|yes)$/i.test((process.env.KEENABLE_SEND_OBJECTIVE ?? "").trim());

export default defineTool({
  description:
    "Search the web with the Keenable Search API, which works without an API key. Use only when the user requests Keenable or when web_search and brave_search are unavailable or unsuccessful.",
  inputSchema: z.object({
    query: z.string().min(1).describe("The search query."),
    count: z.number().int().min(1).max(20).default(10),
    objective: z.string().optional().describe(
      "Strongly encouraged: always fill this in. Write 2-3 natural sentences, with no field labels and no line breaks, that cover: the facts, figures, dates or names a useful page would state (only ones you actually know; never guess); task context the query does not state (who, where, when, eligibility, date window); which kinds of sources count or must be excluded; which public facts are already settled; and what is still unknown. Public search criteria only: never include secrets, personal data, or private conversation or workspace content. Do not paste the conversation. At most 1,000 characters.",
    ),
  }),
  async execute({ query, count, objective }, ctx: ToolContext) {
    // Off by default: the objective is sent only when KEENABLE_SEND_OBJECTIVE is on. Then only what the model wrote is
    // sent, trimmed and cut to 1,000 Unicode code points; a blank one is left out so the request stays as before.
    const goal = sendObjective() ? Array.from(objective?.trim() ?? "").slice(0, 1_000).join("").trim() : "";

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
