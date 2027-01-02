/**
 * CONAN AI — Explainer Studio · Module E: Animation Selection Engine
 * Maps each domain and scene role to a distinct visual scene renderer type,
 * color palette, camera motion, and transition — never reusing one generic template.
 */

export const DOMAIN_VISUAL_THEMES = Object.freeze({
  math: {
    id: 'math',
    label: 'Mathematical Canvas',
    engineName: 'Skia Vector Math & Graph Engine',
    bgTop: '#07111f',
    bgBottom: '#0d1b2a',
    primary: '#38bdf8',
    secondary: '#a78bfa',
    highlight: '#fbbf24',
    gridColor: 'rgba(56, 189, 248, 0.10)',
    sceneRotation: ['equation_transform', 'function_graph', 'geometry_proof', 'kinetic_typography', 'equation_transform'],
  },
  science: {
    id: 'science',
    label: 'Scientific Visualizer',
    engineName: 'Skia Molecular & Particle Simulation Engine',
    bgTop: '#04121b',
    bgBottom: '#091f2e',
    primary: '#22d3ee',
    secondary: '#34d399',
    highlight: '#f59e0b',
    gridColor: 'rgba(34, 211, 238, 0.08)',
    sceneRotation: ['particle_physics', 'bio_process', 'molecule_orbit', 'particle_physics', 'kinetic_typography'],
  },
  history: {
    id: 'history',
    label: 'Chronicle Motion',
    engineName: 'Skia Animated Timeline & Map Engine',
    bgTop: '#16110d',
    bgBottom: '#231a13',
    primary: '#f59e0b',
    secondary: '#fb923c',
    highlight: '#fde68a',
    gridColor: 'rgba(245, 158, 11, 0.08)',
    sceneRotation: ['kinetic_typography', 'animated_timeline', 'geo_route', 'animated_timeline', 'visual_metaphor'],
  },
  technology: {
    id: 'technology',
    label: 'Systems & Code Lab',
    engineName: 'Skia Architecture & Code Motion Engine',
    bgTop: '#070a14',
    bgBottom: '#101629',
    primary: '#6366f1',
    secondary: '#06b6d4',
    highlight: '#10b981',
    gridColor: 'rgba(99, 102, 241, 0.10)',
    sceneRotation: ['network_graph', 'system_diagram', 'code_walkthrough', 'system_diagram', 'kinetic_typography'],
  },
  saas: {
    id: 'saas',
    label: 'SaaS Product Launch',
    engineName: 'Conan SaaS Motion & Glass UI Engine',
    bgTop: '#05070e',
    bgBottom: '#0b1224',
    primary: '#3b82f6',
    secondary: '#a855f7',
    highlight: '#22d3ee',
    gridColor: 'rgba(59, 130, 246, 0.11)',
    sceneRotation: ['saas_ui_showcase', 'saas_feature_bento', 'saas_metrics_dashboard', 'saas_ui_showcase', 'saas_pricing_cta'],
  },
  cinematic: {
    id: 'cinematic',
    label: 'Cinema Director Film',
    engineName: 'Conan Cinema Camera Rig & FX Engine',
    bgTop: '#04040a',
    bgBottom: '#110b1f',
    primary: '#f43f5e',
    secondary: '#8b5cf6',
    highlight: '#fbbf24',
    gridColor: 'rgba(244, 63, 94, 0.06)',
    sceneRotation: ['cinema_hero_stage', 'particle_physics', 'cinema_hero_stage', 'visual_metaphor', 'kinetic_typography'],
  },
  general: {
    id: 'general',
    label: 'Editorial Motion Graphics',
    engineName: 'Skia Kinetic Typography & Metaphor Engine',
    bgTop: '#0b0e17',
    bgBottom: '#14192a',
    primary: '#818cf8',
    secondary: '#f472b6',
    highlight: '#38bdf8',
    gridColor: 'rgba(129, 140, 248, 0.08)',
    sceneRotation: ['kinetic_typography', 'visual_metaphor', 'comparison_bars', 'visual_metaphor', 'kinetic_typography'],
  },
});

