import "dotenv/config";
import express from "express";
import path from "path";
import multer from "multer";
import { supabase } from "./supabase.js";
import { icpRouter } from "./routes/icpRoutes.js";
import { casesRouter } from "./routes/casesRoutes.js";

const app = express();
const PORT = 4000;
const upload = multer({ storage: multer.memoryStorage() });

app.use(express.json());
app.use(express.static(path.join(__dirname, "../public")));

// ========== LINKS ==========
app.get("/api/links", async (_req, res) => {
  const { data, error } = await supabase.from("links").select("*").order("created_at", { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.post("/api/links", async (req, res) => {
  const { titulo, url, descricao } = req.body;
  const { data, error } = await supabase.from("links").insert({ titulo, url, descricao }).select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.delete("/api/links/:id", async (req, res) => {
  const { error } = await supabase.from("links").delete().eq("id", req.params.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true });
});

// ========== ANOTAÇÕES ==========
app.get("/api/anotacoes", async (_req, res) => {
  const { data, error } = await supabase.from("anotacoes").select("*").order("created_at", { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.post("/api/anotacoes", async (req, res) => {
  const { titulo, conteudo } = req.body;
  const { data, error } = await supabase.from("anotacoes").insert({ titulo, conteudo }).select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.delete("/api/anotacoes/:id", async (req, res) => {
  const { error } = await supabase.from("anotacoes").delete().eq("id", req.params.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true });
});

// ========== ARQUIVOS ==========
app.get("/api/arquivos", async (_req, res) => {
  const { data, error } = await supabase.from("arquivos").select("*").order("created_at", { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.post("/api/arquivos", upload.single("file"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Nenhum arquivo enviado" });

  const fileName = `${Date.now()}_${req.file.originalname}`;
  const { error: uploadError } = await supabase.storage
    .from("arquivos")
    .upload(fileName, req.file.buffer, { contentType: req.file.mimetype });

  if (uploadError) return res.status(500).json({ error: uploadError.message });

  const { data: urlData } = supabase.storage.from("arquivos").getPublicUrl(fileName);

  const { data, error } = await supabase.from("arquivos").insert({
    nome: req.file.originalname,
    url: urlData.publicUrl,
    tipo: req.file.mimetype,
    tamanho: req.file.size,
  }).select().single();

  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.delete("/api/arquivos/:id", async (req, res) => {
  const { data: arquivo } = await supabase.from("arquivos").select("url").eq("id", req.params.id).single();
  if (arquivo) {
    const filePath = arquivo.url.split("/arquivos/")[1];
    if (filePath) await supabase.storage.from("arquivos").remove([filePath]);
  }
  const { error } = await supabase.from("arquivos").delete().eq("id", req.params.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true });
});

// ========== ICP ==========
app.use("/api/icp", icpRouter);
app.use("/api/cases", casesRouter);

app.get("/", (_req, res) => {
  res.sendFile(path.join(__dirname, "../public/index.html"));
});

app.listen(PORT, () => {
  console.log(`Plataforma rodando em http://localhost:${PORT}`);
});
