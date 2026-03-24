document.addEventListener("DOMContentLoaded", () => {
  const pages = {
    home: { title: "Olá, Arthur", subtitle: "Leads Captados" },
    "pesquisa-icp": { title: "Pesquisa de ICPs", subtitle: "Defina e pesquise seus perfis de cliente ideal" },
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
  }

  document.querySelectorAll("[data-page]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      navigateTo(el.dataset.page);
    });
  });

  const btnNovaPesquisa = document.getElementById("btn-nova-pesquisa");
  const btnIniciarPesquisa = document.getElementById("btn-iniciar-pesquisa");

  function iniciarPesquisa() {
    alert("Pesquisa de ICP - Em construção!");
  }

  if (btnNovaPesquisa) btnNovaPesquisa.addEventListener("click", iniciarPesquisa);
  if (btnIniciarPesquisa) btnIniciarPesquisa.addEventListener("click", iniciarPesquisa);
});
