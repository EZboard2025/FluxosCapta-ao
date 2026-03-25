import { supabase } from "./supabase.js";

export async function getStartupContext(): Promise<string> {
  const [linksRes, anotacoesRes, arquivosRes] = await Promise.all([
    supabase.from("links").select("*").order("created_at", { ascending: false }),
    supabase.from("anotacoes").select("*").order("created_at", { ascending: false }),
    supabase.from("arquivos").select("*").order("created_at", { ascending: false }),
  ]);

  const sections: string[] = [];

  sections.push("=== INFORMAÇÕES DA STARTUP ===\n");

  // Anotações (textos escritos pelo usuário sobre a startup)
  const anotacoes = anotacoesRes.data || [];
  if (anotacoes.length > 0) {
    sections.push("## Descrições e Anotações:");
    for (const a of anotacoes) {
      sections.push(`### ${a.titulo}\n${a.conteudo}\n`);
    }
  }

  // Links
  const links = linksRes.data || [];
  if (links.length > 0) {
    sections.push("## Links Relevantes:");
    for (const l of links) {
      sections.push(`- ${l.titulo}: ${l.url}${l.descricao ? ` (${l.descricao})` : ""}`);
    }
    sections.push("");
  }

  // Arquivos (nome + URL para referência)
  const arquivos = arquivosRes.data || [];
  if (arquivos.length > 0) {
    sections.push("## Arquivos de Referência:");
    for (const a of arquivos) {
      sections.push(`- ${a.nome} (${a.tipo || "arquivo"}) — ${a.url}`);
    }
    sections.push("");
  }

  if (anotacoes.length === 0 && links.length === 0 && arquivos.length === 0) {
    sections.push("Nenhuma informação sobre a startup foi cadastrada ainda no hub de configuração.");
  }

  return sections.join("\n");
}
