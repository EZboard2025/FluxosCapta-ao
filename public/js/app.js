document.addEventListener("DOMContentLoaded", () => {
  // ========== NAVIGATION ==========
  const pages = {
    home: { title: "Olá, Arthur", subtitle: "Leads Captados" },
    "pesquisa-icp": { title: "Pesquisa de ICPs", subtitle: "Defina e pesquise seus perfis de cliente ideal" },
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

  // ========== HOME: LEADS ==========
  async function loadHomeLeads() {
    try {
      const res = await fetch("/api/icp/leads");
      const leads = await res.json();
      document.getElementById("leads-count").textContent = leads.length;
      const container = document.getElementById("home-leads-list");
      const emptyState = document.getElementById("home-empty-state");

      if (!leads.length) { if (emptyState) emptyState.style.display = "block"; return; }
      if (emptyState) emptyState.style.display = "none";

      container.innerHTML = leads.map((l) => `
        <div class="config-item">
          <div class="config-item-icon" style="background:${(l.score || 0) >= 70 ? 'var(--green-light)' : 'var(--orange-light)'};color:${(l.score || 0) >= 70 ? 'var(--green-primary)' : 'var(--orange)'};">
            <strong style="font-size:13px;">${l.score || 0}</strong>
          </div>
          <div class="config-item-info">
            <h4>${escapeHtml(l.empresa_nome)}</h4>
            <p>${escapeHtml(l.contato_nome || "")} ${l.contato_cargo ? "· " + escapeHtml(l.contato_cargo) : ""}</p>
          </div>
          <div class="lead-links">
            ${l.contato_linkedin ? `<a href="${escapeHtml(l.contato_linkedin)}" target="_blank">LinkedIn</a>` : ""}
            ${l.contato_email ? `<a href="mailto:${escapeHtml(l.contato_email)}">Email</a>` : ""}
          </div>
        </div>`).join("");
    } catch { /* silently fail on first load */ }
  }

  // ========== PESQUISAS LIST ==========
  async function loadPesquisas() {
    try {
      const res = await fetch("/api/icp/pesquisas");
      const pesquisas = await res.json();
      const container = document.getElementById("pesquisas-list");
      const emptyState = document.getElementById("pesquisas-empty");

      const btnNova = document.getElementById("btn-nova-pesquisa");
      if (!pesquisas.length) { if (emptyState) emptyState.style.display = "block"; if (btnNova) btnNova.style.display = "none"; return; }
      if (emptyState) emptyState.style.display = "none";
      if (btnNova) btnNova.style.display = "inline-flex";

      const statusLabels = { concluida: "Concluída", pesquisando: "Pesquisando...", deep_dive: "Aprofundando...", erro: "Erro", perfil_definido: "Pendente", localizacao_definida: "Pendente" };

      container.innerHTML = pesquisas.map((p) => `
        <div class="pesquisa-card" onclick="viewPesquisa('${p.id}', '${p.status}')">
          <div class="pesquisa-status ${p.status}"></div>
          <div class="pesquisa-info">
            <h4>${escapeHtml(p.icp_perfis?.nome || "Pesquisa")} — ${escapeHtml(p.localizacao)}</h4>
            <p>${formatDate(p.created_at)}</p>
          </div>
          <span class="pesquisa-badge ${p.status}">${statusLabels[p.status] || p.status}</span>
        </div>`).join("");
    } catch { /* silently fail */ }
  }

  window.viewPesquisa = async (id, status) => {
    if (status === "concluida") {
      openWizard(); currentPesquisaId = id; goToStep(3); loadWizardResults(id);
    } else if (status === "pesquisando" || status === "deep_dive") {
      openWizard(); currentPesquisaId = id; goToStep(2); startPolling(id);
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
    resetPreview();
    goToStep(1);
    startChat();
  }

  function closeWizard() {
    overlay.style.display = "none";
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
      const data = await res.json();
      chatTyping.style.display = "none";
      chatMessages.push({ role: "assistant", content: JSON.stringify(data) });
      addBubble(data.mensagem, "ai");
      updatePreview(data.campos);
    } catch {
      chatTyping.style.display = "none";
      addBubble("Olá! Me conta: que tipo de empresa você quer prospectar?", "ai");
    }
  }

  async function sendChatMessage() {
    const text = chatInput.value.trim();
    if (!text || chatBusy) return;

    chatBusy = true;
    chatInput.value = "";
    chatSend.disabled = true;
    addBubble(text, "user");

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
      chatMessages.push({ role: "assistant", content: JSON.stringify(data) });
      addBubble(data.mensagem, "ai");
      updatePreview(data.campos);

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

  // Confirmar ICP → start research
  document.getElementById("btn-confirmar-icp").addEventListener("click", async () => {
    const campos = icpFields;
    if (!campos.nome || !campos.industria || !campos.localizacao) {
      addBubble("Ainda faltam informações. Me conta mais!", "ai");
      return;
    }

    // Save profile
    const profileRes = await fetch("/api/icp/perfis", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome: campos.nome,
        industria: campos.industria,
        porte_empresa: campos.porte_empresa || "Qualquer",
        cargo_alvo: campos.cargo_alvo || "Decisor",
        objetivo: campos.objetivo || "",
        outros_criterios: campos.outros_criterios || null,
      }),
    });
    const perfil = await profileRes.json();
    currentPerfilId = perfil.id;

    // Create pesquisa
    const pesquisaRes = await fetch("/api/icp/pesquisas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ perfil_id: currentPerfilId, localizacao: campos.localizacao }),
    });
    const pesquisa = await pesquisaRes.json();
    currentPesquisaId = pesquisa.id;

    goToStep(2);

    await fetch(`/api/icp/pesquisas/${currentPesquisaId}/iniciar`, { method: "POST" });
    startPolling(currentPesquisaId);
  });

  // Polling
  const loadingMessages = [
    { status: "pesquisando", title: "Pesquisando empresas...", desc: "A IA está vasculhando o mercado para encontrar os melhores matches", detail: "Analisando perfil da startup e critérios do ICP..." },
    { status: "deep_dive", title: "Aprofundando pesquisa...", desc: "Investigando os top 20 resultados em detalhes", detail: "Buscando decisores, contatos e montando estratégias de abordagem..." },
  ];

  function startPolling(pesquisaId) {
    if (pollingInterval) clearInterval(pollingInterval);
    updateLoadingUI("pesquisando");
    pollingInterval = setInterval(async () => {
      try {
        const res = await fetch(`/api/icp/pesquisas/${pesquisaId}/status`);
        const data = await res.json();
        if (data.status === "concluida") {
          clearInterval(pollingInterval); pollingInterval = null;
          goToStep(3); loadWizardResults(pesquisaId);
        } else if (data.status === "erro") {
          clearInterval(pollingInterval); pollingInterval = null;
          document.getElementById("loading-title").textContent = "Erro na pesquisa";
          document.getElementById("loading-desc").textContent = data.erro || "Ocorreu um erro. Tente novamente.";
          document.getElementById("loading-status").innerHTML = "";
          document.querySelector(".loading-spinner").style.borderTopColor = "var(--red)";
        } else { updateLoadingUI(data.status); }
      } catch { /* retry */ }
    }, 5000);
  }

  function updateLoadingUI(status) {
    const msg = loadingMessages.find((m) => m.status === status) || loadingMessages[0];
    document.getElementById("loading-title").textContent = msg.title;
    document.getElementById("loading-desc").textContent = msg.desc;
    document.getElementById("loading-status-text").textContent = msg.detail;
    document.querySelector(".loading-spinner").style.borderTopColor = "var(--green-primary)";
  }

  // Results
  async function loadWizardResults(pesquisaId) {
    // Widen modal for results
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
            ${l.outreach_linkedin ? `<div class="lc-msg"><label>LinkedIn</label><pre>${escapeHtml(l.outreach_linkedin)}</pre><button onclick="copyMsg(this)">Copiar</button></div>` : ""}
            ${l.outreach_email ? `<div class="lc-msg"><label>Email</label><pre>${escapeHtml(l.outreach_email)}</pre><button onclick="copyMsg(this)">Copiar</button></div>` : ""}
            ${l.outreach_instagram ? `<div class="lc-msg"><label>Instagram</label><pre>${escapeHtml(l.outreach_instagram)}</pre><button onclick="copyMsg(this)">Copiar</button></div>` : ""}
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
    const pre = btn.previousElementSibling;
    try {
      await navigator.clipboard.writeText(pre.textContent);
      btn.textContent = "Copiado!";
      setTimeout(() => (btn.textContent = "Copiar"), 2000);
    } catch { /* fallback */ }
  };
});
