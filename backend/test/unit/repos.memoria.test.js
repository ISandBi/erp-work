const { definirContrato } = require("../contrato/contratoRepos");
const { crearReposMemoria } = require("../ayudas/reposMemoria");

definirContrato("memoria", async () => {
  const repos = crearReposMemoria();
  return { repos, reiniciar: () => repos.reiniciar(), cerrar: async () => {} };
});
