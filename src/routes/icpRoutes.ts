import { Router } from "express";
import { supabase } from "../supabase.js";
import { openai } from "../openai.js";
import { getStartupContext } from "../configHub.js";

export const icpRouter = Router();

// ========== PERFIS ==========
icpRouter.get("/perfis", async (_req, res) => {
  const { data, error } = await supabase.from("icp_perfis").select("*").order("created_at", { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

icpRouter.post("/perfis", async (req, res) => {
  const { nome, industria, porte_empresa, cargo_alvo, objetivo, outros_criterios } = req.body;
  const { data, error } = await supabase.from("icp_perfis")
    .insert({ nome, industria, porte_empresa, cargo_alvo, objetivo, outros_criterios })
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
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      temperature: 0.7,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `Você é um assistente especialista em prospecção B2B. Seu papel é ajudar o usuário a definir o perfil de cliente ideal (ICP) para pesquisa de leads.

Contexto da startup do usuário:
${startupContext}

Você deve conduzir uma conversa natural e amigável, fazendo UMA pergunta por vez para coletar as informações necessárias. Seja direto e objetivo.

Os campos que você precisa coletar são:
1. nome - Nome/apelido para esse perfil de ICP (ex: "SaaS B2B pequeno porte")
2. industria - Indústria ou segmento alvo
3. porte_empresa - Porte da empresa (1-10, 11-50, 51-200, 201-500, 500+ funcionários)
4. cargo_alvo - Cargo do decisor/tomador de decisão
5. objetivo - Objetivo do usuário com esses ICPs
6. outros_criterios - Critérios extras (opcional)
7. localizacao - Onde pesquisar (cidade/estado/país)

REGRAS:
- Faça UMA pergunta por vez
- Quando o usuário responder, extraia o campo relevante
- Sugira valores com base no que você sabe da startup do usuário
- Seja informal e útil, como um colega de trabalho
- Quando tiver todos os campos preenchidos, diga algo como "Perfeito! Tudo pronto, posso iniciar a pesquisa?"

RESPONDA SEMPRE em JSON com esta estrutura:
{
  "mensagem": "sua mensagem para o usuário",
  "campos": {
    "nome": "valor ou null se ainda não coletado",
    "industria": "valor ou null",
    "porte_empresa": "valor ou null",
    "cargo_alvo": "valor ou null",
    "objetivo": "valor ou null",
    "outros_criterios": "valor ou null",
    "localizacao": "valor ou null"
  },
  "pronto": false
}

O campo "pronto" deve ser true SOMENTE quando todos os campos obrigatórios (nome, industria, porte_empresa, cargo_alvo, objetivo, localizacao) estiverem preenchidos E o usuário confirmar.`
        },
        ...messages,
      ],
    });

    const content = response.choices[0]?.message?.content || "{}";
    const parsed = JSON.parse(content);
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
  const { perfil_id, localizacao } = req.body;
  const { data, error } = await supabase.from("pesquisas_icp")
    .insert({ perfil_id, localizacao, status: "localizacao_definida" })
    .select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

icpRouter.get("/pesquisas/:id/status", async (req, res) => {
  const { data, error } = await supabase
    .from("pesquisas_icp")
    .select("id, status, erro")
    .eq("id", req.params.id)
    .single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// ========== LEADS ==========
icpRouter.get("/leads", async (_req, res) => {
  const { data, error } = await supabase.from("leads").select("*").order("score", { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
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

// ========== PIPELINE IA ==========
icpRouter.post("/pesquisas/:id/iniciar", async (req, res) => {
  const pesquisaId = req.params.id;

  // Buscar pesquisa + perfil
  const { data: pesquisa, error: pErr } = await supabase
    .from("pesquisas_icp")
    .select("*, icp_perfis(*)")
    .eq("id", pesquisaId)
    .single();

  if (pErr || !pesquisa) return res.status(404).json({ error: "Pesquisa não encontrada" });

  // Responde imediatamente
  res.json({ status: "pesquisando" });

  // Pipeline assíncrono
  runPipeline(pesquisaId, pesquisa).catch(async (err) => {
    console.error("Erro no pipeline:", err);
    await supabase.from("pesquisas_icp").update({
      status: "erro",
      erro: err.message || "Erro desconhecido",
      updated_at: new Date().toISOString(),
    }).eq("id", pesquisaId);
  });
});

async function runPipeline(pesquisaId: string, pesquisa: any) {
  const perfil = pesquisa.icp_perfis;
  const startupContext = await getStartupContext();

  // Salvar snapshot do contexto
  await supabase.from("pesquisas_icp").update({
    status: "pesquisando",
    contexto_startup: startupContext,
    updated_at: new Date().toISOString(),
  }).eq("id", pesquisaId);

  // ===== CALL 1: Pesquisa ampla =====
  const call1Response = await openai.chat.completions.create({
    model: "gpt-4o",
    temperature: 0.7,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content: `Você é um especialista em prospecção B2B e pesquisa de mercado. Você tem acesso ao perfil completo de uma startup e precisa encontrar empresas que se encaixam no perfil de cliente ideal (ICP) definido.

${startupContext}

IMPORTANTE: Retorne SEMPRE um JSON válido com a estrutura:
{
  "empresas": [
    {
      "nome": "Nome da Empresa",
      "descricao": "O que a empresa faz",
      "porte": "Porte estimado (ex: 50-100 funcionários)",
      "website": "URL do site se conhecida",
      "localizacao": "Cidade/Estado",
      "motivo_match": "Por que essa empresa é um bom match para a startup"
    }
  ]
}`,
      },
      {
        role: "user",
        content: `Encontre as TOP 20 empresas que melhor se encaixam neste perfil de cliente ideal:

- **Indústria/Segmento:** ${perfil.industria}
- **Porte da empresa:** ${perfil.porte_empresa}
- **Cargo do decisor alvo:** ${perfil.cargo_alvo}
- **Objetivo da prospecção:** ${perfil.objetivo}
- **Localização:** ${pesquisa.localizacao}
${perfil.outros_criterios ? `- **Critérios adicionais:** ${perfil.outros_criterios}` : ""}

Pesquise amplamente e retorne exatamente 20 empresas reais que existem nessa localização e segmento. Priorize empresas que teriam mais fit com o que a startup oferece.`,
      },
    ],
  });

  let empresas: any[];
  try {
    const parsed = JSON.parse(call1Response.choices[0]?.message?.content || "{}");
    empresas = parsed.empresas || [];
  } catch {
    throw new Error("Falha ao processar resultados da pesquisa inicial");
  }

  // Salvar resultados brutos
  await supabase.from("pesquisas_icp").update({
    status: "deep_dive",
    resultados_brutos: empresas,
    updated_at: new Date().toISOString(),
  }).eq("id", pesquisaId);

  // ===== CALL 2: Deep dive =====
  const listaEmpresas = empresas.map((e: any, i: number) =>
    `${i + 1}. ${e.nome} — ${e.descricao} (${e.porte}, ${e.localizacao})`
  ).join("\n");

  const call2Response = await openai.chat.completions.create({
    model: "gpt-4o",
    temperature: 0.7,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content: `Você é um especialista em prospecção B2B, outbound sales e copywriting de mensagens de vendas. Você conhece profundamente a startup abaixo e precisa criar abordagens personalizadas para cada lead.

${startupContext}

IMPORTANTE: Retorne SEMPRE um JSON válido com a estrutura:
{
  "leads": [
    {
      "empresa_nome": "Nome",
      "empresa_descricao": "Descrição detalhada do que fazem",
      "empresa_porte": "Porte",
      "empresa_website": "URL",
      "empresa_localizacao": "Local",
      "contato_nome": "Nome do decisor/fundador",
      "contato_cargo": "Cargo",
      "contato_linkedin": "URL do LinkedIn (se estimável)",
      "contato_email": "Email provável (formato nome@empresa.com)",
      "contato_instagram": "@perfil se relevante",
      "outreach_linkedin": "Mensagem personalizada para LinkedIn (máx 300 chars, tom casual e direto)",
      "outreach_email": "Email de prospecção completo (assunto + corpo, personalizado)",
      "outreach_instagram": "DM personalizada para Instagram (casual, curta)",
      "score": 85
    }
  ]
}

O score vai de 0 a 100 indicando o quão bom é o match com a startup.`,
      },
      {
        role: "user",
        content: `Para cada uma dessas 20 empresas, faça uma pesquisa aprofundada. Descubra quem são os fundadores ou tomadores de decisão, seus perfis em redes sociais, e crie mensagens de abordagem personalizadas para LinkedIn, email e Instagram.

As mensagens devem ser baseadas no perfil da nossa startup e no perfil da empresa/pessoa abordada. Devem ser naturais, não genéricas.

Empresas para pesquisar:
${listaEmpresas}

Retorne os 20 leads com todas as informações e mensagens de outreach.`,
      },
    ],
  });

  let leadsData: any[];
  try {
    const parsed = JSON.parse(call2Response.choices[0]?.message?.content || "{}");
    leadsData = parsed.leads || [];
  } catch {
    throw new Error("Falha ao processar resultados do deep dive");
  }

  // Salvar resultados finais
  await supabase.from("pesquisas_icp").update({
    resultados_finais: leadsData,
    updated_at: new Date().toISOString(),
  }).eq("id", pesquisaId);

  // Inserir leads na tabela
  const leadsToInsert = leadsData.map((l: any) => ({
    pesquisa_id: pesquisaId,
    empresa_nome: l.empresa_nome || "Sem nome",
    empresa_descricao: l.empresa_descricao,
    empresa_porte: l.empresa_porte,
    empresa_website: l.empresa_website,
    empresa_localizacao: l.empresa_localizacao,
    contato_nome: l.contato_nome,
    contato_cargo: l.contato_cargo,
    contato_linkedin: l.contato_linkedin,
    contato_email: l.contato_email,
    contato_instagram: l.contato_instagram,
    outreach_linkedin: l.outreach_linkedin,
    outreach_email: l.outreach_email,
    outreach_instagram: l.outreach_instagram,
    score: l.score || 0,
  }));

  await supabase.from("leads").insert(leadsToInsert);

  // Marcar como concluída
  await supabase.from("pesquisas_icp").update({
    status: "concluida",
    updated_at: new Date().toISOString(),
  }).eq("id", pesquisaId);

  console.log(`Pesquisa ${pesquisaId} concluída com ${leadsToInsert.length} leads`);
}
