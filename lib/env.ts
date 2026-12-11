// Server-only configuration. Nothing here is ever sent to the browser.
import "server-only";

function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}. See .env.example.`);
  return v;
}

export const env = {
  supabaseUrl: () => need("SUPABASE_URL"),
  supabaseAnonKey: () => need("SUPABASE_ANON_KEY"),
  supabaseServiceKey: () => need("SUPABASE_SERVICE_ROLE_KEY"),
  geminiKey: () => need("GEMINI_API_KEY"),
  geminiModel: () => process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
  // Gemini 3.5 Flash-Lite paid-tier list prices (USD per 1M tokens). The free tier actually costs $0.
  price: {
    input: Number(process.env.PRICE_INPUT_PER_M || 0.3),
    audio: Number(process.env.PRICE_AUDIO_PER_M || 0.3),
    output: Number(process.env.PRICE_OUTPUT_PER_M || 2.5),
  },
};
