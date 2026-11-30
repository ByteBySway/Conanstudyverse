/**
 * CONAN AI — Structured Indian Academic Curriculum & Verification Resource Pack
 * Dynamic lightweight RAG-style grounding for Classes 6–12 (CBSE, ICSE, State Boards)
 * and Competitive Exams (JEE, NEET, CUET, Olympiads).
 *
 * Injects ONLY the class profile, board rubric, and top 1–2 matching subject modules
 * per query so CONAN AI delivers rigorous, textbook-accurate, trap-aware instruction
 * without bloating token budgets or latency.
 */

const CLASS_PROFILES = {
  'Class 6':
    'NCERT Class 6 level: Build strong intuitive foundations (Whole Numbers, Fractions, Basic Geometry, Mensuration, Electricity & Circuits, Magnets, Food/Habitats, Ancient History). Use clear relatable analogies, step-by-step arithmetic, and avoid college jargon.',
  'Class 7':
    'NCERT Class 7 level: Strengthen Integers, Rational Numbers, Simple Equations, Lines & Angles, Triangles, Exponents, Heat, Acids/Bases/Salts, Physical & Chemical Changes, Electric Current, Light, Nutrition & Respiration, Medieval History. Emphasize why each rule works.',
  'Class 8':
    'NCERT Class 8 level: Pre-board foundation — Linear Equations, Quadrilaterals, Squares/Cubes, Algebraic Identities, Factorisation, Direct/Inverse Proportions, Mensuration, Force & Pressure, Friction, Sound, Chemical Effects of Current, Light, Microorganisms, Cell & Reproduction, Modern Indian History.',
  'Class 9':
    'NCERT Class 9 rigorous foundation (directly feeds Class 10 Boards & JEE/NEET): Number Systems, Polynomials, Coordinate Geometry, Euclid/Triangles/Circles, Heron Formula, Surface Areas & Volumes, Motion (v=u+at), Laws of Motion, Gravitation, Work & Energy, Sound, Mole Concept, Atomic Structure, Cell & Tissues.',
  'Class 10':
    'CBSE/ICSE Class 10 Board Exam Standard: High marking-scheme precision across Real Numbers, Polynomials, Pair of Linear Equations, Quadratic Equations, AP, Triangles (BPT), Coordinate Geometry, Trigonometry & Heights/Distances, Circles, Surface Areas/Volumes, Statistics/Probability; Light (Sign Convention), Human Eye, Electricity, Magnetic Effects; Chemical Reactions, Acids-Bases-Salts, Metals/Non-Metals, Carbon Compounds; Life Processes, Control & Coordination, Reproduction, Heredity; Nationalism in Europe/India, Federalism, Economics.',
  'Class 11':
    'Senior Secondary Class 11 (NCERT + JEE/NEET Foundation): Full analytical & derivation rigor — Sets/Functions, Complex Numbers, P&C, Binomial Theorem, Straight Lines & Conics, Limits & Derivatives; Units/Dimensions, Kinematics, Laws of Motion, Work-Energy-Power, Rotational Mechanics, Gravitation, Thermodynamics, SHM & Waves; Atomic Structure, Chemical Bonding, Thermodynamics, Equilibrium, Redox, GOC & Hydrocarbons; Plant/Human Physiology; Python Programming & Accountancy.',
  'Class 12':
    'Class 12 Board Exam + CUET/JEE/NEET Standard: Maximum conceptual & derivation rigor — Relations/Functions, Inverse Trig, Matrices & Determinants, Continuity/Differentiability, Integrals, Differential Equations, Vectors & 3D, LPP, Bayes Theorem; Electrostatics, Current Electricity, Magnetism, EMI & AC, Ray & Wave Optics, Dual Nature, Atoms/Nuclei, Semiconductors; Solutions, Electrochemistry, Chemical Kinetics, d/f-Block, Coordination Compounds, Haloalkanes to Amines & Biomolecules; Genetics, Biotechnology, Ecology; Python File Handling & MySQL.',
  'Competitive Exams':
    'JEE Main/Advanced, NEET UG, CUET, NTSE & Olympiad Standard: Train with ruthless conceptual clarity, multi-concept synthesis, dimensional/limiting-case checks, fast MCQ elimination strategies, assertion-reason logic, and common negative-marking trap alerts.',
};

