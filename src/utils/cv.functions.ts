import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const SYSTEM_PROMPT = `You are an expert CV/resume parser. Extract structured portfolio data from raw CV text.
Return concise, professional output. Skills should be short tags. Projects/experience should each have a clear title.`;

export const parseCvText = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { text: string }) => {
    if (!input?.text || typeof input.text !== "string") {
      throw new Error("Missing CV text");
    }
    const text = input.text.trim().slice(0, 60000);
    if (text.length < 30) throw new Error("CV text is too short");
    return { text };
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // AI INTEGRATION REMOVED
    // The previous AI gateway integration has been removed.
    // To restore CV parsing functionality, replace this with your own AI service.
    // Recommended alternatives:
    // - OpenAI API (GPT-4)
    // - Google Vertex AI
    // - Anthropic Claude
    // - Hugging Face Inference API
    
    throw new Error("CV parsing requires an AI service integration. Please configure an alternative AI provider.");
  });

