import { Router } from "express";
import { supabase } from "../supabase.js";
import { openai } from "../openai.js";
import { getStartupContext } from "../configHub.js";

export const casesRouter = Router();

function extractJSON(text: string): any {
  if (!text) return null;
  const cleaned = text.replace(/【[^】]*】/g, "").replace(/```json\s*/g, "").replace(/```\s*/g, "").replace(/,\s*([}\]])/g, "$1").trim();
  try { return JSON.parse(cleaned); } catch {}
  const first = cleaned.indexOf("{");
  const last = cleaned.lastIndexOf("}");
  if (first !== -1 && last > first) {
    try { return JSON.parse(cleaned.substring(first, last + 1)); } catch {}
  }
  return null;
}

// ========== CRUD ==========
casesRouter.get("/", async (_req, res) => {
  const { data, error } = await supabase.from("cases").select("*").order("created_at", { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

casesRouter.get("/:id", async (req, res) => {
  const { data, error } = await supabase.from("cases").select("*").eq("id", req.params.id).single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

casesRouter.delete("/:id", async (req, res) => {
  const { error } = await supabase.from("cases").delete().eq("id", req.params.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true });
});

// ========== PESQUISAR LINKS COM GPT ==========
casesRouter.post("/pesquisar-links", async (req, res) => {
  const { links } = req.body;
  if (!links || links.length === 0) return res.json({ resultado: "" });

  try {
    // Ler conteúdo REAL de cada link via Jina Reader
    const contents = await Promise.all(
      links.map(async (url: string) => {
        try {
          const cleanUrl = url.startsWith("http") ? url : `https://${url}`;
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 15000);
          const r = await fetch(`https://r.jina.ai/${cleanUrl}`, {
            signal: controller.signal,
            headers: { "Accept": "text/plain" },
          });
          clearTimeout(timeout);
          if (!r.ok) return { url, content: "" };
          let text = await r.text();
          if (text.length > 3000) text = text.substring(0, 3000) + "...";
          return { url, content: text };
        } catch {
          return { url, content: "" };
        }
      })
    );

    const hasContent = contents.some(c => c.content && c.content.length > 50);

    let resultado = "";

    if (hasContent) {
      // Jina conseguiu ler — resumir com IA
      const contentText = contents
        .map(c => `=== ${c.url} ===\n${c.content || "(não conseguiu ler)"}`)
        .join("\n\n");

      const response = await openai.chat.completions.create({
        model: "gpt-4.1",
        temperature: 0.3,
        messages: [
          {
            role: "system",
            content: `Analise o conteúdo extraído dos sites e faça um resumo com: nome da empresa/pessoa, o que faz, setor, porte, localização, cargo do contato, website. Use APENAS as informações abaixo.`
          },
          { role: "user", content: `Conteúdo:\n\n${contentText}` },
        ],
      });
      resultado = response.choices[0]?.message?.content || "";
    } else {
      // Jina falhou — usar web search como fallback
      console.log("Jina falhou nos links, usando web search como fallback");
      const linkList = links.join(", ");
      const response = await openai.responses.create({
        model: "gpt-4.1",
        temperature: 0.3,
        tools: [{ type: "web_search_preview" as const, search_context_size: "high" as const }],
        input: [
          {
            role: "system" as const,
            content: `Pesquise na internet sobre os links/empresas abaixo. Extraia: nome da empresa/pessoa, o que faz, setor, porte, localização, cargo, website. Seja detalhado e preciso.`
          },
          {
            role: "user" as const,
            content: `Pesquise sobre: ${linkList}\n\nEncontre o máximo de informações possível sobre cada um.`
          },
        ],
      });
      resultado = response.output_text || "";
    }

    res.json({ resultado });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ========== CHAT PARA CRIAR CASE ==========
casesRouter.post("/chat", async (req, res) => {
  const { messages, linkContext } = req.body;
  const startupContext = await getStartupContext();

  // Adiciona contexto dos links pesquisados no step 1 (se houver)
  const linkSection = linkContext
    ? `\n\n=== INFORMAÇÕES PESQUISADAS DOS LINKS ===\n${linkContext}`
    : "";

  try {
    const sysContent = `Você é um analista de cases de sucesso. Preencha os campos com base nas informações disponíveis.

Contexto da startup:
${startupContext}
${linkSection}

CAMPOS:
empresa_nome, empresa_descricao, empresa_setor, empresa_porte, empresa_localizacao, empresa_website,
contato_nome, contato_cargo, contato_email, contato_linkedin,
tipo ("cliente"/"parceiro"/"icp_convertido"), como_chegou, resultado, justificativa_sucesso, aprendizados

REGRAS:
1. Se tem INFORMAÇÕES DOS LINKS acima, USE-AS AGORA pra preencher empresa_nome, empresa_descricao, empresa_setor, empresa_porte, empresa_localizacao, empresa_website. São dados confiáveis.
2. Preencha o MÁXIMO de campos possível na PRIMEIRA resposta. Não espere — preencha agora.
3. Só pergunte o que realmente falta (resultado, justificativa, tipo, como chegou).
4. Mensagem CURTA. O sistema mostra os campos visualmente.
5. "pronto" = true quando tiver empresa_nome + empresa_setor + tipo + justificativa_sucesso.

RESPONDA APENAS JSON PURO:
{"mensagem":"...","campos":{"empresa_nome":"...","empresa_descricao":"...","empresa_setor":"...","empresa_porte":"...","empresa_localizacao":"...","empresa_website":"...","contato_nome":null,"contato_cargo":null,"contato_email":null,"contato_linkedin":null,"tipo":null,"como_chegou":null,"resultado":null,"justificativa_sucesso":null,"aprendizados":null},"pronto":false}`;

    const response = await openai.responses.create({
      model: "gpt-4.1",
      temperature: 0.6,
      tools: [{ type: "web_search_preview" as const, search_context_size: "medium" as const }],
      input: [
        { role: "system" as const, content: sysContent },
        ...messages.map((m: any) => ({ role: m.role as "user" | "assistant", content: m.content })),
      ],
    });

    const rawText = response.output_text || "";
    const parsed = extractJSON(rawText) || { mensagem: "Desculpe, tive um problema. Tente de novo.", campos: {}, pronto: false };
    res.json(parsed);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ========== SALVAR CASE + EXTRAIR ICP ==========
casesRouter.post("/", async (req, res) => {
  const campos = req.body;
  const startupContext = await getStartupContext();

  // Extrair ICP com IA
  let icpExtraido = null;
  try {
    const icpResponse = await openai.chat.completions.create({
      model: "gpt-4.1",
      temperature: 0.4,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `Você é um analista de inteligência de mercado. Com base nos dados de um case de sucesso, extraia o perfil de ICP (Ideal Customer Profile) que esse case representa.

Contexto da startup:
${startupContext}

IMPORTANTE: O ICP extraído deve seguir EXATAMENTE o formato abaixo, que é o mesmo usado na pesquisa de ICPs da plataforma.

Retorne JSON:
{
  "icp": {
    "nome": "Nome sugerido para o perfil (ex: 'Consultorias de vendas B2B')",
    "industria": "Setor/indústria ideal (ex: Consultoria empresarial, SaaS, Edtech)",
    "porte_empresa": "Porte ideal (ex: 11-50 funcionários, 51-200 funcionários)",
    "cargo_alvo": "Cargo do decisor típico (ex: CEO, Diretor de Vendas)",
    "objetivo": "Objetivo ao prospectar esse perfil — o que queremos alcançar",
    "outros_criterios": "Critérios extras relevantes baseados no case (ex: empresa que já usa ferramentas de vendas, vende via reuniões online, etc.)",
    "localizacao": "Região ideal baseada no case",
    "aprendizados": {
      "dores_principais": "Dores que esse perfil tem e que resolvemos",
      "canal_aquisicao": "Melhor canal para chegar nesse perfil",
      "sinais_compra": "Sinais de que uma empresa desse perfil está pronta para comprar",
      "objecoes_comuns": "Objeções típicas e como contornar",
      "motivo_sucesso": "Por que esse perfil tem sucesso com nosso produto"
    }
  }
}`
        },
        {
          role: "user",
          content: `Extraia o ICP deste case de sucesso:
- Empresa: ${campos.empresa_nome} — ${campos.empresa_descricao}
- Setor: ${campos.empresa_setor || "não informado"}
- Porte: ${campos.empresa_porte || "não informado"}
- Local: ${campos.empresa_localizacao || "não informado"}
- Tipo: ${campos.tipo || "cliente"}
- Como chegou: ${campos.como_chegou || "não informado"}
- Resultado: ${campos.resultado || "não informado"}
- Por que deu certo: ${campos.justificativa_sucesso || "não informado"}
- Aprendizados: ${campos.aprendizados || "não informado"}`
        },
      ],
    });

    const parsed = JSON.parse(icpResponse.choices[0]?.message?.content || "{}");
    icpExtraido = parsed.icp || parsed;
  } catch (err) {
    console.error("Erro ao extrair ICP do case:", err);
  }

  // Salvar no banco
  const { data, error } = await supabase.from("cases").insert({
    empresa_nome: campos.empresa_nome,
    empresa_descricao: campos.empresa_descricao,
    empresa_setor: campos.empresa_setor,
    empresa_porte: campos.empresa_porte,
    empresa_website: campos.empresa_website,
    empresa_localizacao: campos.empresa_localizacao,
    contato_nome: campos.contato_nome,
    contato_cargo: campos.contato_cargo,
    contato_email: campos.contato_email,
    contato_linkedin: campos.contato_linkedin,
    tipo: campos.tipo || "cliente",
    como_chegou: campos.como_chegou,
    resultado: campos.resultado,
    justificativa_sucesso: campos.justificativa_sucesso,
    aprendizados: campos.aprendizados,
    icp_extraido: icpExtraido,
  }).select().single();

  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});
