export type MotionCategory = 'cartoon' | 'educational' | 'creative';
export type MotionCategoryPreference = 'auto' | MotionCategory;
export type MotionAspectRatio = '16:9' | '9:16' | '1:1';
export type MotionDurationPref = 'short' | 'standard' | 'detailed';

export type MascotExpression =
  | 'happy'
  | 'thinking'
  | 'explaining'
  | 'surprised'
  | 'excited'
  | 'confused'
  | 'curious'
  | 'serious'
  | 'celebrating'
  | 'speaking';

export type MascotAction =
  | 'idle'
  | 'enter_left'
  | 'enter_right'
  | 'exit_left'
  | 'exit_right'
  | 'wave'
  | 'point'
  | 'explain'
  | 'think'
  | 'walk'
  | 'jump'
  | 'celebrate'
  | 'react_shock'
  | 'speak';

export type SupportingCharacterId =
  | 'none'
  | 'student_boy'
  | 'student_girl'
  | 'teacher'
  | 'friend_bot';

export type MotionBackgroundId =
  | 'studio_dark'
  | 'studio_light'
  | 'classroom'
  | 'classroom_mysterious'
  | 'science_lab'
  | 'nature_park'
  | 'space_orbit'
  | 'anatomy_stage'
  | 'math_grid'
  | 'history_hall'
  | 'city_sunset'
  | 'brand_stage';

export type MotionAssetId =
  | 'none'
  | 'heart_pump'
  | 'photosynthesis'
  | 'gravity_orbits'
  | 'math_graph'
  | 'atom_model'
  | 'circuit_flow'
  | 'history_timeline'
  | 'mysterious_book'
  | 'chalkboard_mystery'
  | 'comic_burst'
  | 'conan_brand_logo'
  | 'product_showcase'
  | 'sound_waves'
  | 'rocket_launch';

export type CameraMove =
  | 'static'
  | 'zoom_in'
  | 'zoom_out'
  | 'pan_left'
  | 'pan_right'
  | 'follow_mascot'
  | 'hero_push';

export type SceneTransition = 'fade' | 'slide_left' | 'slide_up' | 'zoom' | 'wipe';

export type MotionSpeaker = 'narrator' | 'conan' | 'supporting';

export type MotionEmotion =
  | 'warm'
  | 'curious'
  | 'excited'
  | 'mysterious'
  | 'serious'
  | 'funny'
  | 'inspiring';

export type SceneRole =
  | 'hook'
  | 'setup'
  | 'explanation'
  | 'demonstration'
  | 'dialogue'
  | 'twist'
  | 'recap'
  | 'outro';

export type MotionCharacterPosition = 'left' | 'center' | 'right' | 'hidden';

export interface MotionDialogueLine {
  speaker: MotionSpeaker;
  text: string;
  emotion: MotionEmotion;
  delaySec: number;
}

export interface MotionScene {
  id: string;
  index: number;
  role: SceneRole;
  title: string;
  headline: string;
  visualFocus: string;
  durationSec: number;
  startSec: number;
  backgroundId: MotionBackgroundId;
  assetId: MotionAssetId;
  assetLabels: string[];
  mascotPresent: boolean;
  mascotPosition: MotionCharacterPosition;
  mascotExpression: MascotExpression;
  mascotAction: MascotAction;
  mascotScale: number;
  supportingCharacter: SupportingCharacterId;
  supportingPosition: MotionCharacterPosition;
  supportingName: string;
  cameraMove: CameraMove;
  transition: SceneTransition;
  accentColor: string;
  narration: string;
  subtitle: string;
  dialogue: MotionDialogueLine[];
  sfxCue: string;
  higgsfieldPrompt?: string;
}

export type MotionStylePreset =
  | 'auto'
  | 'flat_vector'
  | 'anime_cel'
  | 'lottie_minimal'
  | 'chalk_sketch'
  | 'cinematic_neon';

export type ResolvedMotionStylePreset = Exclude<MotionStylePreset, 'auto'>;

export interface MotionCreativeBrief {
  title: string;
  subtitle: string;
  category: MotionCategory;
  stylePreset?: ResolvedMotionStylePreset;
  targetAudience: string;
  tone: string;
  visualTheme: string;
  primaryColor: string;
  secondaryColor: string;
  coreMessage: string;
  mascotRole: string;
  soundDirection: string;
}

export interface MotionQcReport {
  passed: boolean;
  score: number;
  checks: Array<{
    name: string;
    passed: boolean;
    detail: string;
  }>;
}

export interface MotionProject {
  id: string;
  prompt: string;
  aspectRatio: MotionAspectRatio;
  stylePreset?: ResolvedMotionStylePreset;
  createdAt: string;
  updatedAt: string;
  brief: MotionCreativeBrief;
  scenes: MotionScene[];
  totalDurationSec: number;
  model: string;
  qcReport?: MotionQcReport;
}

export interface MotionQuotaInfo {
  isGuest: boolean;
  dailyUsed: number;
  dailyLimit: number;
  dailyRemaining: number;
}

export interface MotionVoiceSettings {
  muted: boolean;
  showSubtitles: boolean;
  rate: number;
  narratorPitch: number;
  conanPitch: number;
  supportingPitch: number;
}

export type MotionPipelineStageId =
  | 'understanding'
  | 'planning'
  | 'characters'
  | 'animating'
  | 'voice'
  | 'rendering'
  | 'finalizing';

export interface MotionPipelineStage {
  id: MotionPipelineStageId;
  label: string;
}

export type HiggsfieldResolution = '480p' | '720p' | '1080p';

export interface HiggsfieldModelOption {
  id: string;
  label: string;
  description: string;
}

export interface HiggsfieldStatusResponse {
  configured: boolean;
  defaultModel: string;
  models: HiggsfieldModelOption[];
}

export interface HiggsfieldJobResponse {
  requestId: string;
  status: string;
  modelId?: string;
  videoUrl?: string;
  error?: string;
}

export interface MotionVoicePersona {
  id: string;
  name: string;
  role: string;
  gender: 'male' | 'female';
  description: string;
  geminiVoice?: string;
  liveVoiceId?: string;
}

export interface MotionVoiceCatalogResponse {
  activeEngine: 'elevenlabs' | 'cartesia' | 'gemini_neural' | 'browser_tts';
  elevenLabsConfigured: boolean;
  cartesiaConfigured: boolean;
  cloneConfigured: boolean;
  geminiTtsAvailable: boolean;
  defaultPersonaId: string;
  personas: MotionVoicePersona[];
}

export interface MotionTtsResponse {
  audioBase64: string;
  mimeType: string;
  engine: string;
  voiceUsed?: string;
  personaId?: string;
  personaName?: string;
}