const TRANSITIONS = [
  'morph_crossfade',
  'whip_pan',
  'iris_zoom',
  'glitch_rgb',
  'shutter_wipe',
  'light_leak',
  'slide_parallax',
  'fade',
];

const SAAS_TRANSITIONS = ['morph_crossfade', 'whip_pan', 'glitch_rgb', 'shutter_wipe', 'iris_zoom'];
const CINEMA_TRANSITIONS = ['light_leak', 'morph_crossfade', 'iris_zoom', 'whip_pan', 'shutter_wipe'];

const CAMERA_MOVES = [
  'dolly_in',
  'orbit_left',
  'crane_up',
  'whip_pan',
  'crash_zoom',
  'hero_push',
  'pan_right',
  'zoom_out',
];

export function selectDomainTheme(domain) {
  return DOMAIN_VISUAL_THEMES[domain] || DOMAIN_VISUAL_THEMES.general;
}

export function selectSceneTemplate({ domain, role, sceneIndex, topicText }) {
  const theme = selectDomainTheme(domain);
  const t = String(topicText || '').toLowerCase();
  const isHeartTopic = /heart|blood|circulat|arter|vein|ventric|atrium|cardiac|valve|aorta|pulse/.test(t);

  if (isHeartTopic) {
    return 'heart_anatomy';
  }

  if (domain === 'saas') {
    if (role === 'hook') return 'saas_ui_showcase';
    if (role === 'outro') return 'saas_pricing_cta';
    return theme.sceneRotation[sceneIndex % theme.sceneRotation.length];
  }

  if (domain === 'cinematic') {
    if (role === 'hook' || role === 'outro') return 'cinema_hero_stage';
    return theme.sceneRotation[sceneIndex % theme.sceneRotation.length];
  }

  if (role === 'hook') {
    if (domain === 'science' && /black hole|orbit|gravity|planet|space|star|relativity/.test(t)) {
      return 'particle_physics';
    }
    if (domain === 'math' && /graph|curve|parabola|sine|function/.test(t)) {
      return 'function_graph';
    }
    if (domain === 'technology' && /blockchain|network|internet|neural|ai/.test(t)) {
      return 'network_graph';
    }
    return theme.sceneRotation[0];
  }

  if (role === 'demonstration') {
    if (domain === 'math') {
      if (/triangle|circle|angle|pythagoras|geometry|square/.test(t)) return 'geometry_proof';
      if (/graph|curve|parabola|derivative|sine|wave|plot/.test(t)) return 'function_graph';
      return 'equation_transform';
    }
    if (domain === 'science') {
      if (/photosynthesis|cell|plant|bio|dna|enzyme|digest/.test(t)) return 'bio_process';
      if (/atom|molecule|chemical|bond|water|carbon|gas|electron/.test(t)) return 'molecule_orbit';
      return 'particle_physics';
    }
    if (domain === 'history') {
      return /war|route|trade|march|explore|map|empire|journey/.test(t) ? 'geo_route' : 'animated_timeline';
    }
    if (domain === 'technology') {
      return /code|python|javascript|program|function|loop|algorithm/.test(t)
        ? 'code_walkthrough'
        : 'system_diagram';
    }
    return 'comparison_bars';
  }

  return theme.sceneRotation[sceneIndex % theme.sceneRotation.length];
}

export function selectTransition(sceneIndex, domain = 'general') {
  if (domain === 'saas') return SAAS_TRANSITIONS[sceneIndex % SAAS_TRANSITIONS.length];
  if (domain === 'cinematic') return CINEMA_TRANSITIONS[sceneIndex % CINEMA_TRANSITIONS.length];
  return TRANSITIONS[sceneIndex % TRANSITIONS.length];
}

export function selectCameraMove(sceneIndex) {
  return CAMERA_MOVES[sceneIndex % CAMERA_MOVES.length];
}
