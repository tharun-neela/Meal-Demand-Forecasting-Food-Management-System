import https from "https";
import tls from "tls";

interface ModelAttemptConfig {
  model: string;
  extraBody: Record<string, unknown>;
}

const NVIDIA_API_ENDPOINT = "https://integrate.api.nvidia.com/v1/chat/completions";

const MODEL_CHAIN: ModelAttemptConfig[] = [
  {
    model: "nvidia/nemotron-3.5-lightning-30b-a3b",
    extraBody: { chat_template_kwargs: { enable_thinking: false } },
  },
  {
    model: "minimaxai/minimax-m3.1-flash",
    extraBody: { reasoning_effort: "low" },
  },
  {
    model: "nvidia/nemotron-3.5-bolt-e4b",
    extraBody: {},
  },
];

export const PRIMARY_NVIDIA_MODEL = MODEL_CHAIN[0].model;

function getTrustedCAs(): string[] | undefined {
  try {
    const tlsAny = tls as unknown as {
      getCACertificates?: (type: "default" | "system") => string[];
    };
    if (typeof tlsAny.getCACertificates === "function") {
      const systemCAs = tlsAny.getCACertificates("system") || [];
      const defaultCAs = tlsAny.getCACertificates("default") || [];
      if (systemCAs.length > 0) {
        return [...defaultCAs, ...systemCAs];
      }
    }
  } catch {
    // Fallback to Node default CAs
  }
  return undefined;
}

export function callNvidiaChatCompletion(
  apiKey: string,
  model: string,
  messages: { role: "system" | "user"; content: string }[],
  extraBody: Record<string, unknown>,
  maxTokens = 1600,
  temperature = 0.25
): Promise<{ content: string; model: string }> {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify({
      model,
      messages,
      temperature,
      max_tokens: maxTokens,
      ...extraBody,
    });

    const ca = getTrustedCAs();

    const req = https.request(
      NVIDIA_API_ENDPOINT,
      {
        method: "POST",
        ca,
        timeout: 25000,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(payload),
        },
      },
      (res) => {
        let rawBody = "";
        res.on("data", (chunk) => {
          rawBody += chunk;
        });
        res.on("end", () => {
          if (res.statusCode && res.statusCode >= 400) {
            reject(new Error(`NVIDIA API HTTP ${res.statusCode}: ${rawBody.slice(0, 220)}`));
            return;
          }
          try {
            const parsed = JSON.parse(rawBody);
            const message = parsed.choices?.[0]?.message;
            const content =
              (typeof message?.content === "string" && message.content.trim()) ||
              (typeof message?.reasoning_content === "string" && message.reasoning_content.trim()) ||
              "";
            if (!content) {
              reject(new Error(`Empty completion content from ${model}`));
              return;
            }
            resolve({ content, model });
          } catch (err) {
            reject(err);
          }
        });
      }
    );

    req.on("timeout", () => {
      req.destroy();
      reject(new Error(`NVIDIA API request timed out for ${model}`));
    });
    req.on("error", (err) => reject(err));
    req.write(payload);
    req.end();
  });
}

export async function queryNvidiaWithFallback(
  messages: { role: "system" | "user"; content: string }[],
  maxTokens = 1600,
  temperature = 0.25
): Promise<{ content: string; model: string }> {
  const apiKey = process.env.NVIDIA_API_KEY?.trim() || "";
  if (!apiKey) {
    throw new Error("NVIDIA_API_KEY is missing. Configure it in client/.env (kept out of git).");
  }

  const errors: string[] = [];
  for (const cfg of MODEL_CHAIN) {
    try {
      const result = await callNvidiaChatCompletion(
        apiKey,
        cfg.model,
        messages,
        cfg.extraBody,
        maxTokens,
        temperature
      );
      return result;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`${cfg.model}: ${msg}`);
    }
  }
  throw new Error(`All NVIDIA LLM attempts failed: ${errors.join(" | ")}`);
}

export function extractJsonObject(raw: string): Record<string, unknown> | null {
  try {
    const cleaned = raw
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```$/i, "")
      .trim();
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}
