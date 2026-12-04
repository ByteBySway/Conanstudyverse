import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import QRCode from 'qrcode';
import {
  AlertCircle,
  Award,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  History,
  IndianRupee,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Trophy,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  applyFreeProfileChangeOnServer,
  cancelPaidProfileOrderOnServer,
  compressProfilePictureToDataUrl,
  createPaidProfileOrderOnServer,
  ensureStudentHubAccount,
  fetchRawWeeklyLeaderboardEntries,
  getClientIstWeekInfo,
  isLeaderboardClassLevel,
  LEADERBOARD_CLASSES,
  persistProfileOrderInFirestore,
  PRESET_AVATARS,
  recordProfileChangeLogInFirestore,
  recordQuizStarsAndSync,
  recordReferralStarsAndSync,
  submitPaidProfileOrderUtrOnServer,
  subscribeUserProfileChangeLogs,
  subscribeUserProfileOrders,
  syncStudentHubWithServer,
  updateProfileOrderInFirestore,
  updateStudentHubAccount,
  upsertWeeklyLeaderboardEntry,
  verifyPublicLeaderboardOnServer,
  type DailyStarLimitsSnapshot,
} from '../lib/studentHubClient';
import { updateConanProfile } from '../lib/conanFirestore';
import { formatFirestoreErrorForUi } from '../lib/firebaseClient';
import type {
  ConanBillingAccount,
  ConanProfile,
  ConanProfileChangeLog,
  ConanProfileOrder,
  ConanStudentHubAccount,
  IstWeekInfo,
  LeaderboardClassLevel,
  PlanTierId,
  ProfileCustomizationField,
  PublicWeeklyLeaderboardRow,
  SubscriptionBadgeTier,
  UpiAppMethod,
} from '../types/conan';
import { StudentAvatar, SubscriptionBadge } from './SubscriptionBadge';

type HubTab = 'leaderboard' | 'customize' | 'stars';

interface StudentHubModalProps {
  open: boolean;
  initialTab?: HubTab;
  user: User;
  profile: ConanProfile;
  billingAccount: ConanBillingAccount | null;
  effectivePlanId: PlanTierId;
  studentHub: ConanStudentHubAccount | null;
  badgeTier: SubscriptionBadgeTier;
  badgeSignature: string;
  weekInfo: IstWeekInfo;
  onOpenBilling: () => void;
  onClose: () => void;
}

interface QuickQuizQuestion {
  q: string;
  options: string[];
  answerIndex: number;
  subject: string;
}

const QUICK_QUIZ_BY_CLASS: Record<LeaderboardClassLevel, QuickQuizQuestion[]> = {
  'Class 6': [
    {
      subject: 'Science',
      q: 'Which part of a plant primarily performs photosynthesis?',
      options: ['Root', 'Leaf', 'Stem bark', 'Seed coat'],
      answerIndex: 1,
    },
    {
      subject: 'Maths',
      q: 'What is the LCM of 12 and 18?',
      options: ['24', '36', '48', '72'],
      answerIndex: 1,
    },
    {
      subject: 'Science',
      q: 'Which nutrient is the main source of instant energy for our body?',
      options: ['Carbohydrates', 'Vitamins', 'Minerals', 'Roughage'],
      answerIndex: 0,
    },
  ],
  'Class 7': [
    {
      subject: 'Science',
      q: 'Which acid is naturally present in ant stings?',
      options: ['Citric acid', 'Formic acid', 'Acetic acid', 'Tartaric acid'],
      answerIndex: 1,
    },
    {
      subject: 'Maths',
      q: 'The sum of all interior angles of a triangle is:',
      options: ['90°', '180°', '270°', '360°'],
      answerIndex: 1,
    },
    {
      subject: 'Science',
      q: 'What is the SI unit of speed?',
      options: ['km/min', 'm/s', 'cm/h', 'm/min'],
      answerIndex: 1,
    },
  ],
  'Class 8': [
    {
      subject: 'Science',
      q: 'Which gas is produced when metals react with dilute acids?',
      options: ['Oxygen', 'Nitrogen', 'Hydrogen', 'Carbon dioxide'],
      answerIndex: 2,
    },
    {
      subject: 'Maths',
      q: 'What is the cube root of 512?',
      options: ['6', '7', '8', '9'],
      answerIndex: 2,
    },
    {
      subject: 'Science',
      q: 'Force acting per unit area is known as:',
      options: ['Momentum', 'Pressure', 'Friction', 'Work'],
      answerIndex: 1,
    },
  ],
  'Class 9': [
    {
      subject: 'Physics',
      q: 'According to Newton’s Second Law, Force F equals:',
      options: ['m / a', 'm × a', 'm × v', 'v / t'],
      answerIndex: 1,
    },
    {
      subject: 'Maths',
      q: 'Which of the following is an irrational number?',
      options: ['√16', '22/7', '√5', '0.25'],
      answerIndex: 2,
    },
    {
      subject: 'Biology',
      q: 'Which organelle is called the powerhouse of the cell?',
      options: ['Ribosome', 'Lysosome', 'Mitochondria', 'Golgi apparatus'],
      answerIndex: 2,
    },
  ],
  'Class 10': [
    {
      subject: 'Science',
      q: 'What is the focal length of a convex lens whose power is +2 D?',
      options: ['+25 cm', '+50 cm', '-50 cm', '+200 cm'],
      answerIndex: 1,
    },
    {
      subject: 'Maths',
      q: 'For a quadratic equation ax² + bx + c = 0 to have real and equal roots, D must be:',
      options: ['D > 0', 'D < 0', 'D = 0', 'D = 1'],
      answerIndex: 2,
    },
    {
      subject: 'Chemistry',
      q: 'What is the chemical formula of Plaster of Paris?',
      options: ['CaSO₄·2H₂O', 'CaSO₄·½H₂O', 'CaCO₃', 'CaOCl₂'],
      answerIndex: 1,
    },
  ],
  'Class 11': [
    {
      subject: 'Physics',
      q: 'The dimensional formula for Work / Energy is:',
      options: ['[MLT⁻²]', '[ML²T⁻²]', '[ML²T⁻³]', '[ML⁻¹T⁻²]'],
      answerIndex: 1,
    },
    {
      subject: 'Maths',
      q: 'What is the derivative of sin(x) with respect to x?',
      options: ['-cos(x)', 'cos(x)', 'tan(x)', '-sin(x)'],
      answerIndex: 1,
    },
    {
      subject: 'Chemistry',
      q: 'Avogadro’s number equals approximately:',
      options: ['6.022 × 10²³', '3.0 × 10⁸', '1.6 × 10⁻¹⁹', '9.8 × 10²'],
      answerIndex: 0,
    },
  ],
  'Class 12': [
    {
      subject: 'Physics',
      q: 'What is the SI unit of Electric Flux?',
      options: ['N·m²/C', 'N/C', 'V/m', 'J/C'],
      answerIndex: 0,
    },
    {
      subject: 'Maths',
      q: 'What is ∫ eˣ dx equal to?',
      options: ['x·eˣ + C', 'eˣ + C', 'eˣ⁻¹ + C', 'ln(x) + C'],
      answerIndex: 1,
    },
    {
      subject: 'Chemistry',
      q: 'Which law relates vapor pressure of a volatile component to its mole fraction?',
      options: ['Henry’s Law', 'Raoult’s Law', 'Faraday’s Law', 'Kohlrausch’s Law'],
      answerIndex: 1,
    },
  ],
};

