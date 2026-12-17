import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { askGemini, requireLegacyAccess, LegacyGeminiError } from "./gemini.js";

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
  res.send("BrandNmotion Backend Running");
});

app.post("/generate", async (req, res) => {
  try {
    requireLegacyAccess(req.get("Authorization"));
    const { prompt } = req.body ?? {};

    const result = await askGemini(prompt);

    res.json({
      success: true,
      result,
    });
  } catch (error) {
    const known = error instanceof LegacyGeminiError;
    res.status(known ? error.status : 500).json({
      success: false,
      error: known ? error.message : "Legacy planner request failed.",
    });
  }
});



const PORT = process.env.PORT || 8080;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

export default app;