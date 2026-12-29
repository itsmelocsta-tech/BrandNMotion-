import express from "express";
import cors from "cors";
import dotenv from "dotenv";


dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
  res.send("BrandNmotion Backend Running");
});

app.post("/generate", (_req, res) => {
  res.status(403).json({error:"Zero-spend mode: external paid generation is disabled.",code:"ZERO_SPEND"});
});

const PORT = process.env.PORT || 8080;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

export default app;