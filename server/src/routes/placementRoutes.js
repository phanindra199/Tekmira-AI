import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { handleResumeUpload, validateUploadedPdf } from '../middleware/uploadMiddleware.js';
import { createRateLimiter } from '../middleware/rateLimiter.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { AppError } from '../utils/AppError.js';
import { PdfExtractionService } from '../services/pdfExtractionService.js';
import { GitHubService } from '../services/githubService.js';
import { inspectPublicRepository } from '../services/repositoryConceptService.js';
import {
  MAX_REPOSITORIES, resumeRepositoryLinks, buildPlacementReport, vivaQuestions, evaluateVivaAnswer
} from '../services/placementWorkspaceService.js';
import { getNvidiaVivaFeedback, nvidiaVivaConfigured } from '../services/nvidiaVivaService.js';

const router = Router();
const repositoryInput = z.string().trim().min(1).max(400);
const analysisInput = z.object({
  resumeText: z.string().trim().min(1).max(30_000),
  resumeLinks: z.array(repositoryInput).max(20).default([]),
  repositoryUrls: z.array(repositoryInput).max(MAX_REPOSITORIES).default([]),
  jobDescription: z.string().trim().max(15_000).default('')
});
const vivaInput = z.object({ repositoryUrl: repositoryInput });
const answerInput = vivaInput.extend({
  commit: z.string().regex(/^[a-f0-9]{40}$/i),
  conceptId: z.string().min(1).max(30),
  answer: z.string().trim().min(12).max(5000),
  useAi: z.boolean().default(false)
});

router.use(createRateLimiter({ windowMs: 60_000, max: 30 }));

router.post('/resume', handleResumeUpload, validateUploadedPdf, async (req, res, next) => {
  try {
    const resume = await PdfExtractionService.extractText(req.file.buffer, { includeLinks: true });
    if (resume.isScanned) throw new AppError('This PDF has no selectable text. Upload a digital PDF or paste your resume text.', 422);
    const repositoryUrls = resumeRepositoryLinks(resume.text, resume.links).slice(0, 20);
    return ApiResponse.success(res, 'Resume text extracted', { text: resume.text.slice(0, 30_000), repositoryUrls });
  } catch (error) {
    next(error);
  }
});

router.post('/analyze', validate(analysisInput), async (req, res, next) => {
  try {
    const { resumeText, resumeLinks, repositoryUrls, jobDescription } = req.body;
    const found = resumeRepositoryLinks(resumeText, resumeLinks);
    const urls = new Map();
    for (const input of repositoryUrls.length ? repositoryUrls : found.slice(0, MAX_REPOSITORIES)) {
      const { canonicalUrl } = GitHubService.parseGitHubUrl(input);
      urls.set(canonicalUrl.toLowerCase(), canonicalUrl);
    }
    const repositories = [];
    const failures = [];
    const selected = [...urls.values()];
    const results = await Promise.allSettled(selected.map(url => inspectPublicRepository(url)));
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') repositories.push(result.value);
      else failures.push({
        url: selected[index],
        message: result.reason instanceof AppError ? result.reason.message : 'GitHub source could not be inspected.'
      });
    });
    const report = buildPlacementReport({ resumeText, resumeLinks: found, jobDescription, repositories, failures });
    return ApiResponse.success(res, 'Placement report ready', report);
  } catch (error) {
    next(error);
  }
});

router.post('/viva/repository', validate(vivaInput), async (req, res, next) => {
  try {
    const repository = await inspectPublicRepository(req.body.repositoryUrl);
    return ApiResponse.success(res, 'Repository inspected', {
      repository, questions: vivaQuestions(repository), aiAvailable: nvidiaVivaConfigured()
    });
  } catch (error) {
    next(error);
  }
});

router.post('/viva/evaluate', validate(answerInput), async (req, res, next) => {
  try {
    const { repositoryUrl, commit, conceptId, answer, useAi } = req.body;
    const repository = await inspectPublicRepository(repositoryUrl);
    if (repository.commit !== commit) throw new AppError('The repository revision changed. Reload the viva questions before submitting.', 409);
    const question = vivaQuestions(repository).find(item => item.id === conceptId);
    if (!question) throw new AppError('This concept has no source evidence in the current scan.', 422);
    const evaluation = evaluateVivaAnswer(conceptId, answer);
    const aiFeedback = useAi ? await getNvidiaVivaFeedback(question, answer) : null;
    return ApiResponse.success(res, 'Answer evaluated', { ...evaluation, aiFeedback });
  } catch (error) {
    next(error);
  }
});

export default router;
