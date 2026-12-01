import assert from 'node:assert/strict';
import { test } from 'node:test';
import request from 'supertest';
import app from '../../app.js';
import { inspectSource } from '../../services/conceptEvidence.js';

const api = '/api/v1/placement';
const repo = 'https://github.com/student/project';
const commit = 'a'.repeat(40);
const tree = 'b'.repeat(40);

function linkedPdf() {
  const stream = 'BT /F1 12 Tf 70 700 Td (Skills: React, JavaScript - project source) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R /Annots [6 0 R] >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream',
    '<< /Type /Annot /Subtype /Link /Rect [70 700 300 720] /A << /S /URI /URI (' + repo + ') >> >>'
  ];
  let document = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((body, index) => {
    offsets.push(document.length);
    document += (index + 1) + ' 0 obj\n' + body + '\nendobj\n';
  });
  const xref = document.length;
  document += 'xref\n0 7\n0000000000 65535 f \n';
  document += offsets.slice(1).map(offset => String(offset).padStart(10, '0') + ' 00000 n \n').join('');
  document += 'trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF';
  return Buffer.from(document);
}

test('analyzes PDF annotations, real source structures, role requirements and viva answers over HTTP', async t => {
  const source = [
    "import { useState as useCounter } from 'react';",
    'export function Count() {',
    '  const [value, setValue] = useCounter(0);',
    '  return <input value={value} onChange={event => setValue(event.target.value)} />;',
    '}'
  ].join('\n');
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const url = new URL(input);
    if (url.host === 'raw.githubusercontent.com') {
      assert.equal(options.headers.Authorization, undefined);
      assert.equal(options.redirect, 'error');
      assert.equal(url.pathname, '/student/project/' + commit + '/src/Count.jsx');
      return new Response(source);
    }
    assert.equal(url.host, 'api.github.com');
    if (url.pathname.endsWith('/commits/main')) return Response.json({ sha: commit, commit: { tree: { sha: tree } } });
    if (url.pathname.endsWith('/git/trees/' + tree)) {
      return Response.json({ tree: [{ type: 'blob', mode: '100644', path: 'src/Count.jsx', size: source.length }] });
    }
    if (url.pathname.endsWith('/student/broken')) return new Response(null, { status: 404 });
    assert.equal(url.pathname, '/repos/student/project');
    return Response.json({ default_branch: 'main', private: false });
  });

  const uploaded = await request(app).post(api + '/resume')
    .attach('resume', linkedPdf(), { filename: 'resume.pdf', contentType: 'application/pdf' }).expect(200);
  assert.deepEqual(uploaded.body.data.repositoryUrls, [repo]);
  assert.match(uploaded.body.data.text, /Skills: React/);
  assert.doesNotMatch(uploaded.body.data.text, /github\.com/);

  const analyzed = await request(app).post(api + '/analyze').send({
    resumeText: uploaded.body.data.text + '\nProjects\n' + repo + '\n' + repo.toUpperCase() + '.git',
    resumeLinks: uploaded.body.data.repositoryUrls,
    jobDescription: 'Required: React, useState\nPreferred: useEffect'
  }).expect(200);
  const report = analyzed.body.data;
  assert.equal(report.repositories.length, 1);
  assert.equal(report.repositories[0].scannedFiles, 1);
  assert.equal(report.repositories[0].partial, false);
  assert.equal(report.scores.claimEvidence, 100);
  assert.equal(report.scores.jobEvidence, 80);
  assert.equal(report.scores.readiness, 87);
  assert.equal(report.concepts.find(item => item.id === 'state').evidence[0].url, repo + '/blob/' + commit + '/src/Count.jsx#L3');
  assert.equal(report.concepts.find(item => item.id === 'forms').evidence[0].line, 4);
  assert.equal(report.concepts.find(item => item.id === 'effects').evidence.length, 0);
  assert.ok(report.roadmap.some(item => /useEffect/.test(item.label)));

  const viva = await request(app).post(api + '/viva/repository').send({ repositoryUrl: repo }).expect(200);
  assert.match(viva.body.data.questions.find(q => q.id === 'state').question, /src\/Count\.jsx at line 3/);
  assert.ok(!viva.body.data.questions.some(q => q.id === 'effects'));

  const answer = { repositoryUrl: repo, commit, conceptId: 'state', answer: 'The setter updates the state and causes React to render.' };
  const graded = await request(app).post(api + '/viva/evaluate').send(answer).expect(200);
  assert.equal(graded.body.data.score, 100);
  assert.equal(graded.body.data.aiFeedback, null);
  await request(app).post(api + '/viva/evaluate').send({ ...answer, conceptId: 'effects' }).expect(422);
  await request(app).post(api + '/viva/evaluate').send({ ...answer, commit: tree }).expect(409);

  const unavailable = await request(app).post(api + '/analyze').send({
    resumeText: 'Skills: React\nhttps://github.com/student/broken',
    jobDescription: 'React'
  }).expect(200);
  assert.equal(unavailable.body.data.repositories.length, 0);
  assert.equal(unavailable.body.data.failures.length, 1);
  assert.equal(unavailable.body.data.scores.readiness, null);
  assert.equal(unavailable.body.data.scores.jobEvidence, null);
});

test('code mentions, unused imports and a JSX file extension alone do not award React concept evidence', () => {
  const noImplementation = inspectSource('src/Empty.jsx', [
    "import { useState } from 'react';",
    '// useState(0), useEffect()',
    'export const description = "useContext()";'
  ].join('\n'));
  assert.deepEqual(noImplementation.concepts, {});
  assert.equal(noImplementation.skills.React, undefined);
  assert.equal(inspectSource('app.jsx', 'export const example = <article />;').skills.React, undefined);
  assert.equal(inspectSource('app.jsx', 'export const example = <article />;', { reactJsx: true }).skills.React.line, 1);
});
