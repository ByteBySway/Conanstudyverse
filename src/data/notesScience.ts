import type { ChapterNotesData } from '../types/studyverse';

export const SCIENCE_NOTES: Record<string, ChapterNotesData> = {
  's-1': {
    chapterId: 's-1',
    rectifiedBadge: 'CBSE 2026–27 NCERT Activity-Rectified · PW & BYJU’S Notes',
    overview:
      'Covers balancing chemical equations (Law of Conservation of Mass), five reaction types (Combination, Decomposition, Displacement, Double Displacement, Redox), and everyday oxidation effects (Corrosion & Rancidity).',
    keyPoints: [
      'Magnesium burns with a dazzling white flame forming white powder MgO (basic oxide); ribbon is cleaned with sandpaper to remove basic MgCO₃ layer.',
      'Heating Ferrous Sulphate (FeSO₄·7H₂O green → white → brown Fe₂O₃) emits smell of burning sulphur (SO₂ + SO₃).',
      'Heating Lead Nitrate (Pb(NO₃)₂ white) releases reddish-brown NO₂ fumes and leaves yellow PbO residue.',
      'Electrolysis of Water collects H₂ at Cathode (−) and O₂ at Anode (+) strictly in 2:1 volume ratio.',
      'Silver Chloride (AgCl white) and Silver Bromide (AgBr pale yellow) turn grey in sunlight via photolytic decomposition (used in black-and-white photography).',
    ],
    formulasAndFacts: [
      {
        title: 'Thermal Decomposition of Ferrous Sulphate & Lead Nitrate',
        expression: '2FeSO₄(s) → Fe₂O₃(s) + SO₂(g) + SO₃(g)   |   2Pb(NO₃)₂ → 2PbO + 4NO₂ + O₂',
      },
      {
        title: 'Double Displacement (Yellow & White Precipitates)',
        expression: 'Pb(NO₃)₂ + 2KI → PbI₂↓(Yellow) + 2KNO₃   |   Na₂SO₄ + BaCl₂ → BaSO₄↓(White) + 2NaCl',
      },
      {
        title: 'Redox Identification',
        expression: 'CuO + H₂ → Cu + H₂O   (CuO reduced to Cu; H₂ oxidised to H₂O)',
        note: 'Substance oxidised = Reducing Agent; Substance reduced = Oxidising Agent.',
      },
    ],
    commonTrapsRectified: [
      'Respiration is an EXOTHERMIC reaction (C₆H₁₂O₆ + 6O₂ → 6CO₂ + 6H₂O + Energy), NOT endothermic.',
      'Dilute H₂SO₄ drops are added during electrolysis of water because pure water is a poor conductor of electricity.',
    ],
    diagramTitle: 'Electrolysis of Water Apparatus (NCERT Activity 1.7)',
    diagramSubtitle: 'Cathode collects 2 volumes H₂ gas; Anode collects 1 volume O₂ gas in acidulated water',
    diagramCallouts: [
      { id: '1', label: 'Graphite Electrodes', detail: 'Inert carbon electrodes connected to a 6V DC battery.' },
      { id: '2', label: 'Cathode (−) · H₂ Gas', detail: 'Collects DOUBLE the gas volume (2H₂); burns with a pop sound.' },
      { id: '3', label: 'Anode (+) · O₂ Gas', detail: 'Collects 1 volume of O₂; rekindles a glowing wooden splinter.' },
      { id: '4', label: 'Acidulated Water', detail: 'Few drops of dil. H₂SO₄ supply ions to conduct current smoothly.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Intext p.6 Q1',
        question: 'Why should a magnesium ribbon be cleaned before burning in air?',
        solutionSteps: [
          'Magnesium reacts slowly with moist air and CO₂ to form a protective surface layer of basic magnesium carbonate / magnesium oxide.',
          'Rubbing with sandpaper removes this inert coating so pure Mg metal contacts oxygen directly.',
        ],
        finalAnswer: 'To remove the protective MgO/carbonate layer so Mg burns cleanly in air.',
      },
      {
        sourceLabel: 'NCERT Intext p.10 Q2',
        question: 'Why is the amount of gas collected in one of the test tubes in Activity 1.7 double of the amount collected in the other? Name this gas.',
        solutionSteps: [
          'Balanced reaction: 2H₂O(l) → 2H₂(g) + O₂(g).',
          'Water contains Hydrogen and Oxygen atoms in a strict 2 : 1 molar/volume ratio.',
          'Therefore hydrogen gas collected at cathode is exactly double the oxygen gas at anode.',
        ],
        finalAnswer: 'Hydrogen gas (H₂) is double because water has H:O in a 2:1 ratio.',
      },
    ],
  },
  's-2': {
    chapterId: 's-2',
    rectifiedBadge: 'CBSE 2026–27 NCERT Rectified · PW & BYJU’S Notes',
    overview:
      'Covers acid-base indicators, reactions with metals/carbonates, pH scale in daily life, Chlor-Alkali process, and family of 5 core CBSE salts with Water of Crystallisation.',
    keyPoints: [
      'Acids produce H⁺(aq) / H₃O⁺ ions ONLY in aqueous solution (dry HCl gas does NOT turn dry blue litmus red!).',
      'Always add ACID slowly to WATER with constant stirring (never water to conc. acid) because dilution is highly exothermic.',
      'pH of rain < 5.6 = Acid Rain; tooth enamel [Ca₃(PO₄)₂] corrodes when mouth pH falls below 5.5; stomach pH ≈ 1.2–2 (antacid Mg(OH)₂ neutralises excess HCl).',
      'Plaster of Paris (CaSO₄·½H₂O) is heated carefully at 373 K (100°C) from Gypsum (CaSO₄·2H₂O); overheating forms dead burnt plaster (CaSO₄).',
    ],
    formulasAndFacts: [
      {
        title: 'Chlor-Alkali Process (Brine Electrolysis)',
        expression: '2NaCl(aq) + 2H₂O(l) → 2NaOH(aq) + Cl₂(g) [Anode] + H₂(g) [Cathode]',
      },
      {
        title: 'Five CBSE Board Salts',
        expression: 'Bleaching: CaOCl₂  |  Baking: NaHCO₃  |  Washing: Na₂CO₃·10H₂O  |  PoP: CaSO₄·½H₂O',
      },
    ],
    commonTrapsRectified: [
      'Phenolphthalein stays COLOURLESS in acids and turns PINK only in bases; Methyl Orange is red in acid, yellow in base.',
      'Glucose and alcohol contain hydrogen atoms but do NOT ionise to give H⁺ ions, so they are neither acidic nor conductive.',
    ],
    diagramTitle: 'Chlor-Alkali Brine Cell & Universal pH Scale (0–14)',
    diagramSubtitle: 'Anode Cl₂ vs Cathode H₂ + NaOH yield alongside critical pH biological thresholds',
    diagramCallouts: [
      { id: '1', label: 'pH 0–6.9 (Acidic)', detail: 'Higher H⁺(aq); Gastric juice (1.2), Lemon (2.2), Acid rain (<5.6).' },
      { id: '2', label: 'pH 7.0 (Neutral)', detail: 'Pure water and neutral salts like NaCl (strong acid + strong base).' },
      { id: '3', label: 'pH 7.1–14 (Basic)', detail: 'Higher OH⁻(aq); Milk of Magnesia (10), NaOH (14).' },
      { id: '4', label: 'Chlor-Alkali Products', detail: 'Cl₂ at anode makes PVC/bleaching powder; H₂ at cathode makes ammonia/margarine.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Intext p.25 Q1',
        question: 'Why do HCl, HNO₃ etc. show acidic characters in aqueous solutions while alcohol and glucose do not?',
        solutionSteps: [
          'HCl and HNO₃ ionise in water to release free H⁺(aq) / H₃O⁺ ions responsible for acidic properties.',
          'Alcohol (C₂H₅OH) and glucose (C₆H₁₂O₆) are covalent compounds that do not dissociate into H⁺ ions in water.',
        ],
        finalAnswer: 'Because mineral acids ionise to furnish H⁺(aq) ions whereas alcohol/glucose do not.',
      },
      {
        sourceLabel: 'NCERT Intext p.33 Q4',
        question: 'Why should Plaster of Paris be stored in a moisture-proof container?',
        solutionSteps: [
          'CaSO₄·½H₂O absorbs moisture from humid air rapidly and sets into a hard solid mass of Gypsum (CaSO₄·2H₂O).',
          'Reaction: CaSO₄·½H₂O + 1½H₂O → CaSO₄·2H₂O (Gypsum).',
        ],
        finalAnswer: 'Because it reacts with moisture to form hard solid gypsum, rendering it unusable.',
      },
    ],
  },
  's-3': {
    chapterId: 's-3',
    rectifiedBadge: 'CBSE 2026–27 NCERT Rectified · PW & BYJU’S Notes',
    overview:
      'Covers physical/chemical exceptions of metals & non-metals, reactivity series, ionic bonding via electron dot, metallurgy (Roasting vs Calcination, Thermite), electrolytic refining of copper, and corrosion prevention.',
    keyPoints: [
      'Key Exceptions: Mercury (liquid metal), Gallium/Caesium (melt on palm), Iodine (lustrous non-metal), Diamond (hardest natural substance), Graphite (conducting non-metal), Alkali metals Li/Na/K (soft, cut with knife).',
      'Amphoteric Oxides (react with BOTH acids and bases): Al₂O₃ and ZnO.',
      'Roasting = heating SULPHIDE ore in EXCESS air (2ZnS + 3O₂ → 2ZnO + 2SO₂); Calcination = heating CARBONATE ore in LIMITED air (ZnCO₃ → ZnO + CO₂).',
      'Thermite Reaction (railway track welding): Fe₂O₃(s) + 2Al(s) → 2Fe(l) + Al₂O₃(s) + Heat.',
    ],
    formulasAndFacts: [
      {
        title: 'Electrolytic Refining of Copper',
        expression: 'Anode: Impure Cu  |  Cathode: Pure thin Cu strip  |  Electrolyte: Acidified CuSO₄',
        note: 'Impurities settle beneath anode as Anode Mud.',
      },
      {
        title: 'Alloys to Memorise',
        expression: 'Brass (Cu+Zn)  ·  Bronze (Cu+Sn)  ·  Solder (Pb+Sn)  ·  Amalgam (Hg alloy)',
      },
    ],
    commonTrapsRectified: [
      'Most metals do NOT release H₂ with HNO₃ because nitric acid is a strong oxidising agent—EXCEPT very dilute HNO₃ with Mg and Mn!',
      'Iron does not react with cold or hot water—it reacts ONLY with STEAM (3Fe + 4H₂O → Fe₃O₄ + 4H₂).',
    ],
    diagramTitle: 'Electrolytic Refining of Copper (NCERT Fig 3.12)',
    diagramSubtitle: 'Impure copper anode dissolves into Cu²⁺ and deposits pure Cu onto cathode',
    diagramCallouts: [
      { id: '1', label: 'Impure Cu Anode (+)', detail: 'Thick slab of blister copper; loses mass as Cu → Cu²⁺ + 2e⁻.' },
      { id: '2', label: 'Pure Cu Cathode (−)', detail: 'Thin pure strip gains mass as Cu²⁺ + 2e⁻ → Cu(s).' },
      { id: '3', label: 'Acidified CuSO₄', detail: 'Aqueous copper sulphate electrolyte conducts Cu²⁺ ions.' },
      { id: '4', label: 'Anode Mud', detail: 'Insoluble precious impurities (Ag, Au) settle below the anode.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Intext p.46 Q1',
        question: 'Why is sodium kept immersed in kerosene oil?',
        solutionSteps: [
          'Sodium lies at the top of the reactivity series and reacts vigorously with atmospheric oxygen and moisture, catching fire spontaneously.',
          'Kerosene prevents contact with both air and moisture safely.',
        ],
        finalAnswer: 'To prevent explosive reaction with atmospheric oxygen and moisture.',
      },
      {
        sourceLabel: 'NCERT Intext p.49 Q2',
        question: 'Show the formation of Na₂O and MgO by transfer of electrons.',
        solutionSteps: [
          'For MgO: Mg (2,8,2) loses 2 valence electrons to form Mg²⁺; O (2,6) gains 2 electrons to complete octet as O²⁻.',
          'For Na₂O: Two Na (2,8,1) atoms each transfer 1 electron to one O (2,6) atom yielding 2Na⁺ and O²⁻.',
        ],
        finalAnswer: 'Ionic electrovalent bonds form via complete valence electron transfer.',
      },
    ],
  },
  's-4': {
    chapterId: 's-4',
    rectifiedBadge: 'CBSE 2026–27 Full Syllabus · PW & BYJU’S Notes',
    overview:
      'Covers versatile nature of carbon (catenation & tetravalency), covalent bonding, saturated vs unsaturated hydrocarbons, functional groups, IUPAC naming, chemical reactions of carbon compounds, Ethanol/Ethanoic acid, and Soap Micelles.',
    keyPoints: [
      'Homologous Series: Successive members differ by −CH₂− unit (14 u atomic mass), share same functional group and chemical properties, with graded physical properties.',
      'General Formulae: Alkane CₙH₂ₙ₊₂, Alkene CₙH₂ₙ, Alkyne CₙH₂ₙ₋₂.',
      'Oxidation (Alkaline KMnO₄ or Acidified K₂Cr₂O₇): Ethanol → Ethanoic Acid.',
      'Esterification: CH₃COOH + C₂H₅OH ⇌ CH₃COOC₂H₅ (sweet-smelling ester) + H₂O; Saponification reverses it with NaOH to make soap.',
      'Detergents work in hard water (Ca²⁺/Mg²⁺) without forming insoluble scum, unlike soaps.',
    ],
    formulasAndFacts: [
      {
        title: 'Dehydration of Ethanol (443 K)',
        expression: 'CH₃CH₂OH —(Hot Conc. H₂SO₄)→ CH₂=CH₂ (Ethene) + H₂O',
      },
      {
        title: 'Hydrogenation (Vegetable Oil → Ghee)',
        expression: 'Unsaturated Oil + H₂ —(Ni/Pd catalyst)→ Saturated Fat',
      },
    ],
    commonTrapsRectified: [
      'In IUPAC naming of ketones (-one), numbering starts from at least 3 carbons (Propanone); Methanal (HCHO) has 1 carbon.',
      'In Micelles: Hydrophobic hydrocarbon tail points INWARD toward oil/grease, while hydrophilic ionic head (−COO⁻Na⁺) faces OUTWARD toward water!',
    ],
    diagramTitle: 'Soap Micelle Formation & Covalent Carbon Bonding',
    diagramSubtitle: 'Hydrophilic ionic head in water vs hydrophobic hydrocarbon tails trapping oil droplet',
    diagramCallouts: [
      { id: '1', label: 'Hydrophobic Tail', detail: 'Long non-polar hydrocarbon chain dissolves in oil/dirt droplet.' },
      { id: '2', label: 'Hydrophilic Head (−COO⁻Na⁺)', detail: 'Polar ionic end faces outward into surrounding water molecules.' },
      { id: '3', label: 'Oil Droplet Core', detail: 'Trapped at the centre as emulsion and rinsed away cleanly.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Intext p.68 Q1',
        question: 'How many structural isomers can you draw for pentane (C₅H₁₂)?',
        solutionSteps: [
          '1. n-pentane: straight 5-carbon chain CH₃−CH₂−CH₂−CH₂−CH₃.',
          '2. Isopentane (2-methylbutane): 4-carbon chain with 1 methyl branch at C-2.',
          '3. Neopentane (2,2-dimethylpropane): 3-carbon chain with 2 methyl branches at C-2.',
        ],
        finalAnswer: 'Three structural isomers: n-pentane, 2-methylbutane, and 2,2-dimethylpropane.',
      },
      {
        sourceLabel: 'NCERT Intext p.71 Q2',
        question: 'Why is the conversion of ethanol to ethanoic acid an oxidation reaction?',
        solutionSteps: [
          'CH₃CH₂OH + 2[O] —(Alkaline KMnO₄)→ CH₃COOH + H₂O.',
          'Ethanol gains one oxygen atom and loses two hydrogen atoms per molecule, fulfilling both definitions of oxidation.',
        ],
        finalAnswer: 'Because oxygen is added and hydrogen is removed from ethanol.',
      },
    ],
  },
  's-5': {
    chapterId: 's-5',
    rectifiedBadge: 'CBSE 2026–27 High-Weightage · PW & BYJU’S Notes',
    overview:
      'Covers Autotrophic & Heterotrophic Nutrition (Human Digestive enzymes), Aerobic/Anaerobic Respiration (3 pathways of pyruvate), Human Heart Double Circulation, Plant Xylem/Phloem transport, and Nephron Urine Formation.',
    keyPoints: [
      'Photosynthesis Events: (1) Absorption of light by chlorophyll, (2) Conversion of light to chemical energy + photolysis of water, (3) Reduction of CO₂ to carbohydrates.',
      'Digestion Enzymes: Salivary Amylase (starch → maltose), Pepsin (proteins in acidic HCl pH), Trypsin (proteins in alkaline small intestine), Lipase (emulsified fats), Bile (no enzyme, emulsifies fat & neutralises chyme).',
      'Human Heart Double Circulation: Blood passes twice through heart per cycle—Deoxygenated (RA → RV → Pulmonary Artery → Lungs) & Oxygenated (Pulmonary Vein → LA → LV → Aorta → Body).',
      'Nephrons filter blood via Glomerulus + Bowman’s Capsule and selectively reabsorb glucose, amino acids, salts, and major water in tubules.',
    ],
    formulasAndFacts: [
      {
        title: 'Balanced Photosynthesis Equation',
        expression: '6CO₂ + 12H₂O —(Chlorophyll/Sunlight)→ C₆H₁₂O₆ + 6O₂ + 6H₂O',
      },
      {
        title: '3 Pyruvate Breakdown Pathways',
        expression: 'Yeast (No O₂): Ethanol+CO₂+2ATP | Muscle (Lack O₂): Lactic Acid+2ATP | Mitochondria (O₂): CO₂+H₂O+38ATP',
      },
    ],
    commonTrapsRectified: [
      'Pulmonary ARTERY carries DEOXYGENATED blood (to lungs), and Pulmonary VEIN carries OXYGENATED blood (to left atrium)—classic CBSE MCQ trap!',
      'Xylem transports water UNIDIRECTIONALLY (dead tracheids/vessels via root pressure + transpiration pull); Phloem translocates sucrose BIDIRECTIONALLY using ATP.',
    ],
    diagramTitle: 'Human Heart Double Circulation & Nephron Unit',
    diagramSubtitle: 'Four chambers (RA/RV/LA/LV), septum separation, and nephron filtration pathway',
    diagramCallouts: [
      { id: '1', label: 'Right Chambers (RA/RV)', detail: 'Receive deoxygenated blood via Vena Cava; pump to lungs via Pulmonary Artery.' },
      { id: '2', label: 'Left Chambers (LA/LV)', detail: 'Receive O₂-rich blood from Pulmonary Vein; thick-walled LV pumps via Aorta.' },
      { id: '3', label: 'Septum & Valves', detail: 'Prevent mixing of O₂/CO₂ blood and stop backflow.' },
      { id: '4', label: 'Bowman’s Capsule & Tubule', detail: 'Ultrafiltration at glomerulus followed by selective reabsorption of glucose & water.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Intext p.81 Q1',
        question: 'Why is diffusion insufficient to meet the oxygen requirements of multicellular organisms like humans?',
        solutionSteps: [
          'In large multicellular bodies, most internal cells are not in direct contact with the surrounding environment.',
          'Simple diffusion is extremely slow across body thickness (would take years to reach toes).',
          'Hence specialised respiratory organs and blood circulatory transport (haemoglobin) are essential.',
        ],
        finalAnswer: 'Internal cells lack direct environmental contact and diffusion is far too slow.',
      },
      {
        sourceLabel: 'NCERT Intext p.96 Q3',
        question: 'Why is it necessary to separate oxygenated and deoxygenated blood in mammals and birds?',
        solutionSteps: [
          'Warm-blooded mammals and birds have high energy requirements to maintain constant body temperature.',
          'Complete separation ensures efficient continuous oxygen supply for maximum cellular respiration.',
        ],
        finalAnswer: 'To supply high oxygen continuously for maintaining constant body temperature.',
      },
    ],
  },
  's-6': {
    chapterId: 's-6',
    rectifiedBadge: 'CBSE 2026–27 NCERT Rectified · PW & BYJU’S Notes',
    overview:
      'Covers Neuron signal transmission across synapses, Reflex Arc, Human Brain divisions (Forebrain, Midbrain, Hindbrain), Plant Tropic/Nastic movements & Phytohormones, and Human Endocrine Glands.',
    keyPoints: [
      'Impulse path: Dendrite → Cell Body → Axon → Nerve Ending (electrical converts to chemical neurotransmitters across Synapse gap).',
      'Forebrain (Cerebrum): thinking, memory, voluntary control; Midbrain: visual/auditory reflexes; Hindbrain: Cerebellum (posture & balance), Pons (respiration relay), Medulla (involuntary BP, salivation, vomiting).',
      'Plant Hormones: Auxin (cell elongation & phototropism), Gibberellin (stem growth), Cytokinin (cell division in fruits/seeds), Abscisic Acid / ABA (growth inhibitor, leaf wilting).',
      'Feedback Mechanism: High blood sugar triggers Pancreas beta-cells to secrete Insulin; low sugar decreases insulin secretion.',
    ],
    formulasAndFacts: [
      {
        title: 'Key Endocrine Glands',
        expression: 'Thyroid (Thyroxine/Iodine) · Pituitary (Growth) · Adrenal (Adrenaline) · Pancreas (Insulin)',
      },
      {
        title: 'Reflex Arc Sequence',
        expression: 'Receptor → Sensory Neuron → Spinal Cord (Relay) → Motor Neuron → Effector Muscle',
      },
    ],
    commonTrapsRectified: [
      'Do NOT confuse Cerebrum (thinking/intelligence, Forebrain) with Cerebellum (balance/picking up a pencil, Hindbrain)!',
      'In phototropism, Auxin diffuses to the SHADED side of the shoot tip, causing cells on the shady side to elongate faster so stem bends toward light.',
    ],
    diagramTitle: 'Reflex Arc Pathway & Neuron Synapse Anatomy',
    diagramSubtitle: 'Rapid spinal-cord loop bypassing conscious brain delay plus dendrite-to-axon impulse flow',
    diagramCallouts: [
      { id: '1', label: 'Dendrite & Cell Body', detail: 'Acquires external stimulus and initiates electrical nerve impulse.' },
      { id: '2', label: 'Axon & Myelin', detail: 'Conducts impulse rapidly toward terminal synaptic knobs.' },
      { id: '3', label: 'Spinal Cord Relay', detail: 'Connects sensory input directly to motor neuron for instant reflex.' },
      { id: '4', label: 'Effector Organ', detail: 'Muscle contracts instantly before conscious brain feels pain.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Intext p.105 Q1',
        question: 'What is the difference between a reflex action and walking?',
        solutionSteps: [
          'Reflex action is a sudden, involuntary, automatic response controlled by the spinal cord without conscious thought (e.g., pulling hand from hot pan).',
          'Walking is a learned, voluntary action consciously controlled and coordinated by the brain (cerebrum + cerebellum).',
        ],
        finalAnswer: 'Reflex is involuntary & spinal-cord driven; walking is voluntary & brain-controlled.',
      },
      {
        sourceLabel: 'NCERT Intext p.111 Q3',
        question: 'Why is the use of iodised salt advisable?',
        solutionSteps: [
          'Iodine is essential for the thyroid gland to synthesise Thyroxine hormone.',
          'Thyroxine regulates carbohydrate, protein, and fat metabolism for balanced growth; deficiency causes Goitre (swollen neck).',
        ],
        finalAnswer: 'Iodine is needed for thyroxine synthesis; deficiency causes goitre.',
      },
    ],
  },
  's-7': {
    chapterId: 's-7',
    rectifiedBadge: 'CBSE 2026–27 NCERT Rectified · PW & BYJU’S Notes',
    overview:
      'Covers DNA copying & variation, Asexual reproduction modes (Fission, Fragmentation, Regeneration, Budding, Vegetative Propagation, Spore Formation), Flowering Plant Sexual Reproduction, and Human Reproductive Systems & Health.',
    keyPoints: [
      'Amoeba = Binary fission (any plane); Leishmania = Binary fission (fixed longitudinal plane); Plasmodium = Multiple fission.',
      'Planaria/Hydra = Regeneration via specialised cells; Spirogyra = Fragmentation (multi-cellular simple filament).',
      'Flower Parts: Stamen (Anther + Filament = Male) & Pistil/Carpel (Stigma + Style + Ovary = Female); Ovule → Seed, Ovary → Fruit, Zygote → Embryo.',
      'Placenta: Disc-like tissue embedded in uterine wall with villi supplying O₂ & glucose from mother’s blood and removing fetal CO₂/wastes.',
    ],
    formulasAndFacts: [
      {
        title: 'Contraceptive Barriers & Methods',
        expression: 'Mechanical (Condom — stops STDs) · Chemical (Pills) · IUCD (Copper-T) · Surgical (Vasectomy/Tubectomy)',
      },
    ],
    commonTrapsRectified: [
      'Condoms are the ONLY contraceptive barrier method that also protects against Sexually Transmitted Diseases (STDs like HIV-AIDS, syphilis, gonorrhoea).',
      'Testes lie outside abdominal cavity in scrotum because sperm formation needs 2–2.5°C LOWER temperature than normal body temperature.',
    ],
    diagramTitle: 'Longitudinal Section (L.S.) of a Bisexual Flower',
    diagramSubtitle: 'Pollen grain germination on stigma, pollen tube down style, and fertilisation inside ovule',
    diagramCallouts: [
      { id: '1', label: 'Anther & Filament (Stamen)', detail: 'Male reproductive part producing pollen grains.' },
      { id: '2', label: 'Stigma & Style', detail: 'Sticky landing receptor and tube pathway leading to ovary.' },
      { id: '3', label: 'Pollen Tube & Ovule', detail: 'Male germ cell travels down tube to fuse with egg inside ovule.' },
      { id: '4', label: 'Ovary → Fruit', detail: 'Ovule develops into seed; swollen ovary ripens into fruit.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Intext p.114 Q1',
        question: 'What is the importance of DNA copying in reproduction?',
        solutionSteps: [
          'DNA carries the blueprint for body design and cellular proteins.',
          'Exact DNA replication preserves species traits across generations, while slight biochemical copying errors introduce variations essential for evolution.',
        ],
        finalAnswer: 'Preserves parental traits and introduces variation for species survival.',
      },
      {
        sourceLabel: 'NCERT Intext p.126 Q2',
        question: 'What is the role of the seminal vesicles and the prostate gland?',
        solutionSteps: [
          'They secrete seminal fluid which makes sperm transport easier and fluid-mobile.',
          'The fluid also provides nutrition (fructose) to spermatozoa.',
        ],
        finalAnswer: 'Provide liquid medium for easy transport and nutrition to sperm.',
      },
    ],
  },
  's-8': {
    chapterId: 's-8',
    rectifiedBadge: 'CBSE 2026–27 Rationalised (Evolution Removed) · PW & BYJU’S Notes',
    overview:
      'Focuses exclusively on Accumulation of Variations, Mendel’s Pea Plant Laws (Monohybrid & Dihybrid Crosses), How Traits are Expressed via Proteins/Hormones, and Human XX/XY Sex Determination. Note: Evolution & Speciation are deleted.',
    keyPoints: [
      'Monohybrid Cross (TT × tt): F₁ all Tt (tall); F₂ phenotypic ratio = 3 Tall : 1 Dwarf; F₂ genotypic ratio = 1 TT : 2 Tt : 1 tt.',
      'Dihybrid Cross (RRYY × rryy): F₂ phenotypic ratio = 9 Round-Yellow : 3 Round-Green : 3 Wrinkled-Yellow : 1 Wrinkled-Green (proves Independent Assortment).',
      'Law of Dominance: Only dominant allele (T) expresses in heterozygote (Tt); recessive (t) expresses only in homozygous tt.',
      'Human Sex Determination: Father produces 50% X and 50% Y sperms; Mother always gives X egg ⇒ Child sex is determined strictly by father’s chromosome.',
    ],
    formulasAndFacts: [
      {
        title: 'Mendelian Cross Ratios',
        expression: 'Monohybrid F₂: 3:1 (Pheno), 1:2:1 (Geno)   |   Dihybrid F₂: 9:3:3:1',
      },
    ],
    commonTrapsRectified: [
      'New combinations (Round-Green, Wrinkled-Yellow) in Dihybrid F₂ prove that seed shape and seed colour genes assort INDEPENDENTLY.',
    ],
    diagramTitle: 'Mendel Monohybrid Punnett Square & XX/XY Sex Cross',
    diagramSubtitle: 'F₁ Tt × Tt selfing 1:2:1 genotypic matrix alongside human X/Y gamete fusion',
    diagramCallouts: [
      { id: '1', label: 'F₁ Hybrid (Tt)', detail: 'All tall plants mask recessive dwarf allele in F₁ generation.' },
      { id: '2', label: 'F₂ Phenotype 3:1', detail: 'TT, Tt, Tt appear tall (3); only homozygous tt appears dwarf (1).' },
      { id: '3', label: 'Father Gametes (X, Y)', detail: 'XY male produces equal X and Y sperms deciding XX girl or XY boy.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Intext p.132 Q2',
        question: 'How do Mendel’s experiments show that traits may be dominant or recessive?',
        solutionSteps: [
          'When pure tall (TT) and pure dwarf (tt) pea plants were crossed, F₁ plants were ALL tall (no medium height).',
          'When F₁ (Tt) self-pollinated, the hidden dwarf trait reappeared in ¼ (25%) of F₂ offspring (3:1 ratio).',
          'Thus T is dominant (expresses in single copy) while t is recessive (needs two copies tt).',
        ],
        finalAnswer: 'F₁ showed only tall (T dominant) while dwarf reappeared in F₂ ¼ (t recessive).',
      },
      {
        sourceLabel: 'NCERT Intext p.132 Q4',
        question: 'A man with blood group A marries a woman with blood group O and their daughter has blood group O. Is this information enough to tell you which trait (A or O) is dominant?',
        solutionSteps: [
          'No! Two cases are possible: (1) If A is dominant, father must be Iᴬi and mother ii, giving daughter ii (O).',
          '(2) Even if O were hypothetically dominant, no unique proof follows without grandparents/more data; in real genetics Iᴬ is dominant over i, but the given question specifically tests why 1 child is insufficient.',
        ],
        finalAnswer: 'No, single-offspring data alone cannot prove whether A or O is dominant.',
      },
    ],
  },
  's-9': {
    chapterId: 's-9',
    rectifiedBadge: 'CBSE 2026–27 Numericals + Ray Diagrams · PW & BYJU’S Notes',
    overview:
      'Covers Laws of Reflection & Refraction, all 6 Concave Mirror & 6 Convex Lens Ray Diagrams, New Cartesian Sign Convention, Mirror/Lens Formulae, Magnification, Refractive Index, and Power of a Lens.',
    keyPoints: [
      'New Cartesian Sign Convention: Object distance u is ALWAYS negative (−). Focal length f is negative (−) for Concave mirror/lens and positive (+) for Convex mirror/lens.',
      'Concave Mirror gives Virtual & Magnified image ONLY when object is placed between Pole (P) and Focus (F) — used as shaving/dentist mirror.',
      'Convex Mirror always forms Virtual, Erect, Diminished image for all real object positions — used as rear-view mirror (wider field of view).',
      'Mirror Magnification m = −v/u = h′/h; Lens Magnification m = +v/u = h′/h. Real inverted ⇒ m negative; Virtual erect ⇒ m positive.',
    ],
    formulasAndFacts: [
      {
        title: 'Mirror & Lens Formulae',
        expression: 'Mirror: 1/f = 1/v + 1/u   |   Lens: 1/f = 1/v − 1/u   |   f = R/2',
      },
      {
        title: 'Refractive Index & Lens Power',
        expression: 'n = c/v = sin i / sin r   |   P = 1 / f(in metres) [Dioptre, D]',
      },
    ],
    commonTrapsRectified: [
      'Always convert focal length f from cm to METRES before using P = 1/f (or use P = 100 / f_cm).',
      'Watch the MINUS sign difference: Mirror formula has PLUS (1/v + 1/u), Lens has MINUS (1/v − 1/u).',
    ],
    diagramTitle: 'Concave Mirror & Convex Lens Ray Geometry',
    diagramSubtitle: 'Principal axis, Pole/Optical Centre, Focus (F), Centre (C/2F), and image formation',
    diagramCallouts: [
      { id: '1', label: 'Parallel Ray → Focus', detail: 'Ray parallel to principal axis passes through (or diverges from) F.' },
      { id: '2', label: 'Centre Ray (C / O)', detail: 'Mirror ray via C retraces itself; Lens ray via O passes undeviated.' },
      { id: '3', label: 'Object Beyond C', detail: 'Forms real, inverted, diminished image between F and C.' },
      { id: '4', label: 'Cartesian Signs', detail: 'Left of P/O is −ve (u always < 0); Concave f < 0, Convex f > 0.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Intext p.142 Q3',
        question: 'Find the focal length of a convex mirror whose radius of curvature is 32 cm.',
        solutionSteps: [
          'For convex mirror, R = +32 cm.',
          'Focal length f = R / 2 = +32 / 2 = +16 cm.',
        ],
        finalAnswer: 'f = +16 cm',
      },
      {
        sourceLabel: 'NCERT Intext p.158 Q2',
        question: 'A convex lens forms a real and inverted image of a needle at a distance of 50 cm from it. Where is the needle placed if the image size equals object size? Find power of lens.',
        solutionSteps: [
          'Same size real inverted image occurs when object is at 2F₁ and image forms at 2F₂.',
          'Given v = +50 cm ⇒ 2f = 50 cm ⇒ f = +25 cm = +0.25 m, so u = −50 cm.',
          'Power P = 1 / f(m) = 1 / 0.25 = +4 D.',
        ],
        finalAnswer: 'Needle at 50 cm in front of lens; Power = +4.0 D',
      },
    ],
  },
  's-10': {
    chapterId: 's-10',
    rectifiedBadge: 'CBSE 2026–27 NCERT Rectified · PW & BYJU’S Notes',
    overview:
      'Covers Human Eye anatomy & Power of Accommodation (25 cm to ∞), Defects of Vision (Myopia, Hypermetropia, Presbyopia) with corrective numericals, Prism Refraction/Dispersion, Rainbow formation, Atmospheric Refraction, and Tyndall/Rayleigh Scattering.',
    keyPoints: [
      'Myopia (Near-sightedness): Distant objects blurry, image forms IN FRONT of retina (high converging power / elongated eyeball) → Corrected by CONCAVE lens (f = −Far Point).',
      'Hypermetropia (Far-sightedness): Nearby objects (<25 cm) blurry, image forms BEHIND retina → Corrected by CONVEX lens.',
      'Prism Dispersion: Violet bends MOST (shortest λ, highest refractive index), Red bends LEAST (longest λ).',
      'Atmospheric Refraction causes: (1) Twinkling of stars, (2) Planets don’t twinkle (extended sources average out), (3) Advanced sunrise & delayed sunset by ~2 minutes each.',
    ],
    formulasAndFacts: [
      {
        title: 'Corrective Lens Formula Shortcuts',
        expression: 'Myopia: f = −(Far Point) ⇒ P < 0   |   Hypermetropia: 1/f = 1/v(−NearPt) − 1/(−0.25m) ⇒ P > 0',
      },
      {
        title: 'Spectrum Order (VIBGYOR)',
        expression: 'Min Deviation: Red (Longest λ)  →  Max Deviation: Violet (Shortest λ)',
      },
    ],
    commonTrapsRectified: [
      'Rainbow formation involves THREE phenomena in water droplets: Refraction + Dispersion at entry, Internal Reflection inside drop, and Refraction at exit!',
      'Sky appears BLACK to astronauts in space because there is no atmosphere to scatter sunlight.',
    ],
    diagramTitle: 'Myopia & Hypermetropia Correction + Prism Spectrum',
    diagramSubtitle: 'Retinal focus error before correction vs diverging concave / converging convex lens',
    diagramCallouts: [
      { id: '1', label: 'Myopic Error', detail: 'Parallel rays focus BEFORE retina; cured with diverging Concave lens.' },
      { id: '2', label: 'Hypermetropic Error', detail: 'Near rays focus BEHIND retina; cured with converging Convex lens.' },
      { id: '3', label: 'Prism Dispersion', detail: 'White light splits into VIBGYOR: Red bends least, Violet bends most.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Intext p.164 Q2',
        question: 'A person with a myopic eye cannot see objects beyond 1.2 m distinctly. What type of corrective lens should be used to restore proper vision?',
        solutionSteps: [
          'For viewing distant object at u = −∞ clearly, lens must form virtual image at person’s far point v = −1.2 m.',
          '1/f = 1/v − 1/u = 1/(−1.2) − 1/(−∞) = −1/1.2.',
          'Power P = −1 / 1.2 = −0.83 D (Concave lens).',
        ],
        finalAnswer: 'Concave lens of focal length −1.2 m (Power −0.83 D).',
      },
      {
        sourceLabel: 'NCERT Intext p.164 Q4',
        question: 'Why does a normal eye not see clearly objects placed closer than 25 cm?',
        solutionSteps: [
          'Ciliary muscles contract to decrease focal length of eye lens only up to a physiological limit.',
          'At distances < 25 cm, ciliary muscles cannot increase lens curvature any further, so the image cannot focus sharply on the retina.',
        ],
        finalAnswer: 'Because ciliary muscles cannot decrease the eye lens focal length below its minimum limit.',
      },
    ],
  },
  's-11': {
    chapterId: 's-11',
    rectifiedBadge: 'CBSE 2026–27 High-Weightage Numericals · PW & BYJU’S Notes',
    overview:
      'Covers Electric Current, Potential Difference, Ohm’s Law, Resistance & Resistivity (R = ρl/A), Series vs Parallel networks, Joule’s Law of Heating, Electric Power, and Commercial kWh energy billing.',
    keyPoints: [
      'Ammeter (low resistance) always connected in SERIES; Voltmeter (very high resistance) always connected in PARALLEL.',
      'Resistivity ρ depends ONLY on MATERIAL and TEMPERATURE—never on wire length or cross-sectional area!',
      'If a wire of length l is stretched to nl (same volume), its new resistance becomes n²R.',
      'Series: Current I same, Voltage splits (Rₛ = R₁ + R₂). Parallel: Voltage V same, Current splits (1/Rₚ = 1/R₁ + 1/R₂; Rₚ < smallest resistor).',
    ],
    formulasAndFacts: [
      {
        title: 'Current, Ohm’s Law & Resistivity',
        expression: 'I = Q/t = ne/t   |   V = IR   |   R = ρ(l / A)',
      },
      {
        title: 'Joule Heating & Power Matrix',
        expression: 'H = I²Rt = VIt = (V²/R)t   |   P = VI = I²R = V²/R',
      },
      {
        title: 'Commercial Energy Unit',
        expression: '1 kWh (1 Unit) = 3.6 × 10⁶ Joules',
      },
    ],
    commonTrapsRectified: [
      'Heating elements (toaster/iron) use ALLOYS (Nichrome) because alloys have high resistivity AND do not oxidise/burn readily at high temperatures.',
      'Bulb brightness depends on ACTUAL Power dissipated (P = I²R in series, P = V²/R in parallel), NOT always the rated wattage alone!',
    ],
    diagramTitle: 'Ohm’s Law Verification & Series-Parallel Network',
    diagramSubtitle: 'Series ammeter (A), parallel voltmeter (V), rheostat, and equivalent Rₚ/Rₛ layout',
    diagramCallouts: [
      { id: '1', label: 'Series Ammeter (A)', detail: 'Zero/low resistance meter placed in series to measure current I.' },
      { id: '2', label: 'Parallel Voltmeter (V)', detail: 'High-resistance meter across resistor R to read potential drop V.' },
      { id: '3', label: 'Parallel Branches', detail: 'Same V across each branch; total Rₚ = (R₁R₂)/(R₁ + R₂).' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Intext p.172 Q3',
        question: 'Calculate the number of electrons constituting one coulomb of charge.',
        solutionSteps: [
          'Charge on 1 electron e = 1.6 × 10⁻¹⁹ C; Total charge Q = 1 C.',
          'Using Q = ne ⇒ n = 1 / (1.6 × 10⁻¹⁹) = 6.25 × 10¹⁸ electrons.',
        ],
        finalAnswer: '6.25 × 10¹⁸ electrons',
      },
      {
        sourceLabel: 'NCERT Intext p.190 Q2',
        question: 'An electric iron of resistance 20 Ω takes a current of 5 A. Calculate the heat developed in 30 s.',
        solutionSteps: [
          'Given I = 5 A, R = 20 Ω, t = 30 s.',
          'H = I²Rt = (5)² × 20 × 30 = 25 × 600 = 15,000 J = 15 kJ.',
        ],
        finalAnswer: '15,000 J (15 kJ)',
      },
    ],
  },
  's-12': {
    chapterId: 's-12',
    rectifiedBadge: 'CBSE 2026–27 Rationalised (Motors/Generators Deleted) · PW & BYJU’S Notes',
    overview:
      'Covers Magnetic Field Lines & Properties, Right-Hand Thumb Rule, Field due to Circular Loop & Solenoid, Force on Current-Carrying Conductor (Fleming’s Left-Hand Rule), and Domestic Electric Circuits (AC/DC, Fuse, Earthing). Note: Electric Motor, EMI & AC/DC Generators are deleted.',
    keyPoints: [
      'Magnetic field lines emerge from North pole and merge at South pole outside magnet (S → N inside), forming closed continuous curves that NEVER intersect.',
      'Maxwell’s Right-Hand Thumb Rule: Thumb = Current direction; Curled fingers = Magnetic field lines around straight conductor.',
      'Inside a current-carrying Solenoid, magnetic field is UNIFORM (parallel equidistant straight lines); strength ∝ number of turns n and current I.',
      'Fleming’s Left-Hand Rule: Thumb = Force/Motion (F), Forefinger = Magnetic Field (B), Middle Finger = Current (I). Maximum force when angle between I and B is 90°.',
      'Domestic AC in India: 220 V, 50 Hz. Red = Live (+), Black = Neutral (0 V), Green = Earth (safety shock protection).',
    ],
    formulasAndFacts: [
      {
        title: 'Solenoid & Force Dependencies',
        expression: 'B_solenoid ∝ n·I   |   Force Max at θ = 90°, Zero when I ∥ B (θ = 0°/180°)',
      },
      {
        title: 'Safety Devices',
        expression: 'Fuse (Joule heating, low melting point Sn-Pb alloy, always on LIVE wire)  |  Earthing (Green wire)',
      },
    ],
    commonTrapsRectified: [
      'Remember direction of conventional CURRENT is OPPOSITE to the flow of negatively charged ELECTRONS, and SAME as positively charged alpha particles/protons!',
      'Fuse is ALWAYS connected in SERIES with the LIVE wire, never neutral.',
    ],
    diagramTitle: 'Solenoid Magnetic Field & Fleming’s Left-Hand Rule',
    diagramSubtitle: 'Uniform internal solenoid lines plus orthogonal Force (Thumb), Field (Fore), Current (Middle)',
    diagramCallouts: [
      { id: '1', label: 'Uniform Core Field', detail: 'Inside solenoid, parallel lines indicate constant magnetic field strength.' },
      { id: '2', label: 'Polarity (Clock Rule)', detail: 'Anticlockwise current end behaves as North pole; clockwise as South.' },
      { id: '3', label: 'Fleming Left-Hand (FBI)', detail: 'Thumb = Force, Forefinger = Field, Middle finger = Current (or +ve particle).' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Intext p.197 Q2',
        question: 'Why don’t two magnetic field lines intersect each other?',
        solutionSteps: [
          'At any point, the tangent to a magnetic field line indicates the unique direction of net magnetic force on a North pole.',
          'If two lines crossed, the compass needle at the intersection would have to point in two directions simultaneously, which is impossible.',
        ],
        finalAnswer: 'Because a compass needle cannot point in two directions at the same point.',
      },
      {
        sourceLabel: 'NCERT Intext p.205 Q2',
        question: 'An electric oven of 2 kW power rating is operated in a domestic circuit (220 V) with current rating 5 A. What result do you expect?',
        solutionSteps: [
          'Current drawn by oven I = P / V = 2000 W / 220 V ≈ 9.09 A.',
          'Since 9.09 A exceeds the 5 A circuit rating, overloading occurs.',
        ],
        finalAnswer: 'The 5 A fuse melts and breaks the circuit due to overloading.',
      },
    ],
  },
  's-13': {
    chapterId: 's-13',
    rectifiedBadge: 'CBSE 2026–27 Full Syllabus · PW & BYJU’S Notes',
    overview:
      'Covers Biotic & Abiotic Ecosystem components, Food Chains & Webs, Lindemann’s 10% Energy Flow Law, Biological Magnification, Stratospheric Ozone Layer (O₃) & CFC depletion, and Biodegradable vs Non-biodegradable Waste Management.',
    keyPoints: [
      'Green plants capture only about 1% of incident sunlight falling on leaves into chemical food energy.',
      '10% Law: Only 10% of energy available at a trophic level transfers to the next level (remaining 90% lost as heat/life activities); hence food chains rarely exceed 3–4 steps.',
      'Energy flow is UNIDIRECTIONAL, whereas harmful non-biodegradable pesticides (DDT) accumulate progressively up the food chain (Biological Magnification—humans at apex suffer maximum concentration).',
      'Ozone (O₃) is formed when UV splits O₂ → O + O, and O + O₂ → O₃; UNEP 1987 (Montreal Protocol) froze CFC production.',
    ],
    formulasAndFacts: [
      {
        title: 'Ozone Synthesis Equation',
        expression: 'O₂ —(UV)→ O + O   |   O + O₂ → O₃ (Ozone shield against UV-B)',
      },
      {
        title: '10% Energy Cascade Example',
        expression: 'Sunlight (10,000 J) → Plants (100 J [1%]) → Deer (10 J) → Lion (1 J)',
      },
    ],
    commonTrapsRectified: [
      'Producers take 1% of SOLAR energy, NOT 10%! The 10% transfer rule applies from Producer → Herbivore → Carnivore onwards.',
    ],
    diagramTitle: 'Trophic Pyramid (10% Energy Flow) & Biomagnification',
    diagramSubtitle: 'Upward 90% energy loss vs upward pesticide concentration increase',
    diagramCallouts: [
      { id: '1', label: 'T1 · Producers', detail: 'Autotrophs trap 1% sunlight; largest biomass base.' },
      { id: '2', label: 'T2 · Primary Consumers', detail: 'Herbivores receive 10% of producer energy.' },
      { id: '3', label: 'T3/T4 · Top Carnivores', detail: 'Receive tiny energy fraction yet accumulate MAX toxic chemicals (Biomagnification).' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Intext p.212 Q1',
        question: 'What are trophic levels? Give an example of a food chain and state the different trophic levels in it.',
        solutionSteps: [
          'Each step or level of a food chain where transfer of energy takes place is called a trophic level.',
          'Example: Grass (T1: Producer) → Grasshopper (T2: Primary Consumer) → Frog (T3: Secondary Consumer) → Snake (T4: Tertiary Consumer).',
        ],
        finalAnswer: 'Trophic levels are feeding steps in a food chain (T1 → T2 → T3 → T4).',
      },
      {
        sourceLabel: 'NCERT Intext p.214 Q2',
        question: 'Why is damage to the ozone layer a cause for concern? What steps are being taken to limit it?',
        solutionSteps: [
          'Ozone depletion allows harmful UV-B radiation to reach Earth, causing skin cancer, cataracts, and crop/marine damage.',
          'Under the 1987 Montreal Protocol (UNEP), nations froze CFC production and switched to ozone-friendly refrigerants.',
        ],
        finalAnswer: 'Prevents UV-induced skin cancer/cataracts; mitigated via 1987 Montreal Protocol.',
      },
    ],
  },
};
