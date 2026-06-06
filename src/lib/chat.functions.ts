import { createServerFn } from "@tanstack/react-start";
import { SYSTEM_PROMPT } from "./knowledge-base";

type ChatMessage = { role: "user" | "assistant"; content: string };

const quotaMessage =
  "The OpenAI API key configured for this app has no available quota. Please add credits or billing in your OpenAI account, or replace OPENAI_API_KEY with a key that has quota.";

function getOpenAIErrorDetails(text: string) {
  try {
    const parsed = JSON.parse(text) as {
      error?: { code?: string | null; message?: string; type?: string };
    };
    return parsed.error ?? {};
  } catch {
    return { message: text };
  }
}

export const sendChat = createServerFn({ method: "POST" })
  .inputValidator((data: { messages: ChatMessage[] }) => {
    if (!data || !Array.isArray(data.messages)) throw new Error("Invalid input");
    return data;
  })
  .handler(async ({ data }) => {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return { reply: "OPENAI_API_KEY is not configured for this app." };
    }

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          ...data.messages,
        ],
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      const error = getOpenAIErrorDetails(text);
      console.error("OpenAI API request failed", {
        status: res.status,
        code: error.code,
        type: error.type,
        message: error.message,
      });

      if (res.status === 429 && error.code === "insufficient_quota") {
        return { reply: quotaMessage };
      }

      if (res.status === 401) {
        return { reply: "The configured OpenAI API key is invalid. Please update OPENAI_API_KEY and try again." };
      }

      return { reply: "OpenAI could not respond right now. Please try again shortly." };
    }

    const json = await res.json();
    const reply: string = json.choices?.[0]?.message?.content ?? "";
    return { reply };
  });
