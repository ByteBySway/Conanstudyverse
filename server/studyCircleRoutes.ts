import express, { type NextFunction, type Response, Router } from 'express';
import fs from 'node:fs';
import type { CircleClassLevel, CircleResourceType, CircleSubject, UpiAppChoice } from '../src/types/studyCircle.ts';
import {
  createStrictRateLimiter,
  optionalAuthMiddleware,
  registerSessionChecker,
  requireActiveAccountMiddleware,
  requireAdminMiddleware,
  requireAuthMiddleware,
  requireVerifiedEmailMiddleware,
  type AuthedRequest,
} from './firebaseAuthMiddleware.ts';
import {
  adminAdjustStars,
  adminConfirmWeeklyCreatorRewards,
  adminManageGuild,
  adminMigrateLegacyNote,
  adminModerateNote,
  adminModerateStudent,
  adminResolveReportOrAppeal,
  adminUpdatePayoutStatus,
  adminVerifyDirectUpiOrder,
  authorizePrivateNoteDownload,
  bootstrapStudentAccount,
  buildWeeklyCreatorLeaderboard,
  createCreatorPayoutRequest,
  createCustomQuiz,
  createEncryptedBackupSnapshot,
  createGuild,
  createStarsPaymentOrder,
  customiseStudentProfile,
  exportAndEraseStudentEconomyData,
  getAdminDashboardSnapshot,
  getCreatorDashboardForUser,
  getGuildAnalyticsReport,
  getPublicSocialGraphForUser,
  getSocialSafetyStateForUser,
  getStudentSessionState,
  getWalletSummaryForUser,
  HttpError,
  joinGuild,
  listAllPublicQuizzes,
  listGuilds,
  listMarketplaceNotes,
  lookupPublicQuizByCodeOrId,
  postGuildFeedMessage,
  processVerifiedPhonePeWebhook,
  processVerifiedRazorpayWebhook,
  promoteMarketplaceNote7Days,
  reactToMarketplaceNote,
  readCircleMediaFile,
  revokeAllUserSessions,
  saveCircleMediaUpload,
  startQuizSession,
  submitDirectUpiUtr,
  submitQuizSession,
  submitReportOrAppeal,
  syncFollowRelation,
  toggleBlockUser,
  unlockPremiumNoteWithStars,
  updateGuildSettingsWithStars,
  uploadMarketplaceNote,
} from './studyCircleStore.ts';

registerSessionChecker(getStudentSessionState);

const paymentOrderLimiter = createStrictRateLimiter('payment-orders', 12, 60_000);
const noteUploadLimiter = createStrictRateLimiter('note-uploads', 8, 60_000);
const mediaUploadLimiter = createStrictRateLimiter('media-uploads', 15, 60_000);
const quizLimiter = createStrictRateLimiter('quiz-battles', 20, 60_000);
const payoutLimiter = createStrictRateLimiter('creator-payouts', 6, 60_000);

function handleRouteError(err: unknown, res: Response): void {
  if (err instanceof HttpError) {
    res.status(err.status).json({ ok: false, error: err.message });
    return;
  }
  const message = err instanceof Error ? err.message : 'Unexpected server error.';
  res.status(500).json({ ok: false, error: message });
}

