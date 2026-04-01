import { GoogleGenerativeAI } from "@google/generative-ai";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

export async function geminiSearch(
  systemPrompt: string,
  userPrompt: string,
  temperature = 0.5
): Promise<string> {
  const model = genAI.getGenerativeModel({
    model: "gemini-2.5-pro-preview-06-05",
    tools: [{ googleSearch: {} } as any],
  });

  const result = await model.generateContent({
    contents: [
      {
        role: "user",
        parts: [{ text: systemPrompt + "\n\n---\n\n" + userPrompt }],
      },
    ],
    generationConfig: { temperature },
  });

  return result.response.text();
}
