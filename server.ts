import express from "express";
import path from "path";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";
import { createServer as createViteServer } from "vite";

// Load environment variables
dotenv.config();

const app = express();
const PORT = 3000;

// Set up body parsers with limits for base64 images
app.use(express.json({ limit: "15mb" }));
app.use(express.urlencoded({ limit: "15mb", extended: true }));

// Initialize Google Gen AI
let ai: GoogleGenAI | null = null;
try {
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey && apiKey !== "MY_GEMINI_API_KEY") {
    ai = new GoogleGenAI({ apiKey });
    console.log("Gemini API initialized successfully.");
  } else {
    console.warn("WARNING: GEMINI_API_KEY is not configured or holds a placeholder.");
  }
} catch (error) {
  console.error("Failed to initialize Gemini API client:", error);
}

// API: Analyze issue image and notes
app.post("/api/analyze-issue", async (req: express.Request, res: express.Response) => {
  try {
    const { image, note } = req.body;

    if (!image) {
      res.status(400).json({ error: "Missing image data" });
      return;
    }

    if (!ai) {
      res.status(503).json({
        error: "Gemini API is not configured on the server. Please add your GEMINI_API_KEY.",
        fallback: true
      });
      return;
    }

    // Extract mime type and base64 string
    // Format: "data:image/jpeg;base64,..."
    const matches = image.match(/^data:([a-zA-Z0-9]+\/[a-zA-Z0-9-.+]+);base64,(.+)$/);
    if (!matches || matches.length !== 3) {
      res.status(400).json({ error: "Invalid image format. Must be a valid data URI." });
      return;
    }

    const mimeType = matches[1];
    const base64Data = matches[2];

    const promptText = `
You are the AI core of "SpotIt — Hyperlocal Problem Solver". 
Analyze this community issue image and the optional user note provided below.

User Note: "${note || "No note provided"}"

Provide an accurate, concise assessment of this issue in JSON format matching this schema:
{
  "category": "One of: Pothole, Water Leakage, Streetlight, Waste Management, Public Infrastructure, Other",
  "severity": "One of: Low, Medium, High, Critical",
  "severityReason": "A concise one-line logical explanation of why this severity was selected based on the visual hazard or disruption.",
  "title": "A short, clear, human-friendly public title for the report (max 6-8 words)",
  "description": "A concise 2-3 sentence description detailing the visual evidence and the potential civic/safety impact."
}

Rules for analysis:
- Category MUST be exactly one of: "Pothole", "Water Leakage", "Streetlight", "Waste Management", "Public Infrastructure", "Other". Pick the closest match.
- Severity MUST be exactly one of: "Low", "Medium", "High", "Critical". Be realistic and civic-minded.
- Title and description should be written in a professional, objective, and helpful civic tone.
- Do not add any conversational text. Only return the JSON object.
`;

    console.log("Sending analysis request to Gemini model 'gemini-2.5-flash'...");
    
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [
        {
          role: "user",
          parts: [
            { text: promptText },
            {
              inlineData: {
                data: base64Data,
                mimeType: mimeType
              }
            }
          ]
        }
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: {
            category: {
              type: "STRING",
              description: "One of: Pothole, Water Leakage, Streetlight, Waste Management, Public Infrastructure, Other"
            },
            severity: {
              type: "STRING",
              description: "One of: Low, Medium, High, Critical"
            },
            severityReason: {
              type: "STRING",
              description: "A one-line reason for the selected severity."
            },
            title: {
              type: "STRING",
              description: "Concise title for the issue report."
            },
            description: {
              type: "STRING",
              description: "Short description of the issue."
            }
          },
          required: ["category", "severity", "severityReason", "title", "description"]
        }
      }
    });

    const responseText = response.text;
    if (!responseText) {
      throw new Error("No response content from Gemini API.");
    }

    const result = JSON.parse(responseText.trim());
    res.json(result);

  } catch (error: any) {
    console.error("Error analyzing issue with Gemini:", error);
    res.status(500).json({ 
      error: error.message || "Failed to analyze image",
      fallback: true
    });
  }
});

// Setup Vite middleware for serving frontend files
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
    console.log("Vite development server middleware mounted.");
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
    console.log("Serving static production assets from dist/ folder.");
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`SpotIt full-stack server running on http://localhost:${PORT}`);
  });
}

startServer();
