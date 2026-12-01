import { SKILL_NORMALIZATION_MAP } from './matchingEngineService.js';
import { GitHubService } from './githubService.js';
import { concepts } from './conceptEvidence.js';

export const MAX_REPOSITORIES = 3;

const skillPatterns = new Map();
for (const [alias, { canonical }] of Object.entries(SKILL_NORMALIZATION_MAP)) {
  if (['next', 'node', 'express', 'spring', 'pg', 'py', 'ts', 'github'].includes(alias)) continue;
  const escaped = alias.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&');
  const pattern = new RegExp('(?:^|[^\\w./@-])' + escaped + '(?=$|[^\\w./-]|\\.(?:\\s|$))', 'i');
  const patterns = skillPatterns.get(canonical) || [];
  patterns.push(pattern);
  skillPatterns.set(canonical, patterns);
}

const conceptPatterns = {
  state: /\b(?:useState|react state|state management)\b/i,
  effects: /\b(?:useEffect|useLayoutEffect|react effects)\b/i,
  context: /\b(?:useContext|react context|context api)\b/i,
  refs: /\b(?:useRef|react refs)\b/i,
  memo: /\b(?:useMemo|useCallback|memoization)\b/i,
  forms: /\bcontrolled (?:forms|inputs|components)\b/i,
  routing: /\b(?:react router|client.side routing)\b/i,
  props: /\b(?:react props|component composition)\b/i,
  lists: /\b(?:list rendering|stable keys)\b/i,
  async: /\b(?:async\/await|async and await|asynchronous javascript)\b/i,
  api: /\bexpress(?:\.js)? (?:routing|routes|request handling)\b/i,
  prisma: /\bprisma queries\b/i
};

function skillsIn(text) {
  const cleaned = text.replace(/(?:https?:\/\/|www\.|github\.com\/)\S+/gi, ' ');
  const matches = [...skillPatterns].filter(([, patterns]) => patterns.some(pattern => pattern.test(cleaned)));
  return matches.map(([skill]) => skill);
}

function conceptsIn(text) {
  return concepts.filter(({ id }) => conceptPatterns[id].test(text));
}

export function resumeRepositoryLinks(text, annotations = []) {
  const links = text.match(/(?<![\w./@-])(?:https?:\/\/)?(?:www\.)?github\.com\/[a-z\d_.-]+\/[a-z\d_.-]+/gi) || [];
  const canonical = new Map();
  for (const link of [...links, ...annotations]) {
    try {
      const url = GitHubService.parseGitHubUrl(link.replace(/[.,;:]+$/, ''));
      if (!canonical.has(url.canonicalUrl.toLowerCase())) canonical.set(url.canonicalUrl.toLowerCase(), url.canonicalUrl);
    } catch {
      // Ignore profile links and annotations to other websites.
    }
  }
  return [...canonical.values()];
}

export function reviewResume(text, links) {
  if (!text.trim()) return null;
  const checks = [
    ['Contact email', /\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/i.test(text), 'Add a contact email as selectable text.'],
    ['Skills heading', /^\s*(?:technical )?skills\b/im.test(text), 'Add a clear Skills heading above your technical skills.'],
    ['Education heading', /^\s*(?:education|academic background)\b/im.test(text), 'Add a clear Education heading.'],
    ['Project or experience heading', /^\s*(?:projects?|(?:work )?experience|internships?)\b/im.test(text), 'Put relevant work under Projects or Experience.'],
    ['Repository links', links.length > 0, 'Include a link to each relevant public GitHub repository in the resume.'],
    ['Readable length', text.trim().split(/\s+/).length >= 80, 'Expand short project bullets with what you built, how you built it, and the result.'],
    ['Unfilled template fields', !/\b(?:lorem ipsum|your name here|insert (?:name|project|link) here|your\s+\[?email\]?\s+here)\b|\[(?:your name|company name|email address|project title|github url)\]/i.test(text), 'Replace leftover resume template placeholders with your own details.']
  ].map(([label, passed, suggestion]) => ({ label, passed, suggestion }));
  return {
    score: Math.round(100 * checks.filter(check => check.passed).length / checks.length),
    checks,
    skills: skillsIn(text),
    concepts: conceptsIn(text).map(({ id }) => id),
    links
  };
}

function jobRequirements(text) {
  const required = new Map();
  const preferred = new Map();
  let optionalSection = false;
  for (const line of text.split('\n')) {
    if (/^\s*(?:preferred|nice.to.have|bonus|desirable|optional)\b/i.test(line)) optionalSection = true;
    if (/^\s*(?:required|must.have|minimum|responsibilities|qualifications)\b/i.test(line)) optionalSection = false;
    const optional = /\b(?:preferred|nice.to.have|bonus|optional)\b/i.test(line) && !/\b(?:required|must.have)\b/i.test(line);
    const target = optional || optionalSection ? preferred : required;
    for (const name of skillsIn(line)) target.set(name, { name, type: 'skill' });
    for (const { id, label } of conceptsIn(line)) target.set(id, { id, name: label, type: 'concept' });
  }
  return [...Array.from(required.values(), item => ({ ...item, preferred: false })),
    ...Array.from(preferred, ([key, item]) => ({ key, ...item, preferred: true })).filter(item => !required.has(item.key))];
}