function formatIstResetCountdown(nextResetUtcIso: string): string {
  const diff = Date.parse(nextResetUtcIso) - Date.now();
  if (!Number.isFinite(diff) || diff <= 0) return 'Resetting now...';
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  return `${hours}h ${mins}m`;
}

function getStarRankInfo(lifetimeStars: number): {
  title: string;
  starLevel: number;
  nextMilestone: number | null;
} {
  if (lifetimeStars >= 1000) return { title: 'Galaxy Legend', starLevel: 5, nextMilestone: null };
  if (lifetimeStars >= 400) return { title: 'Board Topper', starLevel: 4, nextMilestone: 1000 };
  if (lifetimeStars >= 150) return { title: 'Merit Scholar', starLevel: 3, nextMilestone: 400 };
  if (lifetimeStars >= 40) return { title: 'Active Learner', starLevel: 2, nextMilestone: 150 };
  return { title: 'Rising Star', starLevel: 1, nextMilestone: 40 };
}

export function StudentHubModal({
  open,
  initialTab = 'leaderboard',
  user,
  profile,
  billingAccount,
  effectivePlanId,
  studentHub,
  badgeTier,
  badgeSignature,
  weekInfo,
  onOpenBilling,
  onClose,
}: StudentHubModalProps) {
  const [activeTab, setActiveTab] = useState<HubTab>(initialTab);
  const defaultClass: LeaderboardClassLevel = isLeaderboardClassLevel(profile.selectedClass)
    ? profile.selectedClass
    : 'Class 10';
  const [selectedClass, setSelectedClass] = useState<LeaderboardClassLevel>(defaultClass);

  // Weekly Leaderboard state
  const [leaderboardRows, setLeaderboardRows] = useState<PublicWeeklyLeaderboardRow[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState('');
  const [countdownLabel, setCountdownLabel] = useState(() =>
    formatIstResetCountdown(weekInfo.nextResetUtcIso),
  );

  // Profile Customization state
  const [draftName, setDraftName] = useState(profile.displayName);
  const [draftPhoto, setDraftPhoto] = useState(
    studentHub?.photoUrl || profile.photoUrl || 'preset:nebula',
  );
  const [confirmRequest, setConfirmRequest] = useState<{
    targetField: ProfileCustomizationField;
    newValue: string;
    feeInr: 0 | 5;
  } | null>(null);
  const [activePaidCheckout, setActivePaidCheckout] = useState<{
    order: ConanProfileOrder;
    payment: {
      amountInr: 5;
      merchantUpiId: string;
      merchantName: string;
      upiUri: string;
      googlePayUri: string;
      phonePeUri: string;
    };
  } | null>(null);
  const [paidQrDataUrl, setPaidQrDataUrl] = useState('');
  const [selectedUpiApp, setSelectedUpiApp] = useState<UpiAppMethod>('google_pay_upi');
  const [utrInput, setUtrInput] = useState('');
  const [profileOrders, setProfileOrders] = useState<ConanProfileOrder[]>([]);
  const [changeLogs, setChangeLogs] = useState<ConanProfileChangeLog[]>([]);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState('');
  const [bannerSuccess, setBannerSuccess] = useState('');

  // Quick Quiz & Referral Stars state
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [quizSubmittedResult, setQuizSubmittedResult] = useState<{
    score: number;
    total: number;
    starsEarned: number;
  } | null>(null);
  const [referralInput, setReferralInput] = useState('');
  const [copiedRefCode, setCopiedRefCode] = useState(false);
  const [dailyLimits, setDailyLimits] = useState<DailyStarLimitsSnapshot | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
    setBannerError('');
    setBannerSuccess('');
    setConfirmRequest(null);
    setDraftName(profile.displayName);
    setDraftPhoto(studentHub?.photoUrl || profile.photoUrl || 'preset:nebula');
    if (isLeaderboardClassLevel(profile.selectedClass)) {
      setSelectedClass(profile.selectedClass);
    }
  }, [open, initialTab, profile.displayName, profile.photoUrl, profile.selectedClass, studentHub?.photoUrl]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void syncStudentHubWithServer({
      entitlementToken: billingAccount?.entitlementToken || '',
      displayName: profile.displayName,
      photoUrl: studentHub?.photoUrl || profile.photoUrl || 'preset:nebula',
      classLevel: profile.selectedClass,
      lifetimeStars: studentHub?.lifetimeStars ?? 0,
      weeklyStars: studentHub?.weeklyStars ?? 0,
      currentWeekKey: studentHub?.currentWeekKey || weekInfo.weekKey,
      nameChangeCount: studentHub?.nameChangeCount ?? 0,
      avatarChangeCount: studentHub?.avatarChangeCount ?? 0,
      customizationStateToken: studentHub?.customizationStateToken || '',
    })
      .then((res) => {
        if (active && res.stars.dailyLimits) {
          setDailyLimits(res.stars.dailyLimits);
        }
      })
      .catch(() => {
        // Non-blocking sync
      });
    return () => {
      active = false;
    };
  }, [
    open,
    billingAccount?.entitlementToken,
    profile.displayName,
    profile.photoUrl,
    profile.selectedClass,
    studentHub?.photoUrl,
    studentHub?.lifetimeStars,
    studentHub?.weeklyStars,
    studentHub?.currentWeekKey,
    studentHub?.nameChangeCount,
    studentHub?.avatarChangeCount,
    studentHub?.customizationStateToken,
    weekInfo.weekKey,
  ]);

  useEffect(() => {
    if (!open) return;
    const tick = () => setCountdownLabel(formatIstResetCountdown(weekInfo.nextResetUtcIso));
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, [open, weekInfo.nextResetUtcIso]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busyAction) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busyAction, onClose]);

  const loadLeaderboard = useCallback(async () => {
    setLeaderboardLoading(true);
    setLeaderboardError('');
    try {
      const activeWeekKey = weekInfo.weekKey || getClientIstWeekInfo().weekKey;
      const rawEntries = await fetchRawWeeklyLeaderboardEntries(selectedClass, activeWeekKey);
      const verified = await verifyPublicLeaderboardOnServer({
        classLevel: selectedClass,
        entries: rawEntries,
      });
      setLeaderboardRows(verified.entries);
    } catch (err) {
      setLeaderboardError(formatFirestoreErrorForUi(err, 'Unable to load weekly leaderboard.'));
    } finally {
      setLeaderboardLoading(false);
    }
  }, [selectedClass, weekInfo.weekKey]);

  useEffect(() => {
    if (!open || activeTab !== 'leaderboard') return;
    void loadLeaderboard();
  }, [open, activeTab, loadLeaderboard]);

  useEffect(() => {
    if (!open) return;
    const unsubOrders = subscribeUserProfileOrders(user.uid, setProfileOrders);
    const unsubLogs = subscribeUserProfileChangeLogs(user.uid, setChangeLogs);
    return () => {
      unsubOrders();
      unsubLogs();
    };
  }, [open, user.uid]);

  useEffect(() => {
    if (!open || !activePaidCheckout?.payment.upiUri) {
      setPaidQrDataUrl('');
      return;
    }
    let cancelled = false;
    void QRCode.toDataURL(activePaidCheckout.payment.upiUri, {
      width: 240,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#05070e', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setPaidQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setPaidQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [open, activePaidCheckout]);

  const nameChangesUsed = studentHub?.nameChangeCount ?? 0;
  const avatarChangesUsed = studentHub?.avatarChangeCount ?? 0;
  const nextNameFeeInr: 0 | 5 = nameChangesUsed === 0 ? 0 : 5;
  const nextAvatarFeeInr: 0 | 5 = avatarChangesUsed === 0 ? 0 : 5;
  const currentPhoto = studentHub?.photoUrl || profile.photoUrl || 'preset:nebula';
  const effectiveWeeklyStars =
    studentHub && studentHub.currentWeekKey === weekInfo.weekKey ? studentHub.weeklyStars : 0;

  const myLeaderboardRow = useMemo(
    () => leaderboardRows.find((r) => r.isCurrentUser) || null,
    [leaderboardRows],
  );

  const quizQuestions = QUICK_QUIZ_BY_CLASS[defaultClass];

  if (!open) return null;

  const handleRequestNameChange = () => {
    setBannerError('');
    setBannerSuccess('');
    const cleaned = draftName.trim();
    if (cleaned.length < 2 || cleaned.length > 48) {
      setBannerError('Display name must be between 2 and 48 characters.');
      return;
    }
    if (cleaned === profile.displayName) {
      setBannerError('Please enter a different display name before continuing.');
      return;
    }
    setConfirmRequest({
      targetField: 'name',
      newValue: cleaned,
      feeInr: nextNameFeeInr,
    });
  };

  const handleRequestAvatarChange = () => {
    setBannerError('');
    setBannerSuccess('');
    if (!draftPhoto) {
      setBannerError('Please select a preset avatar or upload a photo.');
      return;
    }
    if (draftPhoto === currentPhoto) {
      setBannerError('Please choose a different profile picture before continuing.');
      return;
    }
    setConfirmRequest({
      targetField: 'avatar',
      newValue: draftPhoto,
      feeInr: nextAvatarFeeInr,
    });
  };

  const handleUploadPhotoFile = async (e: ChangeEvent<HTMLInputElement>) => {
    setBannerError('');
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressProfilePictureToDataUrl(file);
      setDraftPhoto(dataUrl);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to process image.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleConfirmProfileChange = async () => {
    if (!confirmRequest) return;
    setBannerError('');
    setBannerSuccess('');
    setBusyAction('confirm-change');

    try {
      const stateToken = studentHub?.customizationStateToken || '';
      const currentValue =
        confirmRequest.targetField === 'name' ? profile.displayName : currentPhoto;

      if (confirmRequest.feeInr === 0) {
        const res = await applyFreeProfileChangeOnServer({
          targetField: confirmRequest.targetField,
          newValue: confirmRequest.newValue,
          currentValue,
          customizationStateToken: stateToken,
        });

        // Persist across profile, student hub, weekly leaderboard & immutable history
        if (confirmRequest.targetField === 'name') {
          await updateConanProfile(user.uid, { displayName: res.appliedValue });
          await updateStudentHubAccount(user.uid, {
            nameChangeCount: res.nameChangeCount,
            customizationStateToken: res.customizationStateToken,
          });
        } else {
          await updateConanProfile(user.uid, { photoUrl: res.appliedValue });
          await updateStudentHubAccount(user.uid, {
            photoUrl: res.appliedValue,
            avatarChangeCount: res.avatarChangeCount,
            customizationStateToken: res.customizationStateToken,
          });
        }

        await recordProfileChangeLogInFirestore(res.changeLog);

        if (isLeaderboardClassLevel(profile.selectedClass)) {
          await upsertWeeklyLeaderboardEntry({
            uid: user.uid,
            weekKey: weekInfo.weekKey,
            classLevel: profile.selectedClass,
            displayName:
              confirmRequest.targetField === 'name' ? res.appliedValue : profile.displayName,
            photoUrl:
              confirmRequest.targetField === 'avatar' ? res.appliedValue : currentPhoto,
            badgeTier,
            badgeSignature,
            weeklyStars: effectiveWeeklyStars,
          });
        }

        setConfirmRequest(null);
        setBannerSuccess(
          confirmRequest.targetField === 'name'
            ? `Display name updated to "${res.appliedValue}" (Free 1st change used · future name changes cost ₹5).`
            : 'Profile picture updated (Free 1st change used · future picture changes cost ₹5).',
        );
      } else {
        const idempotencyKey = `pf_${confirmRequest.targetField}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
        const created = await createPaidProfileOrderOnServer({
          targetField: confirmRequest.targetField,
          newValue: confirmRequest.newValue,
          currentValue,
          confirmedPriceInr: 5,
          idempotencyKey,
          customizationStateToken: stateToken,
        });

        await persistProfileOrderInFirestore(created.order);
        setActivePaidCheckout({
          order: created.order,
          payment: created.payment,
        });
        setUtrInput('');
        setConfirmRequest(null);
      }
    } catch (err) {
      setBannerError(formatFirestoreErrorForUi(err, 'Could not process profile customization.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleSubmitProfileUtr = async (e: FormEvent) => {
    e.preventDefault();
    if (!activePaidCheckout) return;
    setBannerError('');
    setBannerSuccess('');

    const cleanUtr = utrInput.replace(/\D+/g, '').trim();
    if (cleanUtr.length !== 12) {
      setBannerError('Please enter the exact 12-digit UPI UTR / Transaction Reference number.');
      return;
    }

    setBusyAction('submit-profile-utr');
    try {
      const res = await submitPaidProfileOrderUtrOnServer({
        orderId: activePaidCheckout.order.id,
        upiApp: selectedUpiApp,
        utrNumber: cleanUtr,
      });

      await updateProfileOrderInFirestore(res.order.id, {
        upiApp: res.order.upiApp,
        upiReferenceId: res.order.upiReferenceId,
        receiptNumber: res.order.receiptNumber,
        status: 'pending_verification',
      });

      setActivePaidCheckout(null);
      setUtrInput('');
      setBannerSuccess(res.message);
    } catch (err) {
      setBannerError(formatFirestoreErrorForUi(err, 'Could not submit UPI UTR.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelOrder = async (orderId: string, reason: 'cancelled' | 'failed' = 'cancelled') => {
    setBannerError('');
    setBannerSuccess('');
    setBusyAction(`cancel-${orderId}`);
    try {
      const res = await cancelPaidProfileOrderOnServer({ orderId, reason });
      await updateProfileOrderInFirestore(orderId, { status: reason });
      if (activePaidCheckout?.order.id === orderId) {
        setActivePaidCheckout(null);
      }
      setBannerSuccess(res.message);
    } catch (err) {
      setBannerError(formatFirestoreErrorForUi(err, 'Could not cancel order.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleSubmitQuickQuiz = async () => {
    setBannerError('');
    setBannerSuccess('');
    setBusyAction('quiz');
    try {
      const activeHub =
        studentHub ||
        (await ensureStudentHubAccount({
          uid: user.uid,
          initialPhotoUrl: currentPhoto,
          initialBadgeTier: badgeTier,
          initialBadgeSignature: badgeSignature,
          initialWeekKey: weekInfo.weekKey,
        }));
      let score = 0;
      quizQuestions.forEach((item, idx) => {
        if (quizAnswers[idx] === item.answerIndex) score += 1;
      });
      const res = await recordQuizStarsAndSync({
        uid: user.uid,
        displayName: profile.displayName,
        photoUrl: currentPhoto,
        classLevel: profile.selectedClass,
        entitlementToken: billingAccount?.entitlementToken || '',
        hub: activeHub,
        subject: `${defaultClass} Mixed Revision`,
        score,
        totalQuestions: quizQuestions.length,
      });
      if (res.dailyLimits) setDailyLimits(res.dailyLimits);
      setQuizSubmittedResult({
        score,
        total: quizQuestions.length,
        starsEarned: res.starsEarned,
      });
      setBannerSuccess(
        isLeaderboardClassLevel(profile.selectedClass)
          ? `Quiz saved to your permanent history! You earned +${res.starsEarned} weekly & lifetime stars.`
          : `Quiz saved permanently (+${res.starsEarned} stars)! Note: Weekly class leaderboards are open to Classes 6–12.`,
      );
      void loadLeaderboard();
    } catch (err) {
      setBannerError(formatFirestoreErrorForUi(err, 'Unable to submit quiz stars.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleClaimReferral = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = referralInput.trim();
    if (cleaned.length < 2) {
      setBannerError('Enter your invited classmate’s first name or school handle.');
      return;
    }
    setBannerError('');
    setBannerSuccess('');
    setBusyAction('referral');
    try {
      const activeHub =
        studentHub ||
        (await ensureStudentHubAccount({
          uid: user.uid,
          initialPhotoUrl: currentPhoto,
          initialBadgeTier: badgeTier,
          initialBadgeSignature: badgeSignature,
          initialWeekKey: weekInfo.weekKey,
        }));
      const res = await recordReferralStarsAndSync({
        uid: user.uid,
        displayName: profile.displayName,
        photoUrl: currentPhoto,
        classLevel: profile.selectedClass,
        entitlementToken: billingAccount?.entitlementToken || '',
        hub: activeHub,
        referredLabel: cleaned,
      });
      if (res.dailyLimits) setDailyLimits(res.dailyLimits);
      setReferralInput('');
      setBannerSuccess(
        `Referral recorded permanently (+${res.starsEarned} weekly & lifetime stars)!`,
      );
      void loadLeaderboard();
    } catch (err) {
      setBannerError(formatFirestoreErrorForUi(err, 'Could not record referral.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyReferralCode = async () => {
    const code = studentHub?.referralCode || '';
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedRefCode(true);
      window.setTimeout(() => setCopiedRefCode(false), 2000);
    } catch {
      setBannerError(`Referral code: ${code}`);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="student-hub-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busyAction) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2.5 backdrop-blur-sm sm:p-5"
    >
      <div className="flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-white/12 bg-[#070a14] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/10 px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <StudentAvatar photoUrl={currentPhoto} displayName={profile.displayName} size="md" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="student-hub-title"
                  className="truncate font-display text-base font-semibold text-white sm:text-lg"
                >
                  CONAN Student Hub
                </h2>
                <SubscriptionBadge tier={badgeTier} size="sm" />
              </div>
              <p className="mt-0.5 truncate text-xs text-slate-400">
                {profile.displayName} · {profile.selectedClass} · {effectiveWeeklyStars} weekly stars
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={onClose}
            aria-label="Close Student Hub"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 text-slate-400 transition-colors hover:border-white/25 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex gap-1.5 overflow-x-auto border-b border-white/8 bg-[#090d1a] px-4 py-2.5 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveTab('leaderboard')}
            className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'leaderboard'
                ? 'border border-indigo-400/45 bg-indigo-500/20 text-white'
                : 'border border-transparent text-slate-400 hover:bg-white/[0.05] hover:text-slate-200'
            }`}
          >
            <Trophy className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            <span>Weekly Leaderboard</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('customize')}
            className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'customize'
                ? 'border border-indigo-400/45 bg-indigo-500/20 text-white'
                : 'border border-transparent text-slate-400 hover:bg-white/[0.05] hover:text-slate-200'
            }`}
          >
            <UserCheck className="h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />
            <span>Customize Profile</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('stars')}
            className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'stars'
                ? 'border border-indigo-400/45 bg-indigo-500/20 text-white'
                : 'border border-transparent text-slate-400 hover:bg-white/[0.05] hover:text-slate-200'
            }`}
          >
            <Star className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            <span>Stars &amp; History</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          {bannerError && (
            <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-rose-400/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-100">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
              <span>{bannerError}</span>
            </div>
          )}
          {bannerSuccess && (
            <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-emerald-400/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-100">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
              <span>{bannerSuccess}</span>
            </div>
          )}

          {/* TAB 1: WEEKLY LEADERBOARD (CLASSES 6-12 ONLY) */}
          {activeTab === 'leaderboard' && (
            <div className="space-y-4">
              {/* IST Reset Schedule Card */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0d1221] p-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold tracking-wider text-indigo-300 uppercase">
                      {weekInfo.weekLabel} · Weekly Only
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-300">
                    Resets every <strong className="text-white">Monday at 00:00 IST</strong>. Lifetime stars, quiz history, and referral history are permanently preserved.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300/25 bg-indigo-500/12 px-3 py-1.5 text-xs font-medium text-indigo-100">
                    <Clock className="h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />
                    <span className="font-mono-tabular">Resets in {countdownLabel}</span>
                  </div>
                  <button
                    type="button"
                    disabled={leaderboardLoading}
                    onClick={() => void loadLeaderboard()}
                    aria-label="Refresh weekly leaderboard"
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 text-slate-300 hover:border-white/25 hover:text-white disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${leaderboardLoading ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </div>

              {/* Separate Class 6-12 Tabs */}
              <div
                role="tablist"
                aria-label="Select class leaderboard"
                className="flex gap-1.5 overflow-x-auto pb-1"
              >
                {LEADERBOARD_CLASSES.map((cls) => {
                  const active = selectedClass === cls;
                  return (
                    <button
                      key={cls}
                      role="tab"
                      aria-selected={active}
                      type="button"
                      onClick={() => setSelectedClass(cls)}
                      className={`shrink-0 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                        active
                          ? 'border-white/30 bg-white text-[#05060b]'
                          : 'border-white/10 bg-[#0c101d] text-slate-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      {cls}
                    </button>
                  );
                })}
              </div>

              {/* Current Student Weekly Summary */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-400/25 bg-indigo-500/[0.08] p-4">
                <div className="flex items-center gap-3">
                  <StudentAvatar photoUrl={currentPhoto} displayName={profile.displayName} size="md" />
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-semibold text-white">
                        {profile.displayName}
                      </span>
                      <SubscriptionBadge tier={badgeTier} size="xs" />
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {!isLeaderboardClassLevel(profile.selectedClass)
                        ? `Your track is ${profile.selectedClass} · Weekly rankings are for Classes 6–12 (your stars are still saved permanently)`
                        : profile.selectedClass === selectedClass
                          ? myLeaderboardRow
                            ? `Ranked #${myLeaderboardRow.rank} in ${selectedClass} this week`
                            : `Complete an AI study turn or quick quiz to enter ${selectedClass} rankings`
                          : `Viewing ${selectedClass} · Your profile class is ${profile.selectedClass}`}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-4 text-right font-mono-tabular">
                  <div>
                    <p className="text-[10px] text-slate-400 uppercase">This Week</p>
                    <p className="mt-0.5 flex items-center justify-end gap-1 text-base font-bold text-amber-300">
                      <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" aria-hidden="true" />
                      {effectiveWeeklyStars}
                    </p>
                  </div>
                  <div className="border-l border-white/10 pl-4">
                    <p className="text-[10px] text-slate-400 uppercase">Lifetime</p>
                    <p className="mt-0.5 text-base font-bold text-white">
                      {studentHub?.lifetimeStars ?? 0}
                    </p>
                  </div>
                </div>
              </div>

              {/* Leaderboard List */}
              {leaderboardError && (
                <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
                  {leaderboardError}
                </div>
              )}

              <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0b0f1c]">
                <div className="grid grid-cols-[48px_1fr_auto] items-center gap-2 border-b border-white/8 px-4 py-2.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase sm:grid-cols-[56px_1fr_110px]">
                  <span>Rank</span>
                  <span>Student</span>
                  <span className="text-right">Weekly Stars</span>
                </div>

                {leaderboardLoading ? (
                  <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin text-indigo-300" />
                    <span>Loading verified {selectedClass} rankings...</span>
                  </div>
                ) : leaderboardRows.length === 0 ? (
                  <div className="px-4 py-10 text-center">
                    <Trophy className="mx-auto h-7 w-7 text-slate-600" aria-hidden="true" />
                    <p className="mt-2 text-sm font-medium text-slate-200">
                      No stars recorded in {selectedClass} yet this week
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      Ask CONAN AI a study question or finish a 3-question Quick Quiz in the Stars tab to take Rank #1.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('stars')}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#05060b] hover:bg-indigo-100"
                    >
                      <Star className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Earn Weekly Stars</span>
                    </button>
                  </div>
                ) : (
                  <ul className="divide-y divide-white/8">
                    {leaderboardRows.map((row) => {
                      const rankStyle =
                        row.rank === 1
                          ? 'border-amber-300/50 bg-amber-400/15 text-amber-200'
                          : row.rank === 2
                            ? 'border-slate-300/45 bg-slate-300/15 text-slate-100'
                            : row.rank === 3
                              ? 'border-orange-400/40 bg-orange-500/15 text-orange-200'
                              : 'border-white/10 bg-white/[0.03] text-slate-400';

                      return (
                        <li
                          key={row.uid}
                          className={`grid grid-cols-[48px_1fr_auto] items-center gap-2 px-4 py-3 sm:grid-cols-[56px_1fr_110px] ${
                            row.isCurrentUser ? 'bg-indigo-500/[0.11]' : 'hover:bg-white/[0.02]'
                          }`}
                        >
                          <div>
                            <span
                              className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border font-mono-tabular text-xs font-bold ${rankStyle}`}
                            >
                              {row.rank}
                            </span>
                          </div>

                          <div className="flex min-w-0 items-center gap-2.5">
                            <StudentAvatar
                              photoUrl={row.photoUrl}
                              displayName={row.displayName}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate text-xs font-semibold text-white sm:text-sm">
                                  {row.displayName}
                                </span>
                                <SubscriptionBadge tier={row.badgeTier} size="xs" />
                                {row.isCurrentUser && (
                                  <span className="rounded bg-indigo-400/20 px-1.5 py-0.5 text-[10px] font-medium text-indigo-200">
                                    You
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="text-right font-mono-tabular">
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-300 sm:text-sm">
                              <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" aria-hidden="true" />
                              {row.weeklyStars}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: PROFILE CUSTOMIZATION (1st FREE, ₹5 THEREAFTER) */}
          {activeTab === 'customize' && (
            <div className="space-y-5">
              {/* Identity Preview + Server Badge Explanation */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#0d1221] p-4">
                <div className="flex items-center gap-3.5">
                  <StudentAvatar photoUrl={draftPhoto} displayName={draftName || profile.displayName} size="lg" />
                  <div>
                    <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                      Live Leaderboard &amp; Hub Preview
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="font-display text-base font-semibold text-white">
                        {draftName.trim() || profile.displayName}
                      </span>
                      <SubscriptionBadge tier={badgeTier} size="sm" />
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Badges (<span className="text-slate-200">Silver</span> ·{' '}
                      <span className="text-amber-200">Gold</span> ·{' '}
                      <span className="text-cyan-200">Platinum</span>) sync automatically with your verified subscription.
                    </p>
                  </div>
                </div>
                {effectivePlanId !== 'pro_yearly' && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenBilling();
                    }}
                    className="rounded-xl border border-indigo-400/35 bg-indigo-500/15 px-3.5 py-2 text-xs font-semibold text-indigo-100 hover:bg-indigo-500/25"
                  >
                    Upgrade Badge Tier
                  </button>
                )}
              </div>

              {/* Price Confirmation Dialog */}
              {confirmRequest && (
                <div className="rounded-2xl border border-amber-300/40 bg-amber-500/10 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold tracking-wider text-amber-200 uppercase">
                        Confirm Profile Change &amp; Price
                      </p>
                      <h3 className="mt-1 font-display text-base font-semibold text-white">
                        {confirmRequest.targetField === 'name'
                          ? `Change display name to "${confirmRequest.newValue}"`
                          : 'Update profile picture'}
                      </h3>
                      <p className="mt-1 text-xs text-slate-200">
                        {confirmRequest.feeInr === 0
                          ? 'This is your first change for this field — it is 100% FREE (₹0). Future changes to this field will cost ₹5.'
                          : 'Your free first change has already been used. This change costs ₹5 INR via verified Google Pay / PhonePe UPI. Your profile will update only after server payment verification.'}
                      </p>
                    </div>
                    <div className="shrink-0 rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-right font-mono-tabular">
                      <p className="text-[10px] text-slate-400 uppercase">Fee</p>
                      <p className="text-lg font-bold text-white">
                        {confirmRequest.feeInr === 0 ? 'FREE' : '₹5'}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyAction === 'confirm-change'}
                      onClick={() => void handleConfirmProfileChange()}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#05060b] hover:bg-indigo-100 disabled:opacity-50"
                    >
                      {busyAction === 'confirm-change' && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      <span>
                        {confirmRequest.feeInr === 0
                          ? 'Confirm Free Change (₹0)'
                          : 'Confirm & Proceed to ₹5 UPI Payment'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => setConfirmRequest(null)}
                      className="rounded-xl border border-white/15 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Active ₹5 UPI Payment Checkout */}
              {activePaidCheckout && (
                <div className="rounded-2xl border border-indigo-400/40 bg-[#0e1427] p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-3">
                    <div>
                      <span className="text-[10px] font-semibold tracking-wider text-indigo-300 uppercase">
                        Secure ₹5 UPI Verification · Order {activePaidCheckout.order.orderRef}
                      </span>
                      <h3 className="mt-0.5 font-display text-base font-semibold text-white">
                        Pay ₹5 INR for{' '}
                        {activePaidCheckout.order.targetField === 'name'
                          ? `Name "${activePaidCheckout.order.newValue}"`
                          : 'Profile Picture Change'}
                      </h3>
                    </div>
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => void handleCancelOrder(activePaidCheckout.order.id, 'cancelled')}
                      className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/20"
                    >
                      Cancel Order (₹0 Charged)
                    </button>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-[210px_1fr]">
                    <div className="flex flex-col items-center rounded-2xl border border-white/10 bg-black/30 p-3 text-center">
                      {paidQrDataUrl ? (
                        <img
                          src={paidQrDataUrl}
                          alt="₹5 UPI Payment QR Code"
                          className="h-44 w-44 rounded-xl bg-white p-1.5"
                        />
                      ) : (
                        <div className="flex h-44 w-44 items-center justify-center rounded-xl bg-white/5 text-xs text-slate-400">
                          Generating ₹5 QR...
                        </div>
                      )}
                      <p className="mt-2 font-mono-tabular text-xs font-semibold text-emerald-300">
                        Exact Amount: ₹5.00
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-400">
                        {activePaidCheckout.payment.merchantUpiId}
                      </p>
                    </div>

                    <div className="space-y-3">
                      <div className="flex flex-wrap gap-2">
                        <a
                          href={activePaidCheckout.payment.googlePayUri}
                          onClick={() => setSelectedUpiApp('google_pay_upi')}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/25"
                        >
                          <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Open Google Pay (₹5)</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                        <a
                          href={activePaidCheckout.payment.phonePeUri}
                          onClick={() => setSelectedUpiApp('phonepe_upi')}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-400/35 bg-indigo-500/15 px-3.5 py-2 text-xs font-semibold text-indigo-100 hover:bg-indigo-500/25"
                        >
                          <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Open PhonePe (₹5)</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </div>

                      <form onSubmit={handleSubmitProfileUtr} className="space-y-3">
                        <div>
                          <label
                            htmlFor="profile-utr-input"
                            className="mb-1 block text-xs font-medium text-slate-300"
                          >
                            Enter 12-Digit UPI UTR / Reference Number after paying ₹5
                          </label>
                          <input
                            id="profile-utr-input"
                            type="text"
                            inputMode="numeric"
                            maxLength={16}
                            value={utrInput}
                            onChange={(e) => setUtrInput(e.target.value)}
                            placeholder="e.g. 432819402815"
                            className="w-full rounded-xl border border-white/15 bg-[#060810] px-3.5 py-2.5 font-mono-tabular text-sm text-white focus:border-indigo-400 focus:outline-none"
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="submit"
                            disabled={busyAction === 'submit-profile-utr'}
                            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#05060b] hover:bg-indigo-100 disabled:opacity-50"
                          >
                            {busyAction === 'submit-profile-utr' && (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            )}
                            <span>Submit ₹5 UTR for Verification</span>
                          </button>
                          <span className="text-[11px] text-slate-400">
                            Applied automatically once verified. Duplicate UTRs are rejected.
                          </span>
                        </div>
                      </form>
                    </div>
                  </div>
                </div>
              )}

              {/* Name & Picture Editors */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {/* Display Name Card */}
                <div className="rounded-2xl border border-white/10 bg-[#0b0f1c] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-semibold text-white">
                      Display Name
                    </h3>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                        nextNameFeeInr === 0
                          ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                          : 'border-amber-400/35 bg-amber-500/15 text-amber-200'
                      }`}
                    >
                      {nextNameFeeInr === 0 ? '1st Change FREE' : '₹5 per change'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    Changes used: {nameChangesUsed} ·{' '}
                    {nextNameFeeInr === 0
                      ? 'Your first name change is free.'
                      : 'Subsequent name changes cost ₹5 each.'}
                  </p>

                  <input
                    type="text"
                    maxLength={48}
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    aria-label="New display name"
                    className="mt-3 w-full rounded-xl border border-white/12 bg-[#06080f] px-3.5 py-2.5 text-sm text-white focus:border-indigo-400/70 focus:outline-none"
                  />

                  <button
                    type="button"
                    disabled={Boolean(busyAction) || draftName.trim() === profile.displayName}
                    onClick={handleRequestNameChange}
                    className="mt-3 inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#05060b] transition-colors hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {nextNameFeeInr === 0 ? (
                      <span>Update Display Name (Free)</span>
                    ) : (
                      <>
                        <IndianRupee className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Change Name for ₹5</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Profile Picture Card */}
                <div className="rounded-2xl border border-white/10 bg-[#0b0f1c] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-semibold text-white">
                      Profile Picture
                    </h3>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                        nextAvatarFeeInr === 0
                          ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                          : 'border-amber-400/35 bg-amber-500/15 text-amber-200'
                      }`}
                    >
                      {nextAvatarFeeInr === 0 ? '1st Change FREE' : '₹5 per change'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    Changes used: {avatarChangesUsed} · Pick an avatar or upload your photo.
                  </p>

                  <div className="mt-3 grid grid-cols-4 gap-2">
                    {PRESET_AVATARS.map((preset) => {
                      const selected = draftPhoto === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setDraftPhoto(preset.id)}
                          aria-label={`Select ${preset.label} avatar`}
                          className={`flex flex-col items-center gap-1 rounded-xl border p-2 transition-colors ${
                            selected
                              ? 'border-indigo-400 bg-indigo-500/20'
                              : 'border-white/8 bg-black/25 hover:border-white/25'
                          }`}
                        >
                          <span
                            className={`flex h-8 w-8 items-center justify-center rounded-full border bg-gradient-to-br text-xs font-semibold text-white ${preset.gradient} ${preset.ring}`}
                          >
                            {preset.glyph}
                          </span>
                          <span className="text-[10px] text-slate-300">{preset.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void handleUploadPhotoFile(e)}
                    className="hidden"
                  />

                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.09]"
                    >
                      <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Upload Photo</span>
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(busyAction) || draftPhoto === currentPhoto}
                      onClick={handleRequestAvatarChange}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-[#05060b] hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {nextAvatarFeeInr === 0 ? 'Save Picture (Free)' : 'Change Picture for ₹5'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Pending / Recent ₹5 Profile Orders */}
              {profileOrders.length > 0 && (
                <div className="rounded-2xl border border-white/10 bg-[#0b0f1c] p-4">
                  <h3 className="font-display text-sm font-semibold text-white">
                    ₹5 Profile Customization Orders
                  </h3>
                  <ul className="mt-3 space-y-2 text-xs">
                    {profileOrders.slice(0, 6).map((ord) => (
                      <li
                        key={ord.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/8 bg-black/25 px-3 py-2.5"
                      >
                        <div>
                          <p className="font-medium text-white">
                            {ord.targetField === 'name'
                              ? `Name → "${ord.newValue}"`
                              : 'Profile Picture Update'}{' '}
                            · <span className="font-mono-tabular text-amber-200">₹{ord.amountInr}</span>
                          </p>
                          <p className="mt-0.5 font-mono-tabular text-[11px] text-slate-400">
                            {ord.orderRef}
                            {ord.upiReferenceId ? ` · UTR ${ord.upiReferenceId}` : ''}
                            {ord.receiptNumber ? ` · ${ord.receiptNumber}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase ${
                              ord.status === 'verified'
                                ? 'bg-emerald-500/20 text-emerald-200'
                                : ord.status === 'pending_verification'
                                  ? 'bg-amber-500/20 text-amber-200'
                                  : ord.status === 'failed' || ord.status === 'cancelled'
                                    ? 'bg-rose-500/20 text-rose-200'
                                    : 'bg-indigo-500/20 text-indigo-200'
                            }`}
                          >
                            {ord.status.replace(/_/g, ' ')}
                          </span>
                          {(ord.status === 'created' || ord.status === 'pending_verification') && (
                            <button
                              type="button"
                              disabled={busyAction === `cancel-${ord.id}`}
                              onClick={() => void handleCancelOrder(ord.id, 'cancelled')}
                              className="text-[11px] text-slate-400 underline hover:text-rose-300"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Immutable Change History */}
              <div className="rounded-2xl border border-white/10 bg-[#0b0f1c] p-4">
                <div className="flex items-center gap-2">
                  <History className="h-4 w-4 text-indigo-300" aria-hidden="true" />
                  <h3 className="font-display text-sm font-semibold text-white">
                    Verified Profile Change History
                  </h3>
                </div>
                {changeLogs.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-400">
                    No profile name or picture changes recorded yet. Your first name change and first picture change are free.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2 text-xs">
                    {changeLogs.slice(0, 10).map((log) => (
                      <li
                        key={log.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/8 bg-black/25 px-3 py-2"
                      >
                        <div>
                          <span className="font-semibold text-white capitalize">
                            {log.targetField === 'name' ? 'Display Name' : 'Profile Picture'}
                          </span>
                          {log.targetField === 'name' && (
                            <span className="ml-2 text-slate-300">
                              {log.previousValue} → {log.newValue}
                            </span>
                          )}
                          <p className="mt-0.5 font-mono-tabular text-[10px] text-slate-400">
                            {new Date(log.createdAtIso).toLocaleString('en-IN')} · {log.receiptNumber}
                          </p>
                        </div>
                        <span
                          className={`rounded-md px-2 py-0.5 font-mono-tabular text-[10px] font-semibold ${
                            log.amountInr === 0
                              ? 'bg-emerald-500/15 text-emerald-200'
                              : 'bg-amber-500/15 text-amber-200'
                          }`}
                        >
                          {log.amountInr === 0 ? 'FREE (1st)' : '₹5 VERIFIED'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: STARS, QUICK QUIZ & REFERRAL HISTORY (NEVER DELETED ON WEEKLY RESET) */}
          {activeTab === 'stars' && (() => {
            const lifetimeStarsCount = studentHub?.lifetimeStars ?? 0;
            const starRank = getStarRankInfo(lifetimeStarsCount);
            const quizzesRemaining = dailyLimits?.quizzesRemainingToday ?? 3;
            const quizzesLimit = dailyLimits?.quizzesDailyLimit ?? 3;
            const referralsRemaining = dailyLimits?.referralsRemainingToday ?? 3;
            const referralsLimit = dailyLimits?.referralsDailyLimit ?? 3;

            return (
            <div className="space-y-5">
              {/* KPI Summary */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-white/10 bg-[#0d1221] p-4">
                  <p className="text-[11px] font-medium text-slate-400">Current Week Stars</p>
                  <p className="mt-1.5 flex items-center gap-1.5 font-display text-2xl font-bold text-amber-300">
                    <Star className="h-5 w-5 fill-amber-300 text-amber-300" aria-hidden="true" />
                    {effectiveWeeklyStars}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Resets Monday 00:00 IST ({countdownLabel})
                  </p>
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#0d1221] p-4">
                  <p className="text-[11px] font-medium text-slate-400">Lifetime Stars &amp; Rating</p>
                  <p className="mt-1.5 flex items-center gap-1.5 font-display text-2xl font-bold text-white">
                    <Award className="h-5 w-5 text-indigo-300" aria-hidden="true" />
                    {lifetimeStarsCount}
                  </p>
                  <div className="mt-1.5 flex items-center gap-1">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`h-3 w-3 ${
                          i < starRank.starLevel
                            ? 'fill-amber-300 text-amber-300'
                            : 'text-slate-600'
                        }`}
                        aria-hidden="true"
                      />
                    ))}
                    <span className="ml-1 text-[11px] font-medium text-indigo-200">
                      {starRank.title}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[10px] text-slate-400">
                    {starRank.nextMilestone
                      ? `${Math.max(0, starRank.nextMilestone - lifetimeStarsCount)} ★ to next star rating`
                      : 'Max 5-star Scholar Rating unlocked!'}
                  </p>
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#0d1221] p-4">
                  <p className="text-[11px] font-medium text-slate-400">Verified Account Badge</p>
                  <div className="mt-2">
                    <SubscriptionBadge tier={badgeTier} size="sm" />
                  </div>
                  <p className="mt-2 text-[11px] text-slate-400">
                    {badgeTier === 'platinum'
                      ? 'Conan Pro Annual · Highest Tier'
                      : badgeTier === 'gold'
                        ? 'Conan Plus · Mid-Tier Subscriber'
                        : 'Free Starter · Upgrade for Gold/Platinum'}
                  </p>
                </div>
              </div>

              {/* Quick 3-Question CBSE Revision Quiz (+10 stars/correct) */}
              <div className="rounded-2xl border border-white/10 bg-[#0b0f1c] p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-semibold tracking-wider text-indigo-300 uppercase">
                      {defaultClass} Quick Revision Sprint
                    </span>
                    <h3 className="mt-0.5 font-display text-base font-semibold text-white">
                      Earn Weekly Stars (+10 ★ per correct answer)
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span
                      className={`rounded-md border px-2 py-0.5 font-mono-tabular text-[11px] ${
                        quizzesRemaining === 0
                          ? 'border-amber-400/35 bg-amber-500/10 text-amber-200'
                          : 'border-white/10 bg-white/[0.03] text-slate-300'
                      }`}
                    >
                      {quizzesRemaining}/{quizzesLimit} left today
                    </span>
                    <span>Total: {studentHub?.quizHistoryCount ?? 0}</span>
                  </div>
                </div>

                {quizSubmittedResult ? (
                  <div className="mt-4 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-4">
                    <div className="flex items-center gap-2 text-sm font-semibold text-emerald-200">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      <span>
                        Scored {quizSubmittedResult.score}/{quizSubmittedResult.total} · Earned +
                        {quizSubmittedResult.starsEarned} Stars!
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-300">
                      {isLeaderboardClassLevel(profile.selectedClass)
                        ? `Your score has been saved to permanent Quiz History and added to this week’s ${profile.selectedClass} leaderboard.`
                        : 'Your score has been saved to permanent Quiz History and added to your weekly & lifetime stars.'}
                    </p>
                    {quizzesRemaining > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setQuizAnswers({});
                          setQuizSubmittedResult(null);
                        }}
                        className="mt-3 rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-white/[0.12]"
                      >
                        Play Again ({quizzesRemaining} left today)
                      </button>
                    ) : (
                      <p className="mt-3 text-[11px] font-medium text-amber-200">
                        Daily fair-play cap reached ({quizzesLimit}/{quizzesLimit} quizzes today). Resets after midnight IST.
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="mt-4 space-y-4">
                    {quizQuestions.map((item, qIdx) => (
                      <div
                        key={item.q}
                        className="rounded-xl border border-white/8 bg-black/25 p-3.5"
                      >
                        <p className="text-xs font-medium text-white">
                          <span className="mr-1.5 text-indigo-300">Q{qIdx + 1} ({item.subject}):</span>
                          {item.q}
                        </p>
                        <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {item.options.map((opt, optIdx) => {
                            const picked = quizAnswers[qIdx] === optIdx;
                            return (
                              <button
                                key={opt}
                                type="button"
                                disabled={quizzesRemaining === 0}
                                onClick={() =>
                                  setQuizAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))
                                }
                                className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors disabled:opacity-50 ${
                                  picked
                                    ? 'border-indigo-400 bg-indigo-500/20 text-white'
                                    : 'border-white/10 bg-white/[0.02] text-slate-300 hover:border-white/25'
                                }`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}

                    <button
                      type="button"
                      disabled={
                        busyAction === 'quiz' ||
                        quizzesRemaining === 0 ||
                        Object.keys(quizAnswers).length < quizQuestions.length
                      }
                      onClick={() => void handleSubmitQuickQuiz()}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-white px-5 py-2 text-xs font-semibold text-[#05060b] hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {busyAction === 'quiz' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {quizzesRemaining === 0
                          ? `Daily Limit Reached (${quizzesLimit}/${quizzesLimit})`
                          : 'Submit Quiz & Claim Weekly Stars'}
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {/* Referral Stars + Permanent History */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-white/10 bg-[#0b0f1c] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Users className="h-4 w-4 text-indigo-300" aria-hidden="true" />
                      <h3 className="font-display text-sm font-semibold text-white">
                        Invite Classmates (+25 ★)
                      </h3>
                    </div>
                    <span className="font-mono-tabular text-[11px] text-slate-400">
                      {referralsRemaining}/{referralsLimit} today · Total: {studentHub?.referralHistoryCount ?? 0}
                    </span>
                  </div>

                  <div className="mt-3 flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-3 py-2">
                    <span className="font-mono-tabular text-xs font-semibold text-indigo-200">
                      {studentHub?.referralCode || 'CONANSTUDY'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyReferralCode()}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-300 hover:text-white"
                    >
                      {copiedRefCode ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-300" />
                          <span className="text-emerald-300">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>Copy Code</span>
                        </>
                      )}
                    </button>
                  </div>

                  <form onSubmit={handleClaimReferral} className="mt-3 flex gap-2">
                    <input
                      type="text"
                      maxLength={48}
                      disabled={referralsRemaining === 0 || busyAction === 'referral'}
                      value={referralInput}
                      onChange={(e) => setReferralInput(e.target.value)}
                      placeholder={
                        referralsRemaining === 0
                          ? 'Daily referral limit reached'
                          : 'Classmate name you invited'
                      }
                      className="min-w-0 flex-1 rounded-xl border border-white/12 bg-[#06080f] px-3 py-2 text-xs text-white focus:border-indigo-400 focus:outline-none disabled:opacity-50"
                    />
                    <button
                      type="submit"
                      disabled={busyAction === 'referral' || referralsRemaining === 0}
                      className="shrink-0 rounded-xl border border-indigo-400/40 bg-indigo-500/20 px-3 py-2 text-xs font-semibold text-indigo-100 hover:bg-indigo-500/30 disabled:opacity-50"
                    >
                      Log +25 ★
                    </button>
                  </form>
                </div>

                {/* Permanent Quiz & Referral History */}
                <div className="rounded-2xl border border-white/10 bg-[#0b0f1c] p-4">
                  <h3 className="font-display text-sm font-semibold text-white">
                    Permanent Quiz &amp; Referral History
                  </h3>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Preserved permanently across every Monday 00:00 IST weekly reset.
                  </p>

                  <div className="mt-3 max-h-40 space-y-1.5 overflow-y-auto text-xs">
                    {(studentHub?.recentQuizzes || []).slice(0, 5).map((q) => (
                      <div
                        key={q.id}
                        className="flex items-center justify-between rounded-lg border border-white/8 bg-black/25 px-2.5 py-1.5"
                      >
                        <span className="truncate text-slate-200">
                          Quiz · {q.subject} ({q.score}/{q.totalQuestions})
                        </span>
                        <span className="shrink-0 font-mono-tabular text-amber-300">
                          +{q.starsEarned} ★
                        </span>
                      </div>
                    ))}
                    {(studentHub?.recentReferrals || []).slice(0, 5).map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between rounded-lg border border-white/8 bg-black/25 px-2.5 py-1.5"
                      >
                        <span className="truncate text-slate-200">
                          Referral · {r.referredLabel}
                        </span>
                        <span className="shrink-0 font-mono-tabular text-emerald-300">
                          +{r.starsEarned} ★
                        </span>
                      </div>
                    ))}
                    {(studentHub?.recentQuizzes?.length ?? 0) === 0 &&
                      (studentHub?.recentReferrals?.length ?? 0) === 0 && (
                        <p className="py-3 text-slate-500">
                          Complete a Quick Quiz or invite a classmate to build your permanent study log.
                        </p>
                      )}
                  </div>
                </div>
              </div>
            </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
