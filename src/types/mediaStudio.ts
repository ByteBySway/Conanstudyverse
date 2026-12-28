export type ConanActiveSurface = 'chat' | 'image' | 'video';

export type ImageAspectRatio = '1:1' | '16:9' | '9:16' | '4:3' | '3:4';
export type VideoAspectRatio = '16:9' | '9:16';
export type VideoDurationSec = 5 | 8 | 10 | 15;

export type ImageStyleOption =
  | 'exact'
  | 'realistic'
  | 'illustration'
  | '3d_render'
  | 'anime'
  | 'minimalist'
  | 'watercolor';

export type VideoStyleOption =
  | 'explainer'
  | 'exact'
  | 'animation'
  | 'cartoon'
  | 'cinematic'
  | '3d'
  | 'product_ad';

export interface MediaStudioCapabilities {
  ok: boolean;
  studyPosterReady: boolean;
  aiImageConfigured: boolean;
  aiImageReason: string | null;
  explainerMp4Ready: boolean;
  explainerEngine: string;
  higgsfieldConfigured: boolean;
  aiVideoConfigured: boolean;
  aiVideoProvider: 'gemini-paid' | 'higgsfield' | null;
  aiVideoReason: string | null;
  supportedImageAspectRatios: ImageAspectRatio[];
  supportedVideoAspectRatios: VideoAspectRatio[];
  supportedVideoDurations: VideoDurationSec[];
}

export interface ExportedMediaFile {
  ok: boolean;
  id: string;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  previewUrl: string;
  downloadUrl: string;
}
