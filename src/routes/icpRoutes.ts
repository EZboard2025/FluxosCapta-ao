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
    const response = await openai.chat.completions.create({
      model: "gpt-4.1",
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
    .select("id, status, erro, keyword_sets, criterios_icp, debate_resultado")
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

function normalizeName(name: string): string {
  return name.toLowerCase().trim()
    .replace(/\s+(ltda|s\.a\.|sa|me|epp|eireli|s\/a)\.?$/i, "")
    .replace(/[^a-záàâãéèêíïóôõúüç0-9\s]/gi, "")
    .replace(/\s+/g, " ");
}

async function getExistingLeadNames(): Promise<string[]> {
  const { data } = await supabase.from("leads").select("empresa_nome");
  return (data || []).map((l: any) => l.empresa_nome);
}

const PESQUISADORES = [
  {
    id: "pesquisador_a",
    persona: "Você é um analista de mercado B2B conservador com 20 anos de experiência. Foca em empresas ESTABELECIDAS, líderes de mercado, com presença digital forte e reputação sólida. Prefere empresas com histórico comprovado.",
    temperatura: 0.3,
    keywordSet: "set_mercado" as const,
  },
  {
    id: "pesquisador_b",
    persona: "Você é um scout de inovação e startups em crescimento. Busca empresas em CRESCIMENTO RÁPIDO, disruptivas, com potencial inexplorado. Foca em empresas que estão escalando e podem precisar de soluções novas.",
    temperatura: 0.7,
    keywordSet: "set_dores" as const,
  },
  {
    id: "pesquisador_c",
    persona: "Você é um especialista setorial profundo. Conhece os NICHOS, os players menores mas relevantes, as tendências específicas do setor. Busca empresas que outros pesquisadores não encontrariam.",
    temperatura: 0.5,
    keywordSet: "set_tecnologia" as const,
  },
];

async function runTripleSearch(pesquisaId: string, pesquisa: any) {
  const perfil = pesquisa.icp_perfis;
  const startupContext = await getStartupContext();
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
        const response = await openai.chat.completions.create({
          model: "gpt-4.1",
          temperature: pesquisador.temperatura,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content: `${pesquisador.persona}

CONTEXTO DA STARTUP QUE ESTÁ PROSPECTANDO:
${startupContext}

=== PALAVRAS-CHAVE PARA ESTA PESQUISA ===
${keywordsList}

Use estas palavras-chave como guia para direcionar sua busca. Elas representam o ângulo específico desta pesquisa.

=== CHECKLIST DE CRITÉRIOS DO ICP ===
Para CADA empresa encontrada, você DEVE avaliar cada critério abaixo:
${criteriosText}

Para cada critério, avalie: "sim" (atende), "parcial" (atende parcialmente), "nao" (não atende).
Inclua uma evidência curta justificando sua avaliação.
${exclusionList}
=== REGRAS ANTI-ALUCINAÇÃO — TOLERÂNCIA ZERO ===
VOCÊ NÃO TEM ACESSO À INTERNET. Tudo que sabe vem do treinamento (dados até 2024).

1. SÓ inclua empresas que você tem CERTEZA ABSOLUTA que existem — empresas que qualquer pessoa encontraria no Google.
2. NÃO invente nomes de empresas. Se não consegue lembrar de 15 empresas reais, retorne MENOS. 8 empresas reais é melhor que 15 com empresas inventadas.
3. Website: SÓ coloque se souber o domínio real. Senão = "desconhecido".
4. Confiança: "alta" = certeza absoluta, "media" = provável, "baixa" = pode não existir.
5. NÃO repita empresas com nomes diferentes.
6. PREFIRA empresas conhecidas e facilmente verificáveis. Empresas obscuras provavelmente são alucinação.
7. É MELHOR retornar menos empresas do que inventar empresas que não existem.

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
      "justificativa_icp": "Por que essa empresa é um bom ICP — seja ESPECÍFICO",
      "validacao_criterios": [
        {
          "criterio_id": "c1",
          "atende": "sim/parcial/nao",
          "evidencia": "Evidência curta da avaliação"
        }
      ]
    }
  ]
}`
            },
            {
              role: "user",
              content: `Encontre as TOP 15 empresas REAIS que melhor se encaixam neste ICP, usando as palavras-chave fornecidas como guia:

- **Indústria/Segmento:** ${perfil.industria}
- **Porte da empresa:** ${perfil.porte_empresa}
- **Cargo do decisor alvo:** ${perfil.cargo_alvo}
- **Objetivo:** ${perfil.objetivo}
- **Localização:** ${pesquisa.localizacao}
${perfil.outros_criterios ? `- **Critérios adicionais:** ${perfil.outros_criterios}` : ""}

IMPORTANTE:
- Retorne até 15 empresas, todas REAIS e verificáveis
- Avalie CADA critério da checklist para CADA empresa
- Priorize empresas que atendem os critérios OBRIGATÓRIOS
- A justificativa de ICP deve ser detalhada e específica, não genérica`
            },
          ],
        });

        const parsed = JSON.parse(response.choices[0]?.message?.content || "{}");
        const empresas = parsed.empresas || [];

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
  const startupContext = await getStartupContext();
  const criterios = pesquisa.criterios_icp || [];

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
      const normalized = normalizeName(empresa.nome);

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
  const startupContext = await getStartupContext();
  const decisorObrigatorio = pesquisa.decisor_obrigatorio !== false;

  await supabase.from("pesquisas_icp").update({
    status: "deep_dive",
    updated_at: new Date().toISOString(),
  }).eq("id", pesquisaId);

  // Pegar empresas aprovadas do debate
  const debateResult = pesquisa.debate_resultado;
  const empresas = debateResult?.empresas_aprovadas || debateResult?.empresas_selecionadas || [];

  if (empresas.length === 0) {
    throw new Error("Nenhuma empresa selecionada para deep dive");
  }

  const decisorRule = decisorObrigatorio
    ? `\n\n=== REGRA DECISOR OBRIGATÓRIO ===
Se você NÃO consegue identificar com certeza o decisor (${perfil.cargo_alvo}) de uma empresa, EXCLUA essa empresa da lista de leads e NÃO a retorne.
SÓ retorne empresas onde você tem CERTEZA de quem é o decisor real.
É melhor retornar 5 leads com decisores reais do que 10 com decisores inventados.`
    : "";

  const listaEmpresas = empresas.map((e: any, i: number) =>
    `${i + 1}. ${e.nome} — ${e.descricao || ""} | Site: ${e.website || "desconhecido"} | Porte: ${e.porte || "N/A"} | Local: ${e.localizacao || "N/A"} | Setor: ${e.setor || "N/A"}`
  ).join("\n");

  const response = await openai.chat.completions.create({
    model: "gpt-4.1",
    temperature: 0.2,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content: `Você é um especialista em prospecção B2B e copywriting de vendas consultivas.

CONTEXTO DA NOSSA STARTUP:
${startupContext}

===============================================
=== REGRAS ANTI-ALUCINAÇÃO — TOLERÂNCIA ZERO ===
===============================================

VOCÊ NÃO TEM ACESSO À INTERNET. Você NÃO pode pesquisar nada em tempo real.
Tudo que você sabe vem do seu treinamento (dados até 2024).

POR ISSO, SIGA ESTAS REGRAS À RISCA:

CONTATO/DECISOR:
- SÓ preencha contato_nome se você tem CERTEZA ABSOLUTA de que essa pessoa existe E trabalha nessa empresa. Certeza absoluta = é uma pessoa PÚBLICA E CONHECIDA naquela empresa (ex: CEO que aparece em notícias, fundador famoso).
- Se você não tem 100% de certeza → contato_nome = "Não identificado"
- Se colocar um nome, ele DEVE ser verificável no Google. Se não seria encontrável, NÃO coloque.
- contato_cargo: SÓ preencha se souber o cargo REAL. Não invente "Diretor de Vendas" porque parece provável.
- contato_bio: SÓ preencha com fatos que você sabe serem verdade. Senão = "Informação não disponível publicamente"
- contato_historico: mesma regra. Se não sabe = "Informação não disponível publicamente"
- contato_linkedin: SÓ coloque se tem certeza do formato exato da URL. Senão = "não encontrado"
- contato_email: SÓ coloque o padrão do domínio se souber o site. Marque confianca "baixa". Senão = vazio.
- contato_instagram: SÓ se souber que existe. Senão = vazio.

É MELHOR ENTREGAR "Não identificado" DO QUE UM NOME ERRADO.
Um nome errado é PIOR que nenhum nome — o usuário vai entrar em contato com a pessoa errada.

EMPRESA:
- Dados da empresa são mais confiáveis (são públicos). Preencha o que souber.
- Se não souber algum dado = "desconhecido"

CONFIANÇA:
- "alta" = você tem CERTEZA (pessoa pública, CEO famoso, dados amplamente conhecidos)
- "media" = provável mas não 100% confirmado
- "baixa" = estimativa, pode estar errado

OUTREACH — REGRAS DE COPYWRITING:

Você é um dos melhores copywriters de vendas B2B do Brasil. Suas mensagens CONVERTEM porque são:
- ESPECÍFICAS: mencionam algo concreto da empresa (produto, mercado, desafio real)
- HUMANAS: parecem escritas por uma pessoa real, não por IA. Sem frases genéricas como "soluções inovadoras" ou "potencializar resultados"
- DIRETAS: vão ao ponto sem enrolação corporativa
- CURIOSAS: geram vontade de responder, não de ignorar

PROIBIDO usar estas frases genéricas (são detectáveis como IA):
- "potencializar", "alavancar", "sinergia", "solução inovadora", "agregar valor"
- "Gostaria de conversar sobre uma parceria"
- "Acredito que podemos ajudar"
- Qualquer frase que serviria pra QUALQUER empresa

ESTRUTURA POR CANAL:

LinkedIn (máx 280 chars):
- Comece com algo ESPECÍFICO que você sabe sobre a empresa/pessoa
- Faça uma conexão direta com um problema real que a Ramppy resolve
- Termine com uma pergunta que gera curiosidade (não "podemos agendar uma call?")
- Exemplo bom: "Vi que a [empresa] tem [X] vendedores fazendo demos online. Seus vendedores treinam com simulações antes das calls reais ou vão direto pro cliente?"

Email (assunto + corpo, máx 120 palavras):
- Assunto: curto, específico, gere curiosidade (não "Proposta de parceria")
- Corpo: 1 parágrafo de contexto específico → 1 frase do que a Ramppy faz → 1 CTA simples
- O email deve parecer escrito às 23h pelo fundador, não por um SDR com template

Instagram (máx 2 frases):
- Super casual, como se já conhecesse do mercado
- Referência algo real da empresa
- Exemplo bom: "Cara, vi que a [empresa] tá crescendo o time de vendas. Tamo fazendo um negócio de treino com IA que acho que ia fazer sentido pra vocês"

Se o contato for "Não identificado", direcione a mensagem para a empresa/cargo sem nome pessoal.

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
      "outreach_linkedin": "Mensagem personalizada para a EMPRESA",
      "outreach_email": "Assunto: [assunto]\\n\\n[corpo personalizado]",
      "outreach_instagram": "DM casual ou vazio",
      "score": 85,
      "confianca": "alta/media/baixa",
      "fontes": "De onde você sabe cada informação (treinamento, conhecimento público, etc)"
    }
  ]
}`
      },
      {
        role: "user",
        content: `Para cada empresa abaixo, preencha os dados que você tem CERTEZA que são verdadeiros.

REGRA DE OURO: É melhor deixar "Não identificado" / "desconhecido" do que inventar QUALQUER dado.

Para o decisor (${perfil.cargo_alvo}):
- SÓ coloque um nome se for uma pessoa PÚBLICA e CONHECIDA naquela empresa
- Se não tem certeza → "Não identificado" (isso é ACEITÁVEL e ESPERADO)
- Faça outreach personalizado para a EMPRESA mesmo sem nome de contato

Empresas:
${listaEmpresas}
${decisorRule}
LEMBRE: Você NÃO tem acesso à internet. Não invente dados. "Não identificado" é a resposta CORRETA quando não sabe.`
      },
    ],
  });

  let leadsData: any[];
  try {
    const parsed = JSON.parse(response.choices[0]?.message?.content || "{}");
    leadsData = parsed.leads || [];
  } catch {
    throw new Error("Falha ao processar resultados do deep dive");
  }

  await supabase.from("pesquisas_icp").update({
    resultados_finais: leadsData,
    updated_at: new Date().toISOString(),
  }).eq("id", pesquisaId);

  // Mapear leads com dados de origem do debate
  const leadsToInsert = leadsData.map((l: any) => {
    const debateEmpresa = empresas.find((e: any) =>
      normalizeName(e.nome) === normalizeName(l.empresa_nome)
    );
    return {
      pesquisa_id: pesquisaId,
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
