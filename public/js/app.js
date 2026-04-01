document.addEventListener("DOMContentLoaded", () => {
  // ========== NAVIGATION ==========
  const pages = {
    home: { title: "Olá, Arthur", subtitle: "Plataforma de Captação" },
    "pesquisa-icp": { title: "Pesquisa de ICPs", subtitle: "Defina e pesquise seus perfis de cliente ideal" },
    leads: { title: "Leads", subtitle: "Todos os leads captados" },
    cases: { title: "Cases de Sucesso", subtitle: "Registre clientes e parcerias que deram certo" },
    config: { title: "Configurações", subtitle: "Base de conhecimento da sua startup" },
  };

  function navigateTo(pageId) {
    document.querySelectorAll(".page").forEach((p) => (p.style.display = "none"));
    const target = document.getElementById("page-" + pageId);
    if (target) target.style.display = "flex";

    const pageConfig = pages[pageId];
    if (pageConfig) {
      document.getElementById("page-title").textContent = pageConfig.title;
      document.getElementById("page-subtitle").textContent = pageConfig.subtitle;
    }

    document.querySelectorAll(".nav-item").forEach((item) => item.classList.remove("active"));
    const activeNav = document.querySelector(`.nav-item[data-page="${pageId}"]`);
    if (activeNav) activeNav.classList.add("active");

    if (pageId === "config") loadConfigData();
    if (pageId === "pesquisa-icp") loadPesquisas();
    if (pageId === "home") loadHomeLeads();
    if (pageId === "cases") loadCases();
    if (pageId === "leads") loadAllLeads();
  }

  document.querySelectorAll("[data-page]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      navigateTo(el.dataset.page);
    });
  });

  // Load home data on start
  loadHomeLeads();

  // ========== CONFIG TABS ==========
  document.querySelectorAll(".config-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".config-tab").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      document.querySelectorAll(".config-panel").forEach((p) => (p.style.display = "none"));
      document.getElementById("tab-" + tab.dataset.tab).style.display = "block";
    });
  });

  // ========== HELPERS ==========
  const trashIcon = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`;

  function formatDate(dateStr) {
    return new Date(dateStr).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
  }

  function formatSize(bytes) {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1048576) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / 1048576).toFixed(1) + " MB";
  }

  function escapeHtml(str) {
    if (!str) return "";
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function isUrl(str) {
    if (!str) return false;
    return str.startsWith("http://") || str.startsWith("https://") || str.startsWith("www.");
  }

  function safeUrl(str) {
    if (!str) return "";
    if (str.startsWith("www.")) return "https://" + str;
    return str;
  }

  // ========== CONFIG: LINKS ==========
  async function loadConfigData() { loadLinks(); loadArquivos(); loadAnotacoes(); }

  async function loadLinks() {
    const res = await fetch("/api/links");
    const links = await res.json();
    const container = document.getElementById("lista-links");
    if (!links.length) { container.innerHTML = `<p style="color:#9CA3AF;font-size:13px;padding:16px 0;">Nenhum link adicionado ainda.</p>`; return; }
    container.innerHTML = links.map((l) => `
      <div class="config-item">
        <div class="config-item-icon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg></div>
        <div class="config-item-info"><h4>${escapeHtml(l.titulo)}</h4><a href="${escapeHtml(l.url)}" target="_blank">${escapeHtml(l.url)}</a>${l.descricao ? `<p>${escapeHtml(l.descricao)}</p>` : ""}</div>
        <button class="btn-delete" onclick="deleteLink('${l.id}')">${trashIcon}</button>
      </div>`).join("");
  }

  document.getElementById("form-link").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    await fetch("/api/links", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ titulo: form.titulo.value, url: form.url.value, descricao: form.descricao.value || null }) });
    form.reset(); loadLinks();
  });
  window.deleteLink = async (id) => { await fetch(`/api/links/${id}`, { method: "DELETE" }); loadLinks(); };

  // ========== CONFIG: ARQUIVOS ==========
  const fileInput = document.getElementById("file-input");
  const dropArea = document.getElementById("file-drop-area");
  const fileNameDisplay = document.getElementById("file-name-display");
  const btnUpload = document.getElementById("btn-upload");

  dropArea.addEventListener("click", () => fileInput.click());
  dropArea.addEventListener("dragover", (e) => { e.preventDefault(); dropArea.classList.add("drag-over"); });
  dropArea.addEventListener("dragleave", () => dropArea.classList.remove("drag-over"));
  dropArea.addEventListener("drop", (e) => {
    e.preventDefault(); dropArea.classList.remove("drag-over");
    if (e.dataTransfer.files.length) { fileInput.files = e.dataTransfer.files; fileNameDisplay.textContent = e.dataTransfer.files[0].name; btnUpload.disabled = false; }
  });
  fileInput.addEventListener("change", () => { if (fileInput.files.length) { fileNameDisplay.textContent = fileInput.files[0].name; btnUpload.disabled = false; } });

  document.getElementById("form-arquivo").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!fileInput.files.length) return;
    const formData = new FormData(); formData.append("file", fileInput.files[0]);
    btnUpload.disabled = true; btnUpload.textContent = "Enviando...";
    await fetch("/api/arquivos", { method: "POST", body: formData });
    fileInput.value = ""; fileNameDisplay.textContent = ""; btnUpload.textContent = "Enviar Arquivo"; loadArquivos();
  });

  async function loadArquivos() {
    const res = await fetch("/api/arquivos");
    const arquivos = await res.json();
    const container = document.getElementById("lista-arquivos");
    if (!arquivos.length) { container.innerHTML = `<p style="color:#9CA3AF;font-size:13px;padding:16px 0;">Nenhum arquivo enviado ainda.</p>`; return; }
    container.innerHTML = arquivos.map((a) => `
      <div class="config-item">
        <div class="config-item-icon blue"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg></div>
        <div class="config-item-info"><h4>${escapeHtml(a.nome)}</h4><p>${formatSize(a.tamanho)} &middot; ${formatDate(a.created_at)}</p><a href="${a.url}" target="_blank">Abrir arquivo</a></div>
        <button class="btn-delete" onclick="deleteArquivo('${a.id}')">${trashIcon}</button>
      </div>`).join("");
  }
  window.deleteArquivo = async (id) => { await fetch(`/api/arquivos/${id}`, { method: "DELETE" }); loadArquivos(); };

  // ========== CONFIG: ANOTAÇÕES ==========
  async function loadAnotacoes() {
    const res = await fetch("/api/anotacoes");
    const anotacoes = await res.json();
    const container = document.getElementById("lista-anotacoes");
    if (!anotacoes.length) { container.innerHTML = `<p style="color:#9CA3AF;font-size:13px;padding:16px 0;">Nenhuma anotação ainda.</p>`; return; }
    container.innerHTML = anotacoes.map((a) => `
      <div class="config-item">
        <div class="config-item-icon purple"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></div>
        <div class="config-item-info"><h4>${escapeHtml(a.titulo)}</h4><p>${escapeHtml(a.conteudo.length > 100 ? a.conteudo.substring(0, 100) + "..." : a.conteudo)}</p></div>
        <button class="btn-delete" onclick="deleteAnotacao('${a.id}')">${trashIcon}</button>
      </div>`).join("");
  }

  document.getElementById("form-anotacao").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    await fetch("/api/anotacoes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ titulo: form.titulo.value, conteudo: form.conteudo.value }) });
    form.reset(); loadAnotacoes();
  });
  window.deleteAnotacao = async (id) => { await fetch(`/api/anotacoes/${id}`, { method: "DELETE" }); loadAnotacoes(); };

  // ========== HOME: PESQUISAS COM LEADS ==========
  async function loadHomeLeads() {
    try {
      const [leadsRes, pesquisasRes] = await Promise.all([
        fetch("/api/icp/leads"),
        fetch("/api/icp/pesquisas"),
      ]);
      const allLeads = await leadsRes.json();
      const allPesquisas = await pesquisasRes.json();

      document.getElementById("leads-count").textContent = allLeads.length;
      const concluidas = allPesquisas.filter(p => p.status === "concluida");
      document.getElementById("pesquisas-count").textContent = concluidas.length;

      const container = document.getElementById("home-pesquisas-grid");
      const emptyState = document.getElementById("home-empty-state");

      if (!concluidas.length) { if (emptyState) emptyState.style.display = "block"; return; }
      if (emptyState) emptyState.style.display = "none";

      // Agrupar leads por pesquisa
      const leadsByPesquisa = {};
      for (const l of allLeads) {
        if (!leadsByPesquisa[l.pesquisa_id]) leadsByPesquisa[l.pesquisa_id] = [];
        leadsByPesquisa[l.pesquisa_id].push(l);
      }

      container.innerHTML = concluidas.map((p) => {
        const leads = leadsByPesquisa[p.id] || [];
        const perfilNome = p.icp_perfis?.nome || "Pesquisa";
        const avgScore = leads.length > 0 ? Math.round(leads.reduce((s, l) => s + (l.score || 0), 0) / leads.length) : 0;
        const topLeads = leads.slice(0, 3);

        return `
        <div class="home-pesquisa-card" onclick="openLeadsModal('${p.id}')">
          <div class="home-pesquisa-header">
            <div class="home-pesquisa-icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            </div>
            <div class="home-pesquisa-title">
              <strong>${escapeHtml(perfilNome)}</strong>
              <small>${escapeHtml(p.localizacao || "")} · ${formatDate(p.created_at)}</small>
            </div>
            <div class="home-pesquisa-badge">${leads.length} leads</div>
          </div>
          <div class="home-pesquisa-preview">
            ${topLeads.map(l => `
              <div class="home-lead-mini">
                <span class="home-lead-score" style="color:${(l.score||0) >= 70 ? 'var(--green-primary)' : 'var(--orange)'}">${l.score || 0}</span>
                <span class="home-lead-name">${escapeHtml(l.empresa_nome)}</span>
                <span class="home-lead-contact">${escapeHtml(l.contato_nome || "")}</span>
              </div>
            `).join("")}
            ${leads.length > 3 ? `<div class="home-lead-more">+${leads.length - 3} mais</div>` : ""}
          </div>
          <div class="home-pesquisa-footer">
            <span>Score médio: <strong>${avgScore}</strong></span>
            <span class="home-pesquisa-cta">Ver todos &rarr;</span>
          </div>
        </div>`;
      }).join("");
    } catch (e) { console.error("Erro ao carregar home:", e); }
  }

  // ========== MODAL DE LEADS ==========
  const leadsModalOverlay = document.getElementById("leads-modal-overlay");
  document.getElementById("leads-modal-close")?.addEventListener("click", () => leadsModalOverlay.style.display = "none");
  leadsModalOverlay?.addEventListener("click", (e) => { if (e.target === leadsModalOverlay) leadsModalOverlay.style.display = "none"; });

  window.openLeadsModal = async (pesquisaId) => {
    leadsModalOverlay.style.display = "block";
    leadsModalOverlay.scrollTop = 0;
    const modalBody = document.getElementById("leads-modal-body");
    modalBody.innerHTML = '<div style="text-align:center;padding:40px;color:var(--gray-400);">Carregando...</div>';

    const [pesquisaRes, leadsRes] = await Promise.all([
      fetch(`/api/icp/pesquisas/${pesquisaId}`),
      fetch(`/api/icp/pesquisas/${pesquisaId}/leads`),
    ]);
    const pesquisa = await pesquisaRes.json();
    const leads = await leadsRes.json();

    document.getElementById("leads-modal-title").textContent = pesquisa.icp_perfis?.nome || "Pesquisa";
    document.getElementById("leads-modal-subtitle").textContent = `${pesquisa.localizacao || ""} · ${leads.length} leads · ${formatDate(pesquisa.created_at)}`;

    modalBody.innerHTML = leads.map((l, i) => {
      const ini = (l.contato_nome || "?").split(" ").map(n => n[0]).slice(0, 2).join("").toUpperCase();
      const conf = l.confianca || "media";
      const confLabel = { alta: "Alta confiança", media: "Confiança média", baixa: "Dados estimados" };
      const confColor = { alta: "var(--green-primary)", media: "var(--orange)", baixa: "var(--red)" };
      return `
      <div class="lead-card" id="modal-lead-${i}">
        <div class="lead-card-header" onclick="toggleModalLead(${i})">
          <span class="lead-card-score" style="background:${(l.score||0) >= 70 ? 'var(--green-light)' : 'var(--orange-light)'};color:${(l.score||0) >= 70 ? 'var(--green-primary)' : 'var(--orange)'}">${l.score || 0}</span>
          <div class="lead-card-info">
            <strong>${escapeHtml(l.empresa_nome)}</strong>
            <small>${escapeHtml(l.empresa_setor || "")} ${l.empresa_localizacao ? "· " + escapeHtml(l.empresa_localizacao) : ""}</small>
          </div>
          <div class="lead-card-contact-mini">
            <span>${escapeHtml(l.contato_nome || "Não identificado")}</span>
            <small>${escapeHtml(l.contato_cargo || "")}</small>
          </div>
          <span style="font-size:11px;color:${confColor[conf]};font-weight:600;">${confLabel[conf] || ""}</span>
          <span class="lc-arrow" id="modal-arrow-${i}">&#9660;</span>
        </div>
        <div class="lead-card-body" id="modal-body-${i}" style="display:none;">
          <div class="lead-card-grid">
            <div class="lead-card-section">
              <div class="lc-section-title">Sobre a empresa</div>
              ${l.empresa_descricao ? `<p class="lead-card-desc">${escapeHtml(l.empresa_descricao)}</p>` : ""}
              <div class="lc-tags">
                ${l.empresa_setor ? `<span>${escapeHtml(l.empresa_setor)}</span>` : ""}
                ${l.empresa_porte ? `<span>${escapeHtml(l.empresa_porte)}</span>` : ""}
                ${l.empresa_num_funcionarios ? `<span>${escapeHtml(l.empresa_num_funcionarios)} func.</span>` : ""}
                ${l.empresa_localizacao ? `<span>${escapeHtml(l.empresa_localizacao)}</span>` : ""}
                ${l.empresa_fundacao ? `<span>Fundada: ${escapeHtml(l.empresa_fundacao)}</span>` : ""}
                ${l.empresa_receita_estimada && l.empresa_receita_estimada !== "desconhecido" ? `<span>${escapeHtml(l.empresa_receita_estimada)}</span>` : ""}
              </div>
              ${l.empresa_website && l.empresa_website !== "desconhecido" ? `<a href="${escapeHtml(l.empresa_website)}" target="_blank" class="lead-card-link">${escapeHtml(l.empresa_website.replace(/^https?:\/\//, ""))}</a>` : ""}
              ${l.empresa_desafios ? `<div class="lc-detail"><strong>Desafios:</strong> ${escapeHtml(l.empresa_desafios)}</div>` : ""}
              ${l.justificativa_icp ? `<div class="lc-justificativa"><strong>Por que é um bom ICP:</strong> ${escapeHtml(l.justificativa_icp)}</div>` : ""}
            </div>
            <div class="lead-card-section">
              <div class="lc-section-title">Decisor</div>
              ${l.contato_nome && l.contato_nome !== "Não identificado" ? `
              <div class="lc-contato">
                <div class="lc-avatar">${ini}</div>
                <div>
                  <div class="lc-contato-nome">${escapeHtml(l.contato_nome)}</div>
                  <div class="lc-contato-cargo">${escapeHtml(l.contato_cargo || "")}</div>
                </div>
              </div>
              ${l.contato_bio && l.contato_bio !== "Informação não disponível publicamente" ? `<div class="lc-detail"><strong>Bio:</strong> ${escapeHtml(l.contato_bio)}</div>` : ""}
              ${l.contato_interesses ? `<div class="lc-detail"><strong>Interesses:</strong> ${escapeHtml(l.contato_interesses)}</div>` : ""}
              <div class="lc-links">
                ${l.contato_linkedin && l.contato_linkedin !== "não encontrado" ? `<a href="${escapeHtml(l.contato_linkedin)}" target="_blank" class="lc-link lc-linkedin">LinkedIn</a>` : ""}
                ${l.contato_email ? `<a href="mailto:${escapeHtml(l.contato_email)}" class="lc-link lc-email">${escapeHtml(l.contato_email)}</a>` : ""}
                ${l.contato_instagram ? `<a href="https://instagram.com/${escapeHtml(l.contato_instagram.replace('@', ''))}" target="_blank" class="lc-link lc-insta">${escapeHtml(l.contato_instagram)}</a>` : ""}
              </div>` : `<p style="color:var(--gray-400);font-size:13px;">Decisor não identificado</p>`}

              <div class="lc-section-title" style="margin-top:16px;">Outreach</div>
              ${l.outreach_linkedin ? `<div class="lc-msg"><label>LinkedIn</label><pre>${escapeHtml(l.outreach_linkedin)}</pre><button onclick="copyMsg(this)">Copiar</button></div>` : ""}
              ${l.outreach_email ? `<div class="lc-msg"><label>Email</label><pre>${escapeHtml(l.outreach_email)}</pre><button onclick="copyMsg(this)">Copiar</button></div>` : ""}
              ${l.outreach_instagram ? `<div class="lc-msg"><label>Instagram</label><pre>${escapeHtml(l.outreach_instagram)}</pre><button onclick="copyMsg(this)">Copiar</button></div>` : ""}
            </div>
          </div>
          ${l.fontes ? `<div class="lc-fontes"><strong>Fontes:</strong> ${escapeHtml(l.fontes)}</div>` : ""}
        </div>
      </div>`;
    }).join("");
  };

  window.toggleModalLead = (i) => {
    const body = document.getElementById("modal-body-" + i);
    const arrow = document.getElementById("modal-arrow-" + i);
    if (body.style.display === "none") { body.style.display = "block"; arrow.innerHTML = "&#9650;"; }
    else { body.style.display = "none"; arrow.innerHTML = "&#9660;"; }
  };

  // ========== PERFIS ICP LIST ==========
  const statusLabels = { concluida: "Concluída", pesquisando: "Pesquisando...", deep_dive: "Aprofundando...", erro: "Erro", perfil_definido: "Pendente", localizacao_definida: "Pendente", keywords_geradas: "Keywords geradas", keywords_aprovadas: "Keywords aprovadas", buscas_concluidas: "Buscas concluídas", busca_parcial: "Busca parcial", debatendo: "Debatendo...", debate_concluido: "Debate concluído", selecao_aprovada: "Seleção aprovada" };

  async function loadPesquisas() {
    try {
      const res = await fetch("/api/icp/perfis");
      const perfis = await res.json();
      const container = document.getElementById("perfis-grid");
      const emptyState = document.getElementById("pesquisas-empty");

      // Also load pesquisas to count per perfil
      const pesRes = await fetch("/api/icp/pesquisas");
      const pesquisas = await pesRes.json();

      if (!perfis.length) { if (emptyState) emptyState.style.display = "block"; return; }
      if (emptyState) emptyState.style.display = "none";

      // Count pesquisas per perfil and get latest status
      const perfilStats = {};
      for (const p of pesquisas) {
        const pid = p.perfil_id;
        if (!perfilStats[pid]) perfilStats[pid] = { total: 0, concluidas: 0, leads: 0, latest: null };
        perfilStats[pid].total++;
        if (p.status === "concluida") perfilStats[pid].concluidas++;
        if (!perfilStats[pid].latest || new Date(p.created_at) > new Date(perfilStats[pid].latest.created_at)) {
          perfilStats[pid].latest = p;
        }
      }

      container.innerHTML = perfis.map((perfil) => {
        const stats = perfilStats[perfil.id] || { total: 0, concluidas: 0 };
        const tags = [perfil.industria, perfil.porte_empresa, perfil.cargo_alvo, perfil.localizacao].filter(Boolean);

        return `
        <div class="icp-card">
          <div class="icp-card-header">
            <div class="icp-card-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                <circle cx="9" cy="7" r="4"/>
                <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
                <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
              </svg>
            </div>
            <div class="icp-card-title">
              <strong>${escapeHtml(perfil.nome)}</strong>
              <small>${formatDate(perfil.created_at)}</small>
            </div>
            <div class="icp-card-menu">
              <button class="icp-card-menu-btn" onclick="event.stopPropagation();toggleIcpMenu('${perfil.id}')">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/></svg>
              </button>
              <div class="icp-card-dropdown" id="icp-menu-${perfil.id}" style="display:none;">
                <button onclick="editIcpPerfil('${perfil.id}')">Editar</button>
                <button onclick="deleteIcpPerfil('${perfil.id}')" class="danger">Apagar</button>
              </div>
            </div>
          </div>
          <div class="icp-card-tags">
            ${tags.map(t => `<span class="icp-tag">${escapeHtml(t)}</span>`).join("")}
          </div>
          ${perfil.objetivo ? `<p class="icp-card-objetivo">${escapeHtml(perfil.objetivo.length > 80 ? perfil.objetivo.substring(0, 80) + "..." : perfil.objetivo)}</p>` : ""}
          ${perfil.outros_criterios ? `<p class="icp-card-criterios">${escapeHtml(perfil.outros_criterios.length > 60 ? perfil.outros_criterios.substring(0, 60) + "..." : perfil.outros_criterios)}</p>` : ""}
          <div class="icp-card-stats">
            <span>${stats.total} pesquisa${stats.total !== 1 ? "s" : ""}</span>
            <span>${stats.concluidas} concluída${stats.concluidas !== 1 ? "s" : ""}</span>
          </div>
          <div class="icp-card-actions">
            <button class="btn-primary btn-sm-action" onclick="startPesquisaFromPerfil('${perfil.id}')">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              Nova Pesquisa
            </button>
            <button class="btn-secondary btn-sm-action" onclick="showPerfilPesquisas('${perfil.id}', '${escapeHtml(perfil.nome)}')">
              Ver Pesquisas (${stats.total})
            </button>
          </div>
        </div>`;
      }).join("");
    } catch (e) { console.error("Erro ao carregar perfis:", e); }
  }

  // Toggle menu dropdown
  window.toggleIcpMenu = (id) => {
    const menu = document.getElementById("icp-menu-" + id);
    // Close all others
    document.querySelectorAll(".icp-card-dropdown").forEach(m => { if (m.id !== "icp-menu-" + id) m.style.display = "none"; });
    menu.style.display = menu.style.display === "none" ? "block" : "none";
  };
  // Close menus on click outside
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".icp-card-menu")) {
      document.querySelectorAll(".icp-card-dropdown").forEach(m => m.style.display = "none");
    }
  });

  // Delete perfil
  window.deleteIcpPerfil = async (id) => {
    if (!confirm("Apagar este perfil de ICP? As pesquisas vinculadas serão mantidas.")) return;
    await fetch(`/api/icp/perfis/${id}`, { method: "DELETE" });
    loadPesquisas();
  };

  // Edit perfil — modal com campos editáveis
  const editOverlay = document.getElementById("edit-icp-overlay");

  window.editIcpPerfil = async (id) => {
    const res = await fetch(`/api/icp/perfis`);
    const perfis = await res.json();
    const perfil = perfis.find(p => p.id === id);
    if (!perfil) return;

    document.getElementById("edit-icp-id").value = perfil.id;
    document.getElementById("edit-icp-nome").value = perfil.nome || "";
    document.getElementById("edit-icp-industria").value = perfil.industria || "";
    document.getElementById("edit-icp-porte").value = perfil.porte_empresa || "";
    document.getElementById("edit-icp-cargo").value = perfil.cargo_alvo || "";
    document.getElementById("edit-icp-objetivo").value = perfil.objetivo || "";
    document.getElementById("edit-icp-localizacao").value = perfil.localizacao || "";
    document.getElementById("edit-icp-outros").value = perfil.outros_criterios || "";

    editOverlay.style.display = "flex";
  };

  document.getElementById("edit-icp-close").addEventListener("click", () => editOverlay.style.display = "none");
  document.getElementById("edit-icp-cancel").addEventListener("click", () => editOverlay.style.display = "none");
  editOverlay.addEventListener("click", (e) => { if (e.target === editOverlay) editOverlay.style.display = "none"; });

  document.getElementById("edit-icp-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("edit-icp-id").value;
    const body = {
      nome: document.getElementById("edit-icp-nome").value,
      industria: document.getElementById("edit-icp-industria").value,
      porte_empresa: document.getElementById("edit-icp-porte").value,
      cargo_alvo: document.getElementById("edit-icp-cargo").value,
      objetivo: document.getElementById("edit-icp-objetivo").value,
      localizacao: document.getElementById("edit-icp-localizacao").value,
      outros_criterios: document.getElementById("edit-icp-outros").value || null,
    };

    const btn = e.target.querySelector('[type="submit"]');
    btn.disabled = true; btn.textContent = "Salvando...";

    await fetch(`/api/icp/perfis/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    btn.disabled = false; btn.textContent = "Salvar";
    editOverlay.style.display = "none";
    loadPesquisas();
  });

  // Start pesquisa directly from a perfil card
  window.startPesquisaFromPerfil = async (perfilId) => {
    const res = await fetch(`/api/icp/perfis`);
    const perfis = await res.json();
    const perfil = perfis.find(p => p.id === perfilId);
    if (!perfil) return;

    // Abrir wizard sem iniciar chat
    overlay.style.display = "flex";
    document.querySelector(".wizard-modal").classList.remove("wide");
    currentStep = 1; currentPerfilId = perfil.id; currentPesquisaId = null;
    chatMessages = []; icpFields = {}; chatBusy = false;
    chatContainer.innerHTML = "";
    document.getElementById("btn-confirmar-icp").style.display = "none";
    resetPreview();

    // Preencher preview
    const campos = { nome: perfil.nome, industria: perfil.industria, porte_empresa: perfil.porte_empresa, cargo_alvo: perfil.cargo_alvo, objetivo: perfil.objetivo, outros_criterios: perfil.outros_criterios, localizacao: perfil.localizacao };
    for (const [key, val] of Object.entries(campos)) {
      if (val) {
        const el = document.querySelector(`.icp-value[data-field="${key}"]`);
        if (el) { el.textContent = val; el.classList.add("filled"); }
        icpFields[key] = val;
      }
    }

    if (perfil.localizacao) {
      // Tem localização — ir direto pra keywords (Step 2)
      goToStep(2);
      // Mostrar loading temporário no grid de keywords
      document.getElementById("keywords-grid").innerHTML = '<div style="text-align:center;padding:40px;color:var(--gray-400);">Gerando palavras-chave...</div>';
      document.getElementById("criterios-list").innerHTML = "";

      const nomePesquisa = prompt("Dê um nome para esta pesquisa:", `${perfil.nome || "Pesquisa"} — ${perfil.localizacao || ""}`);
      if (!nomePesquisa) return;
      const pesquisaRes = await fetch("/api/icp/pesquisas", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ perfil_id: currentPerfilId, localizacao: perfil.localizacao, nome: nomePesquisa }),
      });
      const pesquisa = await pesquisaRes.json();
      currentPesquisaId = pesquisa.id;
      try {
        const kwRes = await fetch(`/api/icp/pesquisas/${currentPesquisaId}/gerar-keywords`, { method: "POST" });
        if (!kwRes.ok) { const txt = await kwRes.text(); throw new Error(`Servidor retornou ${kwRes.status}`); }
        const kwData = await kwRes.json();
        if (kwData.error) throw new Error(kwData.error);
        renderKeywordsUI(kwData.keyword_sets, kwData.criterios); enableAprovarBtn();
      } catch (err) {
        document.getElementById("keywords-grid").innerHTML = `<div style="text-align:center;padding:40px;color:var(--red);">Erro: ${err.message}</div>`;
      }
    } else {
      // Sem localização — abrir no Step 1 com chat perguntando
      goToStep(1);
      addBubble(`Perfil "${perfil.nome}" carregado! Onde devo pesquisar esses ICPs? (cidade, estado ou país)`, "ai");
      icpFields._waitingLocation = true;
      document.getElementById("btn-confirmar-icp").style.display = "none";
    }
  };

  // Show pesquisas for a specific perfil
  window.showPerfilPesquisas = async (perfilId, perfilName) => {
    document.getElementById("perfil-pesquisas-card").style.display = "block";
    document.getElementById("perfil-pesquisas-title").textContent = `Pesquisas — ${perfilName}`;

    const res = await fetch("/api/icp/pesquisas");
    const allPesquisas = await res.json();
    const pesquisas = allPesquisas.filter(p => p.perfil_id === perfilId);
    const container = document.getElementById("perfil-pesquisas-list");

    if (!pesquisas.length) {
      container.innerHTML = '<p style="color:var(--gray-400);font-size:13px;padding:16px 0;">Nenhuma pesquisa realizada com este perfil.</p>';
      return;
    }

    container.innerHTML = pesquisas.map((p) => `
      <div class="pesquisa-card" style="display:flex;align-items:center;">
        <div style="flex:1;cursor:pointer;" onclick="viewPesquisa('${p.id}', '${p.status}')">
          <div style="display:flex;align-items:center;gap:8px;">
            <div class="pesquisa-status ${p.status}"></div>
            <div class="pesquisa-info">
              <h4>${escapeHtml(p.nome || p.localizacao || "Sem nome")}</h4>
              <p>${escapeHtml(p.localizacao || "")} — ${formatDate(p.created_at)}</p>
            </div>
          </div>
        </div>
        <span class="pesquisa-badge ${p.status}" style="margin-right:8px;">${statusLabels[p.status] || p.status}</span>
        <button onclick="event.stopPropagation();deletePesquisa('${p.id}','${perfilId}')" style="background:none;border:none;cursor:pointer;color:#ef4444;font-size:16px;padding:4px 8px;" title="Apagar pesquisa">&times;</button>
      </div>`).join("");

    // Scroll to it
    document.getElementById("perfil-pesquisas-card").scrollIntoView({ behavior: "smooth" });
  };

  document.getElementById("btn-voltar-perfis")?.addEventListener("click", () => {
    document.getElementById("perfil-pesquisas-card").style.display = "none";
  });

  window.deletePesquisa = async (pesquisaId, perfilId) => {
    if (!confirm("Apagar esta pesquisa e todos os leads dela?")) return;
    await fetch(`/api/icp/pesquisas/${pesquisaId}`, { method: "DELETE" });
    loadPesquisas();
    if (perfilId) loadPerfilPesquisas(perfilId, "");
  };

  window.viewPesquisa = async (id, status) => {
    if (status === "concluida") {
      openWizard(); currentPesquisaId = id; goToStep(5); loadWizardResults(id);
    } else if (status === "debate_concluido") {
      openWizard(); currentPesquisaId = id;
      const res = await fetch(`/api/icp/pesquisas/${id}/status`);
      const data = await res.json();
      goToStep(4); renderDebateResults(data.debate_resultado);
    } else if (["pesquisando", "buscas_concluidas", "busca_parcial", "debatendo", "deep_dive", "selecao_aprovada"].includes(status)) {
      openWizard(); currentPesquisaId = id; goToStep(3); startPolling(id);
    } else if (status === "keywords_geradas") {
      openWizard(); currentPesquisaId = id;
      const res = await fetch(`/api/icp/pesquisas/${id}/status`);
      const data = await res.json();
      goToStep(2); renderKeywordsUI(data.keyword_sets, data.criterios_icp);
    }
  };

  // ========== WIZARD ==========
  let currentStep = 1;
  let currentPerfilId = null;
  let currentPesquisaId = null;
  let pollingInterval = null;
  let chatMessages = [];
  let icpFields = {};
  let chatBusy = false;
  let currentKeywordSets = null;
  let currentCriterios = null;

  const overlay = document.getElementById("wizard-overlay");
  const chatInput = document.getElementById("chat-input");
  const chatSend = document.getElementById("chat-send");
  const chatContainer = document.getElementById("chat-messages");
  const chatTyping = document.getElementById("chat-typing");

  function openWizard() {
    overlay.style.display = "flex";
    document.querySelector(".wizard-modal").classList.remove("wide");
    currentStep = 1; currentPerfilId = null; currentPesquisaId = null;
    chatMessages = []; icpFields = {}; chatBusy = false;
    chatContainer.innerHTML = "";
    document.getElementById("btn-confirmar-icp").style.display = "none";
    document.getElementById("btn-aprovar-keywords").disabled = true;
    resetPreview();
    goToStep(1);
    loadSavedProfiles().then(() => startChat());
  }

  let _savedPerfis = [];
  async function loadSavedProfiles() {
    const bar = document.getElementById("saved-profiles-bar");
    const select = document.getElementById("perfil-salvo");
    try {
      const res = await fetch("/api/icp/perfis");
      _savedPerfis = await res.json();
      if (_savedPerfis.length === 0) {
        bar.style.display = "none";
        return;
      }
      bar.style.display = "flex";
      select.innerHTML = `<option value="">-- Criar novo via chat --</option>` +
        _savedPerfis.map((p, i) => `<option value="${i}">${escapeHtml(p.nome)} (${escapeHtml(p.industria || "")})</option>`).join("");
    } catch (e) {
      console.error("Erro ao carregar perfis:", e);
      bar.style.display = "none";
    }
  }

  document.getElementById("perfil-salvo").addEventListener("change", (e) => {
    const option = e.target.selectedOptions[0];
    if (option.value === "") { return; }
    const perfil = _savedPerfis[parseInt(option.value)];
    const campos = {
      nome: perfil.nome, industria: perfil.industria, porte_empresa: perfil.porte_empresa,
      cargo_alvo: perfil.cargo_alvo, objetivo: perfil.objetivo,
      outros_criterios: perfil.outros_criterios, localizacao: perfil.localizacao
    };
    for (const [key, val] of Object.entries(campos)) {
      if (val) {
        const el = document.querySelector(`.icp-value[data-field="${key}"]`);
        if (el) { el.textContent = val; el.classList.add("filled"); }
        icpFields[key] = val;
      }
    }
    currentPerfilId = perfil.id;
    chatContainer.innerHTML = "";

    if (perfil.localizacao) {
      // Tem localização salva — pode iniciar direto
      addBubble(`Perfil "${perfil.nome}" carregado com localização: ${perfil.localizacao}. Quer iniciar a pesquisa ou mudar algo?`, "ai");
      document.getElementById("btn-confirmar-icp").style.display = "flex";
    } else {
      addBubble(`Perfil "${perfil.nome}" carregado! Agora me diz: onde devo pesquisar esses ICPs? (cidade, estado ou país)`, "ai");
      icpFields._waitingLocation = true;
    }
    chatInput.focus();
  });

  let pesquisaEmAndamento = false;

  function closeWizard() {
    if (pesquisaEmAndamento) {
      if (!confirm("Tem uma pesquisa em andamento! Se fechar, ela será cancelada. Fechar mesmo assim?")) return;
    }
    // Se tem pesquisa não concluída, apagar
    if (currentPesquisaId && currentStep < 5) {
      fetch(`/api/icp/pesquisas/${currentPesquisaId}`, { method: "DELETE" }).catch(() => {});
    }
    overlay.style.display = "none";
    pesquisaEmAndamento = false;
    if (pollingInterval) { clearInterval(pollingInterval); pollingInterval = null; }
    loadPesquisas(); loadHomeLeads();
  }

  function goToStep(step) {
    currentStep = step;
    document.querySelectorAll(".wizard-step").forEach((s) => s.classList.remove("active"));
    const target = document.getElementById("wizard-step-" + step);
    if (target) target.classList.add("active");
    document.querySelectorAll(".step-dot").forEach((dot) => {
      const d = parseInt(dot.dataset.step);
      dot.classList.remove("active", "completed");
      if (d === step) dot.classList.add("active");
      else if (d < step) { dot.classList.add("completed"); dot.innerHTML = "&#10003;"; }
      else dot.textContent = d;
    });
    document.querySelectorAll(".step-line").forEach((line, i) => {
      line.classList.toggle("completed", i < step - 1);
    });
    // Bloquear botão de aprovar ao entrar no step 2
    if (step === 2) {
      document.getElementById("btn-aprovar-keywords").disabled = true;
    }
  }

  // Buttons
  document.getElementById("btn-nova-pesquisa").addEventListener("click", openWizard);
  document.getElementById("btn-iniciar-pesquisa")?.addEventListener("click", openWizard);
  document.getElementById("wizard-close").addEventListener("click", closeWizard);
  overlay.addEventListener("click", (e) => { if (e.target === overlay) closeWizard(); });
  document.getElementById("wizard-finish").addEventListener("click", closeWizard);

  // ========== CHAT ==========
  function addBubble(text, type) {
    const div = document.createElement("div");
    div.className = `chat-bubble ${type}`;
    div.textContent = text;
    chatContainer.appendChild(div);
    chatContainer.scrollTop = chatContainer.scrollHeight;
  }

  function resetPreview() {
    document.querySelectorAll(".icp-value").forEach((el) => {
      el.textContent = "—"; el.classList.remove("filled");
    });
    document.querySelectorAll(".icp-field").forEach((el) => el.classList.remove("just-filled"));
  }

  function updatePreview(campos) {
    if (!campos) return;
    const fieldMap = { nome: "nome", industria: "industria", porte_empresa: "porte_empresa", cargo_alvo: "cargo_alvo", objetivo: "objetivo", outros_criterios: "outros_criterios", localizacao: "localizacao" };
    for (const [key, val] of Object.entries(campos)) {
      if (val && val !== "null") {
        const el = document.querySelector(`.icp-value[data-field="${key}"]`);
        if (el && el.textContent !== val) {
          el.textContent = val;
          el.classList.add("filled");
          // Flash animation
          const parent = el.closest(".icp-field");
          parent.classList.add("just-filled");
          setTimeout(() => parent.classList.remove("just-filled"), 1500);
        }
        icpFields[key] = val;
      }
    }
  }

  async function startChat() {
    chatMessages = [{ role: "user", content: "Olá, quero definir um novo perfil de ICP para pesquisa de leads." }];
    chatTyping.style.display = "block";
    chatContainer.scrollTop = chatContainer.scrollHeight;

    try {
      const res = await fetch("/api/icp/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: chatMessages }),
      });
      if (!res.ok) throw new Error("API error");
      const data = await res.json();
      chatTyping.style.display = "none";
      if (data.mensagem) {
        chatMessages.push({ role: "assistant", content: data.mensagem });
        addBubble(data.mensagem, "ai");
        updatePreview(data.campos);
      } else {
        addBubble("Olá! Me conta: que tipo de empresa você quer prospectar?", "ai");
      }
    } catch (e) {
      console.error("Erro no startChat:", e);
      chatTyping.style.display = "none";
      addBubble("Olá! Me conta: que tipo de empresa você quer prospectar?", "ai");
    }
  }

  async function sendChatMessage() {
    const text = chatInput.value.trim();
    if (!text || chatBusy) return;

    chatBusy = true;
    chatInput.value = "";
    chatInput.style.height = "auto";
    chatSend.disabled = true;
    addBubble(text, "user");

    // Se está usando perfil salvo e esperando localização
    if (icpFields._waitingLocation && currentPerfilId) {
      icpFields.localizacao = text;
      const el = document.querySelector('.icp-value[data-field="localizacao"]');
      if (el) { el.textContent = text; el.classList.add("filled"); }
      const nomePesquisa = prompt("Dê um nome para esta pesquisa:", `${icpFields.nome || "Pesquisa"} — ${text}`);
      if (!nomePesquisa) return;
      addBubble("Perfeito! Gerando palavras-chave...", "ai");

      const pesquisaRes = await fetch("/api/icp/pesquisas", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ perfil_id: currentPerfilId, localizacao: text, nome: nomePesquisa }),
      });
      const pesquisa = await pesquisaRes.json();
      currentPesquisaId = pesquisa.id;

      try {
        const kwRes = await fetch(`/api/icp/pesquisas/${currentPesquisaId}/gerar-keywords`, { method: "POST" });
        if (!kwRes.ok) { const txt = await kwRes.text(); throw new Error(`Servidor retornou ${kwRes.status}: ${txt.substring(0, 100)}`); }
        const kwData = await kwRes.json();
        if (kwData.error) throw new Error(kwData.error);
        renderKeywordsUI(kwData.keyword_sets, kwData.criterios); enableAprovarBtn();
        goToStep(2);
      } catch (err) {
        addBubble("Erro ao gerar keywords: " + err.message, "ai");
      }
      chatBusy = false; chatSend.disabled = false;
      return;
    }

    chatMessages.push({ role: "user", content: text });
    chatTyping.style.display = "block";
    chatContainer.scrollTop = chatContainer.scrollHeight;

    try {
      const res = await fetch("/api/icp/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: chatMessages }),
      });
      const data = await res.json();
      chatTyping.style.display = "none";
      chatMessages.push({ role: "assistant", content: data.mensagem || "" });
      if (data.mensagem) addBubble(data.mensagem, "ai");
      if (data.campos) updatePreview(data.campos);

      if (data.pronto) {
        document.getElementById("btn-confirmar-icp").style.display = "flex";
      }
    } catch {
      chatTyping.style.display = "none";
      addBubble("Desculpe, tive um problema. Pode repetir?", "ai");
    }

    chatBusy = false;
    chatSend.disabled = false;
    chatInput.focus();
  }

  chatSend.addEventListener("click", sendChatMessage);
  chatInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendChatMessage(); }
  });
  chatInput.addEventListener("input", () => {
    chatInput.style.height = "auto";
    chatInput.style.height = Math.min(chatInput.scrollHeight, 120) + "px";
  });

  // Confirmar ICP → generate keywords (Step 1 → Step 2)
  document.getElementById("btn-confirmar-icp").addEventListener("click", async () => {
    const campos = icpFields;
    if (!campos.nome || !campos.industria || !campos.localizacao) {
      addBubble("Ainda faltam informações. Me conta mais!", "ai");
      return;
    }

    const btn = document.getElementById("btn-confirmar-icp");
    btn.disabled = true; btn.textContent = "Gerando keywords...";

    // Save profile if new
    if (!currentPerfilId) {
      const profileRes = await fetch("/api/icp/perfis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome: campos.nome, industria: campos.industria,
          porte_empresa: campos.porte_empresa || "Qualquer",
          cargo_alvo: campos.cargo_alvo || "Decisor",
          objetivo: campos.objetivo || "",
          outros_criterios: campos.outros_criterios || null,
          localizacao: campos.localizacao || null,
        }),
      });
      const perfil = await profileRes.json();
      currentPerfilId = perfil.id;
    }

    // Create pesquisa
    const nomePesquisa3 = prompt("Dê um nome para esta pesquisa:", `${campos.nome || "Pesquisa"} — ${campos.localizacao || ""}`);
    if (!nomePesquisa3) return;
    const pesquisaRes = await fetch("/api/icp/pesquisas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ perfil_id: currentPerfilId, localizacao: campos.localizacao, nome: nomePesquisa3 }),
    });
    const pesquisa = await pesquisaRes.json();
    currentPesquisaId = pesquisa.id;

    // Generate keywords
    try {
      const kwRes = await fetch(`/api/icp/pesquisas/${currentPesquisaId}/gerar-keywords`, { method: "POST" });
      const kwData = await kwRes.json();
      if (kwData.error) throw new Error(kwData.error);
      renderKeywordsUI(kwData.keyword_sets, kwData.criterios);
      goToStep(2);
    } catch (err) {
      addBubble("Erro ao gerar keywords: " + err.message, "ai");
    }
    btn.disabled = false; btn.textContent = "Gerar Keywords";
  });

  // ========== STEP 2: KEYWORDS + CRITÉRIOS UI ==========
  function renderKeywordsUI(keywordSets, criterios) {
    currentKeywordSets = keywordSets || {};
    currentCriterios = criterios || [];

    const grid = document.getElementById("keywords-grid");
    const setKeys = ["set_mercado", "set_dores", "set_tecnologia"];
    const colors = { set_mercado: "var(--green-primary)", set_dores: "var(--orange)", set_tecnologia: "var(--blue)" };

    grid.innerHTML = setKeys.map(key => {
      const set = currentKeywordSets[key] || { titulo: key, descricao: "", keywords: [] };
      return `
        <div class="keyword-card" data-set="${key}">
          <div class="keyword-card-header" style="border-left:3px solid ${colors[key]}">
            <strong>${escapeHtml(set.titulo)}</strong>
            <small>${escapeHtml(set.descricao)}</small>
          </div>
          <div class="keyword-chips" id="chips-${key}">
            ${(set.keywords || []).map((kw, i) => `
              <span class="keyword-chip">
                ${escapeHtml(kw)}
                <button class="chip-remove" onclick="removeKeyword('${key}', ${i})">x</button>
              </span>
            `).join("")}
          </div>
          <div class="keyword-add">
            <input type="text" placeholder="Adicionar keyword..." id="kw-input-${key}" onkeydown="if(event.key==='Enter'){addKeyword('${key}');event.preventDefault();}">
            <button class="btn-sm" onclick="addKeyword('${key}')">+</button>
          </div>
        </div>`;
    }).join("");

    // Render critérios
    const criteriosList = document.getElementById("criterios-list");
    criteriosList.innerHTML = currentCriterios.map((c, i) => `
      <div class="criterio-item" data-index="${i}">
        <label class="criterio-toggle">
          <input type="checkbox" ${c.obrigatorio ? "checked" : ""} onchange="toggleCriterio(${i})">
          <span class="criterio-badge ${c.obrigatorio ? 'obrigatorio' : 'desejavel'}">${c.obrigatorio ? "Obrigatório" : "Desejável"}</span>
        </label>
        <span class="criterio-text">${escapeHtml(c.criterio)}</span>
        <button class="chip-remove" onclick="removeCriterio(${i})">x</button>
      </div>
    `).join("");

    // Habilitar botão de aprovar
    const btnAprovar = document.getElementById("btn-aprovar-keywords");
    if (btnAprovar) { btnAprovar.disabled = false; btnAprovar.style.pointerEvents = "auto"; btnAprovar.style.opacity = "1"; }
  }

  function enableAprovarBtn() {
    const btn = document.getElementById("btn-aprovar-keywords");
    if (btn) { btn.disabled = false; btn.style.pointerEvents = "auto"; btn.style.opacity = "1"; }
  }

  window.removeKeyword = (setKey, index) => {
    currentKeywordSets[setKey].keywords.splice(index, 1);
    renderKeywordsUI(currentKeywordSets, currentCriterios);
  };

  window.addKeyword = (setKey) => {
    const input = document.getElementById(`kw-input-${setKey}`);
    const val = input.value.trim();
    if (!val) return;
    currentKeywordSets[setKey].keywords.push(val);
    renderKeywordsUI(currentKeywordSets, currentCriterios);
  };

  window.toggleCriterio = (index) => {
    currentCriterios[index].obrigatorio = !currentCriterios[index].obrigatorio;
    renderKeywordsUI(currentKeywordSets, currentCriterios);
  };

  window.removeCriterio = (index) => {
    currentCriterios.splice(index, 1);
    renderKeywordsUI(currentKeywordSets, currentCriterios);
  };

  document.getElementById("btn-add-criterio").addEventListener("click", () => {
    const input = document.getElementById("criterio-novo-input");
    const val = input.value.trim();
    if (!val) return;
    currentCriterios.push({ id: `c${currentCriterios.length + 1}`, criterio: val, obrigatorio: false });
    input.value = "";
    renderKeywordsUI(currentKeywordSets, currentCriterios);
  });

  document.getElementById("criterio-novo-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); document.getElementById("btn-add-criterio").click(); }
  });

  document.getElementById("btn-voltar-step1").addEventListener("click", () => goToStep(1));

  // Aprovar keywords → start triple search
  document.getElementById("btn-aprovar-keywords").addEventListener("click", async () => {
    const btn = document.getElementById("btn-aprovar-keywords");
    btn.disabled = true; btn.textContent = "Iniciando pesquisas...";

    await fetch(`/api/icp/pesquisas/${currentPesquisaId}/aprovar-keywords`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ keyword_sets: currentKeywordSets, criterios: currentCriterios, decisor_obrigatorio: document.getElementById("decisor-obrigatorio").checked }),
    });

    goToStep(3);
    await fetch(`/api/icp/pesquisas/${currentPesquisaId}/pesquisar`, { method: "POST" });
    startPolling(currentPesquisaId);

    btn.disabled = false; btn.textContent = "Aprovar e Pesquisar";
  });

  // ========== STEP 3: POLLING (Triple Search + Debate + Deep Dive) ==========
  const loadingMessages = [
    { status: "pesquisando", title: "Pesquisando com 3 IAs...", desc: "Cada IA pesquisa com um ângulo diferente usando as palavras-chave aprovadas", detail: "Executando pesquisas paralelas..." },
    { status: "busca_parcial", title: "Pesquisas parcialmente concluídas", desc: "Algumas buscas concluíram, continuando com os resultados disponíveis", detail: "Preparando para o debate..." },
    { status: "buscas_concluidas", title: "Buscas concluídas!", desc: "As 3 IAs terminaram. Iniciando o debate para selecionar os melhores ICPs...", detail: "Aguardando início do debate..." },
    { status: "debatendo", title: "IAs debatendo...", desc: "As IAs estão analisando e ranqueando todas as empresas encontradas", detail: "Avaliando critérios, scores e sinergia..." },
    { status: "debate_concluido", title: "Debate concluído!", desc: "As melhores empresas foram selecionadas. Revise a seleção.", detail: "" },
    { status: "selecao_aprovada", title: "Aprofundando pesquisa...", desc: "Investigando decisores e montando estratégias de abordagem", detail: "Buscando contatos, LinkedIn, emails..." },
    { status: "deep_dive", title: "Aprofundando pesquisa...", desc: "Investigando decisores e criando outreach personalizado", detail: "Buscando decisores, contatos e montando estratégias de abordagem..." },
  ];

  function resetStep3UI() {
    // Reset researcher cards
    document.querySelectorAll(".researcher-card").forEach(c => {
      c.style.display = "flex";
      const statusEl = c.querySelector(".researcher-status");
      const iconEl = c.querySelector(".researcher-icon");
      if (statusEl) { statusEl.textContent = "Pesquisando..."; statusEl.style.color = ""; }
      if (iconEl) iconEl.innerHTML = '<div class="loading-spinner small"></div>';
    });
    // Reset progress bar
    const barFill = document.getElementById("pipeline-bar-fill");
    const percentEl = document.getElementById("pipeline-percent");
    if (barFill) barFill.style.width = "0%";
    if (percentEl) percentEl.textContent = "0%";
    document.querySelectorAll(".pipeline-step").forEach(el => el.classList.remove("active", "completed"));
  }

  function startPolling(pesquisaId) {
    if (pollingInterval) clearInterval(pollingInterval);
    pesquisaEmAndamento = true;
    resetStep3UI();
    updateLoadingUI("pesquisando");
    pollingInterval = setInterval(async () => {
      try {
        const res = await fetch(`/api/icp/pesquisas/${pesquisaId}/status`);
        const data = await res.json();

        if (data.status === "concluida") {
          clearInterval(pollingInterval); pollingInterval = null;
          pesquisaEmAndamento = false;
          goToStep(5); loadWizardResults(pesquisaId);
        } else if (data.status === "debate_concluido") {
          clearInterval(pollingInterval); pollingInterval = null;
          pesquisaEmAndamento = false;
          goToStep(4); renderDebateResults(data.debate_resultado);
        } else if (data.status === "buscas_concluidas" || data.status === "busca_parcial") {
          updateLoadingUI(data.status);
          // Auto-trigger debate
          updateLoadingUI("debatendo");
          await fetch(`/api/icp/pesquisas/${pesquisaId}/debater`, { method: "POST" });
        } else if (data.status === "erro") {
          clearInterval(pollingInterval); pollingInterval = null;
          pesquisaEmAndamento = false;
          document.getElementById("loading-title").textContent = "Erro na pesquisa";
          document.getElementById("loading-desc").textContent = data.erro || "Ocorreu um erro. Tente novamente.";
          document.getElementById("loading-status").innerHTML = "";
        } else {
          updateLoadingUI(data.status);
          // Update researcher cards status
          updateResearcherCards(pesquisaId);
        }
      } catch { /* retry */ }
    }, 5000);
  }

  async function updateResearcherCards(pesquisaId) {
    try {
      const res = await fetch(`/api/icp/pesquisas/${pesquisaId}/buscas`);
      const buscas = await res.json();
      let completedCount = 0;
      for (const busca of buscas) {
        const card = document.querySelector(`.researcher-card[data-researcher="${busca.pesquisador}"]`);
        if (!card) continue;
        const statusEl = card.querySelector(".researcher-status");
        const iconEl = card.querySelector(".researcher-icon");
        if (busca.status === "concluida") {
          completedCount++;
          const count = (busca.empresas_encontradas || []).length;
          statusEl.textContent = `${count} empresas encontradas`;
          statusEl.style.color = "var(--green-primary)";
          iconEl.innerHTML = '<span style="color:var(--green-primary);font-size:20px;">&#10003;</span>';
        } else if (busca.status === "erro") {
          completedCount++;
          statusEl.textContent = "Erro";
          statusEl.style.color = "var(--red)";
          iconEl.innerHTML = '<span style="color:var(--red);font-size:20px;">&#10007;</span>';
        }
      }
      // Update progress bar based on researcher completion (5% → 15% per researcher → 45% max)
      if (completedCount > 0 && completedCount < 3) {
        const partialPercent = 5 + (completedCount * 13);
        const barFill = document.getElementById("pipeline-bar-fill");
        const percentEl = document.getElementById("pipeline-percent");
        if (barFill) barFill.style.width = partialPercent + "%";
        if (percentEl) percentEl.textContent = partialPercent + "%";
      }
    } catch { /* ignore */ }
  }

  // Progress mapping: status → { percent, pipelineStep }
  const progressMap = {
    pesquisando:       { percent: 15, step: "pesquisando" },
    busca_parcial:     { percent: 40, step: "pesquisando" },
    buscas_concluidas: { percent: 45, step: "debatendo" },
    debatendo:         { percent: 55, step: "debatendo" },
    debate_concluido:  { percent: 70, step: "selecionando" },
    selecao_aprovada:  { percent: 75, step: "deep_dive" },
    deep_dive:         { percent: 85, step: "deep_dive" },
    concluida:         { percent: 100, step: "concluida" },
  };

  function updateLoadingUI(status) {
    const msg = loadingMessages.find((m) => m.status === status) || loadingMessages[0];
    document.getElementById("loading-title").textContent = msg.title;
    document.getElementById("loading-desc").textContent = msg.desc;
    document.getElementById("loading-status-text").textContent = msg.detail;

    // Update progress bar
    const progress = progressMap[status] || { percent: 10, step: "pesquisando" };
    const barFill = document.getElementById("pipeline-bar-fill");
    const percentEl = document.getElementById("pipeline-percent");
    if (barFill) barFill.style.width = progress.percent + "%";
    if (percentEl) percentEl.textContent = progress.percent + "%";

    // Update pipeline step dots
    const pipelineOrder = ["pesquisando", "debatendo", "selecionando", "deep_dive", "concluida"];
    const currentIdx = pipelineOrder.indexOf(progress.step);
    document.querySelectorAll(".pipeline-step").forEach(el => {
      const stepName = el.dataset.pipeline;
      const stepIdx = pipelineOrder.indexOf(stepName);
      el.classList.remove("active", "completed");
      if (stepIdx < currentIdx) el.classList.add("completed");
      else if (stepIdx === currentIdx) el.classList.add("active");
    });
  }

  // ========== STEP 4: DEBATE RESULTS / SELEÇÃO ==========
  let debateEmpresas = [];

  function renderDebateResults(debateResult) {
    if (!debateResult) return;
    document.querySelector(".wizard-modal").classList.add("wide");
    debateEmpresas = debateResult.empresas_selecionadas || [];

    document.getElementById("debate-count").textContent = `${debateEmpresas.length} empresas selecionadas`;
    document.getElementById("debate-analise").textContent = debateResult.analise_geral || "";

    const container = document.getElementById("debate-empresas-list");
    container.innerHTML = debateEmpresas.map((e, i) => {
      const scores = e.scores || {};
      const total = e.score_total || 0;
      const scoreColor = total >= 70 ? "var(--green-primary)" : total >= 50 ? "var(--orange)" : "var(--red)";
      const pesquisadores = (e.origem_pesquisadores || []).map(p => {
        const labels = { pesquisador_a: "Conservador", pesquisador_b: "Inovador", pesquisador_c: "Especialista" };
        return labels[p] || p;
      }).join(", ");

      return `
        <div class="debate-empresa-card" data-index="${i}">
          <div class="debate-empresa-header">
            <label class="debate-checkbox">
              <input type="checkbox" checked data-empresa-idx="${i}">
            </label>
            <span class="debate-score" style="color:${scoreColor}">${total}</span>
            <div class="debate-empresa-info">
              <strong>${escapeHtml(e.nome)}</strong>
              <small>${escapeHtml(e.descricao || e.setor || "")}</small>
            </div>
            ${e.encontrada_por_multiplos ? '<span class="debate-badge multi">Multi</span>' : ''}
          </div>
          <div class="debate-empresa-details">
            <div class="debate-aderencia">${escapeHtml(e.resumo_aderencia || "")}</div>
            <div class="debate-scores-bar">
              <div class="score-bar-item"><span>Aderência</span><div class="score-bar"><div class="score-bar-fill" style="width:${(scores.aderencia_criterios || 0) / 30 * 100}%;background:var(--green-primary);"></div></div><small>${scores.aderencia_criterios || 0}/30</small></div>
              <div class="score-bar-item"><span>Fit ICP</span><div class="score-bar"><div class="score-bar-fill" style="width:${(scores.fit_icp || 0) / 20 * 100}%;background:var(--blue);"></div></div><small>${scores.fit_icp || 0}/20</small></div>
              <div class="score-bar-item"><span>Acessibilidade</span><div class="score-bar"><div class="score-bar-fill" style="width:${(scores.acessibilidade || 0) / 15 * 100}%;background:var(--orange);"></div></div><small>${scores.acessibilidade || 0}/15</small></div>
              <div class="score-bar-item"><span>Crescimento</span><div class="score-bar"><div class="score-bar-fill" style="width:${(scores.potencial_crescimento || 0) / 15 * 100}%;background:var(--purple);"></div></div><small>${scores.potencial_crescimento || 0}/15</small></div>
              <div class="score-bar-item"><span>Confiança</span><div class="score-bar"><div class="score-bar-fill" style="width:${(scores.confianca_dados || 0) / 10 * 100}%;background:var(--gray-400);"></div></div><small>${scores.confianca_dados || 0}/10</small></div>
              <div class="score-bar-item"><span>Sinergia</span><div class="score-bar"><div class="score-bar-fill" style="width:${(scores.sinergia_startup || 0) / 10 * 100}%;background:var(--green-primary);"></div></div><small>${scores.sinergia_startup || 0}/10</small></div>
            </div>
            <div class="debate-meta">
              <span class="debate-badge">${pesquisadores}</span>
              ${e.justificativa_selecao ? `<small>${escapeHtml(e.justificativa_selecao)}</small>` : ""}
            </div>
          </div>
        </div>`;
    }).join("");
  }

  // Aprovar seleção → deep dive
  document.getElementById("btn-aprovar-selecao").addEventListener("click", async () => {
    const checkboxes = document.querySelectorAll("#debate-empresas-list input[type=checkbox]:checked");
    const selectedIndices = Array.from(checkboxes).map(cb => parseInt(cb.dataset.empresaIdx));
    const selected = selectedIndices.map(i => debateEmpresas[i]);

    if (selected.length === 0) { alert("Selecione pelo menos uma empresa."); return; }

    const btn = document.getElementById("btn-aprovar-selecao");
    btn.disabled = true; btn.textContent = "Iniciando deep dive...";

    await fetch(`/api/icp/pesquisas/${currentPesquisaId}/aprovar-selecao`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ empresas_selecionadas: selected }),
    });

    goToStep(3);
    // Reset researcher cards for deep dive loading
    document.getElementById("loading-title").textContent = "Aprofundando pesquisa...";
    document.getElementById("loading-desc").textContent = `Investigando decisores de ${selected.length} empresas selecionadas`;
    document.getElementById("loading-status-text").textContent = "Buscando contatos, LinkedIn, emails e criando outreach...";
    document.querySelectorAll(".researcher-card").forEach(c => c.style.display = "none");

    await fetch(`/api/icp/pesquisas/${currentPesquisaId}/deep-dive`, { method: "POST" });
    startPolling(currentPesquisaId);

    btn.disabled = false; btn.textContent = "Aprofundar Selecionadas";
  });

  // ========== STEP 5: RESULTS ==========
  async function loadWizardResults(pesquisaId) {
    document.querySelector(".wizard-modal").classList.add("wide");

    const res = await fetch(`/api/icp/pesquisas/${pesquisaId}/leads`);
    const leads = await res.json();
    document.getElementById("results-count").textContent = `${leads.length} leads encontrados`;
    const container = document.getElementById("wizard-leads-list");

    container.innerHTML = leads.map((l, i) => {
      const ini = (l.contato_nome || "?").split(" ").map(n => n[0]).slice(0, 2).join("").toUpperCase();
      const conf = l.confianca || "media";
      const confLabel = { alta: "Alta confiança", media: "Confiança média", baixa: "Dados estimados" };
      const confColor = { alta: "var(--green-primary)", media: "var(--orange)", baixa: "var(--red)" };
      return `
      <div class="lc" id="lead-${i}">
        <div class="lc-header" onclick="toggleLead(${i})">
          <span class="lc-score">${l.score || 0}</span>
          <div class="lc-title">
            <strong>${escapeHtml(l.empresa_nome)}</strong>
            <small>${escapeHtml(l.empresa_descricao || "")}</small>
          </div>
          <span style="font-size:11px;color:${confColor[conf] || confColor.media};font-weight:600;flex-shrink:0;">${confLabel[conf] || ""}</span>
          <span class="lc-arrow" id="arrow-${i}">&#9660;</span>
        </div>
        <div class="lc-body" id="body-${i}" style="display:none;">

          <div class="lc-section-title">Sobre a empresa</div>
          <div class="lc-tags">
            ${l.empresa_setor ? `<span>${escapeHtml(l.empresa_setor)}</span>` : ""}
            ${l.empresa_porte ? `<span>${escapeHtml(l.empresa_porte)}</span>` : ""}
            ${l.empresa_num_funcionarios ? `<span>${escapeHtml(l.empresa_num_funcionarios)} func.</span>` : ""}
            ${l.empresa_localizacao ? `<span>${escapeHtml(l.empresa_localizacao)}</span>` : ""}
            ${l.empresa_fundacao ? `<span>Fundada: ${escapeHtml(l.empresa_fundacao)}</span>` : ""}
            ${l.empresa_receita_estimada && l.empresa_receita_estimada !== "desconhecido" ? `<span>Receita: ${escapeHtml(l.empresa_receita_estimada)}</span>` : ""}
            ${l.empresa_website && l.empresa_website !== "desconhecido" ? `<span><a href="${escapeHtml(l.empresa_website)}" target="_blank">${escapeHtml(l.empresa_website.replace(/^https?:\/\//, ""))}</a></span>` : ""}
          </div>
          ${l.empresa_tecnologias && l.empresa_tecnologias !== "desconhecido" ? `<div class="lc-detail"><strong>Tecnologias:</strong> ${escapeHtml(l.empresa_tecnologias)}</div>` : ""}
          ${l.empresa_desafios ? `<div class="lc-detail"><strong>Desafios que resolvemos:</strong> ${escapeHtml(l.empresa_desafios)}</div>` : ""}
          ${l.justificativa_icp ? `<div class="lc-justificativa"><strong>Por que é um bom ICP:</strong> ${escapeHtml(l.justificativa_icp)}</div>` : ""}

          <div class="lc-section-title">Decisor / Tomador de decisão</div>
          ${l.contato_nome && l.contato_nome !== "Não identificado" ? `
          <div class="lc-contato">
            <div class="lc-avatar">${ini}</div>
            <div>
              <div class="lc-contato-nome">${escapeHtml(l.contato_nome)}</div>
              <div class="lc-contato-cargo">${escapeHtml(l.contato_cargo || "")}</div>
            </div>
          </div>
          ${l.contato_bio && l.contato_bio !== "Informação não disponível publicamente" ? `<div class="lc-detail"><strong>Bio:</strong> ${escapeHtml(l.contato_bio)}</div>` : ""}
          ${l.contato_historico && l.contato_historico !== "Informação não disponível publicamente" ? `<div class="lc-detail"><strong>Histórico:</strong> ${escapeHtml(l.contato_historico)}</div>` : ""}
          ${l.contato_interesses ? `<div class="lc-detail"><strong>Interesses:</strong> ${escapeHtml(l.contato_interesses)}</div>` : ""}
          <div class="lc-links">
            ${l.contato_linkedin && l.contato_linkedin !== "não encontrado" ? `<a href="${escapeHtml(l.contato_linkedin)}" target="_blank" class="lc-link lc-linkedin">LinkedIn</a>` : ""}
            ${l.contato_email ? `<a href="mailto:${escapeHtml(l.contato_email)}" class="lc-link lc-email">${escapeHtml(l.contato_email)}</a>` : ""}
            ${l.contato_instagram ? `<a href="https://instagram.com/${escapeHtml(l.contato_instagram.replace('@', ''))}" target="_blank" class="lc-link lc-insta">${escapeHtml(l.contato_instagram)}</a>` : ""}
          </div>` : `<div class="lc-detail" style="color:var(--gray-400);">Decisor não identificado com certeza</div>`}

          <div class="lc-outreach">
            <div class="lc-outreach-title">Ideias de abordagem:</div>
            ${renderOutreachMsg("LinkedIn", l.outreach_linkedin, l.empresa_nome, l.contato_nome)}
            ${renderOutreachMsg("Email", l.outreach_email, l.empresa_nome, l.contato_nome)}
            ${renderOutreachMsg("Instagram", l.outreach_instagram, l.empresa_nome, l.contato_nome)}
          </div>

          ${l.fontes ? `<div class="lc-fontes"><strong>Fontes:</strong> ${escapeHtml(l.fontes)}</div>` : ""}
        </div>
      </div>`;
    }).join("");
  }

  window.toggleLead = (i) => {
    const body = document.getElementById("body-" + i);
    const arrow = document.getElementById("arrow-" + i);
    if (body.style.display === "none") {
      body.style.display = "block";
      arrow.innerHTML = "&#9650;";
    } else {
      body.style.display = "none";
      arrow.innerHTML = "&#9660;";
    }
  };

  window.copyMsg = async (btn) => {
    // Find the textarea or pre with the message
    const container = btn.closest(".lc-msg");
    const textarea = container.querySelector("textarea");
    const pre = container.querySelector("pre");
    const text = textarea ? textarea.value : pre ? pre.textContent : "";
    try {
      await navigator.clipboard.writeText(text);
      btn.textContent = "Copiado!";
      setTimeout(() => (btn.textContent = "Copiar"), 2000);
    } catch { /* fallback */ }
  };

  // Outreach editável com IA
  let outreachCounter = 0;
  function renderOutreachMsg(canal, texto, empresaNome, contatoNome) {
    if (!texto) return "";
    const id = "outreach-" + (outreachCounter++);
    return `
      <div class="lc-msg" id="${id}">
        <label>${escapeHtml(canal)}</label>
        <textarea class="outreach-textarea" id="${id}-text">${escapeHtml(texto)}</textarea>
        <div class="outreach-actions">
          <button onclick="copyMsg(this)">Copiar</button>
          <button class="outreach-ai-toggle" onclick="toggleOutreachAI('${id}', '${canal}', '${escapeHtml(empresaNome || "")}', '${escapeHtml(contatoNome || "")}')">Refinar com IA</button>
        </div>
        <div class="outreach-ai-panel" id="${id}-ai" style="display:none;">
          <div class="outreach-ai-input">
            <input type="text" placeholder="Ex: mais informal, mais curto, menciona IA..." id="${id}-instrucao" onkeydown="if(event.key==='Enter'){event.preventDefault();sendOutreachRefine('${id}','${canal}','${escapeHtml(empresaNome || "")}','${escapeHtml(contatoNome || "")}');}">
            <button onclick="sendOutreachRefine('${id}','${canal}','${escapeHtml(empresaNome || "")}','${escapeHtml(contatoNome || "")}')">Enviar</button>
          </div>
        </div>
      </div>`;
  }

  window.toggleOutreachAI = (id, canal, empresa, contato) => {
    const panel = document.getElementById(id + "-ai");
    panel.style.display = panel.style.display === "none" ? "block" : "none";
    if (panel.style.display === "block") {
      document.getElementById(id + "-instrucao").focus();
    }
  };

  window.sendOutreachRefine = async (id, canal, empresa, contato) => {
    const textarea = document.getElementById(id + "-text");
    const instrucaoInput = document.getElementById(id + "-instrucao");
    const instrucao = instrucaoInput.value.trim();
    if (!instrucao) return;

    const btn = instrucaoInput.nextElementSibling;
    btn.disabled = true; btn.textContent = "...";

    try {
      const res = await fetch("/api/icp/refinar-outreach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mensagem: textarea.value,
          canal,
          instrucao,
          empresa_nome: empresa,
          contato_nome: contato,
        }),
      });
      const data = await res.json();
      if (data.mensagem) {
        textarea.value = data.mensagem;
        textarea.style.height = "auto";
        textarea.style.height = textarea.scrollHeight + "px";
      }
    } catch { /* ignore */ }

    btn.disabled = false; btn.textContent = "Enviar";
    instrucaoInput.value = "";
  };

  // ========== CASES ==========
  let caseChatMessages = [];
  let caseChatBusy = false;
  let caseFields = {};
  let caseLinks = [];
  let caseLinkContext = "";

  const caseOverlay = document.getElementById("case-overlay");
  const caseChatInput = document.getElementById("case-chat-input");
  const caseChatSend = document.getElementById("case-chat-send");
  const caseChatContainer = document.getElementById("case-chat-messages");
  const caseChatTyping = document.getElementById("case-chat-typing");

  function openCaseWizard() {
    caseOverlay.style.display = "flex";
    caseChatMessages = []; caseFields = {}; caseChatBusy = false;
    caseLinks = []; caseLinkContext = "";
    caseChatContainer.innerHTML = "";
    document.getElementById("btn-salvar-case").style.display = "none";
    document.querySelectorAll("[data-case]").forEach((el) => { el.textContent = "—"; el.classList.remove("filled"); });
    document.getElementById("case-links-list").innerHTML = "";
    document.getElementById("case-link-url").value = "";
    // Show step 1, hide step 2
    document.getElementById("case-step-1").style.display = "block";
    document.getElementById("case-step-2").style.display = "none";
    updateCaseStepper(1);
  }

  function updateCaseStepper(step) {
    document.querySelectorAll("[data-casestep]").forEach((dot) => {
      const d = parseInt(dot.dataset.casestep);
      dot.classList.remove("active", "completed");
      if (d === step) dot.classList.add("active");
      else if (d < step) { dot.classList.add("completed"); dot.innerHTML = "&#10003;"; }
      else dot.textContent = d;
    });
    document.querySelectorAll("#case-stepper .step-line").forEach((line, i) => {
      line.classList.toggle("completed", i < step - 1);
    });
  }

  // Add link
  document.getElementById("btn-add-case-link").addEventListener("click", () => {
    const input = document.getElementById("case-link-url");
    const url = input.value.trim();
    if (!url) return;
    caseLinks.push(url);
    input.value = "";
    renderCaseLinks();
  });

  document.getElementById("case-link-url").addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); document.getElementById("btn-add-case-link").click(); }
  });

  function renderCaseLinks() {
    const list = document.getElementById("case-links-list");
    list.innerHTML = caseLinks.map((url, i) => `
      <div class="case-link-item">
        <a href="${escapeHtml(url)}" target="_blank">${escapeHtml(url)}</a>
        <button class="case-link-remove" onclick="removeCaseLink(${i})">&#10005;</button>
      </div>`).join("");
  }

  window.removeCaseLink = (i) => { caseLinks.splice(i, 1); renderCaseLinks(); };

  // Pesquisar links
  document.getElementById("btn-pesquisar-links").addEventListener("click", async () => {
    if (caseLinks.length === 0) { goToCaseStep2(); return; }
    const btn = document.getElementById("btn-pesquisar-links");
    btn.disabled = true; btn.textContent = "Pesquisando...";

    try {
      const res = await fetch("/api/cases/pesquisar-links", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ links: caseLinks }),
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      caseLinkContext = data.resultado || "";
    } catch (e) {
      console.error("Erro ao pesquisar links:", e);
      caseLinkContext = "Links fornecidos: " + caseLinks.join(", ");
    }

    btn.disabled = false; btn.textContent = "Pesquisar e continuar";
    goToCaseStep2();
  });

  // Pular links
  document.getElementById("btn-skip-links").addEventListener("click", () => goToCaseStep2());

  function goToCaseStep2() {
    document.getElementById("case-step-1").style.display = "none";
    document.getElementById("case-step-2").style.display = "block";
    updateCaseStepper(2);
    startCaseChat();
  }

  function closeCaseWizard() {
    caseOverlay.style.display = "none";
    loadCases();
  }

  document.getElementById("btn-novo-case")?.addEventListener("click", openCaseWizard);
  document.getElementById("btn-primeiro-case")?.addEventListener("click", openCaseWizard);
  document.getElementById("case-close").addEventListener("click", closeCaseWizard);
  caseOverlay.addEventListener("click", (e) => { if (e.target === caseOverlay) closeCaseWizard(); });

  function addCaseBubble(text, type) {
    const div = document.createElement("div");
    div.className = `chat-bubble ${type}`;
    div.textContent = text;
    caseChatContainer.appendChild(div);
    caseChatContainer.scrollTop = caseChatContainer.scrollHeight;
  }

  // Labels legíveis para campos
  const caseFieldLabels = {
    empresa_nome: "Empresa", empresa_descricao: "Descrição", empresa_setor: "Indústria",
    empresa_porte: "Porte", empresa_localizacao: "Localização", empresa_website: "Website",
    contato_nome: "Contato", contato_cargo: "Cargo", contato_email: "Email",
    contato_linkedin: "LinkedIn", tipo: "Tipo", como_chegou: "Como chegou",
    resultado: "Resultado", justificativa_sucesso: "Justificativa", aprendizados: "Aprendizados",
  };

  function updateCasePreview(campos) {
    if (!campos) return;
    for (const [key, val] of Object.entries(campos)) {
      if (val && val !== "null") {
        const el = document.querySelector(`[data-case="${key}"]`);
        if (el && el.textContent !== val) {
          el.textContent = val;
          el.classList.add("filled");
          const parent = el.closest(".icp-field");
          parent.classList.add("just-filled");
          setTimeout(() => parent.classList.remove("just-filled"), 1500);
        }
        caseFields[key] = val;
      }
    }
    // Mostrar botão salvar quando tem pelo menos empresa_nome preenchido
    if (caseFields.empresa_nome) {
      document.getElementById("btn-salvar-case").style.display = "flex";
    }
  }

  function checkCaseReady() {
    const required = ["empresa_nome", "empresa_setor", "empresa_porte", "contato_cargo", "empresa_localizacao", "tipo", "justificativa_sucesso"];
    const allFilled = required.every(k => caseFields[k] && caseFields[k] !== "null");
    if (allFilled) document.getElementById("btn-salvar-case").style.display = "flex";
  }

  async function startCaseChat() {
    const startMsg = caseLinkContext
      ? "Quero registrar um case de sucesso. Já pesquisei os links."
      : "Quero registrar um case de sucesso.";
    caseChatMessages = [{ role: "user", content: startMsg }];
    caseChatTyping.style.display = "block";
    caseChatContainer.scrollTop = caseChatContainer.scrollHeight;
    try {
      const res = await fetch("/api/cases/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: caseChatMessages, linkContext: caseLinkContext }),
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      caseChatTyping.style.display = "none";
      if (data.mensagem) {
        // Guarda só a mensagem no histórico, não o JSON inteiro
        caseChatMessages.push({ role: "assistant", content: data.mensagem });
        addCaseBubble(data.mensagem, "ai");
        if (data.campos) updateCasePreview(data.campos);
        if (data.pronto) document.getElementById("btn-salvar-case").style.display = "flex";
      } else throw new Error("no message");
    } catch (e) {
      console.error("startCaseChat error:", e);
      caseChatTyping.style.display = "none";
      addCaseBubble("Me conta sobre esse case — qual empresa/parceiro deu certo?", "ai");
      caseChatMessages.push({ role: "assistant", content: "Me conta sobre esse case — qual empresa/parceiro deu certo?" });
    }
  }

  async function sendCaseChatMessage() {
    const text = caseChatInput.value.trim();
    if (!text || caseChatBusy) return;
    caseChatBusy = true;
    caseChatInput.value = "";
    caseChatInput.style.height = "auto";
    caseChatSend.disabled = true;
    addCaseBubble(text, "user");
    caseChatMessages.push({ role: "user", content: text });

    // Detectar links para mostrar loading de pesquisa
    const hasLinks = /https?:\/\/[^\s,)]+/gi.test(text);
    const typingLabel = caseChatTyping.querySelector(".typing-dots");
    if (hasLinks && typingLabel) {
      const searchLabel = document.createElement("span");
      searchLabel.className = "typing-search-label";
      searchLabel.textContent = "Pesquisando na internet...";
      caseChatTyping.appendChild(searchLabel);
    }
    caseChatTyping.style.display = "block";
    caseChatContainer.scrollTop = caseChatContainer.scrollHeight;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const res = await fetch("/api/cases/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: caseChatMessages, linkContext: caseLinkContext }),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();

      if (data.mensagem) {
        caseChatMessages.push({ role: "assistant", content: data.mensagem });
        addCaseBubble(data.mensagem, "ai");
      }
      if (data.campos) updateCasePreview(data.campos);
      if (data.pronto) document.getElementById("btn-salvar-case").style.display = "flex";
    } catch (e) {
      clearTimeout(timeout);
      console.error("sendCaseChatMessage error:", e);
      caseChatMessages.pop();
      addCaseBubble("Demorou demais. Tenta de novo com uma resposta mais curta.", "ai");
    }
    caseChatTyping.style.display = "none";
    const sl = caseChatTyping.querySelector(".typing-search-label");
    if (sl) sl.remove();
    caseChatBusy = false;
    caseChatSend.disabled = false;
    caseChatInput.focus();
  }

  caseChatSend.addEventListener("click", sendCaseChatMessage);
  caseChatInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendCaseChatMessage(); }
  });
  caseChatInput.addEventListener("input", () => {
    caseChatInput.style.height = "auto";
    caseChatInput.style.height = Math.min(caseChatInput.scrollHeight, 120) + "px";
  });

  // Salvar case
  document.getElementById("btn-salvar-case").addEventListener("click", async () => {
    const btn = document.getElementById("btn-salvar-case");
    btn.disabled = true; btn.textContent = "Salvando...";

    const res = await fetch("/api/cases", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(caseFields),
    });
    const saved = await res.json();
    btn.textContent = "Salvo!";
    setTimeout(() => closeCaseWizard(), 1000);
  });

  // Listar cases
  async function loadCases() {
    try {
      const [res, perfisRes] = await Promise.all([fetch("/api/cases"), fetch("/api/icp/perfis")]);
      const cases = await res.json();
      const perfisExistentes = await perfisRes.json();
      const perfisNomes = new Set(perfisExistentes.map(p => p.nome));
      const container = document.getElementById("cases-list");
      const emptyState = document.getElementById("cases-empty");
      const btnNovo = document.getElementById("btn-novo-case");

      if (!cases.length) {
        if (emptyState) emptyState.style.display = "block";
        if (btnNovo) btnNovo.style.display = "none";
        return;
      }
      if (emptyState) emptyState.style.display = "none";
      if (btnNovo) btnNovo.style.display = "inline-flex";

      const tipoLabel = { cliente: "Cliente", parceiro: "Parceiro", icp_convertido: "ICP Convertido" };
      const tipoColor = { cliente: "var(--green-primary)", parceiro: "var(--blue)", icp_convertido: "var(--purple)" };

      container.innerHTML = cases.map((c, i) => {
        const icp = c.icp_extraido || {};
        return `
        <div class="lc" id="case-${i}">
          <div class="lc-header" onclick="toggleCase(${i})">
            <span class="lc-score" style="background:${tipoColor[c.tipo] || tipoColor.cliente}20;color:${tipoColor[c.tipo] || tipoColor.cliente};font-size:11px;">
              ${(tipoLabel[c.tipo] || c.tipo || "").substring(0, 3).toUpperCase()}
            </span>
            <div class="lc-title">
              <strong>${escapeHtml(c.empresa_nome)}</strong>
              <small>${escapeHtml(c.empresa_descricao || "")}</small>
            </div>
            <span style="font-size:11px;color:var(--gray-400);">${formatDate(c.created_at)}</span>
            <span class="lc-arrow" id="case-arrow-${i}">&#9660;</span>
          </div>
          <div class="lc-body" id="case-body-${i}" style="display:none;">
            <div class="lc-section-title">Dados da empresa</div>
            <div class="lc-tags">
              ${c.empresa_setor ? `<span>${escapeHtml(c.empresa_setor)}</span>` : ""}
              ${c.empresa_porte ? `<span>${escapeHtml(c.empresa_porte)}</span>` : ""}
              ${c.empresa_localizacao ? `<span>${escapeHtml(c.empresa_localizacao)}</span>` : ""}
              ${c.empresa_website ? `<span><a href="${escapeHtml(c.empresa_website)}" target="_blank">${escapeHtml(c.empresa_website.replace(/^https?:\/\//, ""))}</a></span>` : ""}
            </div>
            ${c.contato_nome ? `<div class="lc-detail"><strong>Contato:</strong> ${escapeHtml(c.contato_nome)}${c.contato_cargo ? ` (${escapeHtml(c.contato_cargo)})` : ""}</div>` : ""}
            ${c.como_chegou ? `<div class="lc-detail"><strong>Como chegou:</strong> ${escapeHtml(c.como_chegou)}</div>` : ""}
            ${c.resultado ? `<div class="lc-detail"><strong>Resultado:</strong> ${escapeHtml(c.resultado)}</div>` : ""}

            ${c.justificativa_sucesso ? `
            <div class="lc-section-title">Por que deu certo</div>
            <div class="lc-justificativa"><strong>Justificativa:</strong> ${escapeHtml(c.justificativa_sucesso)}</div>` : ""}

            ${c.aprendizados ? `<div class="lc-detail"><strong>Aprendizados:</strong> ${escapeHtml(c.aprendizados)}</div>` : ""}

            ${icp.industria ? `
            <div class="lc-section-title">ICP extraído pela IA</div>
            ${icp.nome ? `<div class="lc-detail"><strong>Perfil:</strong> ${escapeHtml(icp.nome)}</div>` : ""}
            <div class="lc-detail"><strong>Indústria:</strong> ${escapeHtml(icp.industria)}</div>
            <div class="lc-detail"><strong>Porte:</strong> ${escapeHtml(icp.porte_empresa || "")}</div>
            <div class="lc-detail"><strong>Cargo alvo:</strong> ${escapeHtml(icp.cargo_alvo || icp.cargo_decisor || "")}</div>
            ${icp.objetivo ? `<div class="lc-detail"><strong>Objetivo:</strong> ${escapeHtml(icp.objetivo)}</div>` : ""}
            ${icp.outros_criterios ? `<div class="lc-detail"><strong>Critérios:</strong> ${escapeHtml(icp.outros_criterios)}</div>` : ""}
            ${icp.localizacao ? `<div class="lc-detail"><strong>Localização:</strong> ${escapeHtml(icp.localizacao)}</div>` : ""}
            ${icp.aprendizados ? `
              ${icp.aprendizados.dores_principais ? `<div class="lc-detail"><strong>Dores:</strong> ${escapeHtml(icp.aprendizados.dores_principais)}</div>` : ""}
              ${icp.aprendizados.sinais_compra ? `<div class="lc-detail"><strong>Sinais de compra:</strong> ${escapeHtml(icp.aprendizados.sinais_compra)}</div>` : ""}
              ${icp.aprendizados.objecoes_comuns ? `<div class="lc-detail"><strong>Objeções:</strong> ${escapeHtml(icp.aprendizados.objecoes_comuns)}</div>` : ""}
              ${icp.aprendizados.canal_aquisicao ? `<div class="lc-detail"><strong>Canal:</strong> ${escapeHtml(icp.aprendizados.canal_aquisicao)}</div>` : ""}
              ${icp.aprendizados.motivo_sucesso ? `<div class="lc-justificativa"><strong>Motivo do sucesso:</strong> ${escapeHtml(icp.aprendizados.motivo_sucesso)}</div>` : ""}
            ` : `
              ${icp.dores_principais ? `<div class="lc-detail"><strong>Dores:</strong> ${escapeHtml(icp.dores_principais)}</div>` : ""}
              ${icp.sinais_compra ? `<div class="lc-detail"><strong>Sinais de compra:</strong> ${escapeHtml(icp.sinais_compra)}</div>` : ""}
              ${icp.objecoes_comuns ? `<div class="lc-detail"><strong>Objeções:</strong> ${escapeHtml(icp.objecoes_comuns)}</div>` : ""}
              ${icp.canal_aquisicao ? `<div class="lc-detail"><strong>Canal:</strong> ${escapeHtml(icp.canal_aquisicao)}</div>` : ""}
              ${icp.motivo_sucesso ? `<div class="lc-justificativa"><strong>Motivo do sucesso:</strong> ${escapeHtml(icp.motivo_sucesso)}</div>` : ""}
            `}
            ${!perfisNomes.has("Semelhantes a " + c.empresa_nome) && !perfisNomes.has("ICP de " + c.empresa_nome) ? `<button class="btn-primary btn-sm-action" style="margin-top:10px;" onclick="createIcpFromCase('${c.id}')">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              Criar Perfil ICP a partir deste case
            </button>` : `<span style="font-size:12px;color:var(--green-primary);margin-top:10px;display:inline-block;">Perfil ICP já criado</span>`}` : ""}

            <div style="margin-top:12px;display:flex;gap:8px;align-items:center;">
              <button class="btn-primary" style="font-size:12px;padding:8px 16px;" onclick="searchSimilarICPs('${c.id}')">Procurar ICPs semelhantes</button>
              <button class="btn-delete" style="width:auto;height:auto;padding:6px 12px;font-size:12px;color:var(--red);" onclick="deleteCase('${c.id}')">Excluir case</button>
            </div>
          </div>
        </div>`;
      }).join("");
    } catch { /* silently fail */ }
  }

  window.toggleCase = (i) => {
    const body = document.getElementById("case-body-" + i);
    const arrow = document.getElementById("case-arrow-" + i);
    if (body.style.display === "none") { body.style.display = "block"; arrow.innerHTML = "&#9650;"; }
    else { body.style.display = "none"; arrow.innerHTML = "&#9660;"; }
  };

  window.deleteCase = async (id) => {
    await fetch(`/api/cases/${id}`, { method: "DELETE" });
    loadCases();
  };

  window.createIcpFromCase = async (caseId) => {
    const res = await fetch(`/api/cases/${caseId}`);
    const caseData = await res.json();
    const icp = caseData.icp_extraido || {};
    const nome = icp.nome || `Semelhantes a ${caseData.empresa_nome || "case"}`;

    // Verificar se já existe
    const existingRes = await fetch("/api/icp/perfis");
    const existingPerfis = await existingRes.json();
    if (existingPerfis.find(p => p.nome === nome)) {
      alert("Perfil ICP já existe para este case!");
      loadCases();
      return;
    }

    const body = {
      nome,
      industria: icp.industria || caseData.empresa_setor || "",
      porte_empresa: icp.porte_empresa || caseData.empresa_porte || "",
      cargo_alvo: icp.cargo_alvo || icp.cargo_decisor || caseData.contato_cargo || "",
      objetivo: icp.objetivo || "",
      outros_criterios: icp.outros_criterios || "",
      localizacao: icp.localizacao || caseData.empresa_localizacao || "",
    };

    const createRes = await fetch("/api/icp/perfis", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (createRes.ok) {
      alert("Perfil ICP criado! Vá em Pesquisa de ICPs para iniciar uma pesquisa.");
      loadCases();
    } else {
      alert("Erro ao criar perfil ICP.");
    }
  };

  window.searchSimilarICPs = async (caseId) => {
    const res = await fetch(`/api/cases/${caseId}`);
    const caseData = await res.json();
    const icp = caseData.icp_extraido || {};

    const body = {
      nome: icp.nome || `Semelhantes a ${caseData.empresa_nome || "case"}`,
      industria: icp.industria || caseData.empresa_setor || "",
      porte_empresa: icp.porte_empresa || caseData.empresa_porte || "",
      cargo_alvo: icp.cargo_alvo || icp.cargo_decisor || caseData.contato_cargo || "",
      objetivo: icp.objetivo || `Encontrar empresas semelhantes a ${caseData.empresa_nome} — ${caseData.justificativa_sucesso || ""}`,
      outros_criterios: icp.outros_criterios || "",
      localizacao: icp.localizacao || caseData.empresa_localizacao || "",
    };

    // Verificar se já existe um perfil com esse nome
    const existingRes = await fetch("/api/icp/perfis");
    const existingPerfis = await existingRes.json();
    let perfil = existingPerfis.find(p => p.nome === body.nome);

    if (!perfil) {
      const createRes = await fetch("/api/icp/perfis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!createRes.ok) { alert("Erro ao criar perfil ICP."); return; }
      perfil = await createRes.json();
    }

    // Navegar pra pesquisa de ICP e abrir wizard com o perfil carregado
    navigateTo("pesquisa-icp");

    // Abrir wizard
    overlay.style.display = "flex";
    document.querySelector(".wizard-modal").classList.remove("wide");
    currentStep = 1; currentPesquisaId = null;
    chatMessages = []; chatBusy = false;
    chatContainer.innerHTML = "";
    document.getElementById("btn-confirmar-icp").style.display = "none";
    resetPreview();
    goToStep(1);

    // Preencher com dados do case
    currentPerfilId = perfil.id;
    icpFields = {
      nome: body.nome, industria: body.industria, porte_empresa: body.porte_empresa,
      cargo_alvo: body.cargo_alvo, objetivo: body.objetivo,
      outros_criterios: body.outros_criterios, localizacao: body.localizacao,
    };

    // Preencher preview
    for (const [key, val] of Object.entries(icpFields)) {
      if (val) {
        const el = document.querySelector(`.icp-value[data-field="${key}"]`);
        if (el) { el.textContent = val; el.classList.add("filled"); }
      }
    }

    // Se tem localização, pular direto pro Step 2 (keywords)
    if (body.localizacao) {
      const nomePesquisa = `${body.nome} — ${body.localizacao}`;
      const pesquisaRes = await fetch("/api/icp/pesquisas", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ perfil_id: currentPerfilId, localizacao: body.localizacao, nome: nomePesquisa }),
      });
      const pesquisa = await pesquisaRes.json();
      currentPesquisaId = pesquisa.id;
      goToStep(2);
      document.getElementById("keywords-grid").innerHTML = '<div style="text-align:center;padding:40px;color:var(--gray-400);">Gerando palavras-chave...</div>';
      try {
        const kwRes = await fetch(`/api/icp/pesquisas/${currentPesquisaId}/gerar-keywords`, { method: "POST" });
        const kwData = await kwRes.json();
        renderKeywordsUI(kwData.keyword_sets, kwData.criterios_icp); enableAprovarBtn();
      } catch (err) {
        document.getElementById("keywords-grid").innerHTML = '<div style="color:red;padding:20px;">Erro ao gerar keywords. Tente novamente.</div>';
      }
    } else {
      addBubble(`Perfil baseado no case "${caseData.empresa_nome}" carregado! Onde devo pesquisar?`, "ai");
      icpFields._waitingLocation = true;
    }

    await loadSavedProfiles();
  };

  // ========== KANBAN ==========
  let kanbanColunas = [];
  let kanbanLeads = [];
  let draggedLeadId = null;

  let pesquisasMap = {};
  async function loadAllLeads() {
    try {
      const [colRes, leadsRes, pesquisasRes] = await Promise.all([
        fetch("/api/icp/kanban/colunas"),
        fetch("/api/icp/leads"),
        fetch("/api/icp/pesquisas"),
      ]);
      kanbanColunas = await colRes.json();
      kanbanLeads = await leadsRes.json();
      const pesquisas = await pesquisasRes.json();
      pesquisasMap = {};
      pesquisas.forEach(p => { pesquisasMap[p.id] = p.nome || p.perfil_nome || p.localizacao || "Pesquisa"; });
      // Populate filter dropdown
      const filterEl = document.getElementById("kanban-filter-pesquisa");
      if (filterEl) {
        const current = filterEl.value;
        filterEl.innerHTML = '<option value="">Todas as pesquisas</option>';
        pesquisas.forEach(p => {
          const opt = document.createElement("option");
          opt.value = p.id;
          opt.textContent = pesquisasMap[p.id];
          filterEl.appendChild(opt);
        });
        filterEl.value = current;
      }
      renderKanban();
    } catch { /* silently fail */ }
  }

  function renderKanban() {
    const board = document.getElementById("kanban-board");
    if (!board) return;
    const search = (document.getElementById("kanban-search")?.value || "").toLowerCase();
    const filterPesquisa = document.getElementById("kanban-filter-pesquisa")?.value || "";

    board.innerHTML = kanbanColunas.map(col => {
      const colLeads = kanbanLeads
        .filter(l => {
          if (l.kanban_coluna_id !== col.id) return false;
          if (filterPesquisa && l.pesquisa_id !== filterPesquisa) return false;
          if (search) {
            const hay = `${l.empresa_nome} ${l.contato_nome} ${l.contato_cargo}`.toLowerCase();
            if (!hay.includes(search)) return false;
          }
          return true;
        })
        .sort((a, b) => (a.kanban_posicao || 0) - (b.kanban_posicao || 0));

      return `<div class="kanban-column" data-col-id="${col.id}"
        ondragover="kanbanAllDragOver(event,'${col.id}')" ondragleave="kanbanAllDragLeave(event)" ondrop="kanbanAllDrop(event,'${col.id}')">
        <div class="kanban-column-header" draggable="true" style="background:${col.cor}20;border-left:3px solid ${col.cor};cursor:grab;"
          ondragstart="kanbanColDragStart(event,'${col.id}')" ondragend="kanbanColDragEnd(event)">
          <div style="display:flex;align-items:center;gap:8px;">
            <h3 style="color:${col.cor};">${escapeHtml(col.nome)}</h3>
            <span class="kanban-column-count" style="color:${col.cor};">${colLeads.length}</span>
          </div>
          <div class="kanban-column-actions">
            <button onclick="event.stopPropagation();editKanbanColumn('${col.id}','${escapeHtml(col.nome)}','${col.cor}')" title="Editar">&#9998;</button>
            <button onclick="event.stopPropagation();deleteKanbanColumn('${col.id}')" title="Excluir">&times;</button>
          </div>
        </div>
        <div class="kanban-column-body" data-col-id="${col.id}">
          ${colLeads.map(l => renderKanbanCard(l)).join("")}
        </div>
      </div>`;
    }).join("");
  }

  function renderKanbanCard(l) {
    const s = l.score || 0;
    const scoreColor = s >= 85 ? "#2DB744" : s >= 70 ? "#f59e0b" : "#ef4444";
    return `<div class="kanban-card" draggable="true" data-lead-id="${l.id}"
      style="border-left-color:${scoreColor};"
      ondragstart="kanbanDragStart(event,'${l.id}')" ondragend="kanbanDragEnd(event)"
      onclick="openLeadDetail('${l.id}')">
      <div class="kanban-card-header">
        <span class="kanban-card-empresa">${escapeHtml(l.empresa_nome || "—")}</span>
        <span class="kanban-card-score" style="background:${scoreColor}15;color:${scoreColor};">${s}</span>
      </div>
      <div class="kanban-card-desc">${escapeHtml((l.empresa_descricao || "").substring(0, 80))}</div>
      ${l.contato_nome && l.contato_nome !== "Não identificado" ? `<div class="kanban-card-contato">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
        ${escapeHtml(l.contato_nome)}${l.contato_cargo ? ` — ${escapeHtml(l.contato_cargo)}` : ""}
      </div>` : ""}
      <div class="kanban-card-tags">
        ${pesquisasMap[l.pesquisa_id] ? `<span class="kanban-card-tag" style="background:#e0f2fe;color:#0284c7;font-weight:600;">${escapeHtml(pesquisasMap[l.pesquisa_id]).substring(0, 30)}</span>` : ""}
        ${l.empresa_localizacao ? `<span class="kanban-card-tag">${escapeHtml(l.empresa_localizacao)}</span>` : ""}
        ${l.empresa_porte ? `<span class="kanban-card-tag">${escapeHtml(l.empresa_porte)}</span>` : ""}
      </div>
      <div class="kanban-card-links">
        ${isUrl(l.contato_linkedin) ? `<a href="${safeUrl(l.contato_linkedin)}" target="_blank" onclick="event.stopPropagation()" style="background:#0077b515;color:#0077b5;">in</a>` : ""}
        ${l.contato_email && l.contato_email.includes("@") ? `<a href="mailto:${l.contato_email}" onclick="event.stopPropagation()" style="background:#f59e0b15;color:#f59e0b;">@</a>` : ""}
        ${isUrl(l.empresa_website) ? `<a href="${safeUrl(l.empresa_website)}" target="_blank" onclick="event.stopPropagation()" style="background:#3b82f615;color:#3b82f6;">www</a>` : ""}
      </div>
      ${l.estrategias_acesso && l.estrategias_acesso.length > 0 ? `<div style="margin-top:6px;padding:4px 8px;background:#fffbeb;border-radius:4px;font-size:10px;color:#b45309;border-left:2px solid #f59e0b;">
        Sem decisor — ${l.estrategias_acesso.length} estratégias de acesso
      </div>` : ""}
      ${l.motivo_nao_qualificado ? `<div style="margin-top:6px;padding:6px 8px;background:#fef2f2;border-radius:4px;font-size:10px;color:#dc2626;border-left:2px solid #ef4444;">
        <strong>Motivo:</strong> ${escapeHtml(l.motivo_nao_qualificado)}
      </div>` : ""}
    </div>`;
  }

  // Lead detail modal
  window.openLeadDetail = (leadId) => {
    if (draggedLeadId) return; // don't open during drag
    const l = kanbanLeads.find(x => x.id === leadId);
    if (!l) return;
    const s = l.score || 0;
    const scoreColor = s >= 85 ? "#2DB744" : s >= 70 ? "#f59e0b" : "#ef4444";
    const colNome = kanbanColunas.find(c => c.id === l.kanban_coluna_id)?.nome || "—";

    const modal = document.createElement("div");
    modal.id = "lead-detail-modal";
    modal.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,0.5);z-index:1000;display:flex;align-items:center;justify-content:center;";
    modal.onclick = (e) => { if (e.target === modal) modal.remove(); };

    modal.innerHTML = `<div style="background:white;border-radius:12px;max-width:700px;width:95%;max-height:90vh;overflow-y:auto;padding:28px;position:relative;">
      <button onclick="document.getElementById('lead-detail-modal').remove()" style="position:absolute;top:12px;right:16px;background:none;border:none;font-size:22px;cursor:pointer;color:#999;">&times;</button>

      <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px;">
        <span style="background:${scoreColor}15;color:${scoreColor};font-weight:700;padding:6px 12px;border-radius:8px;font-size:18px;">${s}</span>
        <div>
          <h2 style="margin:0;font-size:20px;">${escapeHtml(l.empresa_nome || "—")}</h2>
          <span style="font-size:12px;color:#888;">Coluna: <strong>${escapeHtml(colNome)}</strong></span>
          ${pesquisasMap[l.pesquisa_id] ? `<span style="font-size:12px;color:#0284c7;margin-left:8px;">Pesquisa: <strong>${escapeHtml(pesquisasMap[l.pesquisa_id])}</strong></span>` : ""}
        </div>
      </div>

      <p style="color:#555;font-size:13px;margin-bottom:16px;">${escapeHtml(l.empresa_descricao || "")}</p>

      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px;">
        ${l.empresa_localizacao ? `<span style="padding:4px 10px;background:#f0f0f0;border-radius:6px;font-size:12px;">${escapeHtml(l.empresa_localizacao)}</span>` : ""}
        ${l.empresa_porte ? `<span style="padding:4px 10px;background:#f0f0f0;border-radius:6px;font-size:12px;">${escapeHtml(l.empresa_porte)}</span>` : ""}
        ${isUrl(l.empresa_website) ? `<a href="${safeUrl(l.empresa_website)}" target="_blank" style="padding:4px 10px;background:#e8f5e9;border-radius:6px;font-size:12px;color:var(--green-primary);text-decoration:none;">${l.empresa_website}</a>` : ""}
      </div>

      ${l.justificativa ? `<div style="padding:12px;background:#e8f5e9;border-radius:8px;margin-bottom:16px;border-left:3px solid var(--green-primary);">
        <strong style="font-size:12px;color:var(--green-primary);">POR QUE É BOM ICP</strong>
        <p style="font-size:13px;margin:4px 0 0;color:#333;">${escapeHtml(l.justificativa)}</p>
      </div>` : ""}

      ${l.contato_nome && l.contato_nome !== "Não identificado" ? `
      <div style="border-top:1px solid #eee;padding-top:16px;margin-bottom:16px;">
        <h3 style="font-size:14px;margin:0 0 8px;color:#888;">CONTATO / DECISOR</h3>
        <p style="font-size:15px;font-weight:600;margin:0;">${escapeHtml(l.contato_nome)}</p>
        ${l.contato_cargo ? `<p style="font-size:13px;color:#666;margin:2px 0;">${escapeHtml(l.contato_cargo)}</p>` : ""}
        <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;">
          ${isUrl(l.contato_linkedin) ? `<a href="${safeUrl(l.contato_linkedin)}" target="_blank" style="padding:6px 12px;background:#0077b510;color:#0077b5;border-radius:6px;font-size:12px;text-decoration:none;font-weight:600;">LinkedIn</a>` : ""}
          ${l.contato_email ? `<a href="mailto:${l.contato_email}" style="padding:6px 12px;background:#f59e0b10;color:#f59e0b;border-radius:6px;font-size:12px;text-decoration:none;font-weight:600;">${escapeHtml(l.contato_email)}</a>` : ""}
          ${l.contato_instagram ? `<a href="https://instagram.com/${(l.contato_instagram||'').replace('@','')}" target="_blank" style="padding:6px 12px;background:#e1306c10;color:#e1306c;border-radius:6px;font-size:12px;text-decoration:none;font-weight:600;">Instagram</a>` : ""}
        </div>
      </div>` : ""}

      ${l.outreach_linkedin || l.outreach_email || l.outreach_instagram ? `
      <div style="border-top:1px solid #eee;padding-top:16px;">
        <h3 style="font-size:14px;margin:0 0 12px;color:#888;">IDEIAS DE ABORDAGEM</h3>
        ${l.outreach_linkedin ? `<div style="margin-bottom:12px;">
          <strong style="font-size:12px;color:#0077b5;">LinkedIn</strong>
          <div style="padding:10px;background:#f8f9fa;border-radius:6px;font-size:13px;margin-top:4px;">${escapeHtml(l.outreach_linkedin)}</div>
          <button onclick="navigator.clipboard.writeText(${JSON.stringify(l.outreach_linkedin).replace(/'/g,"\\'")})" style="margin-top:4px;background:none;border:none;color:var(--green-primary);cursor:pointer;font-size:11px;font-weight:600;">Copiar</button>
        </div>` : ""}
        ${l.outreach_email ? `<div style="margin-bottom:12px;">
          <strong style="font-size:12px;color:#f59e0b;">Email</strong>
          <div style="padding:10px;background:#f8f9fa;border-radius:6px;font-size:13px;margin-top:4px;white-space:pre-wrap;">${escapeHtml(l.outreach_email)}</div>
          <button onclick="navigator.clipboard.writeText(${JSON.stringify(l.outreach_email).replace(/'/g,"\\'")})" style="margin-top:4px;background:none;border:none;color:var(--green-primary);cursor:pointer;font-size:11px;font-weight:600;">Copiar</button>
        </div>` : ""}
        ${l.outreach_instagram ? `<div style="margin-bottom:12px;">
          <strong style="font-size:12px;color:#e1306c;">Instagram</strong>
          <div style="padding:10px;background:#f8f9fa;border-radius:6px;font-size:13px;margin-top:4px;">${escapeHtml(l.outreach_instagram)}</div>
          <button onclick="navigator.clipboard.writeText(${JSON.stringify(l.outreach_instagram).replace(/'/g,"\\'")})" style="margin-top:4px;background:none;border:none;color:var(--green-primary);cursor:pointer;font-size:11px;font-weight:600;">Copiar</button>
        </div>` : ""}
      </div>` : ""}

      ${l.estrategias_acesso && l.estrategias_acesso.length > 0 ? `
      <div style="border-top:1px solid #eee;padding-top:16px;">
        <h3 style="font-size:14px;margin:0 0 12px;color:#f59e0b;">COMO CHEGAR NO DECISOR (3 estratégias)</h3>
        ${l.estrategias_acesso.map((s, i) => `
          <div style="margin-bottom:12px;padding:12px;background:#fffbeb;border-radius:8px;border-left:3px solid #f59e0b;">
            <div style="font-size:12px;font-weight:700;color:#b45309;margin-bottom:4px;">Estratégia ${i+1}: ${escapeHtml(s.canal || "")}</div>
            <div style="font-size:13px;color:#555;margin-bottom:6px;"><strong>Ação:</strong> ${escapeHtml(s.acao || "")}</div>
            <div style="font-size:13px;padding:8px;background:white;border-radius:4px;color:#333;">${escapeHtml(s.script || "")}</div>
            <button onclick="navigator.clipboard.writeText(${JSON.stringify(s.script || '').replace(/'/g,"\\'")})" style="margin-top:4px;background:none;border:none;color:var(--green-primary);cursor:pointer;font-size:11px;font-weight:600;">Copiar script</button>
          </div>
        `).join("")}
      </div>` : ""}

      ${l.motivo_nao_qualificado ? `<div style="border-top:1px solid #eee;padding-top:16px;">
        <div style="padding:10px;background:#fef2f2;border-radius:6px;border-left:3px solid #ef4444;">
          <strong style="font-size:12px;color:#dc2626;">MOTIVO NÃO QUALIFICADO</strong>
          <p style="font-size:13px;margin:4px 0 0;color:#333;">${escapeHtml(l.motivo_nao_qualificado)}</p>
        </div>
      </div>` : ""}

      <div style="border-top:1px solid #eee;padding-top:16px;margin-top:16px;">
        <button class="btn-primary" id="btn-buscar-pessoas-${l.id}" onclick="buscarPessoas('${l.id}')" style="width:100%;justify-content:center;">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
          Procurar pessoas relacionadas
        </button>
        <div id="pessoas-result-${l.id}" style="margin-top:12px;"></div>
      </div>
    </div>`;
    document.body.appendChild(modal);
  };

  window.buscarPessoas = async (leadId) => {
    const btn = document.getElementById("btn-buscar-pessoas-" + leadId);
    const container = document.getElementById("pessoas-result-" + leadId);
    btn.disabled = true;
    btn.innerHTML = "Buscando pessoas...";
    container.innerHTML = '<div style="text-align:center;padding:20px;color:#888;">Buscando com GPT + Gemini em paralelo...</div>';

    try {
      const res = await fetch(`/api/icp/leads/${leadId}/pessoas`, { method: "POST" });
      const data = await res.json();
      const pessoas = data.pessoas || [];

      if (!pessoas.length) {
        container.innerHTML = '<p style="color:#888;font-size:13px;text-align:center;">Nenhuma pessoa encontrada.</p>';
        btn.innerHTML = "Tentar novamente";
        btn.disabled = false;
        return;
      }

      container.innerHTML = pessoas.map((p, i) => `
        <div style="padding:12px;background:#f8f9fa;border-radius:8px;margin-bottom:8px;border-left:3px solid #0077b5;">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;">
            <div>
              <div style="font-weight:600;font-size:14px;">${escapeHtml(p.nome || "—")}</div>
              <div style="font-size:12px;color:#666;">${escapeHtml(p.cargo || "—")}</div>
            </div>
            <div style="display:flex;gap:4px;align-items:center;">
              ${p.provider ? `<span style="font-size:10px;padding:2px 6px;border-radius:4px;background:#f0f0f0;color:#888;">${p.provider}</span>` : ""}
              ${p.relevancia ? `<span style="font-size:11px;padding:2px 8px;border-radius:4px;background:${p.relevancia === 'alta' ? '#e8f5e9;color:#2DB744' : p.relevancia === 'media' ? '#fff8e1;color:#f59e0b' : '#f0f0f0;color:#888'};">${p.relevancia}</span>` : ""}
            </div>
          </div>
          ${p.porque ? `<p style="font-size:12px;color:#555;margin:6px 0 0;">${escapeHtml(p.porque)}</p>` : ""}
          ${p.fonte ? `<p style="font-size:10px;color:#999;margin:4px 0 0;font-style:italic;">Fonte: ${escapeHtml(p.fonte)}</p>` : ""}
          <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap;">
            ${isUrl(p.linkedin) ? `<a href="${safeUrl(p.linkedin)}" target="_blank" style="font-size:11px;padding:4px 8px;background:#0077b510;color:#0077b5;border-radius:4px;text-decoration:none;font-weight:600;">Perfil LinkedIn</a>` : ""}
            ${!isUrl(p.linkedin) && isUrl(p.linkedin_busca) ? `<a href="${safeUrl(p.linkedin_busca)}" target="_blank" style="font-size:11px;padding:4px 8px;background:#0077b510;color:#0077b5;border-radius:4px;text-decoration:none;">Buscar no LinkedIn</a>` : ""}
            ${!isUrl(p.linkedin) && !isUrl(p.linkedin_busca) && p.nome ? `<a href="https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(p.nome + ' ' + (p.cargo || ''))}" target="_blank" style="font-size:11px;padding:4px 8px;background:#0077b510;color:#0077b5;border-radius:4px;text-decoration:none;">Buscar no LinkedIn</a>` : ""}
            ${p.email && p.email.includes("@") ? `<a href="mailto:${p.email}" style="font-size:11px;padding:4px 8px;background:#f59e0b10;color:#f59e0b;border-radius:4px;text-decoration:none;">${escapeHtml(p.email)}</a>` : ""}
          </div>
          ${p.abordagem ? `<div style="margin-top:8px;padding:8px;background:white;border-radius:4px;font-size:12px;color:#333;">${escapeHtml(p.abordagem)}</div>
          <button onclick="navigator.clipboard.writeText(${JSON.stringify(p.abordagem || '').replace(/'/g,"\\'")})" style="margin-top:4px;background:none;border:none;color:var(--green-primary);cursor:pointer;font-size:11px;font-weight:600;">Copiar</button>` : ""}
        </div>
      `).join("");

      btn.innerHTML = "Buscar novamente";
      btn.disabled = false;
    } catch (err) {
      container.innerHTML = '<p style="color:#ef4444;font-size:13px;">Erro ao buscar. Tente novamente.</p>';
      btn.innerHTML = "Tentar novamente";
      btn.disabled = false;
    }
  };

  // Drag & Drop
  // Column drag & drop
  let draggedColId = null;

  window.kanbanColDragStart = (e, colId) => {
    draggedColId = colId;
    draggedLeadId = null;
    e.dataTransfer.effectAllowed = "move";
    e.target.closest(".kanban-column").style.opacity = "0.5";
  };
  window.kanbanColDragEnd = (e) => {
    draggedColId = null;
    e.target.closest(".kanban-column").style.opacity = "1";
    document.querySelectorAll(".kanban-column").forEach(c => c.style.borderRight = "");
  };
  window.kanbanColDragOver = (e, colId) => {
    if (!draggedColId || draggedColId === colId) return;
    e.preventDefault();
    e.stopPropagation();
    document.querySelectorAll(".kanban-column").forEach(c => c.style.borderRight = "");
    e.currentTarget.style.borderRight = "3px solid var(--green-primary)";
  };
  window.kanbanColDrop = async (e, targetColId) => {
    if (!draggedColId || draggedColId === targetColId) { draggedColId = null; return; }
    e.preventDefault();
    e.stopPropagation();
    document.querySelectorAll(".kanban-column").forEach(c => c.style.borderRight = "");

    // Reorder locally
    const fromIdx = kanbanColunas.findIndex(c => c.id === draggedColId);
    const toIdx = kanbanColunas.findIndex(c => c.id === targetColId);
    const [moved] = kanbanColunas.splice(fromIdx, 1);
    kanbanColunas.splice(toIdx, 0, moved);
    kanbanColunas.forEach((c, i) => c.posicao = i);
    renderKanban();

    // Persist
    await fetch("/api/icp/kanban/reordenar", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ordem: kanbanColunas.map(c => c.id) }),
    });
    draggedColId = null;
  };

  // Unified drag handlers — whole column is drop zone for leads
  window.kanbanAllDragOver = (e, colId) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (draggedLeadId) {
      e.currentTarget.classList.add("kanban-col-drop-target");
    }
    if (draggedColId && draggedColId !== colId) {
      e.currentTarget.style.borderRight = "3px solid var(--green-primary)";
    }
  };
  window.kanbanAllDragLeave = (e) => {
    e.currentTarget.classList.remove("kanban-col-drop-target");
    e.currentTarget.style.borderRight = "";
  };
  window.kanbanAllDrop = async (e, colId) => {
    e.preventDefault();
    e.currentTarget.classList.remove("kanban-col-drop-target");
    e.currentTarget.style.borderRight = "";

    // Column reorder
    if (draggedColId && draggedColId !== colId) {
      const fromIdx = kanbanColunas.findIndex(c => c.id === draggedColId);
      const toIdx = kanbanColunas.findIndex(c => c.id === colId);
      const [moved] = kanbanColunas.splice(fromIdx, 1);
      kanbanColunas.splice(toIdx, 0, moved);
      kanbanColunas.forEach((c, i) => c.posicao = i);
      renderKanban();
      await fetch("/api/icp/kanban/reordenar", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ordem: kanbanColunas.map(c => c.id) }),
      });
      draggedColId = null;
      return;
    }

    // Lead move
    if (!draggedLeadId) return;
    const col = kanbanColunas.find(c => c.id === colId);
    let motivo = undefined;
    if (col && col.nome.toLowerCase().includes("não qualificado")) {
      motivo = prompt("Por que esse lead não é qualificado?");
      if (motivo === null) { draggedLeadId = null; renderKanban(); return; }
    }
    const lead = kanbanLeads.find(l => l.id === draggedLeadId);
    if (lead) {
      lead.kanban_coluna_id = colId;
      if (motivo !== undefined) lead.motivo_nao_qualificado = motivo;
    }
    renderKanban();
    const body = { lead_id: draggedLeadId, coluna_id: colId };
    if (motivo !== undefined) body.motivo_nao_qualificado = motivo;
    await fetch("/api/icp/kanban/mover", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    draggedLeadId = null;
  };

  // Lead drag & drop
  window.kanbanDragStart = (e, leadId) => {
    draggedLeadId = leadId;
    draggedColId = null;
    e.target.classList.add("dragging");
    e.dataTransfer.effectAllowed = "move";
  };
  window.kanbanDragEnd = (e) => {
    e.target.classList.remove("dragging");
    document.querySelectorAll(".kanban-col-drop-target").forEach(c => c.classList.remove("kanban-col-drop-target"));
  };
  // Column CRUD
  window.addKanbanColumn = async () => {
    const nome = prompt("Nome da nova coluna:");
    if (!nome) return;
    const cor = prompt("Cor (hex, ex: #3b82f6):", "#3b82f6") || "#3b82f6";
    await fetch("/api/icp/kanban/colunas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome, cor }),
    });
    loadAllLeads();
  };

  window.editKanbanColumn = async (id, currentNome, currentCor) => {
    const nome = prompt("Nome da coluna:", currentNome);
    if (!nome) return;
    const cor = prompt("Cor (hex):", currentCor) || currentCor;
    await fetch(`/api/icp/kanban/colunas/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome, cor }),
    });
    loadAllLeads();
  };

  window.deleteKanbanColumn = async (id) => {
    if (!confirm("Excluir coluna? Os leads serão movidos para 'Novos'.")) return;
    await fetch(`/api/icp/kanban/colunas/${id}`, { method: "DELETE" });
    loadAllLeads();
  };

  document.getElementById("kanban-search")?.addEventListener("input", renderKanban);
  document.getElementById("kanban-filter-pesquisa")?.addEventListener("change", renderKanban);

  // Zoom — adjusts column sizes directly (no transform)
  let kanbanZoomLevel = 100;
  window.kanbanZoom = (delta) => {
    kanbanZoomLevel = Math.max(50, Math.min(150, kanbanZoomLevel + delta));
    applyKanbanZoom();
  };
  window.kanbanZoomReset = () => {
    kanbanZoomLevel = 100;
    applyKanbanZoom();
  };
  function applyKanbanZoom() {
    const scale = kanbanZoomLevel / 100;
    const colWidth = Math.round(280 * scale);
    const gap = Math.round(16 * scale);
    const fontSize = Math.round(13 * scale);
    document.querySelectorAll(".kanban-column").forEach(col => {
      col.style.minWidth = colWidth + "px";
      col.style.maxWidth = (colWidth + 40) + "px";
      col.style.fontSize = fontSize + "px";
    });
    document.querySelectorAll(".kanban-card").forEach(card => {
      card.style.padding = `${Math.round(10 * scale)}px ${Math.round(12 * scale)}px`;
    });
    const board = document.getElementById("kanban-board");
    if (board) board.style.gap = gap + "px";
    document.getElementById("kanban-zoom-label").textContent = kanbanZoomLevel + "%";
  }

  // Scroll arrows visibility
  function updateScrollArrows() {
    const board = document.getElementById("kanban-board");
    const left = document.getElementById("kanban-scroll-left");
    const right = document.getElementById("kanban-scroll-right");
    if (!board || !left || !right) return;
    left.style.display = board.scrollLeft > 20 ? "block" : "none";
    right.style.display = board.scrollLeft < (board.scrollWidth - board.clientWidth - 20) ? "block" : "none";
  }
  document.getElementById("kanban-board")?.addEventListener("scroll", updateScrollArrows);
  // Also auto-scroll when dragging near edges
  let autoScrollInterval = null;
  document.getElementById("kanban-board")?.addEventListener("dragover", (e) => {
    const board = document.getElementById("kanban-board");
    const rect = board.getBoundingClientRect();
    const x = e.clientX - rect.left;
    clearInterval(autoScrollInterval);
    if (x < 60) {
      autoScrollInterval = setInterval(() => board.scrollLeft -= 8, 16);
    } else if (x > rect.width - 60) {
      autoScrollInterval = setInterval(() => board.scrollLeft += 8, 16);
    }
  });
  document.addEventListener("dragend", () => clearInterval(autoScrollInterval));
  // Initial check after render
  const origRender = renderKanban;
  renderKanban = function() { origRender(); setTimeout(() => { updateScrollArrows(); if (kanbanZoomLevel !== 100) applyKanbanZoom(); }, 50); };
});
