import type { ChapterNotesData } from '../types/studyverse';

export const MATHS_NOTES: Record<string, ChapterNotesData> = {
  'm-1': {
    chapterId: 'm-1',
    rectifiedBadge: 'CBSE 2026–27 Rationalised · PW & BYJU’S Topper Notes',
    overview:
      'Focuses on the Fundamental Theorem of Arithmetic, finding HCF & LCM via prime factorisation, and standard contradiction proofs for irrational numbers (√2, √3, √5). Note: Euclid’s Division Lemma and decimal-expansion theorems are deleted from the 2026–27 board syllabus.',
    keyPoints: [
      'Fundamental Theorem of Arithmetic: Every composite number can be expressed uniquely as a product of primes, apart from the order of prime factors.',
      'HCF(a, b) = Product of the smallest power of each common prime factor involved in the numbers.',
      'LCM(a, b) = Product of the greatest power of each prime factor involved in the numbers.',
      'For any two positive integers a and b: HCF(a, b) × LCM(a, b) = a × b (does NOT extend directly to 3 numbers!).',
      'A number 4ⁿ or 6ⁿ ends with digit 0 only if its prime factorisation contains both 2 and 5 (i.e., factor of 10).',
    ],
    formulasAndFacts: [
      {
        title: 'Two-Number Product Identity',
        expression: 'HCF(a, b) × LCM(a, b) = a × b',
        note: 'Valid strictly for 2 positive integers; never apply directly for 3 integers p, q, r.',
      },
      {
        title: 'Divisibility Prime Lemma (Theorem 1.2)',
        expression: 'If prime p divides a², then p divides a (where a > 0)',
        note: 'Backbone step in every irrationality contradiction proof.',
      },
      {
        title: 'Ending with Zero Rule',
        expression: 'n ∈ ℕ ⇒ 6ⁿ = (2 × 3)ⁿ lacks factor 5 ⇒ never ends in 0',
      },
    ],
    commonTrapsRectified: [
      'Rectified Board Trap: For 3 numbers a, b, c, HCF(a,b,c) × LCM(a,b,c) ≠ a × b × c in general.',
      'In √p irrationality proofs, always explicitly mention that a and b are coprime integers (HCF(a,b) = 1) with b ≠ 0.',
    ],
    diagramTitle: 'Prime Factorisation Tree & Irrationality Contradiction Flow',
    diagramSubtitle: 'Visual breakdown of prime decomposition (HCF vs LCM) and Theorem 1.2 contradiction logic',
    diagramCallouts: [
      { id: '1', label: 'Composite Node', detail: 'Every composite number splits down until only prime leaves remain.' },
      { id: '2', label: 'HCF Intersection', detail: 'Take common primes with their lowest exponents.' },
      { id: '3', label: 'LCM Union', detail: 'Take every distinct prime appearing with its highest exponent.' },
      { id: '4', label: 'Contradiction Proof', detail: 'Assuming √p = a/b (coprime) forces p to divide both a and b.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Ex 1.1 Q2',
        question: 'Find the LCM and HCF of 510 and 92 and verify that LCM × HCF = product of the two numbers.',
        solutionSteps: [
          'Prime factorise both integers: 510 = 2 × 3 × 5 × 17 and 92 = 2² × 23.',
          'HCF(510, 92) = smallest power of common prime (2¹) = 2.',
          'LCM(510, 92) = 2² × 3 × 5 × 17 × 23 = 4 × 3 × 5 × 17 × 23 = 23,460.',
          'Verify LHS: HCF × LCM = 2 × 23,460 = 46,920.',
          'Verify RHS: Product = 510 × 92 = 46,920 ⇒ LHS = RHS.',
        ],
        finalAnswer: 'HCF = 2, LCM = 23,460 (Verified: 46,920 = 46,920)',
      },
      {
        sourceLabel: 'NCERT Ex 1.2 Q1',
        question: 'Prove that √5 is irrational.',
        solutionSteps: [
          'Assume the contrary: √5 is rational, so √5 = a/b where a, b are coprime integers and b ≠ 0.',
          'Squaring both sides: 5 = a²/b² ⇒ a² = 5b².',
          'Since 5 divides a², by Theorem 1.2, 5 also divides a. Let a = 5c for some integer c.',
          'Substitute a = 5c: (5c)² = 5b² ⇒ 25c² = 5b² ⇒ b² = 5c² ⇒ 5 divides b² ⇒ 5 divides b.',
          'Thus 5 is a common factor of both a and b, contradicting that a and b are coprime.',
        ],
        finalAnswer: 'Contradiction arises from our wrong assumption; hence √5 is irrational.',
      },
      {
        sourceLabel: 'NCERT Ex 1.2 Q3(iii)',
        question: 'Prove that 6 + √2 is irrational.',
        solutionSteps: [
          'Assume 6 + √2 = a/b where a, b are coprime integers and b ≠ 0.',
          'Rearrange: √2 = (a/b) − 6 = (a − 6b) / b.',
          'Since a, b, and 6 are integers, (a − 6b)/b is rational, forcing √2 to be rational.',
          'This contradicts the proven fact that √2 is irrational.',
        ],
        finalAnswer: 'Hence 6 + √2 is irrational.',
      },
    ],
  },
  'm-2': {
    chapterId: 'm-2',
    rectifiedBadge: 'CBSE 2026–27 Rationalised · PW & BYJU’S Topper Notes',
    overview:
      'Covers geometrical meaning of zeroes via y = p(x) graphs and algebraic relations between zeroes (α, β) and coefficients of quadratic polynomials. Note: Division Algorithm for polynomials is deleted in the 2026–27 syllabus.',
    keyPoints: [
      'The number of real zeroes of y = p(x) equals the number of distinct points where the graph intersects the x-axis.',
      'A quadratic polynomial ax² + bx + c (a ≠ 0) forms a parabola: opens upward if a > 0, downward if a < 0, and has at most 2 real zeroes.',
      'For zeroes α and β of ax² + bx + c: Sum (α + β) = −b/a and Product (αβ) = c/a.',
      'To construct a quadratic polynomial from zeroes α, β: p(x) = k[x² − (α + β)x + αβ], where k is any non-zero real constant.',
    ],
    formulasAndFacts: [
      {
        title: 'Sum & Product of Zeroes',
        expression: 'α + β = −b/a   |   αβ = c/a',
      },
      {
        title: 'Symmetric Identities (Board Favorites)',
        expression: 'α² + β² = (α + β)² − 2αβ   |   1/α + 1/β = (α + β)/αβ',
        note: 'Also α³ + β³ = (α + β)³ − 3αβ(α + β).',
      },
      {
        title: 'Polynomial Construction',
        expression: 'p(x) = k[x² − (Sum of Zeroes)x + (Product of Zeroes)]',
      },
    ],
    commonTrapsRectified: [
      'Do not count y-axis intersections when counting zeroes of p(x); only x-axis intersections count.',
      'Touch-and-turn tangent at the x-axis counts as 1 distinct zero (repeated roots α = β).',
    ],
    diagramTitle: 'Quadratic Parabola & x-Intercept Zero Geometry',
    diagramSubtitle: 'Visualising upward parabola (a > 0), zeroes α and β on x-axis, and vertex symmetry',
    diagramCallouts: [
      { id: '1', label: 'Left Zero (α, 0)', detail: 'First x-intercept where p(α) = 0.' },
      { id: '2', label: 'Right Zero (β, 0)', detail: 'Second x-intercept where p(β) = 0.' },
      { id: '3', label: 'Vertex (h, k)', detail: 'Axis of symmetry sits at x = −b/2a = (α + β)/2.' },
      { id: '4', label: 'y-Intercept (0, c)', detail: 'Constant term c determines where curve crosses the y-axis.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Ex 2.2 Q1(iv)',
        question: 'Find the zeroes of 4u² + 8u and verify the relationship between the zeroes and coefficients.',
        solutionSteps: [
          'Factorise: 4u² + 8u = 4u(u + 2).',
          'Set p(u) = 0 ⇒ u = 0 or u = −2. So α = 0, β = −2.',
          'Sum of zeroes: α + β = 0 + (−2) = −2 = −(8)/4 = −b/a.',
          'Product of zeroes: αβ = 0 × (−2) = 0 = 0/4 = c/a.',
        ],
        finalAnswer: 'Zeroes are 0 and −2; both coefficient relations verified.',
      },
      {
        sourceLabel: 'NCERT Ex 2.2 Q2(i)',
        question: 'Find a quadratic polynomial with sum of zeroes 1/4 and product of zeroes −1.',
        solutionSteps: [
          'Let α + β = 1/4 and αβ = −1.',
          'Use p(x) = k[x² − (α + β)x + αβ] = k[x² − (1/4)x − 1].',
          'Choose k = 4 to clear fraction denominators cleanly.',
        ],
        finalAnswer: '4x² − x − 4',
      },
    ],
  },
  'm-3': {
    chapterId: 'm-3',
    rectifiedBadge: 'CBSE 2026–27 Rationalised · PW & BYJU’S Topper Notes',
    overview:
      'Covers graphical interpretation of linear pairs (intersecting, parallel, coincident), consistency conditions, and algebraic solving via Substitution and Elimination. Note: Cross-multiplication and reducible-equation sections are deleted.',
    keyPoints: [
      'Intersecting Lines (Unique Solution, Consistent): a₁/a₂ ≠ b₁/b₂.',
      'Coincident Lines (Infinitely Many Solutions, Dependent Consistent): a₁/a₂ = b₁/b₂ = c₁/c₂.',
      'Parallel Lines (No Solution, Inconsistent): a₁/a₂ = b₁/b₂ ≠ c₁/c₂.',
      'Upstream speed = (x − y) km/h and Downstream speed = (x + y) km/h when boat speed in still water = x and stream speed = y.',
    ],
    formulasAndFacts: [
      {
        title: 'Consistency Ratio Matrix',
        expression: 'a₁/a₂ ≠ b₁/b₂ ⇒ Unique | = c₁/c₂ ⇒ Infinite | ≠ c₁/c₂ ⇒ Parallel',
      },
      {
        title: 'Two-Digit Number Identity',
        expression: 'Number = 10x + y   |   Reversed Number = 10y + x',
        note: 'Difference = 9|x − y|; Sum = 11(x + y).',
      },
    ],
    commonTrapsRectified: [
      'Always rewrite equations into standard form a₁x + b₁y + c₁ = 0 (all terms on one side) before comparing c₁/c₂ signs.',
      'Never use Cross-Multiplication in CBSE 2026–27 boards; stick to Elimination or Substitution.',
    ],
    diagramTitle: 'Three Graphical Regimes of Linear Equation Pairs',
    diagramSubtitle: 'Intersecting (unique), Parallel (no solution), and Coincident (infinite solutions) geometries',
    diagramCallouts: [
      { id: '1', label: 'Intersecting (Unique)', detail: 'Lines meet at a single (x₀, y₀) when a₁/a₂ ≠ b₁/b₂.' },
      { id: '2', label: 'Parallel (Inconsistent)', detail: 'Equal slopes with unequal intercepts: a₁/a₂ = b₁/b₂ ≠ c₁/c₂.' },
      { id: '3', label: 'Coincident (Infinite)', detail: 'Identical overlapping lines: a₁/a₂ = b₁/b₂ = c₁/c₂.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Ex 3.2 Q3(iv)',
        question: 'A taxi charges a fixed charge plus charge per km. For 10 km the charge is ₹105 and for 15 km it is ₹155. Find fixed charge, charge/km, and cost for 25 km.',
        solutionSteps: [
          'Let fixed charge = ₹x and charge per km = ₹y.',
          'Eq (1): x + 10y = 105; Eq (2): x + 15y = 155.',
          'Subtract (1) from (2): 5y = 50 ⇒ y = 10.',
          'Substitute y = 10 into (1): x + 100 = 105 ⇒ x = 5.',
          'Cost for 25 km = x + 25y = 5 + 25(10) = ₹255.',
        ],
        finalAnswer: 'Fixed = ₹5, Rate = ₹10/km, 25 km cost = ₹255',
      },
      {
        sourceLabel: 'NCERT Ex 3.3 Q2(iii)',
        question: 'The sum of digits of a 2-digit number is 9. Also, 9 times this number is twice the number obtained by reversing the digits. Find the number.',
        solutionSteps: [
          'Let tens digit = x, units digit = y. Original number = 10x + y; Reversed = 10y + x.',
          'Eq (1): x + y = 9.',
          'Eq (2): 9(10x + y) = 2(10y + x) ⇒ 90x + 9y = 20y + 2x ⇒ 88x − 11y = 0 ⇒ 8x − y = 0.',
          'Add (1) and (2): 9x = 9 ⇒ x = 1, hence y = 8.',
        ],
        finalAnswer: 'The two-digit number is 18.',
      },
    ],
  },
  'm-4': {
    chapterId: 'm-4',
    rectifiedBadge: 'CBSE 2026–27 Rationalised · PW & BYJU’S Topper Notes',
    overview:
      'Covers standard form ax² + bx + c = 0 (a ≠ 0), factorisation by splitting the middle term, the Quadratic Formula, and Discriminant (D) nature of roots. Note: Completing the square method is deleted.',
    keyPoints: [
      'Quadratic Formula: x = [−b ± √(b² − 4ac)] / 2a, where Discriminant D = b² − 4ac.',
      'D > 0: Two distinct real roots; D = 0: Two equal real roots (x = −b/2a); D < 0: No real roots.',
      'For speed/time word problems: Time = Distance / Speed; always check which root is physically valid (reject negative speed/length).',
    ],
    formulasAndFacts: [
      {
        title: 'Discriminant & Quadratic Formula',
        expression: 'D = b² − 4ac   |   x = (−b ± √D) / 2a',
      },
      {
        title: 'Equal Roots Condition',
        expression: 'b² − 4ac = 0 ⇒ b² = 4ac',
        note: 'Most common 2-mark / 3-mark question for finding unknown parameter k.',
      },
    ],
    commonTrapsRectified: [
      'When two water taps fill a tank in T hours together, add their 1-hour rates (1/x + 1/(x−10) = 1/T), NOT their times!',
      'In equations with k, verify a ≠ 0 after finding k (e.g., kx² − 2kx + 6 = 0 ⇒ k = 0 is rejected).',
    ],
    diagramTitle: 'Discriminant D & Root Behaviour Curves',
    diagramSubtitle: 'Geometric link between D > 0 (2 roots), D = 0 (tangent vertex), and D < 0 (no real cut)',
    diagramCallouts: [
      { id: '1', label: 'D > 0 (Two Cuts)', detail: 'Parabola cuts x-axis at two distinct real roots.' },
      { id: '2', label: 'D = 0 (Tangent)', detail: 'Vertex sits right on x-axis giving two equal roots.' },
      { id: '3', label: 'D < 0 (Floating)', detail: 'Curve stays strictly above/below x-axis with zero real roots.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Ex 4.2 Q4',
        question: 'Find two consecutive positive integers, sum of whose squares is 365.',
        solutionSteps: [
          'Let the consecutive positive integers be x and (x + 1).',
          'x² + (x + 1)² = 365 ⇒ 2x² + 2x + 1 = 365 ⇒ 2x² + 2x − 364 = 0.',
          'Divide by 2: x² + x − 182 = 0 ⇒ (x + 14)(x − 13) = 0.',
          'Since x is positive, reject x = −14 ⇒ x = 13, x + 1 = 14.',
        ],
        finalAnswer: '13 and 14',
      },
      {
        sourceLabel: 'NCERT Ex 4.3 Q2(ii)',
        question: 'Find k so that kx(x − 2) + 6 = 0 has two equal roots.',
        solutionSteps: [
          'Expand to standard form: kx² − 2kx + 6 = 0 (here a = k, b = −2k, c = 6).',
          'For equal roots, D = b² − 4ac = 0 ⇒ (−2k)² − 4(k)(6) = 0.',
          '4k² − 24k = 0 ⇒ 4k(k − 6) = 0 ⇒ k = 0 or k = 6.',
          'Reject k = 0 because the x² coefficient a = k cannot be 0.',
        ],
        finalAnswer: 'k = 6',
      },
    ],
  },
  'm-5': {
    chapterId: 'm-5',
    rectifiedBadge: 'CBSE 2026–27 Full Syllabus · PW & BYJU’S Topper Notes',
    overview:
      'Covers Arithmetic Progressions, common difference d, nth term from beginning and end, sum of first n terms Sₙ, and case-study applications.',
    keyPoints: [
      'In an AP, common difference d = aₙ₊₁ − aₙ is constant and can be positive, negative, or zero.',
      'nth term from start: aₙ = a + (n − 1)d; nth term from the end with last term l: l − (n − 1)d.',
      'Middle relation for 3 terms a, b, c in AP: 2b = a + c (or pick symmetric terms a − d, a, a + d).',
      'Always derive nth term from sum using aₙ = Sₙ − Sₙ₋₁ (valid for n ≥ 2; a₁ = S₁).',
    ],
    formulasAndFacts: [
      {
        title: 'General Term & Term from Sum',
        expression: 'aₙ = a + (n − 1)d   |   aₙ = Sₙ − Sₙ₋₁',
      },
      {
        title: 'Sum of First n Terms',
        expression: 'Sₙ = (n/2)[2a + (n − 1)d] = (n/2)(a + l)',
      },
    ],
    commonTrapsRectified: [
      'Sₙ = (n/2)[2a + (n − 1)d] can yield the same sum for two different n values when d < 0 and trailing terms become negative.',
      'Never forget that n (number of terms) must strictly be a positive integer.',
    ],
    diagramTitle: 'AP Uniform Step Progression & Sₙ Symmetry',
    diagramSubtitle: 'Constant common difference jumps (+d) along the sequence and Gauss pairing (a + l)',
    diagramCallouts: [
      { id: '1', label: 'First Term (a)', detail: 'Starting value a₁ of the progression.' },
      { id: '2', label: 'Common Diff (d)', detail: 'Fixed step d = a₂ − a₁ added at every hop.' },
      { id: '3', label: 'nth Term (aₙ)', detail: 'Requires exactly (n − 1) steps of +d from a₁.' },
      { id: '4', label: 'Gauss Pairing', detail: 'Every symmetric pair (a₁ + aₙ) sums identically to (a + l).' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Ex 5.2 Q13',
        question: 'How many three-digit numbers are divisible by 7?',
        solutionSteps: [
          'First 3-digit multiple of 7: 105 (since 100 = 7×14 + 2 ⇒ 105).',
          'Last 3-digit multiple of 7: 994 (since 999 = 7×142 + 5 ⇒ 994).',
          'AP: 105, 112, ..., 994 with a = 105, d = 7, aₙ = 994.',
          '994 = 105 + (n − 1)(7) ⇒ 889 = 7(n − 1) ⇒ n − 1 = 127 ⇒ n = 128.',
        ],
        finalAnswer: '128 three-digit numbers',
      },
      {
        sourceLabel: 'NCERT Ex 5.3 Q9',
        question: 'If the sum of first 7 terms of an AP is 49 and that of 17 terms is 289, find the sum of first n terms.',
        solutionSteps: [
          'S₇ = (7/2)[2a + 6d] = 49 ⇒ a + 3d = 7 ... (1).',
          'S₁₇ = (17/2)[2a + 16d] = 289 ⇒ a + 8d = 17 ... (2).',
          'Subtract (1) from (2): 5d = 10 ⇒ d = 2, so a = 7 − 6 = 1.',
          'Sₙ = (n/2)[2(1) + (n − 1)(2)] = (n/2)[2n] = n².',
        ],
        finalAnswer: 'Sₙ = n²',
      },
    ],
  },
  'm-6': {
    chapterId: 'm-6',
    rectifiedBadge: 'CBSE 2026–27 Rationalised · PW & BYJU’S Topper Notes',
    overview:
      'Covers Similar Triangles, Basic Proportionality Theorem (Thales Theorem) with full proof, Converse of BPT, and AAA/AA, SSS, SAS similarity criteria. Note: Area of Similar Triangles theorem & Pythagoras proof are deleted (applications only).',
    keyPoints: [
      'Basic Proportionality Theorem (Thales): If a line is drawn parallel to one side of a triangle intersecting the other two sides in distinct points, the other two sides are divided in the same ratio (AD/DB = AE/EC).',
      'Always write vertex correspondence carefully: ΔABC ~ ΔDEF means ∠A=∠D, ∠B=∠E, ∠C=∠F and AB/DE = BC/EF = AC/DF.',
      'If ΔABC ~ ΔPQR, then ratio of perimeters, medians, angle bisectors, and altitudes equals the ratio of corresponding sides.',
    ],
    formulasAndFacts: [
      {
        title: 'BPT & Corollaries',
        expression: 'DE ∥ BC ⇒ AD/DB = AE/EC  |  AD/AB = AE/AC  |  DB/AB = EC/AC',
      },
      {
        title: 'Similarity Criteria',
        expression: 'AA (or AAA)  ·  SSS (Proportional sides)  ·  SAS (Equal included angle)',
      },
    ],
    commonTrapsRectified: [
      'Always include the explicit construction (drop altitudes EN ⊥ AB, DM ⊥ AC and join BE, CD) in the 5-mark BPT board proof.',
      'SAS fails if the equal angle is NOT included between the two proportional sides.',
    ],
    diagramTitle: 'Basic Proportionality Theorem (Thales Construction)',
    diagramSubtitle: 'ΔABC with DE ∥ BC, perpendiculars DM ⊥ AC and EN ⊥ AB, and diagonals BE, CD',
    diagramCallouts: [
      { id: '1', label: 'Parallel Cut (DE ∥ BC)', detail: 'Divides sides AB and AC proportionally: AD/DB = AE/EC.' },
      { id: '2', label: 'Altitudes (EN, DM)', detail: 'Common height h eliminates in area ratio: ar(ΔADE)/ar(ΔBDE) = AD/DB.' },
      { id: '3', label: 'Same-Base Triangles', detail: 'ΔBDE and ΔCDE sit on base DE between parallels DE ∥ BC ⇒ equal areas.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Theorem 6.1 (BPT)',
        question: 'State and prove Basic Proportionality Theorem (Thales Theorem).',
        solutionSteps: [
          'Given: ΔABC with DE ∥ BC intersecting AB at D and AC at E. To prove: AD/DB = AE/EC.',
          'Construction: Join BE and CD; draw DM ⊥ AC and EN ⊥ AB.',
          'ar(ΔADE)/ar(ΔBDE) = (½ × AD × EN) / (½ × DB × EN) = AD / DB ... (i).',
          'ar(ΔADE)/ar(ΔCDE) = (½ × AE × DM) / (½ × EC × DM) = AE / EC ... (ii).',
          'Since ΔBDE and ΔCDE lie on the same base DE and between parallels DE and BC, ar(ΔBDE) = ar(ΔCDE).',
          'Equating (i) and (ii): AD/DB = AE/EC.',
        ],
        finalAnswer: 'Proved: AD/DB = AE/EC.',
      },
      {
        sourceLabel: 'NCERT Ex 6.3 Q15',
        question: 'A vertical pole of length 6 m casts a shadow 4 m long and at the same time a tower casts a shadow 28 m long. Find the height of the tower.',
        solutionSteps: [
          'Sun rays at the same time make equal angles of elevation, and pole/tower stand at 90° to ground.',
          'Thus by AA similarity, Δ(Pole) ~ Δ(Tower).',
          'Height of tower / 6 = 28 / 4 = 7 ⇒ Height = 6 × 7 = 42 m.',
        ],
        finalAnswer: 'Height of tower = 42 m',
      },
    ],
  },
  'm-7': {
    chapterId: 'm-7',
    rectifiedBadge: 'CBSE 2026–27 Rationalised · PW & BYJU’S Topper Notes',
    overview:
      'Covers Distance Formula, Section Formula (internal division), and Midpoint Formula with parallelogram, collinearity, and trisection applications. Note: Area of Triangle formula is deleted.',
    keyPoints: [
      'Distance Formula: d = √[(x₂ − x₁)² + (y₂ − y₁)²]; distance from origin O(0,0) to (x, y) is √(x² + y²).',
      'For parallelogram/rhombus/rectangle proofs: diagonals bisect each other (compare midpoints of AC and BD first—much faster!).',
      'Point on x-axis is (x, 0); point on y-axis is (0, y).',
      'Use ratio k : 1 when finding the unknown ratio in which a point or axis divides a segment.',
    ],
    formulasAndFacts: [
      {
        title: 'Distance Formula',
        expression: 'PQ = √[(x₂ − x₁)² + (y₂ − y₁)²]',
      },
      {
        title: 'Section & Midpoint Formula',
        expression: 'P(x, y) = ( (m₁x₂ + m₂x₁)/(m₁ + m₂), (m₁y₂ + m₂y₁)/(m₁ + m₂) )',
        note: 'Midpoint (m₁ = m₂ = 1): ((x₁ + x₂)/2, (y₁ + y₂)/2).',
      },
    ],
    commonTrapsRectified: [
      'Watch double negatives carefully in (x₂ − (−x₁))²!',
      'In section formula, m₁ multiplies x₂ (cross-multiplication), NOT x₁.',
    ],
    diagramTitle: 'Cartesian Distance Triangle & Internal Section Split',
    diagramSubtitle: 'Right triangle legs Δx and Δy with internal division ratio m₁ : m₂',
    diagramCallouts: [
      { id: '1', label: 'Point A (x₁, y₁)', detail: 'Starting coordinate on the Cartesian plane.' },
      { id: '2', label: 'Point B (x₂, y₂)', detail: 'Terminal coordinate; distance AB = √(Δx² + Δy²).' },
      { id: '3', label: 'Section Point P', detail: 'Splits AB in ratio m₁ : m₂ using weighted average.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Ex 7.1 Q7',
        question: 'Find the point on the x-axis which is equidistant from (2, −5) and (−2, 9).',
        solutionSteps: [
          'Let point on x-axis be P(x, 0). Given PA = PB ⇒ PA² = PB².',
          '(x − 2)² + (0 + 5)² = (x + 2)² + (0 − 9)².',
          'x² − 4x + 4 + 25 = x² + 4x + 4 + 81 ⇒ −4x + 29 = 4x + 85.',
          '−8x = 56 ⇒ x = −7.',
        ],
        finalAnswer: 'Point on x-axis is (−7, 0).',
      },
      {
        sourceLabel: 'NCERT Ex 7.2 Q5',
        question: 'Find the ratio in which the line segment joining A(1, −5) and B(−4, 5) is divided by the x-axis. Also find the coordinates of the point of division.',
        solutionSteps: [
          'Let the ratio be k : 1 and the point on the x-axis be P(x, 0).',
          'Equate y-coordinate: 0 = (5k − 5) / (k + 1) ⇒ 5k = 5 ⇒ k = 1 (Ratio = 1 : 1).',
          'Substitute k = 1 into x-coordinate: x = (−4(1) + 1(1)) / (1 + 1) = −3/2.',
        ],
        finalAnswer: 'Ratio = 1 : 1, Point = (−3/2, 0).',
      },
    ],
  },
  'm-8': {
    chapterId: 'm-8',
    rectifiedBadge: 'CBSE 2026–27 Full Syllabus · PW & BYJU’S Topper Notes',
    overview:
      'Covers six trigonometric ratios on a right-angled triangle, exact standard angle values (0°, 30°, 45°, 60°, 90°), and the three Pythagorean trigonometric identities.',
    keyPoints: [
      'Always identify Perpendicular (side opposite reference angle θ), Base (adjacent), and Hypotenuse (opposite 90°) first.',
      'sin θ = P/H, cos θ = B/H, tan θ = P/B = sin θ / cos θ; cosec, sec, cot are reciprocals.',
      'Golden Strategy for Identity Proofs (Ex 8.3): Convert everything to sin θ and cos θ OR factor/rationalise using a² − b² = (a − b)(a + b).',
      'As θ increases from 0° to 90°, sin θ increases (0 → 1) while cos θ decreases (1 → 0).',
    ],
    formulasAndFacts: [
      {
        title: 'Three Fundamental Identities',
        expression: 'sin²θ + cos²θ = 1  ·  1 + tan²θ = sec²θ  ·  1 + cot²θ = cosec²θ',
      },
      {
        title: 'Derived Difference Identities',
        expression: 'sec²θ − tan²θ = 1   |   cosec²θ − cot²θ = 1',
        note: 'Factor as (sec θ − tan θ)(sec θ + tan θ) = 1 in tough 5-mark proofs!',
      },
    ],
    commonTrapsRectified: [
      'sin(A + B) ≠ sin A + sin B; and sin θ is NOT a product of "sin" and "θ".',
      'Never jump straight to cross-multiplying LHS = RHS in "Prove that" questions; manipulate one side cleanly to reach the other.',
    ],
    diagramTitle: 'Right-Triangle Trig Ratios & Identity Unit Wheel',
    diagramSubtitle: 'Opposite (P), Adjacent (B), Hypotenuse (H) relative to acute angle θ',
    diagramCallouts: [
      { id: '1', label: 'Opposite Side (P)', detail: 'Side facing acute angle θ: sin θ = P/H.' },
      { id: '2', label: 'Adjacent Side (B)', detail: 'Side touching θ and 90°: cos θ = B/H.' },
      { id: '3', label: 'Hypotenuse (H)', detail: 'Longest side opposite 90°; H² = P² + B² gives sin²θ + cos²θ = 1.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Ex 8.3 Q4(vi)',
        question: 'Prove that √[(1 + sin A)/(1 − sin A)] = sec A + tan A.',
        solutionSteps: [
          'Multiply numerator and denominator inside the radical by (1 + sin A).',
          'LHS = √[(1 + sin A)² / (1 − sin²A)] = √[(1 + sin A)² / cos²A].',
          'Take positive square root (for acute angle A): (1 + sin A) / cos A.',
          'Split fraction: (1/cos A) + (sin A/cos A) = sec A + tan A = RHS.',
        ],
        finalAnswer: 'LHS = RHS (Proved).',
      },
      {
        sourceLabel: 'NCERT Ex 8.3 Q4(v)',
        question: 'Prove that (cos A − sin A + 1)/(cos A + sin A − 1) = cosec A + cot A.',
        solutionSteps: [
          'Divide numerator and denominator by sin A to get (cot A − 1 + cosec A)/(cot A + 1 − cosec A).',
          'Replace numerator 1 with (cosec²A − cot²A) = (cosec A + cot A)(cosec A − cot A).',
          'Factor out (cosec A + cot A) from numerator: (cosec A + cot A)[1 − (cosec A − cot A)].',
          'Bracket (1 − cosec A + cot A) matches denominator identically and cancels out!',
        ],
        finalAnswer: '= cosec A + cot A (Proved).',
      },
    ],
  },
  'm-9': {
    chapterId: 'm-9',
    rectifiedBadge: 'CBSE 2026–27 Full Syllabus · PW & BYJU’S Topper Notes',
    overview:
      'Applies trigonometric ratios (mostly tan θ, sin θ, cos θ) to find heights and distances using lines of sight, angles of elevation, and angles of depression.',
    keyPoints: [
      'Angle of Elevation is measured upward from the horizontal line of sight; Angle of Depression is measured downward from the horizontal.',
      'Using alternate interior angles (Z-shape), Angle of Depression from top equals Angle of Elevation from ground object.',
      'Always draw a neat labeled right-triangle diagram first—marks are awarded specifically for the correct figure!',
      'Memorise √2 ≈ 1.414 and √3 ≈ 1.732 for final decimal rounding when specified.',
    ],
    formulasAndFacts: [
      {
        title: 'Quick Height Ratios',
        expression: 'tan 30° = 1/√3  ·  tan 45° = 1  ·  tan 60° = √3',
      },
      {
        title: 'Two-Triangle Strategy',
        expression: 'Express common side (tower height h or base x) from both right triangles and equate.',
      },
    ],
    commonTrapsRectified: [
      'Never mark the angle of depression against the vertical tower wall; it is always measured from the HORIZONTAL line.',
      'As an observer walks closer to a tower, the angle of elevation INCREASES (30° → 60°).',
    ],
    diagramTitle: 'Angles of Elevation & Depression Geometry',
    diagramSubtitle: 'Horizontal line of sight, alternate interior angles, and two-position observer triangles',
    diagramCallouts: [
      { id: '1', label: 'Horizontal Axis', detail: 'Reference line parallel to the ground from observer’s eye.' },
      { id: '2', label: 'Angle of Elevation', detail: 'Measured UPWARD from horizontal to target top.' },
      { id: '3', label: 'Angle of Depression', detail: 'Measured DOWNWARD from horizontal; equals ground elevation by Z-angle.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Ex 9.1 Q2',
        question: 'A tree breaks due to storm and the broken top touches the ground making 30° with it. Distance from foot of tree to touching point is 8 m. Find height of tree.',
        solutionSteps: [
          'Let unbroken vertical part = AB and broken hypotenuse = AC. Total tree height = AB + AC.',
          'In right ΔABC (∠B = 90°, BC = 8 m, ∠C = 30°): tan 30° = AB/8 ⇒ AB = 8/√3 m.',
          'cos 30° = 8/AC ⇒ √3/2 = 8/AC ⇒ AC = 16/√3 m.',
          'Total Height = 8/√3 + 16/√3 = 24/√3 = 8√3 m.',
        ],
        finalAnswer: '8√3 m (≈ 13.86 m)',
      },
      {
        sourceLabel: 'NCERT Ex 9.1 Q15',
        question: 'A car approaches a tower at uniform speed. Angle of depression changes from 30° to 60° in 6 seconds. Find time taken to reach the foot.',
        solutionSteps: [
          'Let tower height = h, speed = v, distance covered in 6s (CD) = 6v, remaining DB = tv.',
          'In ΔABD (60°): tan 60° = h / (tv) ⇒ h = √3 tv.',
          'In ΔABC (30°): tan 30° = h / (6v + tv) ⇒ h√3 = 6v + tv.',
          'Substitute h = √3 tv: 3tv = 6v + tv ⇒ 2tv = 6v ⇒ t = 3 seconds.',
        ],
        finalAnswer: '3 seconds',
      },
    ],
  },
  'm-10': {
    chapterId: 'm-10',
    rectifiedBadge: 'CBSE 2026–27 Full Syllabus · PW & BYJU’S Topper Notes',
    overview:
      'Covers secant vs tangent, Theorem 10.1 (radius ⊥ tangent at point of contact), and Theorem 10.2 (equal lengths of two tangents from an external point) plus board quadrilateral/incircle riders.',
    keyPoints: [
      'A circle can have infinitely many tangents, at most 2 parallel tangents, and strictly 1 tangent at a given point on the circle.',
      'Theorem 10.1: Tangent at any point of a circle is perpendicular to the radius through the point of contact (∠OPT = 90°).',
      'Theorem 10.2: Lengths of tangents drawn from an external point P to a circle are equal (PQ = PR) and subtend equal angles at the centre.',
      'Corollary: For any quadrilateral ABCD circumscribing a circle, AB + CD = AD + BC.',
    ],
    formulasAndFacts: [
      {
        title: 'Right-Triangle Tangent Length',
        expression: 'PT = √(OP² − r²)',
      },
      {
        title: 'External Angle Supplement',
        expression: '∠QPR + ∠QOR = 180°',
        note: 'Opposite angles of cyclic/orthodiagonal quadrilateral PQOR.',
      },
    ],
    commonTrapsRectified: [
      'In "Prove that a parallelogram circumscribing a circle is a rhombus", use AB+CD=AD+BC AND AB=CD, AD=BC to show AB=BC=CD=AD.',
    ],
    diagramTitle: 'External Point Tangents (Theorem 10.1 & 10.2)',
    diagramSubtitle: 'Congruent right triangles ΔOQP ≅ ΔORP showing OQ ⊥ PQ and PQ = PR',
    diagramCallouts: [
      { id: '1', label: 'Point of Contact (Q, R)', detail: 'Radius OQ ⊥ PQ (90° by Theorem 10.1).' },
      { id: '2', label: 'Equal Tangents', detail: 'By RHS congruence ΔOQP ≅ ΔORP ⇒ PQ = PR.' },
      { id: '3', label: 'Supplementary Pair', detail: '∠QPR + ∠QOR = 180° in quadrilateral OQPR.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Theorem 10.2',
        question: 'Prove that the lengths of tangents drawn from an external point to a circle are equal.',
        solutionSteps: [
          'Given: Circle with centre O and external point P; tangents PQ and PR touch circle at Q and R.',
          'Construction: Join OQ, OR, and OP.',
          'In ΔOQP and ΔORP: ∠OQP = ∠ORP = 90° (Theorem 10.1); OP = OP (common); OQ = OR (radii).',
          'By RHS congruence, ΔOQP ≅ ΔORP ⇒ PQ = PR (CPCT).',
        ],
        finalAnswer: 'Proved: PQ = PR.',
      },
      {
        sourceLabel: 'NCERT Ex 10.2 Q9',
        question: 'XY and X′Y′ are two parallel tangents to a circle with centre O and another tangent AB with point of contact C intersects XY at A and X′Y′ at B. Prove ∠AOB = 90°.',
        solutionSteps: [
          'Join OC, OA, OB. Let P and Q be points of contact on XY and X′Y′.',
          'ΔOAP ≅ ΔOAC (SSS: OP=OC radii, AP=AC tangents, OA common) ⇒ ∠POA = ∠COA = x.',
          'Similarly ΔOBQ ≅ ΔOBC ⇒ ∠QOB = ∠COB = y.',
          'Since PQ is a diameter (straight line), 2x + 2y = 180° ⇒ x + y = 90° ⇒ ∠AOB = 90°.',
        ],
        finalAnswer: '∠AOB = 90° (Proved).',
      },
    ],
  },
  'm-11': {
    chapterId: 'm-11',
    rectifiedBadge: 'CBSE 2026–27 Rationalised · PW & BYJU’S Topper Notes',
    overview:
      'Covers length of an arc, area of minor/major sector, and area of minor/major segment of a circle. Note: Combined-figure problems from old Ex 12.3 are removed; focus stays on Ex 11.1 sectors and segments.',
    keyPoints: [
      'Area of Minor Sector = (θ / 360°) × πr²; Arc Length l = (θ / 360°) × 2πr.',
      'Area of Minor Segment = Area of Minor Sector − Area of corresponding ΔOAB.',
      'Area of Major Sector = πr² − Area of Minor Sector (or use angle 360° − θ).',
      'Minute hand sweeps 360° in 60 min ⇒ 6° per minute; Hour hand sweeps 0.5° per minute.',
    ],
    formulasAndFacts: [
      {
        title: 'Sector Area & Arc Length',
        expression: 'A_sector = (θ/360)πr² = ½ × l × r   |   l = (θ/360)2πr',
      },
      {
        title: 'Triangle Area in Segment',
        expression: 'θ = 60°: (√3/4)r²  |  θ = 90°: ½r²  |  General: ½r² sin θ',
      },
    ],
    commonTrapsRectified: [
      'Always use the value of π specified in the question (3.14 or 22/7); never mix them mid-problem.',
      'Perimeter of a sector = 2r + Arc Length (don’t forget the two radii!).',
    ],
    diagramTitle: 'Sector vs Segment Geometry of a Circle',
    diagramSubtitle: 'Central angle θ defining arc length l, wedge sector OAPB, and chord segment APB',
    diagramCallouts: [
      { id: '1', label: 'Minor Sector (OAPB)', detail: 'Pizza-slice wedge bounded by two radii OA, OB and arc APB.' },
      { id: '2', label: 'Chord Triangle (ΔOAB)', detail: 'Subtract this triangle’s area from sector to isolate the segment.' },
      { id: '3', label: 'Minor Segment', detail: 'Region enclosed purely between chord AB and arc APB.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Ex 11.1 Q3',
        question: 'Length of minute hand of a clock is 14 cm. Find the area swept by the minute hand in 5 minutes.',
        solutionSteps: [
          'Angle swept in 1 minute = 360°/60 = 6°. In 5 minutes, θ = 5 × 6° = 30°.',
          'Radius r = 14 cm. Area swept = (30/360) × (22/7) × 14 × 14.',
          '= (1/12) × 22 × 2 × 14 = 154 / 3 cm².',
        ],
        finalAnswer: '154/3 cm² (≈ 51.33 cm²)',
      },
      {
        sourceLabel: 'NCERT Ex 11.1 Q10',
        question: 'An umbrella has 8 ribs which are equally spaced. Assuming flat circle of radius 45 cm, find area between two consecutive ribs.',
        solutionSteps: [
          '8 equal sectors ⇒ central angle θ = 360°/8 = 45°.',
          'Area = (1/8) × (22/7) × 45 × 45 = (11 × 2025) / 28 = 22,275 / 28 cm².',
        ],
        finalAnswer: '22,275/28 cm² (≈ 795.54 cm²)',
      },
    ],
  },
  'm-12': {
    chapterId: 'm-12',
    rectifiedBadge: 'CBSE 2026–27 Rationalised · PW & BYJU’S Topper Notes',
    overview:
      'Focuses on Total Surface Area and Volume of combinations of basic 3D solids (cube, cuboid, cylinder, cone, sphere, hemisphere). Note: Frustum of a cone and solid-conversion melting problems are deleted.',
    keyPoints: [
      'When finding Surface Area of a combined solid (e.g., cone mounted on hemisphere), ADD ONLY the VISIBLE curved surface areas—never blindly add two TSAs because the joined base is hidden inside!',
      'When finding Volume of a combined solid, simply add individual volumes (or subtract hollowed cavity volume).',
      'Slant height of cone: l = √(r² + h²); check common triples (3,4,5) and (5,12,13) and (7,24,25).',
    ],
    formulasAndFacts: [
      {
        title: 'Cylinder & Cone',
        expression: 'Cyl: CSA = 2πrh, V = πr²h   |   Cone: CSA = πrl, V = (1/3)πr²h',
      },
      {
        title: 'Sphere & Hemisphere',
        expression: 'Sphere: SA = 4πr², V = (4/3)πr³   |   Hemi: CSA = 2πr², TSA = 3πr², V = (2/3)πr³',
      },
    ],
    commonTrapsRectified: [
      'When a hemispherical depression is scooped out from a cube face: New TSA = 6a² − πr² + 2πr² = 6a² + πr² (surface area INCREASES!).',
    ],
    diagramTitle: 'Composite 3D Solids: Visible CSA & Cavity Rule',
    diagramSubtitle: 'Cone + Hemisphere toy showing hidden base interface and slant height l = √(r² + h²)',
    diagramCallouts: [
      { id: '1', label: 'Cone CSA (πrl)', detail: 'Exposed conical cap; l = √(r² + h²).' },
      { id: '2', label: 'Hidden Base Seam', detail: 'Circular seam πr² is internal and MUST NOT be counted in TSA.' },
      { id: '3', label: 'Hemisphere CSA (2πr²)', detail: 'Visible lower bowl surface.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Ex 12.1 Q5',
        question: 'A hemispherical depression is cut out from one face of a cubical wooden block such that diameter l of hemisphere equals edge of cube. Find surface area of remaining solid.',
        solutionSteps: [
          'Edge of cube = l; radius of hemisphere r = l/2.',
          'Surface Area = TSA of Cube − Area of circular top + CSA of Hemisphere.',
          '= 6l² − π(l/2)² + 2π(l/2)² = 6l² + πl²/4.',
        ],
        finalAnswer: '(l² / 4)(24 + π) sq units',
      },
      {
        sourceLabel: 'NCERT Ex 12.2 Q3',
        question: 'A gulab jamun contains sugar syrup up to 30% of its volume. Find syrup in 45 gulab jamuns shaped like a cylinder with two hemispherical ends (length 5 cm, diameter 2.8 cm).',
        solutionSteps: [
          'Radius r = 1.4 cm; cylindrical length h = 5 − (1.4 + 1.4) = 2.2 cm.',
          'Volume of 1 gulab jamun = πr²h + (4/3)πr³ = πr²(h + 4r/3).',
          '= (22/7) × 1.4 × 1.4 × (2.2 + 5.6/3) ≈ 25.05 cm³.',
          'Volume of syrup in 45 = 0.30 × 45 × 25.05 ≈ 338.18 cm³.',
        ],
        finalAnswer: '338 cm³ (approx.)',
      },
    ],
  },
  'm-13': {
    chapterId: 'm-13',
    rectifiedBadge: 'CBSE 2026–27 Rationalised · PW & BYJU’S Topper Notes',
    overview:
      'Covers Mean (Direct & Assumed Mean methods), Mode, and Median of grouped frequency distributions plus the Empirical Relationship. Note: Step-deviation method and Ogive graphs are deleted.',
    keyPoints: [
      'Always verify class intervals are CONTINUOUS (exclusive). If inclusive (e.g., 10–19, 20–29), subtract 0.5 from lower limit and add 0.5 to upper limit before Mode/Median.',
      'Modal Class = class with maximum frequency f₁. Median Class = first class where cumulative frequency cf ≥ N/2.',
      'In Median formula, cf is the cumulative frequency of the class PRECEDING the median class!',
    ],
    formulasAndFacts: [
      {
        title: 'Mean (Direct & Assumed)',
        expression: 'x̄ = Σfᵢxᵢ / Σfᵢ   |   x̄ = a + (Σfᵢdᵢ / Σfᵢ)',
      },
      {
        title: 'Mode & Median (Grouped)',
        expression: 'Mode = l + [(f₁ − f₀)/(2f₁ − f₀ − f₂)] × h   |   Median = l + [(N/2 − cf)/f] × h',
      },
      {
        title: 'Empirical Formula',
        expression: '3 Median = Mode + 2 Mean',
      },
    ],
    commonTrapsRectified: [
      'For "Less than" or "Below" distributions, convert cumulative frequencies back to simple frequencies fᵢ first before computing Mode or Mean.',
    ],
    diagramTitle: 'Modal Class Peak & Median cf Threshold',
    diagramSubtitle: 'Grouped distribution histogram showing modal frequency peak f₁ and neighbouring f₀, f₂',
    diagramCallouts: [
      { id: '1', label: 'Modal Bar (f₁)', detail: 'Tallest frequency bar locates lower limit l and class width h.' },
      { id: '2', label: 'Neighbours (f₀, f₂)', detail: 'Preceding and succeeding bar heights pull mode toward heavier side.' },
      { id: '3', label: 'Median Cut (N/2)', detail: 'First class reaching cf ≥ N/2; use cf of the PREVIOUS class in formula.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Ex 13.3 Q2',
        question: 'If the median of the distribution (0–10:5, 10–20:x, 20–30:20, 30–40:15, 40–50:y, 50–60:5) with total frequency 60 is 28.5, find x and y.',
        solutionSteps: [
          'Total N = 45 + x + y = 60 ⇒ x + y = 15 ... (1).',
          'Since median = 28.5 lies in 20–30, median class is 20–30: l = 20, h = 10, f = 20, preceding cf = 5 + x.',
          '28.5 = 20 + [(30 − (5 + x)) / 20] × 10 ⇒ 8.5 = (25 − x)/2 ⇒ 17 = 25 − x ⇒ x = 8.',
          'From (1): y = 15 − 8 = 7.',
        ],
        finalAnswer: 'x = 8, y = 7',
      },
    ],
  },
  'm-14': {
    chapterId: 'm-14',
    rectifiedBadge: 'CBSE 2026–27 Full Syllabus · PW & BYJU’S Topper Notes',
    overview:
      'Covers theoretical probability P(E) = Favourable Outcomes / Total Equally Likely Outcomes across coins, two-dice grids, 52 playing cards, and calendar/leap-year problems.',
    keyPoints: [
      '0 ≤ P(E) ≤ 1 always. Sure event P(E) = 1; Impossible event P(E) = 0.',
      'Complementary Event: P(E) + P(not E) = 1.',
      '52-Card Deck: 26 Red (13 Hearts ♥ + 13 Diamonds ♦) and 26 Black (13 Spades ♠ + 13 Clubs ♣).',
      '12 Face Cards total: 4 Kings + 4 Queens + 4 Jacks (Aces are NOT face cards!).',
    ],
    formulasAndFacts: [
      {
        title: 'Theoretical Probability',
        expression: 'P(E) = n(E) / n(S)   |   P(Ē) = 1 − P(E)',
      },
      {
        title: 'Standard Sample Sizes n(S)',
        expression: '2 Coins: 4  |  3 Coins: 8  |  2 Dice: 36  |  Deck: 52',
      },
    ],
    commonTrapsRectified: [
      'Leap year has 366 days = 52 full weeks + 2 extra days ⇒ P(53 Sundays) = 2/7. Non-leap year (365 days) ⇒ 1/7.',
      'Remember: Ace is an honour card, NOT a face card (only K, Q, J are face cards).',
    ],
    diagramTitle: '52-Card Hierarchy & Two-Dice 36-Outcome Matrix',
    diagramSubtitle: 'Visual breakdown of 4 suits × 13 ranks and 6 × 6 sum sample space',
    diagramCallouts: [
      { id: '1', label: 'Red & Black Split', detail: '26 Red (♥, ♦) and 26 Black (♠, ♣); 13 cards per suit.' },
      { id: '2', label: '12 Face Cards', detail: 'K, Q, J in each suit (6 red face cards, 6 black face cards).' },
      { id: '3', label: '2-Dice 6×6 Grid', detail: '36 pairs; 6 doubles on main diagonal ⇒ P(doublet) = 6/36 = 1/6.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Ex 14.1 Q14',
        question: 'One card is drawn from a well-shuffled deck of 52 cards. Find probability of getting: (i) a king of red colour, (ii) a face card, (iii) a jack of hearts.',
        solutionSteps: [
          'Total cards n(S) = 52.',
          '(i) Red kings = 2 (Heart King, Diamond King) ⇒ P = 2/52 = 1/26.',
          '(ii) Total face cards = 4K + 4Q + 4J = 12 ⇒ P = 12/52 = 3/13.',
          '(iii) Jack of hearts = 1 card ⇒ P = 1/52.',
        ],
        finalAnswer: '(i) 1/26, (ii) 3/13, (iii) 1/52',
      },
      {
        sourceLabel: 'NCERT Ex 14.1 Q24',
        question: 'A die is thrown twice. What is the probability that (i) 5 will not come up either time? (ii) 5 will come up at least once?',
        solutionSteps: [
          'Total outcomes = 6 × 6 = 36.',
          'Outcomes where 5 appears at least once: (5,1..6) and (1..6,5) minus duplicate (5,5) = 6 + 6 − 1 = 11.',
          '(ii) P(5 at least once) = 11/36.',
          '(i) P(5 never comes up) = 1 − 11/36 = 25/36.',
        ],
        finalAnswer: '(i) 25/36, (ii) 11/36',
      },
    ],
  },
};
