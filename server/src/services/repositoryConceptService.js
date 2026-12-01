import { config } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { GitHubService, MAX_FILE_READ_BYTES } from './githubService.js';
import { concepts, inspectSource, isEvidencePath } from './conceptEvidence.js';

const MAX_SOURCE_FILES = 48;
const MAX_MANIFESTS = 6;
const CACHE_DURATION = 5 * 60_000;
const PARTIAL_CACHE_DURATION = 90_000;
const CACHE_LIMIT = 100;
const cache = new Map();

function sourcePriority({ path }) {
  if (/\.[jt]sx$/i.test(path)) return 0;
  if (/(?:^|\/)(?:src|app|components|pages|routes)\//i.test(path)) return 1;
  return 2;
}

export async function inspectPublicRepository(input, { fetcher = globalThis.fetch } = {}) {
  const { owner, repo, canonicalUrl } = GitHubService.parseGitHubUrl(input);
  const key = canonicalUrl.toLowerCase();
  const cached = cache.get(key);
  if (cached?.expires > Date.now() && cached.fetcher === fetcher) return cached.result;

  const api = 'https://api.github.com/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo);
  const headers = { 'User-Agent': 'Tekmira-AI', Accept: 'application/vnd.github+json' };
  if (config.githubToken) headers.Authorization = 'Bearer ' + config.githubToken;

  const deadline = AbortSignal.timeout(25_000);
  async function request(url, requestHeaders) {
    for (let attempt = 0; attempt < 2 && !deadline.aborted; attempt++) {
      try {
        const response = await fetcher(url, {
          headers: requestHeaders,
          redirect: 'error',
          signal: AbortSignal.any([deadline, AbortSignal.timeout(6500)])
        });
        if (![502, 503, 504].includes(response.status)) return response;
        await response.body?.cancel();
      } catch {
        // Retry transient network failures once inside the scan deadline.
      }
    }
    throw new AppError('GitHub could not be reached. Try again shortly.', 502);
  }

  async function getJson(path) {
    const response = await request(api + path, headers);
    if (response.status === 429 || (response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0')) {
      throw new AppError('GitHub rate limit reached. Try again later or configure GITHUB_TOKEN on the server.', 429);
    }
    if (response.status === 404) throw new AppError('GitHub repository could not be found. Use a public repository link.', 404);
    if (response.status === 409) throw new AppError('This GitHub repository has no commits to inspect.', 422);
    if (!response.ok) throw new AppError('GitHub returned HTTP ' + response.status + ' while opening the repository.', 502);
    return response.json();
  }

  const metadata = await getJson('');
  if (metadata.private) throw new AppError('This workspace supports public repositories.', 422);
  const commit = await getJson('/commits/' + encodeURIComponent(metadata.default_branch || 'main'));
  if (!/^[a-f0-9]{40}$/i.test(commit.sha || '') || !/^[a-f0-9]{40}$/i.test(commit.commit?.tree?.sha || '')) {
    throw new AppError('GitHub did not return a valid source revision.', 502);
  }
  const tree = await getJson('/git/trees/' + commit.commit.tree.sha + '?recursive=1');
  if (!Array.isArray(tree.tree)) throw new AppError('GitHub did not return a source tree.', 502);
  const blobs = tree.tree.filter(entry => entry.type === 'blob' && /^100(?:644|755)$/.test(entry.mode));
  const files = blobs.filter(entry => isEvidencePath(entry.path));
  const candidates = files
    .filter(entry => entry.size > 0 && entry.size <= MAX_FILE_READ_BYTES)
    .sort((a, b) => sourcePriority(a) - sourcePriority(b) || a.path.localeCompare(b.path))
    .slice(0, MAX_SOURCE_FILES);

  async function readSource(path) {
    const encodedPath = path.split('/').map(encodeURIComponent).join('/');
    const raw = 'https://raw.githubusercontent.com/' + owner + '/' + repo + '/' + commit.sha + '/' + encodedPath;
    // Read only public source. The API token is never sent to the raw host.
    const response = await request(raw, {});
    if (!response.ok) return null;
    const source = await response.text();
    return Buffer.byteLength(source) <= MAX_FILE_READ_BYTES ? source : null;
  }

  const manifestPaths = new Set();
  if (candidates.some(({ path }) => /\.[jt]sx$/i.test(path))) {
    for (const { path } of candidates.filter(entry => /\.[jt]sx$/i.test(entry.path))) {
      const parts = path.split('/');
      parts.pop();
      manifestPaths.add('package.json');
      for (let depth = 1; depth <= parts.length; depth++) manifestPaths.add(parts.slice(0, depth).join('/') + '/package.json');
    }
  }
  const reactRoots = new Set();
  const manifests = blobs.filter(entry => manifestPaths.has(entry.path) && entry.size <= MAX_FILE_READ_BYTES)
    .sort((a, b) => a.path.split('/').length - b.path.split('/').length).slice(0, MAX_MANIFESTS);
  await Promise.allSettled(manifests.map(async ({ path }) => {
    const manifest = JSON.parse(await readSource(path));
    if (manifest?.dependencies?.react || manifest?.peerDependencies?.react || manifest?.devDependencies?.react) {
      reactRoots.add(path.slice(0, -'package.json'.length));
    }
  }));

  const skills = {};
  const findings = {};
  let scannedFiles = 0;
  for (let start = 0; start < candidates.length && !deadline.aborted; start += 8) {
    const batch = candidates.slice(start, start + 8);
    const results = await Promise.allSettled(batch.map(async ({ path }) => {
      const source = await readSource(path);
      if (source === null) return null;
      const reactJsx = /\.[jt]sx$/i.test(path) && [...reactRoots].some(root => path.startsWith(root));
      return inspectSource(path, source, { reactJsx });
    }));
    for (const result of results) {
      if (result.status !== 'fulfilled' || !result.value) continue;
      scannedFiles++;
      for (const [name, evidence] of Object.entries(result.value.skills)) skills[name] ??= evidence;
      for (const [id, evidence] of Object.entries(result.value.concepts)) findings[id] ??= evidence;
    }
  }

  if (candidates.length && !scannedFiles) {
    throw new AppError('Source files could not be read or parsed. Try another public repository or try again later.', 502);
  }

  const cite = ({ path, line, code }) => ({
    path, line, code,
    url: canonicalUrl + '/blob/' + commit.sha + '/' + path.split('/').map(encodeURIComponent).join('/') + '#L' + line
  });

  const result = {
    url: canonicalUrl,
    name: owner + '/' + repo,
    commit: commit.sha,
    fork: Boolean(metadata.fork),
    scannedFiles,
    eligibleFiles: files.length,
    partial: Boolean(tree.truncated) || scannedFiles < files.length,
    skills: Object.entries(skills).map(([name, evidence]) => ({ name, evidence: cite(evidence) })),
    concepts: concepts
      .filter(({ id }) => findings[id])
      .map(({ id, skill, label }) => ({ id, skill, label, evidence: cite(findings[id]) }))
  };
  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value);
  const duration = scannedFiles === candidates.length ? CACHE_DURATION : PARTIAL_CACHE_DURATION;
  cache.set(key, { result, expires: Date.now() + duration, fetcher });
  return result;
}
