import type { ClassroomLesson, ClassroomPrefs, ClassroomSession } from './types';

export const SAMPLE_PHOTOSYNTHESIS_LESSON: ClassroomLesson = {
  id: 'lesson_photosynthesis_demo',
  title: 'Photosynthesis — Light & Dark Reactions',
  subtitle: 'Class 10 Science · Life Processes',
  mode: 'science',
  updatedAt: '2026-12-22T07:00:00.000Z',
  steps: [
    {
      id: 'st_1',
      heading: 'The Big Picture Equation',
      spokenText:
        'Aaj ekdam simple tareeke se Photosynthesis samajhte hain. Plant sunlight, paani aur CO2 lekar glucose aur oxygen banata hai — yeh poora reaction board par hai.',
      elementIds: ['el_eq_photo', 'el_concept_core'],
      events: [
        { id: 'ev_1a', speechSegmentId: 'st_1', startRatio: 0.0, endRatio: 0.55, targetId: 'el_concept_core', action: 'reveal', label: 'Core concept' },
        { id: 'ev_1b', speechSegmentId: 'st_1', startRatio: 0.35, endRatio: 1.0, targetId: 'el_eq_photo', action: 'show_equation', label: 'Balanced equation' },
      ],
    },
    {
      id: 'st_2',
      heading: 'Inside the Chloroplast Diagram',
      spokenText:
        'Ab chloroplast ke andar dekho. Pehle sunlight thylakoid grana tak pahunchti hai aur paani tod kar oxygen aur ATP banati hai. Phir yeh ATP stroma mein jaakar CO2 se glucose banati hai.',
      elementIds: ['el_bio_chloro', 'el_diagram_chloro', 'el_flow_steps'],
      events: [
        { id: 'ev_2bio', speechSegmentId: 'st_2', startRatio: 0.0, endRatio: 0.55, targetId: 'el_bio_chloro', action: 'reveal', label: 'Chloroplast anatomy' },
        { id: 'ev_2p1', speechSegmentId: 'st_2', startRatio: 0.08, endRatio: 0.42, targetId: 'part_grana', action: 'focus', label: 'Grana (Light Reaction)' },
        { id: 'ev_2p2', speechSegmentId: 'st_2', startRatio: 0.42, endRatio: 0.72, targetId: 'part_stroma', action: 'focus', label: 'Stroma (Calvin Cycle)' },
        { id: 'ev_2a', speechSegmentId: 'st_2', startRatio: 0.2, endRatio: 1.0, targetId: 'el_diagram_chloro', action: 'reveal', label: 'Energy flow schematic' },
        { id: 'ev_2b', speechSegmentId: 'st_2', startRatio: 0.22, endRatio: 0.46, targetId: 'n_sun->n_thy', action: 'pulse_edge', label: 'Sunlight hits Thylakoid' },
        { id: 'ev_2c', speechSegmentId: 'st_2', startRatio: 0.44, endRatio: 0.66, targetId: 'n_thy->n_o2', action: 'pulse_edge', label: 'O₂ released (Photolysis)' },
        { id: 'ev_2d', speechSegmentId: 'st_2', startRatio: 0.64, endRatio: 0.85, targetId: 'n_thy->n_str', action: 'pulse_edge', label: 'ATP moves to Stroma' },
        { id: 'ev_2e', speechSegmentId: 'st_2', startRatio: 0.82, endRatio: 1.0, targetId: 'n_str->n_glu', action: 'pulse_edge', label: 'CO₂ fixed into Glucose' },
        { id: 'ev_2f', speechSegmentId: 'st_2', startRatio: 0.72, endRatio: 1.0, targetId: 'el_flow_steps', action: 'highlight', label: '3-step sequence' },
      ],
    },
    {
      id: 'st_3',
      heading: 'Light Intensity vs Rate Graph',
      spokenText:
        'Graph pe dhyan do. Jaise jaise light badhti hai, photosynthesis tez hota hai — par ek point ke baad CO2 aur temperature limit kar dete hain, isliye curve flat ho jata hai.',
      elementIds: ['el_graph_rate'],
      events: [
        { id: 'ev_3a', speechSegmentId: 'st_3', startRatio: 0.0, endRatio: 1.0, targetId: 'el_graph_rate', action: 'highlight', label: 'Rate plateau at high light' },
      ],
    },
    {
      id: 'st_4',
      heading: 'Light vs Dark Reaction Table',
      spokenText:
        'Exam mein yeh difference table bahut aata hai. Light reaction thylakoid mein hoti hai aur light maangti hai, jabki Dark reaction stroma mein hoti hai aur ATP use karke glucose banati hai.',
      elementIds: ['el_table_compare'],
      events: [
        { id: 'ev_4a', speechSegmentId: 'st_4', startRatio: 0.0, endRatio: 1.0, targetId: 'el_table_compare', action: 'highlight', label: 'Side-by-side comparison' },
      ],
    },
    {
      id: 'st_5',
      heading: 'Chalkboard Revision Notes',
      spokenText:
        'Board par ye teen short exam points yaad rakhna: light reaction grana mein O2 deta hai, dark reaction stroma mein glucose banata hai, aur chlorophyll sirf solar energy capture karta hai.',
      elementIds: ['el_hw_recap'],
      events: [
        { id: 'ev_5hw', speechSegmentId: 'st_5', startRatio: 0.0, endRatio: 1.0, targetId: 'el_hw_recap', action: 'reveal', label: 'Writing revision notes' },
      ],
    },
    {
      id: 'st_6',
      heading: 'Quick 1-Question Check',
      spokenText:
        'Ab ek chhota sa check! Batao oxygen gas actually kis molecule ke tootne se nikalti hai? Board par sahi option tap karo.',
      elementIds: ['el_quiz_check'],
      events: [
        { id: 'ev_6a', speechSegmentId: 'st_6', startRatio: 0.0, endRatio: 1.0, targetId: 'el_quiz_check', action: 'focus', label: 'Tap your answer' },
      ],
    },
  ],
  elements: [
    {
      id: 'el_concept_core',
      kind: 'concept',
      title: 'Core Idea',
      body: 'Chloroplasts convert light energy into chemical energy stored in glucose. Takes place in two linked stages: Light Reaction and Calvin Cycle.',
      highlights: ['Autotrophic nutrition', 'Occurs inside mesophyll leaves', 'Releases O₂ as by-product'],
    },
    {
      id: 'el_eq_photo',
      kind: 'equation',
      title: 'Balanced Equation',
      latex: '6CO_2 + 12H_2O \\xrightarrow[\\text{Chlorophyll}]{\\text{Sunlight}} C_6H_{12}O_6 + 6O_2 + 6H_2O',
      derivation: [
        'Light energy splits H₂O (Photolysis) → releases O₂ gas',
        'ATP + NADPH carry chemical energy to the Stroma',
        'CO₂ is reduced into Glucose (C₆H₁₂O₆)',
      ],
      note: 'Always balance water molecules on both sides for full board marks.',
    },
    {
      id: 'el_bio_chloro',
      kind: 'bio_structure',
      title: 'Chloroplast Anatomy',
      structure: 'chloroplast',
      caption: 'Tap any labeled organelle to inspect or ask about its role.',
      parts: [
        { id: 'part_outer', label: 'Double Membrane', detail: 'Outer & inner envelope regulating transport.', x: 18, y: 30 },
        { id: 'part_grana', label: 'Grana (Thylakoids)', detail: 'Stacks where Light Reaction splits H₂O & makes ATP.', x: 48, y: 42 },
        { id: 'part_stroma', label: 'Stroma', detail: 'Fluid matrix where Calvin Cycle fixes CO₂ into glucose.', x: 74, y: 66 },
        { id: 'part_lamella', label: 'Lamellae', detail: 'Bridges linking adjacent grana stacks.', x: 38, y: 50 },
      ],
    },
    {
      id: 'el_diagram_chloro',
      kind: 'diagram',
      title: 'Chloroplast Energy Flow',
      caption: 'Directional schematic showing Light Reaction → Calvin Cycle coupling.',
      nodes: [
        { id: 'n_sun', label: 'Sunlight', sublabel: 'H₂O input', x: 14, y: 26, tone: 'amber' },
        { id: 'n_thy', label: 'Thylakoid', sublabel: 'Light Reaction', x: 42, y: 38, tone: 'emerald' },
        { id: 'n_o2', label: 'O₂ Out', sublabel: 'By-product', x: 42, y: 80, tone: 'sky' },
        { id: 'n_str', label: 'Stroma', sublabel: 'Calvin Cycle', x: 76, y: 38, tone: 'emerald' },
        { id: 'n_glu', label: 'Glucose', sublabel: 'C₆H₁₂O₆', x: 76, y: 80, tone: 'amber' },
      ],
      edges: [
        { from: 'n_sun', to: 'n_thy', label: 'Photons' },
        { from: 'n_thy', to: 'n_o2', label: 'Photolysis' },
        { from: 'n_thy', to: 'n_str', label: 'ATP / NADPH' },
        { from: 'n_str', to: 'n_glu', label: 'CO₂ fixed' },
      ],
    },
    {
      id: 'el_flow_steps',
      kind: 'flowchart',
      title: '3-Step Mechanism',
      steps: [
        { id: 'fs_1', title: 'Absorption', detail: 'Chlorophyll captures red & blue wavelengths.' },
        { id: 'fs_2', title: 'Photolysis', detail: 'H₂O splits into H⁺, electrons, and O₂.' },
        { id: 'fs_3', title: 'Reduction', detail: 'CO₂ + ATP + NADPH synthesize glucose.' },
      ],
    },
    {
      id: 'el_graph_rate',
      kind: 'graph',
      title: 'Rate vs Light Intensity',
      type: 'line',
      xLabel: 'Light Intensity',
      yLabel: 'Rate (rel. units)',
      primaryLabel: 'Normal CO₂',
      secondaryLabel: 'High CO₂',
      data: [
        { label: '0', value: 0, secondary: 0 },
        { label: '20', value: 28, secondary: 32 },
        { label: '40', value: 52, secondary: 62 },
        { label: '60', value: 64, secondary: 84 },
        { label: '80', value: 66, secondary: 94 },
        { label: '100', value: 66, secondary: 95 },
      ],
    },
    {
      id: 'el_table_compare',
      kind: 'table',
      title: 'Light vs Dark Reaction',
      headers: ['Feature', 'Light Reaction', 'Dark (Calvin Cycle)'],
      rows: [
        ['Location', 'Thylakoid (Grana)', 'Stroma'],
        ['Needs Light?', 'Yes (directly)', 'No (uses ATP)'],
        ['Input', 'H₂O, ADP, NADP⁺', 'CO₂, ATP, NADPH'],
        ['Main Output', 'O₂, ATP, NADPH', 'Glucose (C₆H₁₂O₆)'],
      ],
    },
    {
      id: 'el_hw_recap',
      kind: 'handwriting',
      title: 'Quick Exam Chalkboard Recap',
      accent: 'emerald',
      lines: [
        'Grana (Light): H₂O splits → O₂ + ATP + NADPH',
        'Stroma (Dark): CO₂ + ATP → Glucose (C₆H₁₂O₆)',
        'Tip: Oxygen always comes from Water, not CO₂!',
      ],
    },
    {
      id: 'el_quiz_check',
      kind: 'quiz',
      title: 'Check Your Understanding',
      question: 'During photosynthesis, the oxygen gas released comes directly from the splitting of which molecule?',
      options: ['Carbon Dioxide (CO₂)', 'Water (H₂O)', 'Glucose (C₆H₁₂O₆)', 'Chlorophyll'],
      correctIndex: 1,
      explanation: 'During the light reaction, photolysis splits H₂O molecules to release O₂ gas.',
    },
  ],
};