const BOARD_RUBRICS = {
  CBSE:
    'CBSE Marking Scheme Rubric (NEP 2020 Competency-Based): 1M MCQ/Assertion-Reason (verify Assertion truth, Reason truth, AND whether R explains A); 2M VSA (2 distinct underlined value points); 3M SA (Formula + Substitution + Correct SI Unit OR 3 numbered points); 4M Case-Based Study (extract data from passage + apply NCERT law); 5M Long Answer (Definition + Labeled text diagram/flow + Derivation/Key Points + Application). Stick strictly to NCERT definitions, terminology, and New Cartesian Sign Conventions.',
  ICSE:
    'ICSE / ISC (CISCE) Standard: Reward precise textbook definitions, exact balanced chemical equations with conditions/observations (precipitate color, gas evolved), structured comparison tables, crisp labeled steps, and Selina/ML Aggarwal level numerical rigor.',
  'State Board':
    'Indian State Board Standard (NCERT-aligned + State Syllabus): Emphasize clear step-by-step presentation, neat formula boxes before substitution, bold key definitions, and balanced English/Hindi/Hinglish accessibility.',
  Competitive:
    'Competitive Exam Rubric (JEE/NEET/CUET): Prioritize conceptual traps, boundary/limiting-case verification (e.g., θ→0, R→∞), dimensional consistency, exact NCERT line-by-line facts for NEET Biology/Inorganic Chemistry, and fastest error-free solving path alongside full derivation.',
};

