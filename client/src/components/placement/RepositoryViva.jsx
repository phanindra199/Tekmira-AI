import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { Button } from '../common';
import apiClient from '../../services/apiClient';
import { normalizeApiError } from '../../utils/apiError';
import { EvidenceLinks } from './PlacementReport';

const input = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100';

export default function RepositoryViva({ initialRepository }) {
  const [repositoryUrl, setRepositoryUrl] = useState(initialRepository || '');
  const [scan, setScan] = useState(null);
  const [selected, setSelected] = useState([]);
  const [practice, setPractice] = useState([]);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState('');
  const [results, setResults] = useState({});
  const [useAi, setUseAi] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [voiceError, setVoiceError] = useState('');
  const [listening, setListening] = useState(false);
  const recognition = useRef(null);
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const question = practice[index];
  const evaluation = results[question?.id];

  useEffect(() => () => {
    if (!recognition.current) return;
    const speech = recognition.current;
    speech.onresult = speech.onerror = speech.onend = null;
    speech.abort();
  }, []);

  async function loadRepository(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setScan(null);
    setSelected([]);
    setPractice([]);
    setResults({});
    setAnswer('');
    setVoiceError('');
    try {
      const { data } = await apiClient.post('/v1/placement/viva/repository', { repositoryUrl }, { timeout: 30_000 });
      setScan(data);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  }

  function startPractice() {
    setPractice(scan.questions.filter(item => selected.includes(item.id)));
    setIndex(0);
    setResults({});
    setAnswer('');
    setVoiceError('');
    setError('');
  }

  function startVoice() {
    if (!SpeechRecognition || recognition.current) return;
    setVoiceError('');
    try {
      const speech = new SpeechRecognition();
      speech.lang = 'en-IN';
      speech.continuous = true;
      recognition.current = speech;
      speech.onresult = event => {
        const added = Array.from(event.results).slice(event.resultIndex)
          .filter(result => result.isFinal).map(result => result[0].transcript.trim()).join(' ');
        if (added) setAnswer(previous => (previous.trim() + ' ' + added).trim().slice(0, 5000));
      };
      speech.onerror = () => setVoiceError('Speech recognition was interrupted or microphone access was denied. Try again or type your answer.');
      speech.onend = () => {
        recognition.current = null;
        setListening(false);
      };
      speech.start();
      setListening(true);
    } catch {
      recognition.current = null;
      setListening(false);
      setVoiceError('Speech recognition could not start. Type your answer or try again.');
    }
  }

  async function submitAnswer(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { data } = await apiClient.post('/v1/placement/viva/evaluate', {
        repositoryUrl: scan.repository.url, commit: scan.repository.commit,
        conceptId: question.id, answer, useAi
      }, { timeout: 40_000 });
      setResults(previous => ({ ...previous, [question.id]: data }));
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <form onSubmit={loadRepository} className="rounded-xl border border-slate-200 bg-white p-5">
        <label htmlFor="viva-repository" className="mb-2 block text-sm font-semibold">Public GitHub repository</label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input id="viva-repository" className={input} required maxLength={400} placeholder="https://github.com/owner/repository"
            value={repositoryUrl} onChange={event => setRepositoryUrl(event.target.value)} disabled={busy || listening} />
          <Button type="submit" disabled={busy || listening} className="shrink-0">Scan repository</Button>
        </div>
      </form>

      {scan && <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-bold text-navy-900">Choose concepts from {scan.repository.name}</h2>
        <p className="mt-1 text-sm text-slate-600">
          {scan.repository.scannedFiles} of {scan.repository.eligibleFiles} eligible source files inspected.
        </p>
        {!scan.questions.length && <p className="mt-3 text-sm text-slate-600">The inspected files didn’t produce any supported viva concepts. Try a repository with React hooks, Express routes, Prisma queries, or async JavaScript.</p>}
        {scan.questions.length > 0 && <>
          <div className="my-4 grid gap-2 sm:grid-cols-2">
            {scan.questions.map(item => (
              <label key={item.id} className="flex items-center gap-2 rounded-lg border border-slate-200 p-3 text-sm">
                <input type="checkbox" checked={selected.includes(item.id)} disabled={busy || listening}
                  onChange={event => setSelected(previous => event.target.checked ? [...previous, item.id] : previous.filter(id => id !== item.id))} />
                {item.label}
              </label>
            ))}
          </div>
          <Button type="button" onClick={startPractice} disabled={!selected.length || busy || listening}>Start selected questions</Button>
        </>}
      </section>}

      {question && (
        <form onSubmit={submitAnswer} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm font-medium text-slate-500">Question {index + 1} of {practice.length}</p>
          <h2 className="font-bold text-navy-900">{question.label}</h2>
          <p>{question.question}</p>
          <EvidenceLinks evidence={[question.evidence]} />
          <label htmlFor="viva-answer" className="block text-sm font-semibold">Your answer or transcript</label>
          <textarea id="viva-answer" className={input} rows={5} required minLength={12} maxLength={5000}
            value={answer} onChange={event => setAnswer(event.target.value)} disabled={busy || listening || Boolean(evaluation)} />
          {!evaluation && <div className="flex flex-wrap items-center gap-3">
            {SpeechRecognition && (listening
              ? <Button type="button" variant="outline" icon={MicOff} onClick={() => recognition.current?.stop()}>Stop microphone</Button>
              : <Button type="button" variant="outline" icon={Mic} onClick={startVoice} disabled={busy}>Start microphone</Button>)}
            <Button type="submit" disabled={busy || listening || answer.trim().length < 12}>Evaluate answer</Button>
          </div>}
          {!evaluation && <p className="text-xs text-slate-600">
            {SpeechRecognition ? 'Your browser may send audio to its speech recognition service. You can edit the transcript before submitting.' : 'Speech recognition is unavailable in this browser. Type your answer instead.'}
          </p>}
          {voiceError && <p role="status" className="text-sm text-amber-800">{voiceError}</p>}
          {scan.aiAvailable && !evaluation && <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={useAi} disabled={busy} onChange={event => setUseAi(event.target.checked)} />
            Send my answer and the cited code line to NVIDIA for additional coaching
          </label>}
          {evaluation && <div aria-live="polite" className="rounded-lg bg-slate-50 p-4 text-sm">
            <p className="font-semibold">Topic coverage {evaluation.score}/100</p>
            <ul className="my-2 space-y-1">
              {evaluation.criteria.map(item => <li key={item.topic}>{item.topic} — {item.addressed ? 'Mentioned' : 'Add this to your explanation'}</li>)}
            </ul>
            <p>{evaluation.nextStep}</p>
            {evaluation.aiFeedback && <p className="mt-2"><strong>NVIDIA coaching</strong> {evaluation.aiFeedback}</p>}
            {useAi && !evaluation.aiFeedback && <p className="mt-2 text-slate-600">NVIDIA coaching is unavailable for this answer.</p>}
            {index + 1 < practice.length && <Button type="button" className="mt-3" onClick={() => {
              setIndex(index + 1);
              setAnswer('');
              setVoiceError('');
              setError('');
            }}>Next question</Button>}
          </div>}
        </form>
      )}

      {busy && <p role="status" className="text-sm text-slate-600">Working…</p>}
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {practice.length > 0 && Object.keys(results).length === practice.length && <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-bold text-navy-900">Viva practice summary</h2>
        <ol className="mt-2 space-y-2 text-sm">
          {practice.map(item => <li key={item.id}>
            <strong>{item.label}</strong> · {results[item.id].score}/100
            <p className="text-slate-600">{results[item.id].nextStep}</p>
          </li>)}
        </ol>
      </section>}
    </div>
  );
}