export const SAMPLE_SESSION: ClassroomSession = {
  id: 'session_photo_demo',
  title: 'Photosynthesis Interactive Lesson',
  mode: 'science',
  createdAt: '2026-12-22T07:00:00.000Z',
  updatedAt: '2026-12-22T07:02:00.000Z',
  lesson: SAMPLE_PHOTOSYNTHESIS_LESSON,
  messages: [
    {
      id: 'm_demo_u1',
      role: 'user',
      content: 'Photosynthesis ko synchronized board diagram, graph aur Hindi-English voice ke saath samjha do.',
      mode: 'science',
      createdAt: '2026-12-22T07:00:00.000Z',
    },
    {
      id: 'm_demo_a1',
      role: 'assistant',
      content:
        'Photosynthesis do linked stages mein hota hai: **Light Reaction** (thylakoid mein paani toot kar O₂ aur ATP banata hai) aur **Calvin Cycle** (stroma mein CO₂ se glucose banata hai).\n\nHit **Play Sync Lesson** on the board to watch every diagram node, equation, rate graph, and table light up step by step as I explain!',
      mode: 'science',
      createdAt: '2026-12-22T07:00:10.000Z',
      lessonId: SAMPLE_PHOTOSYNTHESIS_LESSON.id,
      followUps: ['Play Sync Lesson', 'Compare Light vs Dark', 'Ask Next Doubt'],
    },
  ],
};

export const DEFAULT_CLASSROOM_PREFS: ClassroomPrefs = {
  theme: 'dark',
  language: 'hinglish',
  selectedClass: 'Class 10',
  educationBoard: 'CBSE',
  voicePresetId: 'jarvis-kabir',
  useNeuralVoice: true,
  autoPlaySyncedVoice: false,
  voiceSpeed: 1,
};