const SUBJECT_KNOWLEDGE_PACKS = [
  {
    id: 'math_foundation',
    label: 'Mathematics (Classes 6–10 NCERT)',
    classes: new Set(['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10']),
    pattern:
      /\b(math|maths|algebra|quadratic|polynomial|polynomials|discriminant|roots|linear equation|arithmetic progression|ap\b|nth term|triangle|triangles|bpt|thales|pythagoras|similar|congruent|circle|tangent|chord|trigonometry|sin|cos|tan|cosec|sec|cot|height and distance|angle of elevation|depression|coordinate geometry|distance formula|section formula|midpoint|mensuration|surface area|volume|cylinder|cone|sphere|frustum|hemisphere|mean|median|mode|ogive|probability|lcm|hcf|euclid|rational|irrational|factori[sz]e|heron|percentage|ratio|exponent|equation|solve for x)\b/i,
    content: [
      'VERIFIED NCERT MATH REFERENCE (CLASS 6–10):',
      '- Quadratic ax² + bx + c = 0 (a ≠ 0): x = (-b ± √D)/(2a), D = b² - 4ac. D > 0 (2 distinct real roots), D = 0 (2 equal real roots), D < 0 (no real roots). Sum of roots α + β = -b/a, product αβ = c/a.',
      '- Arithmetic Progression: aₙ = a + (n-1)d; Sₙ = (n/2)[2a + (n-1)d] = (n/2)(a + l). Common trap: never confuse n (number of terms) with aₙ (nth term).',
      '- Coordinate Geometry: Distance d = √[(x₂-x₁)² + (y₂-y₁)²]; Section formula (m₁:m₂ internally) = ((m₁x₂+m₂x₁)/(m₁+m₂), (m₁y₂+m₂y₁)/(m₁+m₂)).',
      '- Trigonometry: sin²θ + cos²θ = 1; 1 + tan²θ = sec²θ; 1 + cot²θ = cosec²θ. Standard angles: sin(0°,30°,45°,60°,90°) = 0, 1/2, 1/√2, √3/2, 1. Trap: never write sin(A+B) = sin A + sin B.',
      '- Mensuration: Cylinder CSA=2πrh, TSA=2πr(r+h), V=πr²h; Cone l=√(r²+h²), CSA=πrl, V=(1/3)πr²h; Sphere SA=4πr², V=(4/3)πr³; Hemisphere CSA=2πr², TSA=3πr², V=(2/3)πr³.',
      '- Statistics: Mode = l + [(f₁ - f₀)/(2f₁ - f₀ - f₂)] × h; Median = l + [(n/2 - cf)/f] × h; Empirical relation: 3 Median = Mode + 2 Mean.',
      '- RIGOR CHECK: State theorem/formula before substituting, check denominator ≠ 0, verify negative/extraneous solutions (e.g., length/time/n cannot be negative), and include units (cm², cm³, m).',
    ].join('\n'),
  },
  {
    id: 'math_senior',
    label: 'Mathematics (Class 11–12 & JEE)',
    classes: new Set(['Class 11', 'Class 12', 'Competitive Exams']),
    pattern:
      /\b(calculus|limit|limits|derivative|differentiab|continuity|integral|integration|definite integral|differential equation|vector|vectors|3d geometry|skew lines|plane|matrix|matrices|determinant|inverse|adjoint|bayes|conditional probability|binomial|permutation|combination|complex number|argand|conic|parabola|ellipse|hyperbola|straight line|sequence|series|gp\b|am gm|lpp|linear programming|inverse trig|arcsin|arctan|maxima|minima|rolle|lagrange|mvt|dy\/dx|∫)\b/i,
    content: [
      'VERIFIED SENIOR MATH & JEE REFERENCE (CLASS 11–12):',
      '- Calculus Essentials: d/dx(xⁿ)=nxⁿ⁻¹, chain/product/quotient rules; Integration by Parts ∫u dv = uv - ∫v du (ILATE order); Definite Integral King Property ∫[a..b] f(x)dx = ∫[a..b] f(a+b-x)dx; Even/Odd on [-a,a]. Trap: ALWAYS add constant + C in indefinite integrals and check continuity/differentiability at piecewise breakpoints.',
      '- Differential Equations: Identify Order (highest derivative) & Degree (power of highest derivative ONLY after clearing radicals/fractions in derivatives). Linear DE: dy/dx + Py = Q → IF = e^(∫P dx), solution y·IF = ∫(Q·IF)dx + C.',
      '- Matrices & Determinants: A⁻¹ = adj(A)/|A| exists iff |A| ≠ 0; (AB)⁻¹ = B⁻¹A⁻¹ (reversal law!); |kA| = kⁿ|A| for n×n matrix.',
      '- Vectors & 3D: a·b = |a||b|cosθ; |a×b| = |a||b|sinθ; Shortest distance between skew lines = |(a₂-a₁)·(b₁×b₂)| / |b₁×b₂|. Trap: verify whether lines are parallel (b₁×b₂ = 0) before applying skew-line formula.',
      '- Probability: P(A|B) = P(A∩B)/P(B); Bayes Theorem P(Eᵢ|A) = [P(Eᵢ)P(A|Eᵢ)] / Σ[P(Eⱼ)P(A|Eⱼ)]. Always verify events form a mutually exclusive, exhaustive partition.',
      '- RIGOR CHECK: Explicitly check domain restrictions (log argument > 0, √ inside ≥ 0, principal branch of inverse trig: sin⁻¹∈[-π/2,π/2], cos⁻¹∈[0,π], tan⁻¹∈(-π/2,π/2)).',
    ].join('\n'),
  },
  {
    id: 'physics_foundation',
    label: 'Physics (Classes 9–10 NCERT)',
    classes: new Set(['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10']),
    pattern:
      /\b(physics|motion|velocity|acceleration|newton|inertia|momentum|force|gravitation|free fall|buoyancy|archimedes|work|kinetic energy|potential energy|sound|echo|ultrasound|light|reflection|refraction|mirror|concave|convex|lens|snell|refractive index|dioptre|myopia|hypermetropia|presbyopia|prism|dispersion|electricity|ohm|resistance|resistivity|series|parallel|kilowatt|joule|heating effect|magnetic|solenoid|fleming|electromagnet|fuse|current|voltage|ammeter|voltmeter)\b/i,
    content: [
      'VERIFIED NCERT PHYSICS REFERENCE (CLASS 9–10):',
      '- Kinematics & Mechanics: v = u + at; s = ut + ½at²; v² - u² = 2as; F = ma = Δp/Δt; W = F·s·cosθ; KE = ½mv²; PE = mgh; F = G m₁m₂/r² (g = 9.8 m/s²).',
      '- Light & Optics (NEW CARTESIAN SIGN CONVENTION — #1 CBSE TRAP): Object distance u is ALWAYS negative. Concave mirror/lens has f < 0; Convex mirror/lens has f > 0. Mirror formula: 1/v + 1/u = 1/f, m = h′/h = -v/u. Lens formula: 1/v - 1/u = 1/f, m = h′/h = +v/u. Power P = 1/f (f MUST be in metres for Dioptre D!). Real & inverted → m < 0; Virtual & erect → m > 0.',
      '- Electricity: Q = ne = It; V = W/Q; Ohm Law V = IR (at constant temperature); R = ρL/A (ρ in Ω·m depends ONLY on material & temp, NOT length/area!); Series Rs = R₁+R₂ (same I); Parallel 1/Rp = 1/R₁ + 1/R₂ (same V); P = VI = I²R = V²/R; H = I²Rt; 1 kWh = 3.6 × 10⁶ J.',
      '- Magnetism: Right-Hand Thumb Rule (field around straight wire); Fleming Left-Hand Rule (FORCE on current-carrying conductor in B-field — motors); Solenoid field uniform inside.',
      '- RIGOR CHECK: Always list Given with SI conversion (cm→m, mA→A, min→s, kW→W) BEFORE substituting into formulas.',
    ].join('\n'),
  },
  {
    id: 'physics_senior',
    label: 'Physics (Class 11–12 & JEE/NEET)',
    classes: new Set(['Class 11', 'Class 12', 'Competitive Exams']),
    pattern:
      /\b(kinematics|projectile|friction|circular motion|rotational|torque|moment of inertia|angular momentum|rolling|thermodynamics|carnot|isothermal|adiabatic|entropy|shm|oscillation|doppler|electrostatics|coulomb|gauss|electric dipole|flux|capacitor|dielectric|kirchhoff|wheatstone|meter bridge|potentiometer|biot savart|ampere|lorentz|cyclotron|faraday|lenz|inductance|transformer|lcr|impedance|resonance|phasor|ac circuit|lensmaker|ydse|interference|diffraction|polarization|photoelectric|de broglie|bohr|binding energy|radioactivity|semiconductor|diode|rectifier|p-n junction)\b/i,
    content: [
      'VERIFIED SENIOR PHYSICS & JEE/NEET REFERENCE (CLASS 11–12):',
      '- Mechanics & Rotation: τ = r × F = Iα; L = Iω (conserved if τ_ext = 0); Parallel Axis I = I_cm + Md²; Perpendicular Axis I_z = I_x + I_y (planar lamina only!). Rolling without slipping: v_cm = ωR, K = ½mv²(1 + k²/R²).',
      '- Thermodynamics: First Law ΔQ = ΔU + ΔW (Physics sign convention: ΔW = ∫PdV > 0 when gas EXPANDS — opposite to Chemistry!); Adiabatic PV^γ = const; Carnot η = 1 - T₂/T₁ (T strictly in Kelvin!).',
      '- Electrostatics & Current: Gauss Law ∮E·dA = q_enc/ε₀; Dipole E_axial = 2kp/r³, E_eq = kp/r³; Capacitor C = ε₀A/d, U = ½CV² = Q²/(2C). Trap: battery connected → V constant; battery disconnected → Q constant! Kirchhoff KCL (charge conservation), KVL (energy conservation).',
      '- Magnetism, EMI & AC: Lorentz F = q(E + v×B); Faraday ε = -dΦ_B/dt (Lenz Law = energy conservation); Series LCR Z = √[R² + (X_L - X_C)²], resonance ω₀ = 1/√(LC), P_avg = V_rms·I_rms·cosφ.',
      '- Optics & Modern Physics: Lensmaker 1/f = (n₂/n₁ - 1)(1/R₁ - 1/R₂); YDSE fringe width β = λD/d; Einstein Photoelectric K_max = hν - φ₀ = eV₀; de Broglie λ = h/p; Bohr rₙ ∝ n²/Z, Eₙ = -13.6(Z²/n²) eV.',
      '- RIGOR CHECK: Verify vector directions, dimensional consistency, and limiting cases.',
    ].join('\n'),
  },
  {
    id: 'chemistry_foundation',
    label: 'Chemistry (Classes 9–10 NCERT)',
    classes: new Set(['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10']),
    pattern:
      /\b(chemistry|chemical reaction|balance|balancing|redox|oxidation|reduction|oxidising|reducing|acid|base|salt|ph\b|chlor alkali|bleaching powder|baking soda|washing soda|plaster of paris|gypsum|metal|non metal|reactivity series|corrosion|galvanisation|alloy|metallurgy|roasting|calcination|carbon|covalent|homologous|isomer|iupac|alkane|alkene|alkyne|ethanol|ethanoic|esterification|saponification|micelle|soap|detergent|mole|avogadro|atomic mass|valency|isotope|isobar|electronic configuration)\b/i,
    content: [
      'VERIFIED NCERT CHEMISTRY REFERENCE (CLASS 9–10):',
      '- Mole Concept: n = given mass / molar mass = N / (6.022 × 10²³).',
      '- Balancing & Redox: ALWAYS verify atom count on LHS = RHS for EVERY element! Oxidation = gain of O / loss of H / loss of e⁻; Reduction = loss of O / gain of H / gain of e⁻. Oxidising agent gets reduced; reducing agent gets oxidised.',
      '- Key NCERT Salts: Bleaching powder CaOCl₂; Baking soda NaHCO₃; Washing soda Na₂CO₃·10H₂O; Plaster of Paris CaSO₄·½H₂O (formed by heating Gypsum CaSO₄·2H₂O at 373 K — trap: overheating gives dead burnt plaster CaSO₄).',
      '- Reactivity Series (High→Low): K > Na > Ca > Mg > Al > Zn > Fe > Pb > [H] > Cu > Hg > Ag > Au. Only metals above H displace H₂ from dilute acids.',
      '- Carbon Compounds: Alkanes CₙH₂ₙ₊₂, Alkenes CₙH₂ₙ, Alkynes CₙH₂ₙ₋₂; Esterification (Ethanol + Ethanoic acid + conc. H₂SO₄ → Ester + H₂O); Saponification (Ester + NaOH → Soap + Alcohol).',
    ].join('\n'),
  },
  {
    id: 'chemistry_senior',
    label: 'Chemistry (Class 11–12 & JEE/NEET)',
    classes: new Set(['Class 11', 'Class 12', 'Competitive Exams']),
    pattern:
      /\b(hybridisation|hybridization|vsepr|molecular orbital|mot\b|enthalpy|gibbs|hess law|equilibrium|le chatelier|buffer|solubility product|ksp|nernst|electrochemistry|kohlrausch|faraday|chemical kinetics|order of reaction|half life|arrhenius|raoult|colligative|osmotic|van.?t hoff|elevation in boiling|depression in freezing|coordination|cft|crystal field|ligand|sn1|sn2|e1|e2|markovnikov|aldol|cannizzaro|kolbe|reimer tiemann|williamson|sandmeyer|gabriel|hofmann|diazonium|amine|aldehyde|ketone|carboxylic|haloalkane|biomolecule|amino acid|polymer)\b/i,
    content: [
      'VERIFIED SENIOR CHEMISTRY & JEE/NEET REFERENCE (CLASS 11–12):',
      '- Physical Chemistry: ΔG = ΔH - TΔS (spontaneous if ΔG < 0); K_p = K_c(RT)^Δn_g; Nernst E_cell = E°_cell - (0.0591/n) log Q at 298 K (ΔG° = -nFE°); 1st-Order Kinetics k = (2.303/t) log([R]₀/[R]), t_{1/2} = 0.693/k (independent of [R]₀!); Arrhenius k = A e^(-Ea/RT); Colligative properties ALWAYS include van’t Hoff factor i for electrolytes (ΔT_b = i K_b m, π = iCRT).',
      '- Inorganic & Coordination: Check oxidation state, d-electron count, strong-field (CN⁻, CO, en → low spin/pairing) vs weak-field ligands (I⁻, Br⁻, Cl⁻, F⁻, H₂O → high spin) using spectrochemical series; IUPAC order: ligands alphabetically BEFORE central metal, anion complex ends in "-ate".',
      '- Organic Mechanisms: SN1 (2-step, carbocation intermediate, racemization, reactivity 3°>2°>1°, polar protic solvent) vs SN2 (1-step concerted backside attack, Walden inversion, reactivity 1°>2°>3°, polar aprotic solvent). Specify exact reagents & temperatures (e.g., EtOH + conc. H₂SO₄: 443 K → Ethene vs 413 K → Diethyl ether).',
      '- RIGOR CHECK: Balance atoms AND net ionic charge; verify IUPAC longest chain & lowest locant rule.',
    ].join('\n'),
  },
  {
    id: 'biology_ncert',
    label: 'Biology (Classes 9–12 & NEET)',
    classes: new Set(['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12', 'Competitive Exams']),
    pattern:
      /\b(biology|cell|mitosis|meiosis|tissue|xylem|phloem|photosynthesis|chloroplast|calvin cycle|respiration|glycolysis|krebs|atp|digestion|enzyme|heart|double circulation|nephron|excretion|neuron|synapse|hormone|endocrine|reproduction|pollination|fertilisation|mendel|genetics|allele|dihybrid|monohybrid|punnett|dna|rna|transcription|translation|replication|lac operon|codon|biotechnology|pcr|restriction enzyme|plasmid|vector|ecology|food chain|trophic|10% law|ozone|biodiversity|immunity|antibody|evolution)\b/i,
    content: [
      'VERIFIED NCERT BIOLOGY & NEET REFERENCE:',
      '- Life Processes: Photosynthesis 6CO₂ + 12H₂O → C₆H₁₂O₆ + 6O₂ + 6H₂O (Light reaction in thylakoid grana produces ATP+NADPH+O₂; Dark/Calvin cycle in stroma fixes CO₂). Human heart has double circulation (pulmonary + systemic). Nephron steps: Ultrafiltration (Bowman capsule) → Selective Reabsorption (PCT/Henle/DCT) → Tubular Secretion.',
      '- Genetics & Molecular Biology: Mendel Monohybrid F2 Phenotypic 3:1, Genotypic 1:2:1; Dihybrid F2 9:3:3:1. DNA Replication is semi-conservative, DNA polymerase synthesizes ONLY in 5′→3′ direction (leading continuous, lagging Okazaki fragments). Central Dogma: DNA →(Transcription)→ mRNA →(Translation)→ Protein. Lac Operon is inducible (lactose acts as inducer binding repressor).',
      '- Biotechnology & Ecology: Restriction endonucleases cut at palindromic sites (EcoRI: 5′-GAATTC-3′); PCR steps: Denaturation (~94°C) → Annealing (~50–65°C) → Extension (~72°C via Taq polymerase). Lindeman 10% Energy Law (unidirectional flow; pyramid of energy is ALWAYS upright!).',
      '- RIGOR CHECK: Use exact NCERT biological terms, precise spelling, and clear comparison tables or labeled flow arrows.',
    ].join('\n'),
  },
  {
    id: 'social_commerce',
    label: 'Social Science, Economics & Commerce',
    classes: new Set(['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12', 'Competitive Exams']),
    pattern:
      /\b(history|nationalism|french revolution|gandhi|non cooperation|civil disobedience|quit india|world war|treaty|industriali[sz]ation|print culture|geography|soil|agriculture|monsoon|mineral|resource|manufacturing|river|plate|civics|political science|federalism|power sharing|democracy|constitution|fundamental right|parliament|judiciary|economics|gdp|national income|money and credit|rbi|inflation|demand|supply|elasticity|balance of payments|multiplier|accountancy|journal|ledger|balance sheet|goodwill|partnership|depreciation|cash flow|ratio analysis|business studies|fayol|taylor|marketing)\b/i,
    content: [
      'VERIFIED NCERT SOCIAL SCIENCE, ECONOMICS & COMMERCE REFERENCE:',
      '- History Answer Structure: State exact year/event → Context/Causes → Key Figures/Movements → Impact/Consequence in numbered CBSE points (3 points for 3M, 5 headed points for 5M). Never fabricate historical dates or treaty clauses.',
      '- Geography & Civics: Anchor answers to specific Indian regions/states/examples (e.g., Alluvial in Northern Plains, Black cotton soil in Deccan Trap; Horizontal vs Vertical Power Sharing, Union/State/Concurrent Lists in 7th Schedule).',
      '- Economics & Accountancy: State formula first (e.g., Elasticity E_d = (%ΔQ)/(%ΔP); Money Multiplier = 1/LRR; National Income GDP_MP → NNP_FC = GDP_MP - Depreciation + NFIA - Net Indirect Taxes). Accountancy Golden Rules: Personal (Dr receiver, Cr giver), Real (Dr what comes in, Cr what goes out), Nominal (Dr expenses/losses, Cr incomes/gains). Cash Flow (AS-3): Operating, Investing, Financing activities.',
    ].join('\n'),
  },
  {
    id: 'computer_science',
    label: 'Computer Science, Python, SQL & Coding',
    classes: new Set(['Class 9', 'Class 10', 'Class 11', 'Class 12', 'Competitive Exams']),
    pattern:
      /\b(python|sql|mysql|database|dbms|primary key|foreign key|candidate key|group by|having|join|select|pickle|csv|file handling|stack|queue|recursion|algorithm|time complexity|big o|binary search|sorting|network|topology|tcp|ip|http|https|dns|router|switch|packet|code|coding|program|debug|javascript|typescript|java|c\+\+|html|css|output of|dry run)\b/i,
    content: [
      'VERIFIED CBSE COMPUTER SCIENCE & CODING REFERENCE:',
      '- Python Core: Mutable (list, dict, set) vs Immutable (int, float, str, tuple). Slicing s[start:stop:step] excludes stop index. File modes: r/w/a (text), rb/wb/ab (binary with pickle.dump/pickle.load + EOFError handling in try/except), csv.reader/writer with newline="".',
      '- MySQL Core: Execution order FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY. Trap: WHERE filters individual rows BEFORE grouping (cannot use COUNT/SUM/AVG); HAVING filters grouped results AFTER GROUP BY! Degree = number of columns, Cardinality = number of rows.',
      '- RIGOR CHECK: For "find output" or debugging questions, include a compact Dry-Run Trace Table showing variable values iteration by iteration, and verify off-by-one/edge cases.',
    ].join('\n'),
  },
  {
    id: 'english_writing',
    label: 'English Grammar, Literature & CBSE Writing Formats',
    classes: new Set(['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12', 'Competitive Exams']),
    pattern:
      /\b(essay|letter|formal letter|letter to editor|notice writing|analytical paragraph|article writing|report writing|speech|debate|grammar|tense|active voice|passive voice|reported speech|indirect speech|determiner|modal|clause|poetic device|figure of speech|metaphor|simile|alliteration|personification|unseen passage|comprehension|summary|literature)\b/i,
    content: [
      'VERIFIED CBSE/ICSE ENGLISH WRITING & GRAMMAR REFERENCE:',
      '- Notice Writing (Class 11–12): Strictly inside a box, ~50 words — Issuing Authority, NOTICE, Date, Catchy Heading, Body (What/When/Where/Who/Contact), Signatory Name & Designation.',
      '- Formal Letter / Letter to Editor: Sender Address → Date → Receiver Designation & Address → Subject (1 crisp line) → Salutation → 3 structured paragraphs (Intro/Issue, Causes/Effects, Suggestions/Action) → Complimentary Close (Yours sincerely/truly).',
      '- Analytical Paragraph (Class 10): 100–120 words, single cohesive paragraph — Topic Sentence → Key Data Comparisons & Trends (no invented numbers!) → Concluding Synthesis.',
      '- Grammar Rigor: State the exact grammatical transformation rule (e.g., tense backshift in reported speech, subject-verb agreement) before giving the transformed sentence.',
    ].join('\n'),
  },
];