export function buildPlacementReport({ resumeText, resumeLinks, jobDescription, repositories, failures }) {
  const resume = reviewResume(resumeText, resumeLinks);
  const requirements = jobRequirements(jobDescription);
  const skillProof = new Map();
  const conceptProof = new Map();
  for (const repository of repositories) {
    for (const { name, evidence } of repository.skills) {
      if (!skillProof.has(name)) skillProof.set(name, []);
      skillProof.get(name).push(evidence);
    }
    for (const { id, evidence } of repository.concepts) {
      if (!conceptProof.has(id)) conceptProof.set(id, []);
      conceptProof.get(id).push(evidence);
    }
  }
  const claimed = new Set(resume?.skills || []);
  const claimedConcepts = new Set(resume?.concepts || []);
  const assessedSkills = [...new Set([...claimed, ...skillProof.keys()])].map(name => ({
    name, claimed: claimed.has(name), evidence: skillProof.get(name) || []
  }));
  const assessedConcepts = concepts
    .filter(({ id, skill }) => claimed.has(skill) || claimedConcepts.has(id) || skillProof.has(skill) || conceptProof.has(id) ||
      requirements.some(item => item.id === id || item.name === skill))
    .map(({ id, skill, label, practice }) => ({
      id, skill, label, practice, claimed: claimedConcepts.has(id), evidence: conceptProof.get(id) || []
    }));
  const job = requirements.map(item => ({
    ...item,
    claimed: item.type === 'concept' ? claimedConcepts.has(item.id) : claimed.has(item.name),
    evidence: (item.type === 'concept' ? conceptProof.get(item.id) : skillProof.get(item.name)) || []
  }));

  const percentage = (rows, matches) => {
    if (!rows.length) return null;
    const weight = row => row.preferred ? 1 : 2;
    return Math.round(100 * rows.filter(matches).reduce((sum, row) => sum + weight(row), 0) /
      rows.reduce((sum, row) => sum + weight(row), 0));
  };
  const claimEvidence = percentage(assessedSkills.filter(item => item.claimed), item => item.evidence.length);
  const jobKeywordMatch = resume ? percentage(job, item => item.claimed) : null;
  const jobEvidence = percentage(job, item => item.evidence.length);
  const hasSource = repositories.some(repo => repo.scannedFiles > 0);
  const readiness = hasSource && jobEvidence !== null && claimEvidence !== null
    ? Math.round((0.65 * jobEvidence) + (0.35 * claimEvidence))
    : null;

  const roleGaps = job.filter(item => !item.evidence.length);
  const roadmap = [
    ...roleGaps.map(item => ({
      label: 'Show ' + item.name,
      action: concepts.find(concept => concept.id === item.id)?.practice ||
        'Build a feature using ' + item.name + ' and link the relevant file in your project README.',
      priority: item.preferred ? 'Next' : 'First'
    })),
    ...assessedSkills.filter(item => item.claimed && !item.evidence.length && !roleGaps.some(gap => gap.name === item.name))
      .map(item => ({ label: 'Support your ' + item.name + ' claim', action: 'Add a public project that demonstrates the skill, then rerun the analysis.', priority: 'Next' })),
    ...assessedConcepts.filter(item => !item.evidence.length && !roleGaps.some(gap => gap.id === item.id))
      .map(item => ({ label: item.label, action: item.practice, priority: 'Practice' }))
  ];

  return {
    resume, repositories, failures, skills: assessedSkills, concepts: assessedConcepts, job,
    scores: { resumeReadability: resume?.score ?? null, jobKeywordMatch, claimEvidence: hasSource ? claimEvidence : null, jobEvidence: hasSource ? jobEvidence : null, readiness },
    roadmap
  };
}

export function vivaQuestions(repository) {
  return repository.concepts.map(finding => ({
    ...finding,
    question: 'In ' + finding.evidence.path + ' at line ' + finding.evidence.line + ', ' +
      concepts.find(item => item.id === finding.id).question.replace(/^./, char => char.toLowerCase())
  }));
}

export function evaluateVivaAnswer(id, answer) {
  const { topics, label, practice } = concepts.find(concept => concept.id === id);
  const criteria = topics.map(topic => ({
    topic: topic.split('|')[0],
    addressed: new RegExp('\\b(?:' + topic + ')\\b', 'i').test(answer)
  }));
  return {
    score: Math.round(100 * criteria.filter(item => item.addressed).length / criteria.length),
    criteria,
    nextStep: practice,
    concept: label
  };
}
