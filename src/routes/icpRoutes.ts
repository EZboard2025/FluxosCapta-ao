import { Router } from "express";
import { supabase } from "../supabase.js";
import { openai } from "../openai.js";
import { geminiSearch } from "../gemini.js";
import { getStartupContext } from "../configHub.js";

export const icpRouter = Router();

// ========== PERFIS ==========
icpRouter.get("/perfis", async (_req, res) => {
  const { data, error } = await supabase.from("icp_perfis").select("*").order("created_at", { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

icpRouter.post("/perfis", async (req, res) => {
  const { nome, industria, porte_empresa, cargo_alvo, objetivo, outros_criterios, localizacao } = req.body;
  const { data, error } = await supabase.from("icp_perfis")
    .insert({ nome, industria, porte_empresa, cargo_alvo, objetivo, outros_criterios, localizacao })
    .select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

icpRouter.put("/perfis/:id", async (req, res) => {
  const { nome, industria, porte_empresa, cargo_alvo, objetivo, outros_criterios, localizacao } = req.body;
  const { data, error } = await supabase.from("icp_perfis")
    .update({ nome, industria, porte_empresa, cargo_alvo, objetivo, outros_criterios, localizacao })
    .eq("id", req.params.id)
    .select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

icpRouter.delete("/perfis/:id", async (req, res) => {
  const { error } = await supabase.from("icp_perfis").delete().eq("id", req.params.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true });
});

// ========== CHAT ICP ==========
icpRouter.post("/chat", async (req, res) => {
  const { messages } = req.body;
  const startupContext = await getStartupContext();

  try {
    const sysContent = `Você é um assistente RÁPIDO de prospecção B2B com acesso à internet. Ajude Arthur a definir ICPs.

Contexto da startup:
${startupContext}

CAMPOS A COLETAR:
1. nome - Nome do perfil de ICP
2. industria - Segmento/indústria alvo
3. porte_empresa - Porte (pequeno/médio/grande ou nº funcionários)
4. cargo_alvo - Cargo do decisor
5. objetivo - O que quer alcançar
6. outros_criterios - Extras (opcional)
7. localizacao - Onde pesquisar

COMPORTAMENTO:
- Se o usuário mencionar uma EMPRESA, PESQUISE NA INTERNET sobre ela e preencha todos os campos possíveis.
- Se descrever um PERFIL, preencha tudo que conseguir.
- Use o contexto da Ramppy pra inferir objetivo e cargo_alvo.
- NÃO faça perguntas desnecessárias. Preencha o máximo de uma vez.
- Máximo 2-3 trocas de mensagem.

RESPONDA APENAS JSON:
{
  "mensagem": "sua mensagem curta",
  "campos": {
    "nome": "valor ou null",
    "industria": "valor ou null",
    "porte_empresa": "valor ou null",
    "cargo_alvo": "valor ou null",
    "objetivo": "valor ou null",
    "outros_criterios": "valor ou null",
    "localizacao": "valor ou null"
  },
  "pronto": false
}

"pronto" = true quando todos obrigatórios preenchidos. APENAS JSON PURO.`;

    const response = await openai.responses.create({
      model: "gpt-4.1",
      temperature: 0.7,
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

// ========== PESQUISAS ==========
icpRouter.get("/pesquisas", async (_req, res) => {
  const { data, error } = await supabase
    .from("pesquisas_icp")
    .select("*, icp_perfis(nome)")
    .order("created_at", { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

icpRouter.get("/pesquisas/:id", async (req, res) => {
  const { data, error } = await supabase
    .from("pesquisas_icp")
    .select("*, icp_perfis(*)")
    .eq("id", req.params.id)
    .single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

icpRouter.post("/pesquisas", async (req, res) => {
  const { perfil_id, localizacao, nome } = req.body;
  const { data, error } = await supabase.from("pesquisas_icp")
    .insert({ perfil_id, localizacao, nome: nome || null, status: "localizacao_definida" })
    .select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

icpRouter.delete("/pesquisas/:id", async (req, res) => {
  const id = req.params.id;
  await supabase.from("leads").delete().eq("pesquisa_id", id);
  await supabase.from("pesquisas_buscas").delete().eq("pesquisa_id", id);
  const { error } = await supabase.from("pesquisas_icp").delete().eq("id", id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true });
});

icpRouter.get("/pesquisas/:id/status", async (req, res) => {
  const { data, error } = await supabase
    .from("pesquisas_icp")
    .select("id, status, erro, keyword_sets, criterios_icp, debate_resultado")
    .eq("id", req.params.id)
    .single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// ========== LEADS ==========
icpRouter.post("/leads/:id/pessoas", async (req, res) => {
  const { data: lead, error } = await supabase.from("leads").select("*").eq("id", req.params.id).single();
  if (error || !lead) return res.status(404).json({ error: "Lead não encontrado" });

  const startupContext = await getStartupContext();
  const empresa = lead.empresa_nome || "";
  const empresaEncoded = encodeURIComponent(empresa);

  try {
    const sysPrompt = `Você é um estrategista de prospecção B2B. Encontre PESSOAS REAIS que trabalham na empresa "${empresa}".

CONTEXTO: A Ramppy treina vendedores com simulações de IA. Arthur (founder, 17 anos) quer abordar essa empresa.
${startupContext}

REGRAS:
- Pesquise na web: site da empresa, Google, notícias, redes sociais, LinkedIn
- QUALQUER pessoa que trabalhe lá serve — não precisa ser C-level
- VERIFIQUE que a pessoa trabalha EXATAMENTE na "${empresa}" — não em empresas com nome parecido
- Se encontrou nome mas não LinkedIn direto, gere link de busca
- NUNCA use placeholders como "[Nome do Diretor]" — use nome REAL ou "Oi, tudo bem?"
- Scripts informais, assinados como Arthur

Retorne JSON:
{
  "pessoas": [
    {
      "nome": "Nome completo REAL",
      "cargo": "Cargo real",
      "linkedin": "",
      "linkedin_busca": "URL de busca no LinkedIn",
      "fonte": "Onde encontrou",
      "relevancia": "alta/media/baixa",
      "porque": "Por que abordar",
      "abordagem": "Script Cold Calling 2.0"
    }
  ]
}
APENAS JSON PURO.`;

    const userPrompt = `Encontre pessoas REAIS da empresa EXATA "${empresa}".
${lead.empresa_website ? `Site: ${lead.empresa_website}` : ""}
Setor: ${lead.empresa_setor || "N/A"} | Porte: ${lead.empresa_porte || "N/A"} | Local: ${lead.empresa_localizacao || "N/A"}

Pesquise: "${empresa} equipe", "${empresa} diretores", "${empresa} LinkedIn"
${lead.empresa_website ? `"${lead.empresa_website} equipe", "${lead.empresa_website} sobre"` : ""}

Link de busca LinkedIn: https://www.linkedin.com/search/results/people/?keywords=CARGO+${empresaEncoded}

5-8 pessoas. JSON PURO.`;

    // Rodar GPT + Gemini em paralelo
    console.log(`Busca pessoas [${empresa}]: GPT + Gemini em paralelo`);
    const [gptResult, geminiResult] = await Promise.allSettled([
      openai.responses.create({
        model: "gpt-4.1",
        temperature: 0.3,
        tools: [{ type: "web_search_preview" as const, search_context_size: "high" as const }],
        input: [
          { role: "system" as const, content: sysPrompt },
          { role: "user" as const, content: userPrompt },
        ],
      }).then(r => r.output_text || ""),
      // TODO: descomentar quando ativar billing do Gemini
      // geminiSearch(sysPrompt, userPrompt, 0.3),
      Promise.resolve(""), // placeholder
    ]);

    const gptText = gptResult.status === "fulfilled" ? gptResult.value : "";
    const geminiText = geminiResult.status === "fulfilled" ? geminiResult.value : "";

    console.log(`GPT pessoas: ${gptText.length} chars | Gemini pessoas: ${geminiText.length} chars`);

    const gptPessoas = (extractJSON(gptText)?.pessoas || []).map((p: any) => ({ ...p, provider: "GPT" }));
    const geminiPessoas = (extractJSON(geminiText)?.pessoas || []).map((p: any) => ({ ...p, provider: "Gemini" }));

    // Deduplicar por nome
    const seen = new Set<string>();
    const todas = [...gptPessoas, ...geminiPessoas].filter((p: any) => {
      const key = (p.nome || "").toLowerCase().trim();
      if (!key || key === "buscar no linkedin" || seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    console.log(`Total pessoas: ${todas.length} (GPT: ${gptPessoas.length}, Gemini: ${geminiPessoas.length})`);
    res.json({ pessoas: todas });
  } catch (err: any) {
    console.error("Erro ao buscar pessoas:", err.message);
    res.status(500).json({ error: err.message });
  }
});

icpRouter.get("/leads", async (_req, res) => {
  const { data, error } = await supabase.from("leads").select("*").order("score", { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// ========== KANBAN ==========
icpRouter.get("/kanban/colunas", async (_req, res) => {
  const { data, error } = await supabase.from("kanban_colunas").select("*").order("posicao");
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

icpRouter.post("/kanban/colunas", async (req, res) => {
  const { nome, cor } = req.body;
  const { data: maxPos } = await supabase.from("kanban_colunas").select("posicao").order("posicao", { ascending: false }).limit(1);
  const posicao = (maxPos?.[0]?.posicao ?? -1) + 1;
  const { data, error } = await supabase.from("kanban_colunas").insert({ nome, cor: cor || "#e0e0e0", posicao }).select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

icpRouter.put("/kanban/colunas/:id", async (req, res) => {
  const { nome, cor } = req.body;
  const { data, error } = await supabase.from("kanban_colunas").update({ nome, cor }).eq("id", req.params.id).select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

icpRouter.delete("/kanban/colunas/:id", async (req, res) => {
  // Move leads to first column before deleting
  const { data: first } = await supabase.from("kanban_colunas").select("id").order("posicao").limit(1);
  if (first?.[0] && first[0].id !== req.params.id) {
    await supabase.from("leads").update({ kanban_coluna_id: first[0].id }).eq("kanban_coluna_id", req.params.id);
  }
  const { error } = await supabase.from("kanban_colunas").delete().eq("id", req.params.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true });
});

icpRouter.put("/kanban/mover", async (req, res) => {
  const { lead_id, coluna_id, posicao, motivo_nao_qualificado } = req.body;
  const update: any = { kanban_coluna_id: coluna_id, kanban_posicao: posicao ?? 0 };
  if (motivo_nao_qualificado !== undefined) update.motivo_nao_qualificado = motivo_nao_qualificado;
  const { error } = await supabase.from("leads").update(update).eq("id", lead_id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true });
});

icpRouter.put("/kanban/reordenar", async (req, res) => {
  const { ordem } = req.body; // array of column IDs in new order
  const updates = (ordem as string[]).map((id, i) =>
    supabase.from("kanban_colunas").update({ posicao: i }).eq("id", id)
  );
  await Promise.all(updates);
  res.json({ ok: true });
});

icpRouter.get("/pesquisas/:id/leads", async (req, res) => {
  const { data, error } = await supabase
    .from("leads")
    .select("*")
    .eq("pesquisa_id", req.params.id)
    .order("score", { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// ========== FASE 1: GERAR KEYWORDS + CHECKLIST ==========
icpRouter.post("/pesquisas/:id/gerar-keywords", async (req, res) => {
  const pesquisaId = req.params.id;

  const { data: pesquisa, error: pErr } = await supabase
    .from("pesquisas_icp")
    .select("*, icp_perfis(*)")
    .eq("id", pesquisaId)
    .single();

  if (pErr || !pesquisa) return res.status(404).json({ error: "Pesquisa não encontrada" });

  const perfil = pesquisa.icp_perfis;
  const startupContext = await getStartupContext();

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4.1",
      temperature: 0.5,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `Você é um estrategista sênior de prospecção B2B. Sua tarefa é analisar um perfil de cliente ideal (ICP) e gerar:

1. TRÊS CONJUNTOS DE PALAVRAS-CHAVE para pesquisa, cada um com um ângulo diferente
2. UMA CHECKLIST DE CRITÉRIOS extraída do ICP para validar cada empresa encontrada

CONTEXTO DA STARTUP:
${startupContext}

Retorne JSON EXATAMENTE neste formato:
{
  "keyword_sets": {
    "set_mercado": {
      "titulo": "Mercado & Indústria",
      "descricao": "Keywords focadas em segmentos de mercado, verticais e tipos de empresa",
      "keywords": ["keyword1", "keyword2", "keyword3", "keyword4", "keyword5"]
    },
    "set_dores": {
      "titulo": "Dores & Problemas",
      "descricao": "Keywords focadas em desafios, necessidades e gaps que essas empresas enfrentam",
      "keywords": ["keyword1", "keyword2", "keyword3", "keyword4", "keyword5"]
    },
    "set_tecnologia": {
      "titulo": "Tecnologia & Solução",
      "descricao": "Keywords focadas em ferramentas, stacks e soluções que essas empresas usam ou precisam",
      "keywords": ["keyword1", "keyword2", "keyword3", "keyword4", "keyword5"]
    }
  },
  "criterios": [
    {
      "id": "c1",
      "criterio": "Descrição clara e verificável do critério",
      "obrigatorio": true
    }
  ]
}

REGRAS PARA KEYWORDS:
- Cada set deve ter 4-6 keywords específicas e acionáveis
- Keywords devem ser em português
- Evite keywords genéricas demais (ex: "empresa", "negócio")
- Cada set deve cobrir um ângulo DIFERENTE do mesmo ICP

REGRAS PARA CRITÉRIOS:
- Extraia TODOS os critérios implícitos e explícitos do perfil ICP
- Cada critério deve ser verificável (a IA consegue avaliar olhando para a empresa)
- Marque como "obrigatorio: true" os critérios fundamentais do ICP
- Marque como "obrigatorio: false" os critérios desejáveis mas flexíveis
- Inclua critérios sobre: modelo de vendas, segmento, porte, localização, tecnologia, etc.
- Seja específico: "Vende via reuniões online" é melhor que "Vende online"`
        },
        {
          role: "user",
          content: `Analise este perfil de ICP e gere keywords + checklist de critérios:

- **Nome:** ${perfil.nome}
- **Indústria/Segmento:** ${perfil.industria}
- **Porte da empresa:** ${perfil.porte_empresa}
- **Cargo do decisor alvo:** ${perfil.cargo_alvo}
- **Objetivo:** ${perfil.objetivo}
- **Localização:** ${pesquisa.localizacao}
${perfil.outros_criterios ? `- **Critérios adicionais:** ${perfil.outros_criterios}` : ""}`
        },
      ],
    });

    const content = response.choices[0]?.message?.content || "{}";
    const parsed = JSON.parse(content);

    await supabase.from("pesquisas_icp").update({
      keyword_sets: parsed.keyword_sets,
      criterios_icp: parsed.criterios,
      status: "keywords_geradas",
      updated_at: new Date().toISOString(),
    }).eq("id", pesquisaId);

    res.json(parsed);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ========== FASE 2: APROVAR KEYWORDS ==========
icpRouter.post("/pesquisas/:id/aprovar-keywords", async (req, res) => {
  const { keyword_sets, criterios, decisor_obrigatorio } = req.body;
  const { error } = await supabase.from("pesquisas_icp").update({
    keywords_aprovadas: keyword_sets,
    criterios_icp: criterios,
    decisor_obrigatorio: decisor_obrigatorio !== false,
    status: "keywords_aprovadas",
    updated_at: new Date().toISOString(),
  }).eq("id", req.params.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true });
});

// ========== FASE 3: TRIPLE SEARCH ==========
icpRouter.post("/pesquisas/:id/pesquisar", async (req, res) => {
  const pesquisaId = req.params.id;

  const { data: pesquisa, error: pErr } = await supabase
    .from("pesquisas_icp")
    .select("*, icp_perfis(*)")
    .eq("id", pesquisaId)
    .single();

  if (pErr || !pesquisa) return res.status(404).json({ error: "Pesquisa não encontrada" });

  res.json({ status: "pesquisando" });

  runTripleSearch(pesquisaId, pesquisa).catch(async (err) => {
    console.error("Erro no triple search:", err);
    await supabase.from("pesquisas_icp").update({
      status: "erro",
      erro: err.message || "Erro desconhecido na pesquisa",
      updated_at: new Date().toISOString(),
    }).eq("id", pesquisaId);
  });
});

// ========== FASE 4: DEBATE ==========
icpRouter.post("/pesquisas/:id/debater", async (req, res) => {
  const pesquisaId = req.params.id;

  const { data: pesquisa, error: pErr } = await supabase
    .from("pesquisas_icp")
    .select("*, icp_perfis(*)")
    .eq("id", pesquisaId)
    .single();

  if (pErr || !pesquisa) return res.status(404).json({ error: "Pesquisa não encontrada" });

  res.json({ status: "debatendo" });

  runDebate(pesquisaId, pesquisa).catch(async (err) => {
    console.error("Erro no debate:", err);
    await supabase.from("pesquisas_icp").update({
      status: "erro",
      erro: err.message || "Erro desconhecido no debate",
      updated_at: new Date().toISOString(),
    }).eq("id", pesquisaId);
  });
});

// ========== FASE 4.5: APROVAR SELEÇÃO ==========
icpRouter.post("/pesquisas/:id/aprovar-selecao", async (req, res) => {
  const { empresas_selecionadas } = req.body;
  const { error } = await supabase.from("pesquisas_icp").update({
    debate_resultado: { ...((await supabase.from("pesquisas_icp").select("debate_resultado").eq("id", req.params.id).single()).data?.debate_resultado || {}), empresas_aprovadas: empresas_selecionadas },
    status: "selecao_aprovada",
    updated_at: new Date().toISOString(),
  }).eq("id", req.params.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true });
});

// ========== FASE 5: DEEP DIVE ==========
icpRouter.post("/pesquisas/:id/deep-dive", async (req, res) => {
  const pesquisaId = req.params.id;

  const { data: pesquisa, error: pErr } = await supabase
    .from("pesquisas_icp")
    .select("*, icp_perfis(*)")
    .eq("id", pesquisaId)
    .single();

  if (pErr || !pesquisa) return res.status(404).json({ error: "Pesquisa não encontrada" });

  res.json({ status: "deep_dive" });

  runDeepDive(pesquisaId, pesquisa).catch(async (err) => {
    console.error("Erro no deep dive:", err);
    await supabase.from("pesquisas_icp").update({
      status: "erro",
      erro: err.message || "Erro desconhecido no deep dive",
      updated_at: new Date().toISOString(),
    }).eq("id", pesquisaId);
  });
});

// ========== REFINAR OUTREACH COM IA ==========
icpRouter.post("/refinar-outreach", async (req, res) => {
  const { mensagem, canal, instrucao, empresa_nome, contato_nome } = req.body;
  const startupContext = await getStartupContext();

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4.1-mini",
      temperature: 0.6,
      messages: [
        {
          role: "system",
          content: `Você é um dos melhores copywriters de vendas B2B do Brasil. Reescreva a mensagem seguindo a instrução do usuário.

Contexto da startup:
${startupContext}

Empresa alvo: ${empresa_nome || "N/A"}
Contato: ${contato_nome || "N/A"}
Canal: ${canal || "N/A"}

REGRAS:
- Seja ESPECÍFICO: mencione algo concreto da empresa, não frases genéricas
- Pareça HUMANO: nada de "potencializar", "alavancar", "sinergia", "solução inovadora"
- Seja DIRETO: vá ao ponto sem enrolação corporativa
- LinkedIn: máx 280 chars | Email: assunto + corpo, máx 120 palavras | Instagram: máx 2 frases
- A mensagem deve parecer escrita por uma pessoa real, não por IA
- Retorne APENAS a mensagem reescrita, sem explicações ou comentários`
        },
        {
          role: "user",
          content: `Mensagem original:\n${mensagem}\n\nInstrução: ${instrucao}`
        },
      ],
    });

    const refined = response.choices[0]?.message?.content || mensagem;
    res.json({ mensagem: refined });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ========== BUSCAS POR PESQUISA ==========
icpRouter.get("/pesquisas/:id/buscas", async (req, res) => {
  const { data, error } = await supabase
    .from("pesquisas_buscas")
    .select("*")
    .eq("pesquisa_id", req.params.id)
    .order("created_at", { ascending: true });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// ========== FUNÇÕES DO PIPELINE ==========

// Extrair JSON de texto que pode conter markdown ou texto extra
function cleanForJSON(text: string): string {
  // Remove web search annotations like 【4:0†source】
  let cleaned = text.replace(/【[^】]*】/g, "");
  // Remove markdown code blocks
  cleaned = cleaned.replace(/```json\s*/g, "").replace(/```\s*/g, "");
  // Remove trailing commas before ] or }
  cleaned = cleaned.replace(/,\s*([}\]])/g, "$1");
  // Remove control characters except newlines and tabs
  cleaned = cleaned.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "");
  return cleaned.trim();
}

function extractJSON(text: string): any {
  if (!text) return null;

  const cleaned = cleanForJSON(text);

  // Tentar parse direto
  try { return JSON.parse(cleaned); } catch {}

  // Encontrar o bloco JSON principal
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const candidate = cleaned.substring(firstBrace, lastBrace + 1);
    try { return JSON.parse(candidate); } catch {}

    // Tentar consertar JSON quebrado removendo campos problemáticos
    try {
      // Às vezes o JSON tem strings não fechadas — tentar extrair o array de empresas
      const empresasMatch = candidate.match(/"empresas"\s*:\s*\[([\s\S]*)\]/);
      if (empresasMatch) {
        const arr = "[" + empresasMatch[1] + "]";
        // Tentar parsear objetos individuais
        const objects: any[] = [];
        const objRegex = /\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g;
        let m;
        while ((m = objRegex.exec(arr)) !== null) {
          try { objects.push(JSON.parse(m[0])); } catch {}
        }
        if (objects.length > 0) {
          console.log(`extractJSON: recuperou ${objects.length} objetos parciais`);
          return { empresas: objects };
        }
      }
    } catch {}
  }

  console.error("extractJSON falhou completamente. Texto (500 chars):", text.substring(0, 500));
  return null;
}

function normalizeName(name: string | undefined | null): string {
  if (!name) return "";
  return name.toLowerCase().trim()
    .replace(/\s+(ltda|s\.a\.|sa|me|epp|eireli|s\/a)\.?$/i, "")
    .replace(/[^a-záàâãéèêíïóôõúüç0-9\s]/gi, "")
    .replace(/\s+/g, " ");
}

async function getExistingLeadNames(): Promise<string[]> {
  const { data } = await supabase.from("leads").select("empresa_nome");
  return (data || []).map((l: any) => l.empresa_nome);
}

// Cache de contexto da startup (evita 6+ queries ao DB por pipeline)
let _startupContextCache: { text: string; ts: number } | null = null;
async function getCachedStartupContext(): Promise<string> {
  if (_startupContextCache && Date.now() - _startupContextCache.ts < 5 * 60 * 1000) {
    return _startupContextCache.text;
  }
  const text = await getStartupContext();
  _startupContextCache = { text, ts: Date.now() };
  return text;
}

// Jina Reader: extrai conteúdo de um site como markdown (grátis)
async function fetchSiteContent(url: string): Promise<string> {
  if (!url || url === "desconhecido") return "";
  try {
    const cleanUrl = url.startsWith("http") ? url : `https://${url}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(`https://r.jina.ai/${cleanUrl}`, {
      signal: controller.signal,
      headers: { "Accept": "text/plain" },
    });
    clearTimeout(timeout);
    if (!res.ok) return "";
    let text = await res.text();
    // Limitar a 2000 chars para não explodir tokens
    if (text.length > 2000) text = text.substring(0, 2000) + "...";
    return text;
  } catch {
    return "";
  }
}

// Buscar ICPs extraídos dos cases para referência no debate
async function getCasesIcpReference(): Promise<string> {
  const { data: cases } = await supabase
    .from("cases")
    .select("empresa_nome, empresa_setor, empresa_porte, icp_extraido")
    .not("icp_extraido", "is", null)
    .order("created_at", { ascending: false })
    .limit(10);

  if (!cases || cases.length === 0) return "";

  const refs = cases.map((c: any) => {
    const icp = c.icp_extraido || {};
    return `- ${c.empresa_nome} (${c.empresa_setor || "N/A"}, ${c.empresa_porte || "N/A"}) → ICP: ${icp.industria || ""}, ${icp.cargo_alvo || icp.cargo_decisor || ""}, ${icp.porte_empresa || ""}`;
  }).join("\n");

  return `\n\n=== CASES DE SUCESSO (empresas que já converteram — use como referência de scoring) ===\n${refs}\nEmpresas parecidas com estes cases devem receber BÔNUS no score.\n`;
}

const PESQUISADORES = [
  {
    id: "pesquisador_a",
    label: "Conservador (GPT)",
    provider: "openai" as const,
    persona: "Você é um analista de mercado B2B conservador com 20 anos de experiência. Foca em empresas ESTABELECIDAS, líderes de mercado, com presença digital forte e reputação sólida. Prefere empresas com histórico comprovado.",
    temperatura: 0.3,
    keywordSet: "set_mercado" as const,
  },
  {
    id: "pesquisador_b",
    label: "Inovador (GPT)",
    provider: "openai" as const, // TODO: trocar pra "gemini" quando ativar billing
    persona: "Você é um scout de inovação e startups em crescimento. Busca empresas em CRESCIMENTO RÁPIDO, disruptivas, com potencial inexplorado. Foca em empresas que estão escalando e podem precisar de soluções novas.",
    temperatura: 0.7,
    keywordSet: "set_dores" as const,
  },
  {
    id: "pesquisador_c",
    label: "Especialista (GPT)",
    provider: "openai" as const,
    persona: "Você é um especialista setorial profundo. Conhece os NICHOS, os players menores mas relevantes, as tendências específicas do setor. Busca empresas que outros pesquisadores não encontrariam.",
    temperatura: 0.5,
    keywordSet: "set_tecnologia" as const,
  },
];

async function runTripleSearch(pesquisaId: string, pesquisa: any) {
  const perfil = pesquisa.icp_perfis;
  const startupContext = await getCachedStartupContext();
  const keywords = pesquisa.keywords_aprovadas || pesquisa.keyword_sets;
  const criterios = pesquisa.criterios_icp || [];

  await supabase.from("pesquisas_icp").update({
    status: "pesquisando",
    contexto_startup: startupContext,
    updated_at: new Date().toISOString(),
  }).eq("id", pesquisaId);

  // Buscar leads já existentes para exclusão
  const existingNames = await getExistingLeadNames();
  const exclusionList = existingNames.length > 0
    ? `\n\n=== EMPRESAS JÁ PROSPECTADAS (NÃO INCLUIR NENHUMA DESTAS) ===\n${existingNames.map(n => `- ${n}`).join("\n")}\n`
    : "";

  // Formatar checklist de critérios para o prompt
  const criteriosText = criterios.map((c: any) =>
    `- [${c.obrigatorio ? "OBRIGATÓRIO" : "DESEJÁVEL"}] ${c.criterio} (id: ${c.id})`
  ).join("\n");

  // Executar 3 buscas em paralelo
  const results = await Promise.allSettled(
    PESQUISADORES.map(async (pesquisador) => {
      const keywordData = keywords[pesquisador.keywordSet];
      const keywordsList = keywordData?.keywords?.join(", ") || "";

      // Criar registro da busca
      const { data: busca } = await supabase.from("pesquisas_buscas")
        .insert({
          pesquisa_id: pesquisaId,
          pesquisador: pesquisador.id,
          persona: pesquisador.persona,
          temperatura: pesquisador.temperatura,
          keywords_usadas: keywordData,
          empresas_encontradas: [],
          status: "pendente",
        })
        .select().single();

      const buscaId = busca?.id;

      try {
        const sysPrompt = `${pesquisador.persona}

CONTEXTO DA STARTUP QUE ESTÁ PROSPECTANDO:
${startupContext}

=== PALAVRAS-CHAVE PARA ESTA PESQUISA ===
${keywordsList}

Use estas palavras-chave para PESQUISAR NA INTERNET empresas reais.

${criteriosText ? `=== CHECKLIST DE CRITÉRIOS DO ICP ===
Para CADA empresa encontrada, avalie cada critério abaixo:
${criteriosText}

Para cada critério, avalie: "sim" (atende), "parcial" (atende parcialmente), "nao" (não atende).
` : ""}${exclusionList}
=== REGRAS ===
1. Pesquise na internet empresas REAIS usando as palavras-chave.
2. SÓ inclua empresas que você ENCONTROU na pesquisa — não invente.
3. Para cada empresa, inclua o website REAL encontrado.
4. Confiança: "alta" = encontrou na web, "media" = referência indireta, "baixa" = não confirmou.
5. NÃO repita empresas. PREFIRA qualidade sobre quantidade.
6. Se não encontrar 15 empresas reais, retorne MENOS. Qualidade > quantidade.

Retorne JSON:
{
  "empresas": [
    {
      "nome": "Nome exato da empresa",
      "descricao": "Descrição detalhada: o que fazem, para quem vendem, produto/serviço principal",
      "setor": "Setor específico",
      "porte": "Porte estimado com número de funcionários",
      "website": "URL real do site",
      "localizacao": "Cidade/Estado",
      "confianca": "alta/media/baixa",
      "justificativa_icp": "Por que essa empresa é um bom ICP — seja ESPECÍFICO"${criteriosText ? `,
      "validacao_criterios": [{"criterio_id": "c1", "atende": "sim/parcial/nao", "evidencia": "..."}]` : ""}
    }
  ]
}

CRITICAL: Retorne APENAS o JSON, sem texto, sem markdown, sem backticks.`;

        const userPrompt = `Encontre as TOP 15 empresas REAIS que melhor se encaixam neste ICP:

- **Indústria/Segmento:** ${perfil.industria}
- **Porte da empresa:** ${perfil.porte_empresa}
- **Cargo do decisor alvo:** ${perfil.cargo_alvo}
- **Objetivo:** ${perfil.objetivo}
- **Localização:** ${pesquisa.localizacao}
${perfil.outros_criterios ? `- **Critérios adicionais:** ${perfil.outros_criterios}` : ""}

Pesquise: "${keywordsList} ${perfil.industria} ${pesquisa.localizacao}"

Retorne APENAS JSON puro.`;

        let rawText = "";

        if ((pesquisador.provider as string) === "gemini") {
          console.log(`[${pesquisador.id}] Usando GEMINI 2.5 Pro`);
          rawText = await geminiSearch(sysPrompt, userPrompt, pesquisador.temperatura);
        } else {
          console.log(`[${pesquisador.id}] Usando GPT-4.1`);
          const response = await openai.responses.create({
            model: "gpt-4.1",
            temperature: pesquisador.temperatura,
            tools: [{ type: "web_search_preview" as const, search_context_size: "medium" as const }],
            input: [
              { role: "system" as const, content: sysPrompt },
              { role: "user" as const, content: userPrompt },
            ],
          });
          rawText = response.output_text || "";
          if (!rawText && response.output) {
            for (const item of response.output) {
              if (item.type === "message" && item.content) {
                for (const c of item.content) {
                  if ((c as any).type === "output_text" || (c as any).type === "text") rawText += (c as any).text || "";
                }
              }
            }
          }
        }
        console.log(`[${pesquisador.id}] rawText (${rawText.length} chars): ${rawText.substring(0, 300)}`);
        const parsed = extractJSON(rawText) || {};
        const empresas = parsed.empresas || [];
        if (empresas.length === 0) {
          console.log(`[${pesquisador.id}] WARNING: 0 empresas encontradas. Full text: ${rawText.substring(0, 1000)}`);
        }
        console.log(`[${pesquisador.id}] parsed ${empresas.length} empresas`);

        await supabase.from("pesquisas_buscas").update({
          empresas_encontradas: empresas,
          status: "concluida",
        }).eq("id", buscaId);

        return { pesquisador: pesquisador.id, buscaId, empresas };
      } catch (err: any) {
        await supabase.from("pesquisas_buscas").update({
          status: "erro",
          erro: err.message,
        }).eq("id", buscaId);
        throw err;
      }
    })
  );

  // Verificar quantas buscas tiveram sucesso
  const successful = results.filter(r => r.status === "fulfilled");
  const failed = results.filter(r => r.status === "rejected");

  if (successful.length === 0) {
    throw new Error(`Todas as 3 buscas falharam. Erros: ${failed.map(f => (f as PromiseRejectedResult).reason?.message).join("; ")}`);
  }

  const newStatus = failed.length > 0 ? "busca_parcial" : "buscas_concluidas";
  const erroMsg = failed.length > 0
    ? `${failed.length} de 3 pesquisadores falharam`
    : null;

  await supabase.from("pesquisas_icp").update({
    status: newStatus,
    erro: erroMsg,
    updated_at: new Date().toISOString(),
  }).eq("id", pesquisaId);

  console.log(`Triple search ${pesquisaId}: ${successful.length}/3 buscas concluídas`);
}

async function runDebate(pesquisaId: string, pesquisa: any) {
  const perfil = pesquisa.icp_perfis;
  const startupContext = await getCachedStartupContext();
  const criterios = pesquisa.criterios_icp || [];
  const casesReference = await getCasesIcpReference();

  await supabase.from("pesquisas_icp").update({
    status: "debatendo",
    updated_at: new Date().toISOString(),
  }).eq("id", pesquisaId);

  // Buscar todas as buscas desta pesquisa
  const { data: buscas } = await supabase
    .from("pesquisas_buscas")
    .select("*")
    .eq("pesquisa_id", pesquisaId)
    .eq("status", "concluida");

  if (!buscas || buscas.length === 0) {
    throw new Error("Nenhuma busca concluída encontrada para debate");
  }

  // Coletar todas as empresas e de-duplicar
  const allEmpresas: any[] = [];
  const seenNames = new Set<string>();

  // Buscar leads existentes para filtro server-side
  const existingNames = (await getExistingLeadNames()).map(normalizeName);

  for (const busca of buscas) {
    for (const empresa of (busca.empresas_encontradas || [])) {
      if (!empresa.nome) continue;
      const normalized = normalizeName(empresa.nome);
      if (!normalized) continue;

      // Filtrar empresas já existentes em leads
      if (existingNames.includes(normalized)) continue;

      if (seenNames.has(normalized)) {
        // Empresa já vista — marcar como encontrada por múltiplos
        const existing = allEmpresas.find(e => normalizeName(e.nome) === normalized);
        if (existing) {
          existing.encontrada_por = [...(existing.encontrada_por || []), busca.pesquisador];
          existing.encontrada_por_multiplos = true;
        }
      } else {
        seenNames.add(normalized);
        allEmpresas.push({
          ...empresa,
          encontrada_por: [busca.pesquisador],
          encontrada_por_multiplos: false,
          busca_origem_id: busca.id,
          keywords_usadas: busca.keywords_usadas,
        });
      }
    }
  }

  // Formatar critérios
  const criteriosText = criterios.map((c: any) =>
    `- [${c.obrigatorio ? "OBRIGATÓRIO" : "DESEJÁVEL"}] ${c.criterio} (id: ${c.id})`
  ).join("\n");

  // Formatar empresas por pesquisador para o debate
  const empresasPorPesquisador = buscas.map((b: any) => {
    const empresasText = (b.empresas_encontradas || []).map((e: any, i: number) => {
      const validacoes = (e.validacao_criterios || []).map((v: any) =>
        `    ${v.criterio_id}: ${v.atende} — ${v.evidencia}`
      ).join("\n");
      return `  ${i + 1}. ${e.nome} (${e.setor}) — Confiança: ${e.confianca}\n     Justificativa: ${e.justificativa_icp}\n     Validação de critérios:\n${validacoes}`;
    }).join("\n");
    return `\n### ${b.pesquisador} (${b.persona.substring(0, 80)}...)\nKeywords: ${b.keywords_usadas?.keywords?.join(", ")}\n${empresasText}`;
  }).join("\n");

  const response = await openai.chat.completions.create({
    model: "gpt-4.1",
    temperature: 0.3,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content: `Você é um painel de 3 especialistas debatendo quais são as melhores empresas encontradas em 3 pesquisas independentes. Seu papel é analisar TODAS as empresas, avaliar a qualidade de cada uma com rigor, e selecionar as TOP 10 melhores.

CONTEXTO DA STARTUP:
${startupContext}
${casesReference}
=== CHECKLIST DE CRITÉRIOS DO ICP ===
${criteriosText}

=== SISTEMA DE SCORING (0-100) ===
1. **Aderência aos critérios (0-30):** Baseado na validação de critérios.
   - Critério OBRIGATÓRIO não atendido = -15 pontos cada
   - Critério OBRIGATÓRIO parcial = -5 pontos cada
   - Critério DESEJÁVEL não atendido = -3 pontos cada
2. **Fit com ICP (0-20):** Quão bem a empresa encaixa no perfil geral
3. **Acessibilidade (0-15):** Quão fácil é alcançar o decisor
4. **Potencial de crescimento (0-15):** Empresa está crescendo / deal size pode aumentar
5. **Confiança dos dados (0-10):** Quão confiáveis são as informações
6. **Sinergia com startup (0-10):** Quão natural é a conexão entre oferta e necessidade

BÔNUS: Empresas encontradas por 2+ pesquisadores independentemente = +5 pontos (demonstra relevância real)

Retorne JSON:
{
  "analise_geral": "Resumo dos padrões encontrados nas 3 pesquisas",
  "empresas_selecionadas": [
    {
      "nome": "Nome exato",
      "descricao": "Descrição da empresa",
      "setor": "Setor",
      "porte": "Porte",
      "website": "URL",
      "localizacao": "Local",
      "confianca": "alta/media/baixa",
      "origem_pesquisadores": ["pesquisador_a"],
      "encontrada_por_multiplos": false,
      "scores": {
        "aderencia_criterios": 25,
        "fit_icp": 18,
        "acessibilidade": 12,
        "potencial_crescimento": 13,
        "confianca_dados": 8,
        "sinergia_startup": 9
      },
      "score_total": 85,
      "resumo_aderencia": "4/5 critérios atendidos. Falha: Localização (Curitiba, não SP)",
      "justificativa_selecao": "Por que esta empresa foi selecionada"
    }
  ],
  "empresas_descartadas_resumo": "Resumo breve de por que as demais foram descartadas"
}`
      },
      {
        role: "user",
        content: `Analise as empresas encontradas por 3 pesquisadores diferentes e selecione as TOP 10 melhores para o ICP:

- **ICP:** ${perfil.nome} — ${perfil.industria}
- **Porte alvo:** ${perfil.porte_empresa}
- **Cargo alvo:** ${perfil.cargo_alvo}
- **Localização:** ${pesquisa.localizacao}
${perfil.outros_criterios ? `- **Critérios adicionais:** ${perfil.outros_criterios}` : ""}

=== RESULTADOS DAS 3 PESQUISAS ===
${empresasPorPesquisador}

Total de ${allEmpresas.length} empresas únicas (${allEmpresas.filter(e => e.encontrada_por_multiplos).length} encontradas por múltiplos pesquisadores).

IMPORTANTE:
- Avalie CADA empresa com rigor nos 6 critérios de scoring
- Penalize PESADAMENTE empresas que não atendem critérios OBRIGATÓRIOS
- Valorize diversidade no resultado final (não só empresas de um tipo)
- NÃO ordene simplesmente pela ordem de aparição — avalie o mérito real
- Selecione EXATAMENTE 10 empresas (ou menos se não houver 10 de qualidade suficiente)`
      },
    ],
  });

  const parsed = JSON.parse(response.choices[0]?.message?.content || "{}");

  // Enriquecer resultado com busca_origem_id e keywords
  const empresasSelecionadas = (parsed.empresas_selecionadas || []).map((emp: any) => {
    const original = allEmpresas.find(e => normalizeName(e.nome) === normalizeName(emp.nome));
    return {
      ...emp,
      busca_origem_id: original?.busca_origem_id || null,
      keywords_origem: original?.keywords_usadas || null,
      encontrada_por_multiplos: original?.encontrada_por_multiplos || false,
    };
  });

  parsed.empresas_selecionadas = empresasSelecionadas;

  await supabase.from("pesquisas_icp").update({
    debate_resultado: parsed,
    status: "debate_concluido",
    erro: null,
    updated_at: new Date().toISOString(),
  }).eq("id", pesquisaId);

  console.log(`Debate ${pesquisaId}: ${empresasSelecionadas.length} empresas selecionadas`);
}

async function runDeepDive(pesquisaId: string, pesquisa: any) {
  const perfil = pesquisa.icp_perfis;
  const startupContext = await getCachedStartupContext();
  const decisorObrigatorio = pesquisa.decisor_obrigatorio !== false;

  await supabase.from("pesquisas_icp").update({
    status: "deep_dive",
    updated_at: new Date().toISOString(),
  }).eq("id", pesquisaId);

  const debateResult = pesquisa.debate_resultado;
  const empresas = debateResult?.empresas_aprovadas || debateResult?.empresas_selecionadas || [];

  if (empresas.length === 0) {
    console.log("Deep dive: 0 empresas do debate, marcando como concluída sem leads");
    await supabase.from("pesquisas_icp").update({
      status: "concluida",
      resultados_finais: [],
      updated_at: new Date().toISOString(),
    }).eq("id", pesquisaId);
    return;
  }

  const decisorRule = decisorObrigatorio
    ? `\nSe NÃO encontrar o decisor (${perfil.cargo_alvo}) de uma empresa na web, EXCLUA essa empresa e NÃO a retorne. SÓ retorne empresas com decisor real encontrado.`
    : "";

  // === PRÉ-ENRIQUECIMENTO: Jina Reader ===
  console.log(`Deep dive ${pesquisaId}: enriquecendo ${empresas.length} empresas...`);

  const enrichedEmpresas = await Promise.all(
    empresas.map(async (e: any) => {
      const siteContent = await fetchSiteContent(e.website);
      return { ...e, _siteContent: siteContent };
    })
  );

  // === DEEP DIVE EM BATCHES PARALELOS ===
  const batchSize = 4;
  const batches: any[][] = [];
  for (let i = 0; i < enrichedEmpresas.length; i += batchSize) {
    batches.push(enrichedEmpresas.slice(i, i + batchSize));
  }

  console.log(`Deep dive ${pesquisaId}: ${batches.length} batches de ~${batchSize} empresas`);

  const batchResults = await Promise.allSettled(
    batches.map(async (batch) => {
      const listaEmpresas = batch.map((e: any, i: number) => {
        let info = `${i + 1}. ${e.nome} | Site: ${e.website || "desconhecido"} | Porte: ${e.porte || "N/A"} | Local: ${e.localizacao || "N/A"} | Setor: ${e.setor || "N/A"}`;
        if (e._siteContent) info += `\n   [CONTEÚDO DO SITE]: ${e._siteContent.substring(0, 500)}`;
        return info;
      }).join("\n\n");

      const response = await openai.responses.create({
        model: "gpt-4.1",
        temperature: 0.2,
        tools: [{ type: "web_search_preview" as const, search_context_size: "medium" as const }],
        input: [
          {
            role: "system" as const,
            content: `Você é um especialista em prospecção B2B e copywriting de vendas consultivas.

CONTEXTO DA NOSSA STARTUP:
${startupContext}

=== DADOS PRÉ-ENRIQUECIDOS ===
Para algumas empresas, você já tem dados REAIS do site (via Jina Reader).
PRIORIZE esses dados — eles são mais confiáveis que qualquer coisa que você sabe do treinamento.

=== REGRAS ANTI-ALUCINAÇÃO ===
Você TEM acesso à internet via web search. USE para verificar dados.

CONTATO/DECISOR:
- PESQUISE NA WEB: "${perfil.cargo_alvo} [empresa] LinkedIn"
- Se NÃO encontrar na web → contato_nome = "Não identificado"
- NUNCA invente nomes. Um nome errado é PIOR que "Não identificado".

=== QUANDO NÃO ENCONTRAR O DECISOR ===
Se o contato for "Não identificado", você DEVE criar 3 ESTRATÉGIAS CONCRETAS e CRIATIVAS para chegar no decisor.

CADA ESTRATÉGIA DEVE:
1. Ser ESPECÍFICA pra essa empresa (use dados do site, LinkedIn da empresa, vagas abertas, eventos, etc.)
2. Ter um CANAL concreto com nome/link/telefone REAL que você encontrou na web
3. Ter um SCRIPT PERSONALIZADO que:
   - Menciona algo específico da empresa (produto, mercado, notícia recente)
   - Explica o que a Ramppy faz de forma natural e atrativa: "plataforma que treina vendedores com simulações de IA — tipo um sparring de vendas virtual que prepara o vendedor antes de cada reunião real"
   - Tem personalidade — parece escrito por um founder de 17 anos, não um robô corporativo
   - Gera curiosidade e vontade de ajudar/responder

METODOLOGIA: COLD CALLING 2.0 (Receita Previsível — Aaron Ross)
A regra de ouro: NUNCA vá direto no decisor frio. Encontre um REFERENCIADOR INTERNO que te conecte.

ESTRATÉGIA PRINCIPAL — O "Referral Hack":
1. Pesquise no LinkedIn alguém ABAIXO do decisor (SDR, AE, analista, coordenador)
2. Mande uma mensagem CURTA e EDUCADA pedindo redirecionamento: "Ei [nome], tô tentando falar com quem cuida de [área] aí na [empresa]. Você consegue me apontar a direção certa?"
3. Essa pessoa vai naturalmente encaminhar pro chefe — e quando chega via indicação interna, a taxa de resposta é 3x maior

TIPOS DE ESTRATÉGIA (pesquise na web pra encontrar dados reais):

1. REFERRAL INTERNO (prioridade máxima):
   - Busque "[empresa] vendas/comercial/treinamento LinkedIn" e encontre alguém REAL abaixo do decisor
   - Script: mensagem curta pedindo redirecionamento, NÃO venda — só peça pra apontar a pessoa certa
   - Ex: "Ei Maria, tudo bem? Tô buscando quem cuida do treinamento do time comercial aí na [empresa]. Você sabe me dizer quem seria? Valeu!"

2. EMAIL DE REFERRAL (cold email 2.0):
   - Use o formato do site (nome@empresa.com) ou email genérico
   - Assunto: "Direção certa na [empresa]?"
   - Corpo: "Oi, tô tentando falar com quem cuida de [treinamento de vendedores/performance comercial] na [empresa]. Poderia me apontar a pessoa certa? Obrigado, Arthur — Ramppy"
   - NÃO venda no primeiro email — só peça o redirecionamento

3. CANAL CRIATIVO (diferenciação):
   - Vagas abertas: "[empresa] vagas vendedor" → empresa crescendo = precisa de treino
   - Eventos do setor: abordar no contexto do evento
   - Posts no LinkedIn da empresa: comentar com valor antes de abordar
   - Podcast/conteúdo da empresa: referenciar algo que disseram

PROIBIDO:
- Scripts genéricos tipo "Gostaríamos de discutir uma possível parceria"
- Qualquer mensagem que funcione pra qualquer empresa — TEM que ser específica
- Usar "[Seu Nome]" — use "Arthur" que é o founder
- Tentar vender no primeiro contato quando não tem decisor — o objetivo é CHEGAR no decisor, não vender

CONFIANÇA:
- "alta" = encontrado na web com certeza
- "media" = encontrado na web mas sem certeza total
- "baixa" = estimativa

OUTREACH — REGRAS DE COPYWRITING (quando TEM decisor):

Você é o Arthur, founder de 17 anos da Ramppy. Suas mensagens são diretas, curiosas e parecem de gente real.

O QUE É A RAMPPY (use isso naturalmente nas mensagens):
A Ramppy é uma plataforma de treino de vendedores com IA. Cria clientes sintéticos pra vendedor praticar antes de ir pro cliente real — tipo um sparring de vendas. Também analisa reuniões reais no Google Meet e gera feedback automático. O resultado: vendedor rampado mais rápido, conversão maior, gestor com visibilidade total.

REGRAS:
- Mencione algo CONCRETO que você sabe da empresa (produto, mercado, desafio, notícia)
- Conecte esse fato com algo que a Ramppy resolve
- Use linguagem de founder jovem, não de SDR com template
- Assine como "Arthur" (não [Seu Nome])
- Termine com pergunta que gera curiosidade

PROIBIDO:
- "potencializar", "alavancar", "sinergia", "solução inovadora", "agregar valor"
- "Gostaria de conversar sobre uma parceria"
- Qualquer frase que serviria pra qualquer empresa

LinkedIn (máx 280 chars):
- Algo específico da empresa → conexão com Ramppy → pergunta curiosa
- Ex: "Vi que a [empresa] tá escalando o time comercial. Vocês treinam os novos vendedores com simulação antes de soltar pro cliente ou é na raça? Tamo construindo algo massa pra isso"

Email (assunto + corpo, máx 120 palavras):
- Assunto: específico, curto ("Treino de vendedores na [empresa]")
- Corpo: 1 observação sobre a empresa → o que a Ramppy faz em 1 frase → CTA simples

Instagram (máx 2 frases):
- Super casual: "Ei [nome], vi que a [empresa] tá com tudo. Tamo fazendo uma parada de treino com IA que ia encaixar demais aí"

Quando NÃO tem decisor: outreach fica VAZIO. As estratégias vão no campo "estrategias_acesso".

Retorne JSON:
{
  "leads": [
    {
      "empresa_nome": "Nome exato da empresa",
      "empresa_descricao": "O que fazem",
      "empresa_porte": "Porte",
      "empresa_website": "URL real ou desconhecido",
      "empresa_localizacao": "Cidade/Estado",
      "empresa_setor": "Setor",
      "empresa_fundacao": "Ano ou desconhecido",
      "empresa_receita_estimada": "Valor ou desconhecido",
      "empresa_num_funcionarios": "Número ou desconhecido",
      "empresa_tecnologias": "Tech stack ou desconhecido",
      "empresa_desafios": "Desafios que resolvemos",
      "justificativa_icp": "Por que é bom ICP — conecte dor com solução",
      "contato_nome": "Nome REAL ou Não identificado",
      "contato_cargo": "Cargo REAL ou vazio",
      "contato_bio": "Bio REAL ou Informação não disponível publicamente",
      "contato_historico": "Histórico REAL ou Informação não disponível publicamente",
      "contato_interesses": "Interesses inferidos ou vazio",
      "contato_linkedin": "URL REAL ou não encontrado",
      "contato_email": "Email REAL ou vazio",
      "contato_instagram": "@real ou vazio",
      "outreach_linkedin": "Mensagem personalizada (VAZIO se não tem decisor)",
      "outreach_email": "Assunto + corpo (VAZIO se não tem decisor)",
      "outreach_instagram": "DM casual (VAZIO se não tem decisor)",
      "estrategias_acesso": [
        {
          "canal": "Onde/como abordar (ex: LinkedIn do SDR João, email genérico, evento X)",
          "acao": "O que fazer concretamente",
          "script": "Mensagem/script pronto pra usar nesse canal"
        }
      ],
      "score": 85,
      "confianca": "alta/media/baixa",
      "fontes": "De onde você sabe cada informação"
    }
  ]
}

REGRA IMPORTANTE sobre estrategias_acesso:
- Se ENCONTROU o decisor → estrategias_acesso = [] (array vazio), e preenche outreach normalmente
- Se NÃO encontrou decisor → outreach fica vazio, e estrategias_acesso tem EXATAMENTE 3 estratégias concretas com canal + ação + script

CRITICAL: Retorne APENAS o JSON acima, sem NENHUM texto antes ou depois. Sem explicações, sem markdown, sem backticks. Apenas o JSON puro.`
          },
          {
            role: "user" as const,
            content: `PESQUISE NA INTERNET cada empresa abaixo. Use web search para encontrar decisores reais.
Se tem [CONTEÚDO DO SITE], use para personalizar o outreach.

Empresas para investigar:
${listaEmpresas}

REGRA DE OURO: Dados da web search > "Não identificado". NUNCA invente.

RESPONDA APENAS COM JSON PURO. Sem texto, sem explicações, sem markdown.`
          },
        ],
      });

      const rawText = response.output_text || "";
      console.log(`Deep dive batch: output_text (${rawText.length} chars): ${rawText.substring(0, 200)}`);
      const parsed = extractJSON(rawText) || {};
      const leads = parsed.leads || [];
      console.log(`Deep dive batch: ${leads.length} leads extraídos`);
      return leads;
    })
  );

  // Juntar resultados de todos os batches
  let allLeads: any[] = [];
  for (const result of batchResults) {
    if (result.status === "fulfilled") {
      allLeads = allLeads.concat(result.value);
    } else {
      console.error("Deep dive batch FALHOU:", result.reason?.message || result.reason);
    }
  }
  console.log(`Deep dive ${pesquisaId}: total ${allLeads.length} leads de ${batchResults.length} batches`);

  if (allLeads.length === 0) {
    // Não tratar como erro fatal — marcar como concluída sem leads
    console.log("Deep dive: 0 leads gerados, mas não é erro fatal");
    await supabase.from("pesquisas_icp").update({
      status: "concluida",
      resultados_finais: [],
      updated_at: new Date().toISOString(),
    }).eq("id", pesquisaId);
    return;
  }

  await supabase.from("pesquisas_icp").update({
    resultados_finais: allLeads,
    updated_at: new Date().toISOString(),
  }).eq("id", pesquisaId);

  // Buscar coluna "Novos" do kanban
  const { data: colNovos } = await supabase.from("kanban_colunas").select("id").order("posicao").limit(1);
  const kanbanColunaId = colNovos?.[0]?.id || null;

  // Mapear leads com dados de origem do debate
  const leadsToInsert = allLeads.map((l: any) => {
    const debateEmpresa = empresas.find((e: any) =>
      normalizeName(e.nome) === normalizeName(l.empresa_nome)
    );
    return {
      pesquisa_id: pesquisaId,
      kanban_coluna_id: kanbanColunaId,
      empresa_nome: l.empresa_nome || "Sem nome",
      empresa_descricao: l.empresa_descricao,
      empresa_porte: l.empresa_porte,
      empresa_website: l.empresa_website,
      empresa_localizacao: l.empresa_localizacao,
      empresa_setor: l.empresa_setor,
      empresa_fundacao: l.empresa_fundacao,
      empresa_receita_estimada: l.empresa_receita_estimada,
      empresa_num_funcionarios: l.empresa_num_funcionarios,
      empresa_tecnologias: l.empresa_tecnologias,
      empresa_desafios: l.empresa_desafios,
      justificativa_icp: l.justificativa_icp,
      contato_nome: l.contato_nome,
      contato_cargo: l.contato_cargo,
      contato_bio: l.contato_bio,
      contato_historico: l.contato_historico,
      contato_interesses: l.contato_interesses,
      contato_linkedin: l.contato_linkedin,
      contato_email: l.contato_email,
      contato_instagram: l.contato_instagram,
      outreach_linkedin: l.outreach_linkedin,
      outreach_email: l.outreach_email,
      outreach_instagram: l.outreach_instagram,
      score: l.score || 0,
      confianca: l.confianca || "media",
      fontes: l.fontes,
      estrategias_acesso: l.estrategias_acesso || null,
      busca_origem_id: debateEmpresa?.busca_origem_id || null,
      keywords_origem: debateEmpresa?.keywords_origem || null,
      debate_score: debateEmpresa?.score_total || null,
      encontrada_por_multiplos: debateEmpresa?.encontrada_por_multiplos || false,
    };
  });

  await supabase.from("leads").insert(leadsToInsert);

  await supabase.from("pesquisas_icp").update({
    status: "concluida",
    updated_at: new Date().toISOString(),
  }).eq("id", pesquisaId);

  console.log(`Pesquisa ${pesquisaId} concluída com ${leadsToInsert.length} leads`);
}