export const CURRICULUM_RESOURCE_STATS = {
  classProfilesCount: Object.keys(CLASS_PROFILES).length,
  boardRubricsCount: Object.keys(BOARD_RUBRICS).length,
  subjectPacksCount: SUBJECT_KNOWLEDGE_PACKS.length,
};

/**
 * Dynamically retrieves the highest-value curriculum grounding context for a student turn.
 */
export function retrieveCurriculumContext({
  prompt = '',
  recentHistoryText = '',
  selectedClass = 'Class 10',
  board = 'CBSE',
  taskCategory = 'GENERAL_CONVERSATION',
}) {
  const combinedText = `${prompt} ${recentHistoryText}`.slice(0, 2400);
  const classProfile = CLASS_PROFILES[selectedClass] || CLASS_PROFILES['Class 10'];
  const boardRubric = BOARD_RUBRICS[board] || BOARD_RUBRICS.CBSE;

  const scored = [];
  for (const pack of SUBJECT_KNOWLEDGE_PACKS) {
    const matches = combinedText.match(new RegExp(pack.pattern.source, 'gi'));
    if (!matches || matches.length === 0) continue;
    let score = matches.length * 3;
    if (pack.classes.has(selectedClass)) score += 6;
    if (taskCategory === 'MATH_PROBLEM' && pack.id.startsWith('math_')) score += 4;
    if (taskCategory === 'CODING_ASSISTANCE' && pack.id === 'computer_science') score += 5;
    if (taskCategory === 'WRITING_AND_LANGUAGE' && pack.id === 'english_writing') score += 5;
    scored.push({ pack, score });
  }

  scored.sort((a, b) => b.score - a.score);
  const selectedPacks = scored.slice(0, 2).map((s) => s.pack);

  const sections = [
    'CURRICULUM GROUNDING & BOARD RUBRIC DATA',
    `- Class Depth Profile: ${classProfile}`,
    `- Board Evaluation Standard: ${boardRubric}`,
  ];

  if (selectedPacks.length > 0) {
    sections.push('');
    for (const pack of selectedPacks) {
      sections.push(pack.content, '');
    }
  }

  return {
    text: sections.join('\n').trim(),
    matchedPackIds: selectedPacks.map((p) => p.id),
  };
}
