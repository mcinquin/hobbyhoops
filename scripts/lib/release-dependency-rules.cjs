/**
 * Règles de release pour les commits de dépendances.
 *
 * - `deps` (prod, image Docker) : patch, via commit-analyzer.
 * - `ci(deps)` (GitHub Actions, préfixe Dependabot) : pas de release, les
 *   actions n'entrent pas dans l'image. Listées quand même dans les notes.
 * - `deps-dev` : pas de release, car les devDeps ne finissent pas dans l'image
 *   runner (`.next/standalone` ne trace que les deps de prod). Exception : les
 *   devDeps qui génèrent des assets livrés (CSS Tailwind dans `.next/static`).
 */

/** devDeps dont la mise à jour modifie les assets générés au build. */
const RELEASING_DEV_DEPENDENCIES = new Set(["tailwindcss", "@tailwindcss/postcss"]);

const DEV_DEPENDENCY_HEADER = /^(build|chore)\(deps-dev\)!?:/;

/**
 * Commit de dépendances au format conventional commit déjà parsé
 * (type/scope), utilisé par le générateur de notes.
 * @param {{ type?: string, scope?: string }} commit
 */
function isDependencyCommit(commit) {
  const isDepsScope = commit.scope === "deps" || commit.scope === "deps-dev";
  return isDepsScope && ["build", "chore", "ci"].includes(commit.type);
}

/**
 * Noms extraits du pied `updated-dependencies` des commits Dependabot.
 * @param {string} message
 * @returns {string[]}
 */
function parseUpdatedDependencyNames(message) {
  return [...message.matchAll(/^- dependency-name: (.+)$/gm)].map(([, name]) =>
    // YAML : les noms scopés (`@scope/pkg`) sont entre guillemets.
    name.trim().replace(/^(["'])(.*)\1$/, "$2")
  );
}

/**
 * Un commit `deps-dev` qui touche une devDep livrée dans l'image.
 * Les commits sans pied Dependabot sont repérés par le nom dans le message.
 * @param {string} message Message brut du commit.
 */
function isReleasingDevDependencyCommit(message) {
  if (!DEV_DEPENDENCY_HEADER.test(message)) return false;
  const names = parseUpdatedDependencyNames(message);
  if (names.length > 0) return names.some((name) => RELEASING_DEV_DEPENDENCIES.has(name));
  return [...RELEASING_DEV_DEPENDENCIES].some((name) => message.includes(name));
}

/**
 * Plugin semantic-release (étape analyzeCommits). Combiné avec
 * commit-analyzer : semantic-release retient le type de release le plus élevé.
 */
const devDependencyReleaseAnalyzer = {
  analyzeCommits(_pluginConfig, { commits, logger }) {
    const releasing = commits.filter((commit) => isReleasingDevDependencyCommit(commit.message));
    if (releasing.length === 0) return null;
    for (const commit of releasing) {
      logger.log("Dev dependency commit %s ships in the image: patch release", commit.hash);
    }
    return "patch";
  },
};

module.exports = {
  RELEASING_DEV_DEPENDENCIES,
  isDependencyCommit,
  parseUpdatedDependencyNames,
  isReleasingDevDependencyCommit,
  devDependencyReleaseAnalyzer,
};
