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

  await supabase.from("pesquisas_icp").update({
    status: "pesquisando",
    contexto_startup: startupContext,
    updated_at: new Date().toISOString(),
  }).eq("id", pesquisaId);

  // ===== CALL 1: Pesquisa ampla com máximo de informação =====
  const call1Response = await openai.chat.completions.create({
    model: "gpt-4.1",
    temperature: 0.5,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content: `Você é um analista sênior de inteligência de mercado B2B com 15 anos de experiência. Sua função é identificar empresas reais que se encaixam em um perfil de cliente ideal (ICP).

CONTEXTO DA STARTUP QUE ESTÁ PROSPECTANDO:
${startupContext}

=== REGRAS ANTI-ALUCINAÇÃO (CRÍTICO) ===
1. SÓ inclua empresas que você tem CERTEZA que existem. Se não tem certeza, NÃO inclua.
2. NÃO invente nomes de empresas. Cada empresa deve ser verificável com uma busca no Google.
3. Para cada empresa, inclua o website REAL. Se não sabe o site exato, coloque "desconhecido".
4. O campo "confianca" indica seu nível de certeza: "alta" = tenho certeza que existe, "media" = provável, "baixa" = pode não existir.
5. NÃO repita a mesma empresa com nomes diferentes.
6. Prefira empresas conhecidas e verificáveis a empresas obscuras.

Retorne JSON:
{
  "empresas": [
    {
      "nome": "Nome exato da empresa",
      "descricao": "Descrição detalhada: o que fazem, para quem vendem, qual o produto/serviço principal",
      "setor": "Setor específico (ex: SaaS de RH, E-commerce de moda, Fintech de pagamentos)",
      "porte": "Porte estimado com número de funcionários",
      "receita_estimada": "Faturamento estimado se conhecível, ou 'desconhecido'",
      "fundacao": "Ano de fundação se conhecível",
      "website": "URL real do site",
      "localizacao": "Cidade/Estado",
      "tecnologias": "Stack ou ferramentas que usam se conhecível",
      "desafios_provaveis": "Quais dores/desafios essa empresa provavelmente enfrenta que nossa startup resolve",
      "justificativa_icp": "Explicação DETALHADA de por que essa empresa é um excelente ICP para nós. Conecte o que a empresa precisa com o que oferecemos.",
      "confianca": "alta/media/baixa",
      "fontes": "De onde você tirou essa informação (ex: conhecimento público, site da empresa, notícias)"
    }
  ]
}`
      },
      {
        role: "user",
        content: `Encontre as TOP 20 empresas REAIS que melhor se encaixam neste ICP:

- **Indústria/Segmento:** ${perfil.industria}
- **Porte da empresa:** ${perfil.porte_empresa}
- **Cargo do decisor alvo:** ${perfil.cargo_alvo}
- **Objetivo:** ${perfil.objetivo}
- **Localização:** ${pesquisa.localizacao}
${perfil.outros_criterios ? `- **Critérios adicionais:** ${perfil.outros_criterios}` : ""}

IMPORTANTE:
- Retorne EXATAMENTE 20 empresas
- Todas devem ser empresas REAIS e verificáveis
- Priorize empresas com alto fit com nossa startup
- Inclua o máximo de informação possível sobre cada uma
- A justificativa de ICP deve ser detalhada e específica, não genérica`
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

  await supabase.from("pesquisas_icp").update({
    status: "deep_dive",
    resultados_brutos: empresas,
    updated_at: new Date().toISOString(),
  }).eq("id", pesquisaId);

  // ===== CALL 2: Deep dive nos decisores =====
  const listaEmpresas = empresas.map((e: any, i: number) =>
    `${i + 1}. ${e.nome} — ${e.descricao} | Site: ${e.website} | Porte: ${e.porte} | Local: ${e.localizacao} | Setor: ${e.setor || "N/A"}`
  ).join("\n");

  const call2Response = await openai.chat.completions.create({
    model: "gpt-4.1",
    temperature: 0.5,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content: `Você é um especialista em prospecção B2B, pesquisa de decisores e copywriting de vendas consultivas. Você conhece profundamente a startup abaixo.

CONTEXTO DA NOSSA STARTUP:
${startupContext}

=== REGRAS ANTI-ALUCINAÇÃO (CRÍTICO) ===
1. SÓ inclua nomes de pessoas que você tem CERTEZA que são reais e atuam naquela empresa.
2. NÃO invente nomes de pessoas. Se não sabe quem é o decisor, coloque "Não identificado" no contato_nome.
3. LinkedIn URLs: só inclua se tiver razoável certeza do formato. Caso contrário, coloque "não encontrado".
4. Emails: use o padrão real do domínio da empresa (ex: nome@empresa.com). Marque confianca "baixa" se for estimativa.
5. Instagram: só inclua se a pessoa/empresa realmente tiver perfil público conhecido. Senão, deixe vazio.
6. O campo "confianca" indica certeza nos DADOS DE CONTATO: "alta" = dados verificáveis, "media" = provável mas não confirmado, "baixa" = estimativa.
7. NUNCA invente informações biográficas. Se não sabe, escreva "Informação não disponível publicamente".

=== REGRAS DE OUTREACH ===
1. Mensagens devem ser ULTRA PERSONALIZADAS — cite algo específico da empresa ou pessoa
2. Tom casual mas profissional, como um colega de mercado
3. LinkedIn: máx 280 chars, direto, sem enrolação
4. Email: assunto chamativo + corpo curto (máx 150 palavras), com CTA claro
5. Instagram: DM casual, como se já conhecesse do mercado, máx 2 frases
6. TODAS as mensagens devem conectar a DOR da empresa com a SOLUÇÃO da nossa startup

Retorne JSON:
{
  "leads": [
    {
      "empresa_nome": "Nome exato",
      "empresa_descricao": "Descrição completa do que fazem, produtos, mercado",
      "empresa_porte": "Porte com número de funcionários",
      "empresa_website": "URL real",
      "empresa_localizacao": "Cidade/Estado",
      "empresa_setor": "Setor específico",
      "empresa_fundacao": "Ano ou 'desconhecido'",
      "empresa_receita_estimada": "Faturamento ou 'desconhecido'",
      "empresa_num_funcionarios": "Número estimado ou range",
      "empresa_tecnologias": "Ferramentas/tecnologias que usam",
      "empresa_desafios": "Desafios específicos que enfrentam e que nossa startup pode resolver",
      "justificativa_icp": "Por que são um ótimo cliente para nós — seja ESPECÍFICO, conecte dor com solução",
      "contato_nome": "Nome real do decisor ou 'Não identificado'",
      "contato_cargo": "Cargo real",
      "contato_bio": "Resumo do perfil profissional: formação, experiência, empresas anteriores",
      "contato_historico": "Informações relevantes: posts recentes, palestras, entrevistas, publicações",
      "contato_interesses": "Temas de interesse profissional inferidos do perfil",
      "contato_linkedin": "URL real ou 'não encontrado'",
      "contato_email": "Email real ou estimado baseado no padrão do domínio",
      "contato_instagram": "@usuario ou vazio",
      "outreach_linkedin": "Mensagem personalizada citando algo ESPECÍFICO da pessoa ou empresa",
      "outreach_email": "Assunto: [assunto]\n\n[corpo do email personalizado com CTA]",
      "outreach_instagram": "DM casual e personalizada",
      "score": 85,
      "confianca": "alta/media/baixa",
      "fontes": "De onde veio cada informação"
    }
  ]
}`
      },
      {
        role: "user",
        content: `Para cada uma dessas 20 empresas, faça a investigação MAIS PROFUNDA possível:

1. DESCUBRA quem é o decisor real (fundador, CEO, VP, Head) — nome e cargo exatos
2. PESQUISE o perfil dessa pessoa: histórico, formação, interesses, posts recentes
3. ENCONTRE todas as formas de contato: LinkedIn, email, Instagram
4. IDENTIFIQUE os desafios específicos da empresa que nossa startup resolve
5. CRIE mensagens de outreach ULTRA PERSONALIZADAS baseadas no perfil real da pessoa

Empresas para investigar:
${listaEmpresas}

LEMBRE: Prefira dados que você tem CERTEZA que são reais. Marque confiança "baixa" quando for estimativa. NÃO invente nomes de pessoas.`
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

  await supabase.from("pesquisas_icp").update({
    resultados_finais: leadsData,
    updated_at: new Date().toISOString(),
  }).eq("id", pesquisaId);

  // Inserir leads com todos os campos
  const leadsToInsert = leadsData.map((l: any) => ({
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
  }));

  await supabase.from("leads").insert(leadsToInsert);

  await supabase.from("pesquisas_icp").update({
    status: "concluida",
    updated_at: new Date().toISOString(),
  }).eq("id", pesquisaId);

  console.log(`Pesquisa ${pesquisaId} concluída com ${leadsToInsert.length} leads`);
}
