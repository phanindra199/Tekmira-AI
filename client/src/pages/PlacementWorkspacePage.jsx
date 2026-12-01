import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BriefcaseBusiness, ClipboardList, GraduationCap, Mic, Upload } from 'lucide-react';
import MainLayout from '../components/MainLayout';
import { Button } from '../components/common';
import PlacementReport from '../components/placement/PlacementReport';
import RepositoryViva from '../components/placement/RepositoryViva';
import apiClient from '../services/apiClient';
import { normalizeApiError } from '../utils/apiError';

const input = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100';
const reportTabs = [
  { id: 'report', text: 'Resume and job match', icon: ClipboardList },
  { id: 'viva', text: 'Practice viva', icon: Mic }
];

function ResumeReview({ recruiter, openViva }) {
  const [resumeText, setResumeText] = useState('');
  const [resumeLinks, setResumeLinks] = useState([]);
  const [repositories, setRepositories] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  async function uploadResume(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    setBusy('Reading PDF…');
    setError('');
    try {
      const payload = new FormData();
      payload.append('resume', file);
      const { data } = await apiClient.post('/v1/placement/resume', payload, { headers: { 'Content-Type': undefined } });
      setResumeText(data.text);
      setResumeLinks(data.repositoryUrls);
      setRepositories(data.repositoryUrls.slice(0, 3).join('\n'));
      setReport(null);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setBusy('');
    }
  }

  async function analyze(event) {
    event.preventDefault();
    setError('');
    const repositoryUrls = repositories.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    if (repositoryUrls.length > 3) {
      setError('Enter up to three public GitHub repositories.');
      return;
    }
    setBusy('Reading repository source and building your report…');
    setReport(null);
    try {
      const { data } = await apiClient.post('/v1/placement/analyze', {
        resumeText, resumeLinks, repositoryUrls, jobDescription
      }, { timeout: 35_000 });
      setReport(data);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={analyze} className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="grid gap-5 lg:grid-cols-2">
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="workspace-resume" className="text-sm font-semibold">Resume text</label>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-navy-900 focus-within:ring-2 focus-within:ring-blue-600">
                <Upload className="h-4 w-4" aria-hidden="true" /> Upload a PDF
                <input type="file" className="sr-only" accept="application/pdf,.pdf" onChange={uploadResume} disabled={Boolean(busy)} />
              </label>
            </div>
            <textarea id="workspace-resume" className={input} required maxLength={30000} rows={9} value={resumeText}
              placeholder="Paste a resume or upload a PDF with selectable text." disabled={Boolean(busy)} onChange={event => {
                setResumeText(event.target.value);
                if (!event.target.value.trim()) {
                  setResumeLinks([]);
                  setRepositories('');
                  setReport(null);
                }
              }} />
          </div>
          <div className="space-y-4">
            <div>
              <label htmlFor="workspace-jd" className="mb-2 block text-sm font-semibold">Target job description</label>
              <textarea id="workspace-jd" className={input} rows={4} maxLength={15000} value={jobDescription}
                placeholder="Paste the role requirements to compare them with the resume and public code." disabled={Boolean(busy)}
                onChange={event => setJobDescription(event.target.value)} />
            </div>
            <div>
              <label htmlFor="workspace-repos" className="mb-2 block text-sm font-semibold">Public GitHub repositories</label>
              <textarea id="workspace-repos" className={input} rows={3} maxLength={1500} value={repositories}
                placeholder="https://github.com/owner/repository" aria-describedby="workspace-repos-help" disabled={Boolean(busy)}
                onChange={event => setRepositories(event.target.value)} />
              <p id="workspace-repos-help" className="mt-1 text-xs text-slate-600">Enter up to three links, one per line. Leave blank to scan the first three links found in the resume.</p>
              {resumeLinks.length > 3 && <p className="mt-1 break-all text-xs text-slate-600">Other PDF links include {resumeLinks.slice(3).join(', ')}.</p>}
            </div>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={Boolean(busy) || !resumeText.trim()}>{recruiter ? 'Review candidate evidence' : 'Analyze placement readiness'}</Button>
          {busy && <p role="status" className="text-sm text-slate-600">{busy}</p>}
        </div>
        {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      </form>

      {report && <>
        <PlacementReport report={report} recruiter={recruiter} />
        {!recruiter && report.repositories.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {report.repositories.filter(repo => repo.concepts.length).map(repo => (
              <Button key={repo.url} type="button" icon={Mic} variant="outline" onClick={() => openViva(repo.url)}>Practice viva on {repo.name}</Button>
            ))}
          </div>
        )}
      </>}
    </div>
  );
}

export default function PlacementWorkspacePage({ recruiter = false }) {
  const [params, setParams] = useSearchParams();
  const activeTab = !recruiter && params.get('tab') === 'viva' ? 'viva' : 'report';
  const [vivaRepository, setVivaRepository] = useState('');

  function openViva(url) {
    setVivaRepository(url);
    setParams({ tab: 'viva' });
  }

  return (
    <MainLayout withSidebar={false}>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-7 sm:px-6 sm:py-9">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-navy-900">{recruiter ? 'Recruiter workspace' : 'Student workspace'}</h1>
            <p className="mt-1 text-sm text-slate-600">{recruiter ? 'Review each résumé claim against public source code and the role requirements.' : 'Compare your resume and projects with a target role, then practice explaining your code.'}</p>
          </div>
          <Link to={recruiter ? '/student' : '/recruiter'} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-navy-900 hover:bg-slate-100">
            {recruiter ? <GraduationCap size={16} aria-hidden="true" /> : <BriefcaseBusiness size={16} aria-hidden="true" />}
            {recruiter ? 'Student workspace' : 'Recruiter workspace'}
          </Link>
        </header>

        {!recruiter && (
          <nav className="flex flex-wrap gap-2" aria-label="Student workspace">
            {reportTabs.map(({ id, text, icon: Icon }) => (
              <Link key={id} to={id === 'viva' ? '?tab=viva' : '/student'} aria-current={id === activeTab ? 'page' : undefined}
                className={'flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold ' + (id === activeTab ? 'bg-navy-900 text-white' : 'text-navy-900 hover:bg-slate-100')}>
                <Icon size={16} aria-hidden="true" />{text}
              </Link>
            ))}
          </nav>
        )}

        <div hidden={activeTab !== 'report'}>
          <ResumeReview recruiter={recruiter} openViva={openViva} />
        </div>
        {activeTab === 'viva' && <RepositoryViva key={vivaRepository} initialRepository={vivaRepository} />}
      </div>
    </MainLayout>
  );
}