export function createStudyCircleRouter(): Router {
  const router = Router();

  // ================= AUTH, SESSION REVOCATION & PROFILE CUSTOMISATION =================

  router.post('/study-circle/me/bootstrap', requireAuthMiddleware, async (req: AuthedRequest, res) => {
    try {
      const result = await bootstrapStudentAccount(req.authUser!, req.body || {});
      res.json({ ok: true, ...result });
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  router.post(
    '/study-circle/me/customise-profile',
    requireAuthMiddleware,
    requireActiveAccountMiddleware,
    requireVerifiedEmailMiddleware,
    async (req: AuthedRequest, res) => {
      try {
        const result = await customiseStudentProfile(req.authUser!, req.body || {});
        res.json({ ok: true, ...result });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  router.post('/study-circle/me/logout-all', requireAuthMiddleware, async (req: AuthedRequest, res) => {
    try {
      const result = await revokeAllUserSessions(req.authUser!.uid);
      res.json({ ok: true, ...result });
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  router.post('/study-circle/me/export-and-delete', requireAuthMiddleware, async (req: AuthedRequest, res) => {
    try {
      const result = await exportAndEraseStudentEconomyData(req.authUser!.uid);
      res.json({ ok: true, data: result });
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  // ================= STARS WALLET & SERVER-VERIFIED UPI CHECKOUT =================

  router.get('/study-circle/wallet', requireAuthMiddleware, (req: AuthedRequest, res) => {
    try {
      const wallet = getWalletSummaryForUser(req.authUser!.uid);
      res.json({ ok: true, wallet });
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  router.post(
    '/study-circle/wallet/create-order',
    requireAuthMiddleware,
    requireActiveAccountMiddleware,
    requireVerifiedEmailMiddleware,
    paymentOrderLimiter,
    async (req: AuthedRequest, res) => {
      try {
        const packId = String(req.body?.packId || '');
        const preferredApp = (req.body?.preferredApp || 'direct_qr') as UpiAppChoice;
        const result = await createStarsPaymentOrder(req.authUser!, { packId, preferredApp });
        res.json({ ok: true, ...result });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  router.post(
    '/study-circle/wallet/orders/:orderId/submit-utr',
    requireAuthMiddleware,
    requireActiveAccountMiddleware,
    requireVerifiedEmailMiddleware,
    paymentOrderLimiter,
    async (req: AuthedRequest, res) => {
      try {
        const order = await submitDirectUpiUtr(
          req.authUser!,
          String(req.params.orderId || ''),
          String(req.body?.utrId || ''),
        );
        res.json({ ok: true, order });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  // Payment webhooks: NO client auth token; strictly verified via HMAC-SHA256 signature & rawBody
  router.post('/study-circle/webhooks/razorpay', async (req: AuthedRequest, res) => {
    try {
      const sig = String(req.headers['x-razorpay-signature'] || '');
      const raw = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
      const result = await processVerifiedRazorpayWebhook(raw, sig);
      res.json({ ok: true, ...result });
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  router.post('/study-circle/webhooks/phonepe', async (req: AuthedRequest, res) => {
    try {
      const xVerify = String(req.headers['x-verify'] || '');
      const raw = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
      const result = await processVerifiedPhonePeWebhook(raw, xVerify);
      res.json({ ok: true, ...result });
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  // ================= GUILD SYSTEM & 150-STAR PERFORMANCE ANALYTICS =================

  router.get('/study-circle/guilds', optionalAuthMiddleware, (req: AuthedRequest, res) => {
    try {
      const classLevel = typeof req.query.classLevel === 'string' ? (req.query.classLevel as CircleClassLevel) : undefined;
      res.json({ ok: true, guilds: listGuilds(classLevel) });
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  router.post(
    '/study-circle/guilds',
    requireAuthMiddleware,
    requireActiveAccountMiddleware,
    requireVerifiedEmailMiddleware,
    async (req: AuthedRequest, res) => {
      try {
        const guild = await createGuild(req.authUser!, req.body || {});
        res.json({ ok: true, guild });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  router.post(
    '/study-circle/guilds/:guildId/join',
    requireAuthMiddleware,
    requireActiveAccountMiddleware,
    requireVerifiedEmailMiddleware,
    async (req: AuthedRequest, res) => {
      try {
        const guild = await joinGuild(req.authUser!, String(req.params.guildId || ''));
        res.json({ ok: true, guild });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  router.patch(
    '/study-circle/guilds/:guildId/settings',
    requireAuthMiddleware,
    requireActiveAccountMiddleware,
    requireVerifiedEmailMiddleware,
    async (req: AuthedRequest, res) => {
      try {
        const result = await updateGuildSettingsWithStars(
          req.authUser!,
          String(req.params.guildId || ''),
          req.body || {},
        );
        res.json({ ok: true, ...result });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  router.post(
    '/study-circle/guilds/:guildId/feed',
    requireAuthMiddleware,
    requireActiveAccountMiddleware,
    requireVerifiedEmailMiddleware,
    async (req: AuthedRequest, res) => {
      try {
        const guild = await postGuildFeedMessage(
          req.authUser!,
          String(req.params.guildId || ''),
          String(req.body?.body || ''),
        );
        res.json({ ok: true, guild });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  router.get(
    '/study-circle/guilds/:guildId/analytics',
    requireAuthMiddleware,
    requireActiveAccountMiddleware,
    (req: AuthedRequest, res) => {
      try {
        const report = getGuildAnalyticsReport(req.authUser!, String(req.params.guildId || ''));
        res.json({ ok: true, report });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  // ================= SERVER-GRADED QUIZ ARENA & CUSTOM SHAREABLE QUIZZES =================

  router.get('/study-circle/quizzes', optionalAuthMiddleware, (req: AuthedRequest, res) => {
    try {
      const classLevel = typeof req.query.classLevel === 'string' ? (req.query.classLevel as CircleClassLevel) : undefined;
      const subject = typeof req.query.subject === 'string' ? (req.query.subject as CircleSubject) : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      res.json({ ok: true, quizzes: listAllPublicQuizzes({ classLevel, subject, search }) });
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  router.get('/study-circle/quizzes/lookup/:codeOrId', optionalAuthMiddleware, (req: AuthedRequest, res) => {
    try {
      const result = lookupPublicQuizByCodeOrId(String(req.params.codeOrId || ''));
      res.json({ ok: true, ...result });
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  router.post(
    '/study-circle/quizzes/custom',
    requireAuthMiddleware,
    requireActiveAccountMiddleware,
    requireVerifiedEmailMiddleware,
    quizLimiter,
    async (req: AuthedRequest, res) => {
      try {
        const quiz = await createCustomQuiz(req.authUser!, req.body || {});
        res.json({ ok: true, quiz });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  // ================= MINOR-SAFE SOCIAL GRAPH & USER BLOCKING =================

  router.get('/study-circle/social/me', requireAuthMiddleware, (req: AuthedRequest, res) => {
    try {
      const state = getSocialSafetyStateForUser(req.authUser!.uid);
      res.json({ ok: true, social: state });
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  router.get('/study-circle/social/profile/:uid', optionalAuthMiddleware, (req: AuthedRequest, res) => {
    try {
      const summary = getPublicSocialGraphForUser(String(req.params.uid || ''));
      res.json({ ok: true, summary });
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  router.post(
    '/study-circle/social/block',
    requireAuthMiddleware,
    requireActiveAccountMiddleware,
    async (req: AuthedRequest, res) => {
      try {
        const social = await toggleBlockUser(req.authUser!, String(req.body?.targetUid || ''));
        res.json({ ok: true, social });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  router.post(
    '/study-circle/social/follow-sync',
    requireAuthMiddleware,
    requireActiveAccountMiddleware,
    async (req: AuthedRequest, res) => {
      try {
        const social = await syncFollowRelation(
          req.authUser!,
          String(req.body?.targetUid || ''),
          Boolean(req.body?.following),
        );
        res.json({ ok: true, social });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  router.post(
    '/study-circle/quizzes/start',
    requireAuthMiddleware,
    requireActiveAccountMiddleware,
    quizLimiter,
    async (req: AuthedRequest, res) => {
      try {
        const session = await startQuizSession(req.authUser!, {
          quizId: String(req.body?.quizId || ''),
          guildId: req.body?.guildId ? String(req.body.guildId) : undefined,
        });
        res.json({ ok: true, session });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  router.post(
    '/study-circle/quizzes/submit',
    requireAuthMiddleware,
    requireActiveAccountMiddleware,
    quizLimiter,
    async (req: AuthedRequest, res) => {
      try {
        const result = await submitQuizSession(req.authUser!, {
          sessionId: String(req.body?.sessionId || ''),
          answers: (req.body?.answers || {}) as Record<string, number>,
        });
        res.json({ ok: true, result });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  // ================= NOTES MARKETPLACE (PRIVATE STORAGE, PROMOTED, REACTIONS) =================

  router.get('/study-circle/notes', optionalAuthMiddleware, (req: AuthedRequest, res) => {
    try {
      const classLevel = typeof req.query.classLevel === 'string' ? (req.query.classLevel as CircleClassLevel) : undefined;
      const subject = typeof req.query.subject === 'string' ? (req.query.subject as CircleSubject) : undefined;
      const notes = listMarketplaceNotes({
        viewerUid: req.authUser?.uid || null,
        isAdmin: Boolean(req.authUser?.isAdmin),
        classLevel,
        subject,
      });
      res.json({ ok: true, notes });
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  router.post(
    '/study-circle/notes/upload',
    requireAuthMiddleware,
    requireActiveAccountMiddleware,
    requireVerifiedEmailMiddleware,
    noteUploadLimiter,
    express.raw({
      type: ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'],
      limit: '11mb',
    }),
    async (req: AuthedRequest, res) => {
      try {
        const metaHeader = req.headers['x-note-meta-b64'];
        if (typeof metaHeader !== 'string' || !metaHeader) {
          throw new HttpError(400, 'Missing note metadata header.');
        }
        const metaJson = JSON.parse(Buffer.from(metaHeader, 'base64').toString('utf8')) as {
          title: string;
          description: string;
          previewText?: string;
          resourceType: CircleResourceType;
          classLevel: CircleClassLevel;
          subject: CircleSubject;
          chapter: string;
          pricingType: 'free' | 'premium';
          priceStars: number;
          claimedFileType: 'pdf' | 'image';
          originalFileName: string;
        };
        const fileBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        if (fileBuffer.length < 32) {
          throw new HttpError(400, 'Uploaded file body is empty.');
        }
        const note = await uploadMarketplaceNote(
          req.authUser!,
          {
            ...metaJson,
            previewText: metaJson.previewText || '',
          },
          fileBuffer,
        );
        res.json({ ok: true, note });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  router.post(
    '/study-circle/notes/:noteId/unlock',
    requireAuthMiddleware,
    requireActiveAccountMiddleware,
    requireVerifiedEmailMiddleware,
    async (req: AuthedRequest, res) => {
      try {
        const result = await unlockPremiumNoteWithStars(
          req.authUser!,
          String(req.params.noteId || ''),
        );
        res.json({ ok: true, ...result });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  router.post(
    '/study-circle/notes/:noteId/promote',
    requireAuthMiddleware,
    requireActiveAccountMiddleware,
    requireVerifiedEmailMiddleware,
    async (req: AuthedRequest, res) => {
      try {
        const result = await promoteMarketplaceNote7Days(
          req.authUser!,
          String(req.params.noteId || ''),
        );
        res.json({ ok: true, ...result });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  router.post(
    '/study-circle/notes/:noteId/react',
    requireAuthMiddleware,
    requireActiveAccountMiddleware,
    async (req: AuthedRequest, res) => {
      try {
        const action = req.body?.action === 'helpful' ? 'helpful' : 'like';
        const note = await reactToMarketplaceNote(
          req.authUser!,
          String(req.params.noteId || ''),
          action,
        );
        res.json({ ok: true, note });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  router.get(
    '/study-circle/notes/:noteId/file',
    optionalAuthMiddleware,
    async (req: AuthedRequest, res) => {
      try {
        const access = await authorizePrivateNoteDownload(
          req.authUser,
          String(req.params.noteId || ''),
        );
        if (access.externalUrl) {
          res.json({
            ok: true,
            externalUrl: access.externalUrl,
            fileName: access.fileName,
          });
          return;
        }
        if (!access.filePath) {
          throw new HttpError(404, 'Stored note file unavailable.');
        }
        res.setHeader('Content-Type', access.mimeType);
        res.setHeader('Content-Disposition', `inline; filename="${access.fileName}"`);
        res.setHeader('Cache-Control', 'private, no-store');
        fs.createReadStream(access.filePath).pipe(res);
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  // ================= STUDY CIRCLE FEED / DOUBT / GROUP MEDIA =================

  router.post(
    '/study-circle/media/upload',
    requireAuthMiddleware,
    requireActiveAccountMiddleware,
    mediaUploadLimiter,
    express.raw({
      type: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'],
      limit: '11mb',
    }),
    async (req: AuthedRequest, res) => {
      try {
        const fileBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        if (fileBuffer.length < 32) {
          throw new HttpError(400, 'Uploaded image or file is empty.');
        }
        const section =
          typeof req.headers['x-media-section'] === 'string'
            ? req.headers['x-media-section']
            : 'posts';
        const claimedType =
          req.headers['x-media-type'] === 'pdf' ||
          req.headers['content-type'] === 'application/pdf'
            ? 'pdf'
            : 'image';
        const rawName =
          typeof req.headers['x-media-name'] === 'string'
            ? decodeURIComponent(req.headers['x-media-name'])
            : 'studyverse_upload';
        const stored = await saveCircleMediaUpload(
          req.authUser!,
          {
            section,
            claimedType,
            originalFileName: rawName,
          },
          fileBuffer,
        );
        res.json({ ok: true, ...stored });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  router.get('/study-circle/media/:fileName', (req, res) => {
    try {
      const media = readCircleMediaFile(String(req.params.fileName || ''));
      res.setHeader('Content-Type', media.mimeType);
      res.setHeader('Content-Disposition', `inline; filename="${media.fileName}"`);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      fs.createReadStream(media.filePath).pipe(res);
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  // ================= WEEKLY CREATOR LEADERBOARD, CREATOR DASHBOARD & PAYOUTS =================

  router.get('/study-circle/leaderboards/weekly-creators', optionalAuthMiddleware, (req, res) => {
    try {
      const weekId = typeof req.query.weekId === 'string' ? req.query.weekId : undefined;
      res.json({ ok: true, cycle: buildWeeklyCreatorLeaderboard(weekId) });
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  router.get('/study-circle/creator/dashboard', requireAuthMiddleware, (req: AuthedRequest, res) => {
    try {
      const dashboard = getCreatorDashboardForUser(req.authUser!.uid);
      res.json({ ok: true, dashboard });
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  router.post(
    '/study-circle/creator/payouts',
    requireAuthMiddleware,
    requireActiveAccountMiddleware,
    requireVerifiedEmailMiddleware,
    payoutLimiter,
    async (req: AuthedRequest, res) => {
      try {
        const result = await createCreatorPayoutRequest(req.authUser!, req.body || {});
        res.json({ ok: true, ...result });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  // ================= REPORTS & APPEALS =================

  router.post(
    '/study-circle/reports-appeals',
    requireAuthMiddleware,
    async (req: AuthedRequest, res) => {
      try {
        const record = await submitReportOrAppeal(req.authUser!, {
          type: req.body?.type || 'content_report',
          reportCategory: req.body?.reportCategory,
          targetType: req.body?.targetType || 'note',
          targetId: String(req.body?.targetId || ''),
          reason: String(req.body?.reason || ''),
        });
        res.json({ ok: true, record });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  // ================= ADMIN CONTROL PANEL ROUTES (ALL 13 SECTIONS) =================

  router.get(
    '/admin/study-circle/overview',
    requireAuthMiddleware,
    requireAdminMiddleware,
    (_req, res) => {
      try {
        res.json({ ok: true, ...getAdminDashboardSnapshot() });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  router.post(
    '/admin/study-circle/students/:uid/moderate',
    requireAuthMiddleware,
    requireAdminMiddleware,
    async (req: AuthedRequest, res) => {
      try {
        const student = await adminModerateStudent(
          req.authUser!,
          String(req.params.uid || ''),
          req.body || {},
        );
        res.json({ ok: true, student });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  router.post(
    '/admin/study-circle/stars/:uid/adjust',
    requireAuthMiddleware,
    requireAdminMiddleware,
    async (req: AuthedRequest, res) => {
      try {
        const wallet = await adminAdjustStars(
          req.authUser!,
          String(req.params.uid || ''),
          req.body || {},
        );
        res.json({ ok: true, wallet });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  router.post(
    '/admin/study-circle/notes/:noteId/moderate',
    requireAuthMiddleware,
    requireAdminMiddleware,
    async (req: AuthedRequest, res) => {
      try {
        const note = await adminModerateNote(
          req.authUser!,
          String(req.params.noteId || ''),
          req.body || {},
        );
        res.json({ ok: true, note });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  router.post(
    '/admin/study-circle/notes/migrate-legacy',
    requireAuthMiddleware,
    requireAdminMiddleware,
    async (req: AuthedRequest, res) => {
      try {
        const result = await adminMigrateLegacyNote(req.authUser!, req.body || {});
        res.json({ ok: true, ...result });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  router.post(
    '/admin/study-circle/guilds/:guildId/manage',
    requireAuthMiddleware,
    requireAdminMiddleware,
    async (req: AuthedRequest, res) => {
      try {
        const guild = await adminManageGuild(
          req.authUser!,
          String(req.params.guildId || ''),
          req.body || {},
        );
        res.json({ ok: true, guild });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  router.post(
    '/admin/study-circle/rewards/confirm',
    requireAuthMiddleware,
    requireAdminMiddleware,
    async (req: AuthedRequest, res) => {
      try {
        const cycle = await adminConfirmWeeklyCreatorRewards(req.authUser!, req.body || {});
        res.json({ ok: true, cycle });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  router.post(
    '/admin/study-circle/payouts/:payoutId/status',
    requireAuthMiddleware,
    requireAdminMiddleware,
    async (req: AuthedRequest, res) => {
      try {
        const payout = await adminUpdatePayoutStatus(
          req.authUser!,
          String(req.params.payoutId || ''),
          req.body || {},
        );
        res.json({ ok: true, payout });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  router.post(
    '/admin/study-circle/orders/:orderId/verify',
    requireAuthMiddleware,
    requireAdminMiddleware,
    async (req: AuthedRequest, res) => {
      try {
        const result = await adminVerifyDirectUpiOrder(
          req.authUser!,
          String(req.params.orderId || ''),
          req.body || {},
        );
        res.json({ ok: true, ...result });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  router.post(
    '/admin/study-circle/reports/:reportId/resolve',
    requireAuthMiddleware,
    requireAdminMiddleware,
    async (req: AuthedRequest, res) => {
      try {
        const report = await adminResolveReportOrAppeal(
          req.authUser!,
          String(req.params.reportId || ''),
          req.body || {},
        );
        res.json({ ok: true, report });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  router.post(
    '/admin/study-circle/backup',
    requireAuthMiddleware,
    requireAdminMiddleware,
    async (req: AuthedRequest, res) => {
      try {
        const backup = await createEncryptedBackupSnapshot(
          req.authUser!,
          String(req.body?.reason || 'Manual encrypted backup snapshot export'),
        );
        res.json({ ok: true, backup });
      } catch (err) {
        handleRouteError(err, res);
      }
    },
  );

  // Express error fallback for JSON / body parser errors
  router.use((err: unknown, _req: AuthedRequest, res: Response, _next: NextFunction) => {
    handleRouteError(err, res);
  });

  return router;
}
