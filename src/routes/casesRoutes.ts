import { Router } from "express";
import { supabase } from "../supabase.js";
import { openai } from "../openai.js";
import { getStartupContext } from "../configHub.js";

export const casesRouter = Router();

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

  const startupContext = await getStartupContext();
  const linkList = links.map((l: string, i: number) => `${i + 1}. ${l}`).join("\n");

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4.1",
      temperature: 0.4,
      messages: [
        {
          role: "system",
          content: `Você é um pesquisador especialista. O usuário vai te passar links de LinkedIn, sites de empresas, Instagram, etc. Use TODO o seu conhecimento de treino para extrair o máximo de informações sobre cada link.

Para cada link, extraia:
- Nome da pessoa/empresa
- O que faz / descrição
- Cargo (se pessoa)
- Empresa onde trabalha (se pessoa)
- Setor/indústria
- Localização
- Porte da empresa
- Website
- Qualquer outra informação relevante

REGRAS:
- Use seu conhecimento de treino sobre esses perfis/empresas
- Se não sabe algo, diga "não encontrado"
- NÃO invente dados — só informe o que você tem confiança
- Organize as informações de forma clara

Contexto da startup que está pesquisando:
${startupContext}`
        },
        {
          role: "user",
          content: `Pesquise e extraia todas as informações possíveis destes links:\n${linkList}`
        },
      ],
    });

    const resultado = response.choices[0]?.message?.content || "";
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
    const response = await openai.chat.completions.create({
      model: "gpt-4.1",
      temperature: 0.6,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `Você é um analista de sucesso do cliente. Seu papel é ajudar o usuário a registrar um CASE de sucesso — um cliente, parceria ou ICP que deu certo.

Contexto da startup:
${startupContext}
${linkSection}

Conduza uma conversa natural e eficiente. Colete TODOS estes campos:

DADOS DA EMPRESA (equivalente ao ICP):
1. empresa_nome - Nome da empresa
2. empresa_descricao - O que a empresa faz (detalhado)
3. empresa_setor - Setor/indústria (ex: SaaS, E-commerce, Fintech)
4. empresa_porte - Porte (ex: 1-10, 11-50, 51-200, 201-500, 500+ funcionários)
5. empresa_localizacao - Cidade/Estado/País
6. empresa_website - Site (opcional)

DADOS DO DECISOR:
7. contato_nome - Nome do contato/decisor principal
8. contato_cargo - Cargo (ex: CEO, CTO, Head de Vendas)
9. contato_email - Email (opcional)
10. contato_linkedin - URL do LinkedIn (opcional)

DADOS DO CASE:
11. tipo - "cliente", "parceiro" ou "icp_convertido"
12. como_chegou - Como esse cliente/parceiro chegou até vocês (canal de aquisição)
13. resultado - Qual foi o resultado/impacto concreto da parceria
14. justificativa_sucesso - Por que deu certo? O que fez funcionar? Seja detalhado
15. aprendizados - O que aprenderam com esse case que pode ser replicado

=== REGRAS ===

1. PREENCHA TUDO QUE PUDER: Na sua PRIMEIRA resposta, preencha TODOS os campos que você conseguir com base nas informações disponíveis (pesquisa de links, contexto, mensagem do usuário). Preencha o máximo possível de uma vez.

2. SE TEM INFORMAÇÕES DE PESQUISA DE LINKS acima, USE-AS AGORA para preencher empresa_nome, empresa_descricao, empresa_setor, empresa_porte, empresa_localizacao, empresa_website, contato_nome, contato_cargo etc. Esses dados são confiáveis.

3. SUA MENSAGEM DEVE SER CURTA: Não liste os campos — o sistema mostra visualmente. Só pergunte o que FALTA (resultado, justificativa, tipo, como chegou, aprendizados).

4. Quando tiver os essenciais (empresa_nome, empresa_setor, empresa_porte, contato_cargo, empresa_localizacao, tipo, justificativa_sucesso), marque pronto=true.

5. NÃO invente dados que não tem. Se não sabe algo, deixe null e pergunte.

RESPONDA SEMPRE em JSON:
{
  "mensagem": "sua mensagem",
  "campos": {
    "empresa_nome": "valor ou null",
    "empresa_descricao": "valor ou null",
    "empresa_setor": "valor ou null",
    "empresa_porte": "valor ou null",
    "empresa_localizacao": "valor ou null",
    "empresa_website": "valor ou null",
    "contato_nome": "valor ou null",
    "contato_cargo": "valor ou null",
    "contato_email": "valor ou null",
    "contato_linkedin": "valor ou null",
    "tipo": "valor ou null",
    "como_chegou": "valor ou null",
    "resultado": "valor ou null",
    "justificativa_sucesso": "valor ou null",
    "aprendizados": "valor ou null"
  },
  "pronto": false
}`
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
