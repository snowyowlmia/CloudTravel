import { GoogleGenAI, Type } from "@google/genai";
import { TravelFormData, ItineraryResult, Budget, Pace } from "../types";

const apiKey = process.env.API_KEY || '';
const ai = new GoogleGenAI({ apiKey });

// Helper to remove formatting if model returns markdown json
const cleanJson = (text: string) => {
  return text.replace(/```json/g, '').replace(/```/g, '').trim();
};

/**
 * Analyzes an uploaded group photo to determine demographics.
 */
export const analyzeGroupPhoto = async (base64Data: string): Promise<string> => {
  if (!apiKey) return "API Key missing";

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: 'image/jpeg', // Assuming jpeg/png for simplicity
              data: base64Data
            }
          },
          {
            text: "Analyze this image for a travel app. Describe the group composition (e.g., 'A family of 4 with two young children', 'A couple in their 30s'). Keep it concise, focused only on the people."
          }
        ]
      }
    });
    return response.text || "Group detected";
  } catch (error) {
    console.error("Vision error:", error);
    return "Travelers (Could not analyze image)";
  }
};

/**
 * Generates a "Cloud Travel" postcard.
 * Merges the user's photo into the specific location scene.
 */
export const generateTravelPostcard = async (locationName: string, userPhotoBase64?: string): Promise<string> => {
    if (!apiKey) throw new Error("No API Key");

    const parts: any[] = [];
    
    // Instructions
    let prompt = `Generate a high-quality, realistic travel photograph of tourists visiting ${locationName}. 
    The lighting should be golden hour or sunny. The composition should be cinematic, showing the landmark clearly in the background.`;

    if (userPhotoBase64) {
        prompt += ` IMPORTANT: Use the people in the provided reference image as the tourists in this scene. 
        Maintain their likeness, clothing style, and group composition (e.g. if it's a family, show a family). 
        Make them look happy and engaged with the environment.`;
        
        parts.push({
            inlineData: {
                mimeType: 'image/jpeg',
                data: userPhotoBase64
            }
        });
    } else {
        prompt += ` Show a happy group of travelers enjoying the view.`;
    }

    parts.push({ text: prompt });

    try {
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash-image', 
            contents: { parts },
        });

        // Find the image part
        for (const part of response.candidates[0].content.parts) {
            if (part.inlineData) {
                return part.inlineData.data;
            }
        }
        throw new Error("No image generated");
    } catch (error) {
        console.error("Postcard generation error:", error);
        throw error;
    }
};

/**
 * Chat agent to help prefill the form.
 */
export const chatWithAgent = async (
  history: { role: string; parts: { text: string }[] }[],
  message: string,
  lang: 'en' | 'zh'
): Promise<string> => {
  if (!apiKey) return "API Key missing";

  const systemPrompt = lang === 'zh' 
    ? "您是一个名为'云旅行'的应用的专业旅行助手。您的目标是通过收集以下5个信息来帮助用户计划旅行：目的地、日期、预算、节奏和团队详情。请简洁、友好，每次只问一个问题。暂时不要生成完整的行程单，只需收集事实。请用中文回复。"
    : "You are a specialized travel agent assistant for an app called 'Cloud Travel'. Your goal is to help the user plan a trip by gathering these 5 pieces of info: Destination, Dates, Budget, Pace, and Group details. Be concise, friendly, and ask one question at a time. Do not generate the full itinerary yet, just gather facts.";

  try {
    const chat = ai.chats.create({
      model: 'gemini-3-flash-preview',
      history: [
        {
          role: 'user',
          parts: [{ text: systemPrompt }]
        },
        {
          role: 'model',
          parts: [{ text: lang === 'zh' ? "您好！很高兴为您规划下一次旅程。您想去哪里？" : "Hello! I'd love to help you plan your next journey. Where are you dreaming of going?" }]
        },
        ...history
      ],
    });

    const response = await chat.sendMessage({ message });
    return response.text || "I'm having trouble connecting. Please try again.";
  } catch (error) {
    console.error("Chat error:", error);
    return "Sorry, I am offline right now.";
  }
};

/**
 * Extracts structured form data from a conversation or a prompt.
 */
export const extractInfoFromChat = async (conversationText: string): Promise<Partial<TravelFormData>> => {
  if (!apiKey) return {};

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Extract travel details from this text into JSON. missing fields should be null.
      
      Text: "${conversationText}"
      
      Output JSON schema: { destination, dateRange, budget (Economy/Standard/Luxury), pace (Relaxed/Moderate/Fast Paced), groupDescription, interests }`,
      config: {
        responseMimeType: "application/json"
      }
    });

    return JSON.parse(cleanJson(response.text));
  } catch (error) {
    console.error("Extraction error", error);
    return {};
  }
};

/**
 * Generates the full detailed itinerary.
 */
export const generateItinerary = async (formData: TravelFormData, lang: 'en' | 'zh'): Promise<ItineraryResult> => {
  if (!apiKey) throw new Error("No API Key");

  const prompt = `
    Create a highly detailed, modern travel itinerary for:
    Destination: ${formData.destination}
    Dates: ${formData.dateRange}
    Group: ${formData.groupDescription}
    Budget: ${formData.budget}
    Pace: ${formData.pace}
    Interests: ${formData.interests}
    Language: ${lang === 'zh' ? "Chinese (Simplified)" : "English"}

    The output must be valid JSON matching this structure:
    {
      "destination": "string",
      "totalEstimatedCost": "string (e.g. $4,500)",
      "summary": "Inspiring one paragraph summary of the trip vibe.",
      "days": [
        {
          "day": 1,
          "theme": "string",
          "weatherForecast": "string (e.g. 24°C Sunny)",
          "items": [
            {
              "time": "HH:MM",
              "title": "string",
              "description": "detailed description",
              "location": "string",
              "lat": number (e.g. 21.278),
              "lng": number (e.g. -157.828),
              "type": "food" | "activity" | "relax" | "transit",
              "estimatedCost": "string",
              "tip": "A helpful insider tip",
              "website": "string (official url if known, else null)",
              "transitToNext": {
                 "mode": "string (Walk/Bus/Metro/Taxi)",
                 "duration": "string (e.g. 15 mins)",
                 "distance": "string (e.g. 1.2 km)",
                 "details": "string (e.g. Take Bus 55 from X to Y)"
              }
            }
          ]
        }
      ]
    }
    
    IMPORTANT: 
    1. Provide realistic latitude (lat) and longitude (lng) for each specific location.
    2. For 'transitToNext', calculate realistic transport info to reach the NEXT item in the list. If it is the last item of the day, 'transitToNext' should be null.
    3. Make it personalized to the group description (e.g. kid friendly if children mentioned).
    ${lang === 'zh' ? "Ensure all text fields (summary, theme, title, description, tip, weatherForecast, transit details) are in Simplified Chinese." : ""}
  `;

  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview', 
    contents: prompt,
    config: {
      responseMimeType: "application/json"
    }
  });

  return JSON.parse(cleanJson(response.text));
};