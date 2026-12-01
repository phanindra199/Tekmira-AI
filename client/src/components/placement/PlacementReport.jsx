import React from 'react';

export function EvidenceLinks({ evidence }) {
  return evidence.map(({ url, path, line, code }) => (
    <div key={url} className="my-1 min-w-0">
      <a className="break-all font-medium text-blue-700 underline underline-offset-2" href={url} target="_blank" rel="noreferrer">
        {path}:{line}
      </a>
      {code && <code className="mt-1 block break-all rounded bg-slate-100 px-2 py-1 text-xs text-slate-700">{code}</code>}
    </div>
  ));
}

const panel = 'rounded-xl border border-slate-200 bg-white p-5';
const metrics = [
  ['readiness', 'Placement Readiness Index', '65% job evidence + 35% resume skill evidence'],
  ['resumeReadability', 'Resume readability', 'Share of document checks passed'],
  ['jobKeywordMatch', 'Resume–job keyword match', 'Share of detected role requirements mentioned'],
  ['claimEvidence', 'Resume skill evidence', 'Share of detected resume skills with source evidence'],
  ['jobEvidence', 'Job requirement evidence', 'Share of detected role requirements with source evidence']
];

function EvidenceTable({ rows, coverageLimited }) {
  if (!rows.length) return <p className="text-sm text-slate-600">No recognized items in the supplied material.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[30rem] table-fixed text-left text-sm">
        <thead className="border-b bg-slate-50">
          <tr>
            <th scope="col" className="w-1/4 px-3 py-2">Skill or concept</th>
            <th scope="col" className="w-1/5 px-3 py-2">Resume</th>
            <th scope="col" className="px-3 py-2">Repository evidence</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map(row => (
            <tr key={row.id || row.name}>
              <th scope="row" className="break-words px-3 py-3 align-top font-medium">
                {row.label || row.name}
                {row.preferred !== undefined && <span className="block text-xs text-slate-500">{row.preferred ? 'Preferred' : 'Required'}</span>}
              </th>
              <td className="px-3 py-3 align-top">{row.claimed ? 'Mentioned' : 'No mention found'}</td>
              <td className="px-3 py-3 align-top">
                {row.evidence.length ? <EvidenceLinks evidence={row.evidence} /> : coverageLimited ? 'Evidence unavailable or scan incomplete' : 'No signal in inspected files'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function PlacementReport({ report, recruiter }) {
  const coverageLimited = !report.repositories.some(repo => repo.scannedFiles) || report.failures.length > 0 || report.repositories.some(repo => repo.partial);
  return (
    <div className="space-y-5" aria-label="Placement report">
      <section aria-labelledby="report-scores">
        <h2 id="report-scores" className="mb-3 text-lg font-bold text-navy-900">Report summary</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {metrics.map(([key, name, description]) => (
            <div key={key} className={key === 'readiness' ? 'rounded-xl bg-navy-900 p-4 text-white sm:col-span-2 xl:col-span-1' : panel}>
              <p className="text-sm font-medium">{name}</p>
              <p className="my-2 text-3xl font-bold">{report.scores[key] === null ? '—' : <>{report.scores[key]}<span className="ml-1 text-sm font-normal">/ 100</span></>}</p>
              <p className="text-xs opacity-80">{description}</p>
            </div>
          ))}
        </div>
        {coverageLimited && <p className="mt-3 text-sm text-amber-800">Repository coverage is limited. Any evidence scores reflect the files that could be inspected.</p>}
        {recruiter && <p className="mt-2 text-sm text-slate-600">Use these findings to choose interview follow-ups. A source citation identifies code in a repository. Confirm the candidate’s contribution during review.</p>}
      </section>

      <section className={panel}>
        <h2 className="mb-3 text-lg font-bold text-navy-900">Repositories inspected</h2>
        {!report.repositories.length && <p className="text-sm text-slate-600">No repository source was inspected. Add a public GitHub repository to get code evidence.</p>}
        <ul className="space-y-2 text-sm">
          {report.repositories.map(repo => (
            <li key={repo.url}>
              <a className="font-medium text-blue-700 underline" href={repo.url} target="_blank" rel="noreferrer">{repo.name}</a>
              <span className="text-slate-600"> · {repo.scannedFiles} of {repo.eligibleFiles} eligible files read · {repo.commit.slice(0, 7)}{repo.fork ? ' · Fork' : ''}</span>
            </li>
          ))}
          {report.failures.map(repo => <li key={repo.url} className="break-words text-red-700">{repo.url} — {repo.message}</li>)}
        </ul>
      </section>

      <section className={panel}>
        <h2 className="mb-3 text-lg font-bold text-navy-900">Resume checks</h2>
        <ul className="grid gap-2 text-sm sm:grid-cols-2">
          {report.resume.checks.map(check => (
            <li key={check.label} className="rounded-lg bg-slate-50 p-3">
              <span className="font-medium">{check.label}</span>
              <span className={check.passed ? 'block text-emerald-700' : 'block text-slate-600'}>{check.passed ? 'Found' : check.suggestion}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className={panel}>
        <h2 className="mb-3 text-lg font-bold text-navy-900">Job requirements</h2>
        <p className="mb-2 text-sm text-slate-600">The report scores the skills and concepts it can recognize. Required items count twice as much as preferred items.</p>
        <EvidenceTable rows={report.job} coverageLimited={coverageLimited} />
      </section>
      <section className={panel}>
        <h2 className="mb-3 text-lg font-bold text-navy-900">Resume and repository skills</h2>
        <EvidenceTable rows={report.skills} coverageLimited={coverageLimited} />
      </section>
      <section className={panel}>
        <h2 className="mb-3 text-lg font-bold text-navy-900">Implementation concepts</h2>
        <EvidenceTable rows={report.concepts} coverageLimited={coverageLimited} />
      </section>

      {!recruiter && <section className={panel}>
        <h2 className="mb-3 text-lg font-bold text-navy-900">Learning journey</h2>
        {report.roadmap.length ? <ol className="space-y-3">
          {report.roadmap.map((item, index) => (
            <li key={item.label + index} className="rounded-lg border border-slate-100 p-3 text-sm">
              <p className="font-semibold">{item.label} <span className="ml-2 text-xs text-blue-700">{item.priority}</span></p>
              <p className="mt-1 text-slate-600">{item.action}</p>
            </li>
          ))}
        </ol> : <p className="text-sm text-slate-600">Add a target job description for role-specific practice.</p>}
      </section>}
    </div>
  );
}
