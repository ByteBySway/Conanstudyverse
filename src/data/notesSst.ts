import type { ChapterNotesData } from '../types/studyverse';

export const SOCIAL_SCIENCE_NOTES: Record<string, ChapterNotesData> = {
  'sst-1': {
    chapterId: 'sst-1',
    rectifiedBadge: 'CBSE 2026–27 History · PW & BYJU’S Topper Notes',
    overview:
      'Traces European nationalism from Sorrieu’s 1848 vision and the 1789 French Revolution through the Napoleonic Code (1804), Treaty of Vienna (1815), 1830–1848 Revolutions, Unifications of Germany & Italy, Strange Case of Britain, Allegories (Marianne & Germania), and the Balkan Crisis.',
    keyPoints: [
      'French Revolution (1789) measures for collective identity: La Patrie & Le Citoyen, tricolour flag, Estates General → National Assembly, uniform weights/measures, French over dialects.',
      'Civil Code of 1804 (Napoleonic Code): abolished birth privileges, established equality before law, secured property rights, simplified administrative divisions, abolished feudalism.',
      'Zollverein (1834): Customs union initiated by Prussia; abolished tariff barriers and cut currencies from over 30 to 2.',
      'Germany Unification (1871): Led by Otto von Bismarck via 3 wars over 7 years (Austria, Denmark, France); Kaiser William I proclaimed German Emperor at Versailles.',
      'Italy Unification (1861): Count Cavour (diplomacy, North), Giuseppe Mazzini (Young Italy), Giuseppe Garibaldi & Red Shirts (South); Victor Emmanuel II became king.',
    ],
    formulasAndFacts: [
      { title: '1815 Treaty of Vienna', expression: 'Hosted by Austrian Chancellor Duke Metternich; restored Bourbon dynasty' },
      { title: '1832 Treaty of Constantinople', expression: 'Recognised Greece as an independent nation' },
      { title: 'Allegory Symbolism', expression: 'Broken Chains = Freed | Sword + Olive = Readiness for Peace | Oak Leaves = Heroism' },
    ],
    commonTrapsRectified: [
      'Great Britain did NOT unify through sudden revolution; it grew via the Act of Union (1707) between England and Scotland.',
      'Remember Friedrich Sorrieu’s four prints were painted in 1848, NOT 1789.',
    ],
    diagramTitle: 'European Nation-State Unification Timeline (1789–1914)',
    diagramSubtitle: 'Chronological progression from French Revolution to Bismarck, Cavour & Balkan Flashpoint',
    diagramCallouts: [
      { id: '1', label: '1789–1804: France', detail: 'Popular sovereignty & Civil Code spread anti-feudal reforms across Europe.' },
      { id: '2', label: '1815–1834: Metternich & Zollverein', detail: 'Conservatism restores monarchies while Zollverein unifies German trade.' },
      { id: '3', label: '1861–1871: Italy & Germany', detail: 'Cavour/Garibaldi unify Italy; Bismarck’s blood-and-iron unifies Germany.' },
      { id: '4', label: '1871–1914: Balkan Powder Keg', detail: 'Ottoman decline + Slavic nationalism spark World War I.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Exercise Q1(d) / 5-Mark',
        question: 'Briefly trace the process of German unification.',
        solutionSteps: [
          '1848 Frankfurt Parliament attempt by liberals was suppressed by monarchy, military, and Junkers.',
          'Prussia took leadership of national unification under Chief Minister Otto von Bismarck.',
          'Three wars over seven years (vs Austria, Denmark, France) ended in Prussian victory.',
          'January 1871: Prussian King William I was proclaimed German Emperor in the Hall of Mirrors at Versailles.',
        ],
        finalAnswer: 'Unified in Jan 1871 under Bismarck’s leadership & Prussian military diplomacy.',
      },
      {
        sourceLabel: 'NCERT Exercise Q3',
        question: 'Why did nationalist tensions emerge in the Balkans?',
        solutionSteps: [
          'Balkans had diverse ethnic Slavs (modern Romania, Bulgaria, Albania, Greece, Serbia, etc.) under weakening Ottoman rule.',
          'Romantic nationalism led each Balkan state to claim independence and grab neighbouring territory.',
          'Big European powers (Russia, Germany, England, Austro-Hungary) competed for trade & naval control, triggering WWI in 1914.',
        ],
        finalAnswer: 'Ethnic rivalry + Ottoman collapse + Big-Power imperial intervention caused the 1914 spark.',
      },
    ],
  },
  'sst-2': {
    chapterId: 'sst-2',
    rectifiedBadge: 'CBSE 2026–27 History + Mandatory 2-Mark Map · PW & BYJU’S Notes',
    overview:
      'Covers Satyagraha (Champaran 1917, Kheda 1917, Ahmedabad 1918), Rowlatt Act & Jallianwala Bagh (13 April 1919), Khilafat & Non-Cooperation Movement (1920–22), Civil Disobedience & Dandi March (1930), Poona Pact (1932), and Cultural Icons of Collective Belonging.',
    keyPoints: [
      'Non-Cooperation adopted at Nagpur INC Session (Dec 1920) after Calcutta (Sep 1920); withdrawn after Chauri Chaura violence (Feb 1922).',
      '1929 Lahore INC Session (Jawaharlal Nehru): Demanded Purna Swaraj; 26 Jan 1930 declared Independence Day.',
      'Dandi Salt March: 12 March 1930 (Sabarmati) to 6 April 1930 (Dandi) — 240 miles, 78 volunteers, violating Salt Law.',
      'Poona Pact (Sep 1932): Gandhi & Dr B.R. Ambedkar agreed to reserved seats for Depressed Classes within general electorate.',
    ],
    formulasAndFacts: [
      { title: 'INC Map Sessions', expression: 'Calcutta (Sep 1920) · Nagpur (Dec 1920) · Madras (1927)' },
      { title: 'Satyagraha Map Centres', expression: 'Champaran (Indigo) · Kheda (Peasants) · Ahmedabad (Mill Workers) · Amritsar · Dandi' },
    ],
    commonTrapsRectified: [
      'Carefully distinguish Calcutta (Sep 1920) from Nagpur (Dec 1920): Non-Cooperation was PROPOSED/convinced at Calcutta and ADOPTED/ratified at Nagpur.',
      'Non-Cooperation vs Civil Disobedience: NCM asked citizens to refuse cooperation; CDM actively BROKE colonial laws (salt, forest, chowkidari tax).',
    ],
    diagramTitle: 'India National Movement CBSE Map (1917–1930)',
    diagramSubtitle: 'Exact map-pointing locations for all 3 INC sessions and 5 Satyagraha centres',
    diagramCallouts: [
      { id: '1', label: 'Amritsar (Punjab)', detail: 'Jallianwala Bagh Massacre — 13 April 1919.' },
      { id: '2', label: 'Champaran (Bihar)', detail: '1917 Satyagraha against oppressive indigo plantation system.' },
      { id: '3', label: 'Kheda, Ahmedabad, Dandi (Gujarat)', detail: 'Peasant tax relief (1917), Mill strike (1918), Salt March (1930).' },
      { id: '4', label: 'Calcutta · Nagpur · Madras', detail: 'Three prescribed CBSE board map INC session cities.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Exercise Q2 / 5-Mark',
        question: 'Compare the Non-Cooperation Movement in towns vs countryside (Awadh & Gudem Hills).',
        solutionSteps: [
          'Towns: Students left government schools, lawyers gave up practice, foreign cloth picketed (imports halved from ₹102 cr to ₹57 cr), khadi more expensive.',
          'Awadh Peasants (Baba Ramchandra): Demanded reduction of revenue, abolition of begar, and Nai-Dhobi bandhs against talukdars.',
          'Gudem Hills (Alluri Sitaram Raju): Tribal guerrilla struggle against forest closure, attacking police stations.',
        ],
        finalAnswer: 'Each social group interpreted Swaraj through its own local grievances.',
      },
      {
        sourceLabel: 'NCERT Exercise Q4',
        question: 'Why did Mahatma Gandhi find in salt a powerful symbol that could unite the nation?',
        solutionSteps: [
          'Salt was consumed equally by both rich and poor across every religion and caste.',
          'British government monopoly and tax on an essential food item revealed the most oppressive face of colonial rule.',
        ],
        finalAnswer: 'Salt was a universal daily essential taxed by an unjust foreign monopoly.',
      },
    ],
  },
  'sst-3': {
    chapterId: 'sst-3',
    rectifiedBadge: 'CBSE 2026–27 Rationalised (Subtopics 1 to 1.3 Only) · PW & BYJU’S Notes',
    overview:
      'Focuses strictly on CBSE syllabus Section 1 (The Pre-modern World): Silk Routes linking Asia-Europe-Africa, Cultural Food Travels (Spaghetti, Potato, Chilli), and European Conquest of America via Smallpox.',
    keyPoints: [
      'Silk Routes: vibrant pre-modern trade & cultural corridors carrying Chinese silk/pottery, Indian textiles/spices, and European gold/silver—plus Buddhism, Christianity, and Islam.',
      'Food Travels: Noodles travelled west from China to become Italian spaghetti; Potatoes, soya, groundnuts, maize, tomatoes came from the Americas via Columbus.',
      'Europe’s poor became healthier on nutritious Irish potatoes—until the 1840s Irish Potato Famine killed ~1 million people.',
      '16th-century conquest of America relied less on firepower and more on smallpox germs carried by Spanish conquistadors, against which isolated indigenous Americans lacked immunity.',
    ],
    formulasAndFacts: [
      { title: 'CBSE 2026–27 Syllabus Boundary', expression: 'Only Section 1 to 1.3 (up to Conquest, Disease & Trade) evaluated in Boards' },
      { title: 'Silver & El Dorado', expression: 'Potosí silver mines (Peru/Bolivia) financed European Asian trade; 18th c. shift to Europe' },
    ],
    commonTrapsRectified: [
      'Do not spend hours memorising Great Depression/Bretton Woods from old textbooks—only Sections 1–1.3 are tested in CBSE 2026–27 board exams.',
    ],
    diagramTitle: 'Pre-Modern Silk Routes & Columbian Exchange Network',
    diagramSubtitle: 'East-West flow of Silk/Spices/Textiles vs Americas-to-Eurasia crop & germ exchange',
    diagramCallouts: [
      { id: '1', label: 'Silk & Spice Corridors', detail: 'Land & maritime routes linking China & India to Mediterranean.' },
      { id: '2', label: 'Columbian Food Transfer', detail: 'Potato, maize, chilli & tomato migrated from Americas after 1492.' },
      { id: '3', label: 'Biological Conquest', detail: 'Smallpox wiped out immune-naive native American populations.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Exercise Q2',
        question: 'Explain how the global transfer of disease in the pre-modern world helped in the colonisation of the Americas.',
        solutionSteps: [
          'Native Americans had lived in isolation for millions of years and had ZERO immunity to Eurasian diseases.',
          'Spanish conquerors unknowingly carried smallpox germs that spread rapidly ahead of invading armies.',
          'Whole communities were decimated, leaving survivors defenseless against European colonisation.',
        ],
        finalAnswer: 'Smallpox epidemics destroyed indigenous resistance without requiring large armies.',
      },
    ],
  },
  'sst-4': {
    chapterId: 'sst-4',
    rectifiedBadge: 'CBSE 2026–27 Internal Assessment · PW & BYJU’S Notes',
    overview:
      'Covers Proto-industrialisation by countryside merchants, hand labour vs early factories (Spinning Jenny), impact of Manchester imports on Indian weavers, Gomasthas, early Indian entrepreneurs (Dwarkanath Tagore, J.N. Tata, Seth Hukumchand), and Swadeshi advertising.',
    keyPoints: [
      'Proto-industrialisation: 17th–18th century rural putting-out system bypassing rigid urban craft guilds.',
      'Why Victorian Britain preferred hand labour: abundant cheap labour, seasonal industries (gas works, breweries), intricate designs machines couldn’t match.',
      'East India Company appointed paid supervisors called Gomasthas to control weavers via advances, displacing independent merchants.',
      'By 1860s American Civil War cut raw cotton supply to Britain, raising raw cotton prices sharply and hurting Indian weavers.',
    ],
    formulasAndFacts: [
      { title: 'Early Indian Mills', expression: '1st Cotton Mill: Bombay 1854  |  1st Jute Mill: Bengal 1855  |  Elgin Mill: Kanpur 1860s' },
      { title: 'Key Industrialists', expression: 'Dwarkanath Tagore · Dinshaw Petit · Jamsetjee Nusserwanjee Tata · Seth Hukumchand' },
    ],
    commonTrapsRectified: [
      'Spinning Jenny (James Hargreaves, 1764) was attacked by women spinners because one turn spun several threads simultaneously, threatening jobs.',
    ],
    diagramTitle: 'From Proto-Industrial Guilds to Colonial Factory Markets',
    diagramSubtitle: 'Four-stage shift: Urban Guilds → Rural Putting-Out → Steam Mills → Swadeshi Labels',
    diagramCallouts: [
      { id: '1', label: 'Proto-Industrial Phase', detail: 'Merchants funded rural peasant families outside guild monopolies.' },
      { id: '2', label: 'Gomastha Control', detail: 'EIC agents enforced exclusive supply contracts and punished weavers.' },
      { id: '3', label: 'Jobber Recruitment', detail: 'Trusted senior workers hired mill hands from native villages for a cut.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Exercise Q2',
        question: 'Why did the East India Company appoint gomasthas to supervise weavers in India?',
        solutionSteps: [
          'To eliminate competing traders and brokers from buying fine Indian textiles.',
          'To establish direct monopoly control over weavers via advance loans.',
          'To inspect cloth quality and ensure timely supply for European export.',
        ],
        finalAnswer: 'To bypass independent merchants and lock weavers into EIC monopoly contracts.',
      },
    ],
  },
  'sst-5': {
    chapterId: 'sst-5',
    rectifiedBadge: 'CBSE 2026–27 History · PW & BYJU’S Notes',
    overview:
      'Traces print history from Chinese woodblocks (AD 594) and Japanese Diamond Sutra (AD 868) to Marco Polo, Gutenberg’s movable type (1448), Martin Luther’s Reformation, French Revolution Enlightenment, and 19th-century Indian social reform & Vernacular Press Act (1878).',
    keyPoints: [
      'Gutenberg adapted olive press screw & goldsmith moulds to print 180 copies of the Bible cleanly.',
      'Martin Luther’s Ninety-Five Theses (1517) sparked the Protestant Reformation ("Printing is the ultimate gift of God").',
      'Fear of Print: Roman Catholic Church maintained the Index of Prohibited Books (1558) after Menocchio’s trial.',
      'Indian Print Pioneers: James Augustus Hickey (Bengal Gazette 1780), Raja Rammohun Roy (Sambad Kaumudi 1821), Rashsundari Debi (Amar Jiban 1876), Jyotiba Phule (Gulamgiri 1871).',
    ],
    formulasAndFacts: [
      { title: 'Vernacular Press Act (1878)', expression: 'Modelled on Irish Press Laws; censored seditious vernacular newspapers' },
      { title: 'Woodblock → Mechanical Press', expression: 'China (594 AD) → Japan (868 AD) → Marco Polo (1295) → Gutenberg (1448)' },
    ],
    commonTrapsRectified: [
      'Erasmus feared excess trivial printing lowered scholarly quality, whereas Martin Luther enthusiastically praised print for spreading Reformation ideas.',
    ],
    diagramTitle: 'Global Print Evolution & Social Impact Chain',
    diagramSubtitle: 'Woodblock origins → Gutenberg press → Reformation & Indian print awakening',
    diagramCallouts: [
      { id: '1', label: 'East Asia Woodblocks', detail: 'Hand-rubbed ink blocks in China (accordion books) & Ukiyo prints in Edo.' },
      { id: '2', label: 'Gutenberg Press (1448)', detail: 'Olive press + metal movable letters scaled European book output.' },
      { id: '3', label: 'Indian Reform Print', detail: 'Empowered women (Amar Jiban), anti-caste voices (Gulamgiri), and nationalists (Kesari).' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Exercise Q2',
        question: 'Explain how print culture assisted the growth of nationalism in India.',
        solutionSteps: [
          'Vernacular newspapers like Kesari (Tilak) exposed colonial misrule and repression nationwide.',
          'Despite the 1878 Vernacular Press Act, nationalist publications multiplied rapidly.',
          'Print connected distant regions, spread Swadeshi ideas, and built pan-Indian solidarity.',
        ],
        finalAnswer: 'Connected regions, reported colonial injustices, and mobilised mass nationalist opinion.',
      },
    ],
  },
  'sst-6': {
    chapterId: 'sst-6',
    rectifiedBadge: 'CBSE 2026–27 Geography + Map Identification · PW & BYJU’S Notes',
    overview:
      'Covers interdependent resource triangle (Nature–Technology–Institutions), Rio Earth Summit 1992 & Agenda 21, 3-Step Resource Planning in India, Land Degradation & Conservation, and Classification of 6 Soil Types of India.',
    keyPoints: [
      'Rio de Janeiro Earth Summit (1992): 100+ heads adopted Agenda 21 for sustainable global development without harming future generations.',
      'Alluvial Soil: Most fertile, northern plains & eastern deltas; Bangar (old, kankar nodules, less fertile) vs Khadar (new, fine, very fertile).',
      'Black Soil (Regur): Deccan basalt trap; high clay retains moisture, develops deep cracks in summer, ideal for COTTON.',
      'Laterite Soil: Intense leaching from heavy rain & high temperature; good for tea, coffee, cashew after manuring.',
    ],
    formulasAndFacts: [
      { title: 'Gandhiji’s Conservation Quote', expression: '"There is enough for everybody’s need and not for any body’s greed."' },
      { title: 'Soil Erosion Solutions', expression: 'Contour Ploughing · Terrace Farming (Hills) · Strip Cropping · Shelter Belts (Arid)' },
    ],
    commonTrapsRectified: [
      'Alluvial soil is NOT poor in nutrients—it contains adequate potash, phosphoric acid, and lime; Red soil turns yellow when hydrated.',
    ],
    diagramTitle: 'India 6 Major Soil Zones & Conservation Profile',
    diagramSubtitle: 'Identification belts of Mountain, Alluvial, Arid, Black, Red/Yellow & Laterite soils',
    diagramCallouts: [
      { id: '1', label: 'Alluvial Plains', detail: 'Indus–Ganga–Brahmaputra plains & eastern river deltas (Khadar/Bangar).' },
      { id: '2', label: 'Black Regur Trap', detail: 'Maharashtra, MP, Gujarat basalt plateau; self-aerating cotton soil.' },
      { id: '3', label: 'Red, Laterite & Arid', detail: 'Red crystalline plateau; leached coastal laterite; sandy saline Thar belt.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Exercise Q2(ii)',
        question: 'Distinguish between Bangar and Khadar alluvial soils and explain conservation steps against soil erosion.',
        solutionSteps: [
          'Bangar: Old alluvium away from floodplains, higher kankar concentration, coarser and less fertile.',
          'Khadar: New alluvium renewed every flood, finer particles, much more fertile.',
          'Conservation: Contour ploughing, terrace cultivation on slopes, strip cropping, and tree shelter belts.',
        ],
        finalAnswer: 'Khadar is newer & more fertile; erosion checked via terraces, contours & shelter belts.',
      },
    ],
  },
  'sst-7': {
    chapterId: 'sst-7',
    rectifiedBadge: 'CBSE 2026–27 Geography · PW & BYJU’S Notes',
    overview:
      'Covers Biodiversity conservation, Indian Wildlife (Protection) Act 1972, Project Tiger (1973), administrative classification (Reserved, Protected, Unclassed forests), and Community Conservation movements (Chipko, Beej Bachao, Joint Forest Management).',
    keyPoints: [
      'Reserved Forests (>50% of total forest land): Most valuable for conservation; strictly restricted.',
      'Protected Forests (~1/3rd of forest land): Protected from further depletion (e.g., Bihar, Haryana, Punjab, Rajasthan).',
      'Unclassed Forests: Managed by government, private individuals, and communities (NE states & parts of Gujarat).',
      'Community Models: Sariska villagers stopped mining using Wildlife Act; Alwar villagers created 1,200-hectare Bhairodev Dakav "Sonchuri"; Sacred Groves preserved virgin forests.',
    ],
    formulasAndFacts: [
      { title: 'Key Conservation Years', expression: 'Wildlife Protection Act: 1972  |  Project Tiger: 1973  |  JFM (Odisha): 1988' },
      { title: 'Community Movements', expression: 'Chipko (Himalayas) · Beej Bachao & Navdanya (Tehri) · Sacred Groves (Munda/Santhal)' },
    ],
    commonTrapsRectified: [
      'Reserved + Protected forests together are called PERMANENT FOREST ESTATES (Madhya Pradesh has the largest share ~75%).',
    ],
    diagramTitle: 'Forest Classification & Community Conservation Matrix',
    diagramSubtitle: 'Reserved vs Protected vs Unclassed forests paired with JFM & Sacred Grove pillars',
    diagramCallouts: [
      { id: '1', label: 'Reserved Forests (>50%)', detail: 'Highest legal protection for timber and wildlife conservation.' },
      { id: '2', label: 'Protected Forests (≈33%)', detail: 'Shielded against further degradation; controlled local rights.' },
      { id: '3', label: 'Community & JFM', detail: 'Villagers partner with Forest Dept (1988 Odisha) to protect & share produce.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Exercise Q4(ii)',
        question: 'Describe how communities have conserved and protected forests and wildlife in India.',
        solutionSteps: [
          'In Sariska Tiger Reserve (Rajasthan), villagers fought against mining citing the Wildlife Protection Act.',
          'Alwar villages declared 1,200 hectares as Bhairodev Dakav "Sonchuri" banning hunting and outside encroachment.',
          'Chipko Movement resisted deforestation in the Himalayas and encouraged community afforestation.',
          'Joint Forest Management (JFM, 1988) involves local village institutions in restoring degraded forests.',
        ],
        finalAnswer: 'Sariska, Sonchuri, Chipko, Beej Bachao, Sacred Groves & JFM prove community stewardship.',
      },
    ],
  },
  'sst-8': {
    chapterId: 'sst-8',
    rectifiedBadge: 'CBSE 2026–27 Geography + Mandatory Dam Map · PW & BYJU’S Notes',
    overview:
      'Covers causes of qualitative & quantitative water scarcity, Multi-Purpose River Projects ("Temples of Modern India" vs ecological/displacement critiques), Atal Bhujal / Jal Jeevan Mission, and Traditional Rainwater Harvesting across India.',
    keyPoints: [
      'Why Multi-Purpose Dams face opposition: river sedimentation, aquatic habitat fragmentation, submergence of forests, displacement of locals, and triggering floods/salinisation.',
      'Traditional Harvesting: Guls/Kuls (Western Himalayas), Khadins (Jaisalmer) & Johads (arid Rajasthan), Inundation Channels (Bengal), Bamboo Drip Irrigation (Meghalaya), Tankas (Bikaner/Phalodi/Barmer).',
      'Tamil Nadu is the FIRST state in India to make rooftop rainwater harvesting compulsory across all houses by law.',
    ],
    formulasAndFacts: [
      { title: '8 Mandatory CBSE Board Dams', expression: 'Salal · Bhakra Nangal · Tehri · Rana Pratap Sagar · Sardar Sarovar · Hirakud · Nagarjuna Sagar · Tungabhadra' },
    ],
    commonTrapsRectified: [
      'Carefully match river-to-dam on maps: Salal (Chenab, J&K), Bhakra (Sutlej, HP/PB), Tehri (Bhagirathi, UK), Rana Pratap (Chambal, RJ), Sardar Sarovar (Narmada, GJ), Hirakud (Mahanadi, OD), Nagarjuna (Krishna, TS/AP), Tungabhadra (KA).',
    ],
    diagramTitle: '8 CBSE Board Dams Map & Rajasthan Tanka Schematic',
    diagramSubtitle: 'Exact geographic pinpoints of all 8 board-prescribed dams across Indian river basins',
    diagramCallouts: [
      { id: '1', label: 'North Dams (Salal, Bhakra, Tehri)', detail: 'J&K (Chenab), HP border (Sutlej), Uttarakhand (Bhagirathi).' },
      { id: '2', label: 'West/Central (Rana Pratap, Sardar Sarovar)', detail: 'Rajasthan (Chambal) & Gujarat (Narmada).' },
      { id: '3', label: 'East/South (Hirakud, Nagarjuna, Tungabhadra)', detail: 'Odisha (Mahanadi), Telangana/AP (Krishna), Karnataka.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Exercise Q2(ii)',
        question: 'Compare the advantages and disadvantages of multi-purpose river projects.',
        solutionSteps: [
          'Advantages: Irrigation, hydroelectricity generation, domestic/industrial water supply, flood control, and inland navigation.',
          'Disadvantages: Excessive sedimentation, poorer flood-plain fertility, aquatic migration blockages, local displacement, and inter-state water disputes.',
        ],
        finalAnswer: 'Multipurpose utility balanced against ecological fragmentation and human displacement.',
      },
    ],
  },
  'sst-9': {
    chapterId: 'sst-9',
    rectifiedBadge: 'CBSE 2026–27 Geography + Crop Map · PW & BYJU’S Notes',
    overview:
      'Covers Primitive Subsistence (Jhumming), Intensive Subsistence, and Commercial Farming (Plantation); Rabi, Kharif & Zaid cropping seasons; Temperature/Rainfall specs of Major Food & Non-Food Crops; and Technological/Institutional Reforms (Bhoodan-Gramdan).',
    keyPoints: [
      'Kharif (Monsoon, Jun–Oct): Rice, Maize, Jowar, Bajra, Tur, Cotton, Jute, Groundnut.',
      'Rabi (Winter, Oct–Apr): Wheat, Barley, Peas, Gram, Mustard.',
      'Zaid (Short Summer): Watermelon, Muskmelon, Cucumber, Fodder.',
      'Crop Specs: Rice (>25°C, >100 cm rain); Wheat (cool growth + bright sunshine at ripening, 50–75 cm rain); Cotton (210 frost-free days, black soil); Jute ("Golden Fibre", West Bengal floodplains).',
    ],
    formulasAndFacts: [
      { title: 'Top Producer States (Map ID)', expression: 'Rice: WB | Wheat: UP | Sugarcane: UP | Tea: Assam | Coffee: Karnataka | Rubber: Kerala | Cotton: GJ/MH | Jute: WB' },
      { title: 'Vinoba Bhave Reforms', expression: 'Bhoodan (Land Gift at Pochampalli) & Gramdan — "Bloodless Revolution"' },
    ],
    commonTrapsRectified: [
      'Coffee requires warm wet slopes in Nilgiri hills (Karnataka, Kerala, TN) — Arabica variety from Yemen.',
      'Aus, Aman, and Boro are three annual paddy crops grown in Assam, West Bengal, and Odisha.',
    ],
    diagramTitle: 'India Crop Belts & Kharif–Rabi–Zaid Calendar Matrix',
    diagramSubtitle: 'Temperature/rainfall thresholds and major producer states for all CBSE map crops',
    diagramCallouts: [
      { id: '1', label: 'Rice vs Wheat Zones', detail: 'Eastern/Coastal Rice (>100 cm rain) vs NW Ganga-Sutlej Wheat (50–75 cm).' },
      { id: '2', label: 'Beverage & Fibre States', detail: 'Assam Tea, Karnataka Coffee, Kerala Rubber, WB Jute, GJ/MH Cotton.' },
      { id: '3', label: 'Three Cropping Seasons', detail: 'Kharif (Jun–Sep), Rabi (Oct–Mar), Zaid (Apr–Jun).' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Exercise Q3(i)',
        question: 'Suggest initiatives taken by the government to ensure increase in agricultural production.',
        solutionSteps: [
          'Land reforms: Collectivisation, consolidation of holdings, abolition of zamindari.',
          'Green & White Revolutions (HYV seeds, irrigation, dairy growth).',
          'Crop insurance against drought/flood, Kisan Credit Card (KCC), PAIS, and Minimum Support Price (MSP) procurement.',
        ],
        finalAnswer: 'Institutional consolidation + Green Revolution + KCC/MSP/Crop Insurance.',
      },
    ],
  },
  'sst-10': {
    chapterId: 'sst-10',
    rectifiedBadge: 'CBSE 2026–27 Geography + Minerals & Plants Map · PW & BYJU’S Notes',
    overview:
      'Covers Modes of Occurrence of minerals (veins/lodes, beds/layers, residual weathering, alluvial placers), Ferrous/Non-Ferrous/Non-Metallic minerals, Coal varieties, Petroleum fields, and Conventional vs Non-Conventional Energy (Solar, Wind, Biogas, Tidal, Geothermal, Nuclear).',
    keyPoints: [
      'Veins & Lodes (Igneous/Metamorphic): Tin, Copper, Zinc, Lead; Beds/Layers (Sedimentary): Coal, Iron ore, Gypsum, Potash; Placer deposits: Gold, Silver, Tin, Platinum.',
      'Magnetite (up to 70% Fe, magnetic/electrical use) vs Hematite (50–60% Fe, most important industrial iron ore by volume).',
      'Coal Hierarchy: Peat (low C) → Lignite (Neyveli brown coal) → Bituminous (most popular commercial) → Anthracite (highest quality hard coal).',
      'Odisha is India’s largest producer of Bauxite (Aluminium ore) and Manganese; Khetri (RJ) & Balaghat (MP) lead Copper.',
    ],
    formulasAndFacts: [
      { title: 'CBSE Map Mines', expression: 'Iron: Mayurbhanj, Durg, Bailadila, Bellary, Kudremukh  |  Coal: Raniganj, Bokaro, Talcher, Neyveli' },
      { title: 'Nuclear & Thermal Plants Map', expression: 'Nuclear: Narora, Kakrapar, Tarapur, Kalpakkam  |  Thermal: Namrup, Singrauli, Ramagundam' },
    ],
    commonTrapsRectified: [
      'Bailadila hills (Chhattisgarh) shape looks like the hump of an ox; Kudremukh (Karnataka) means "horse face" in Kannada.',
      'Remember Hazira-Vijaipur-Jagdishpur (HVJ) cross-country gas pipeline connects Mumbai High & Bassein fields to northern fertilizer/power plants.',
    ],
    diagramTitle: 'India Iron/Coal Mines & Thermal/Nuclear Plants Map',
    diagramSubtitle: 'CBSE-prescribed identification locations for ore belts, coal fields, oil & power plants',
    diagramCallouts: [
      { id: '1', label: 'Iron & Coal Belt', detail: 'Odisha-Jharkhand-Chhattisgarh (Mayurbhanj, Bailadila, Bokaro, Raniganj, Talcher).' },
      { id: '2', label: 'Oil Fields', detail: 'Assam (Digboi, Naharkatia) & Western Coast/Gujarat (Mumbai High, Kalol, Ankleshwar).' },
      { id: '3', label: '4 Nuclear Plants', detail: 'Narora (UP), Kakrapar (GJ), Tarapur (MH), Kalpakkam (TN).' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Exercise Q3(ii)',
        question: 'Why do we need to conserve mineral resources and how can we do it?',
        solutionSteps: [
          'Minerals take millions of years to form and are finite/non-renewable; continued extraction increases mining depth, costs, and lowers ore grade.',
          'Conservation methods: Planned sustainable use, improved technologies for low-grade ores, recycling scrap metals, and using substitutes.',
        ],
        finalAnswer: 'Minerals are finite; conserve via recycling, substitutes, and clean extraction.',
      },
    ],
  },
  'sst-11': {
    chapterId: 'sst-11',
    rectifiedBadge: 'CBSE 2026–27 Geography + Industrial & IT Map · PW & BYJU’S Notes',
    overview:
      'Covers Importance of Manufacturing, Industrial Classification (Agro vs Mineral, Basic vs Consumer, Public/Private/Joint/Cooperative), Cotton/Jute/Sugar, Iron & Steel (Chotanagpur advantage), Aluminium/IT Electronics, and Pollution Control (NTPC ISO 14001 model).',
    keyPoints: [
      'Chotanagpur Plateau concentration of Iron & Steel: low-cost iron ore, high-grade coking coal nearby, cheap labour, and vast home market.',
      'Sugar mills are shifting to Southern & Western states (Maharashtra) because cane has higher sucrose content, cooler climate gives longer crushing season, and cooperatives work better.',
      'First Cement Plant: Chennai (1904); First successful Cotton Textile Mill: Mumbai (1854).',
      'Four Industrial Pollutions: Air (SO₂/CO/smoke), Water (dyes/acids/heavy metals), Thermal (hot factory water hurting aquatic life), Noise.',
    ],
    formulasAndFacts: [
      { title: 'CBSE Steel Plants Map', expression: 'Burnpur · Durgapur · Bokaro · Jamshedpur · Rourkela · Bhilai · Vijayanagar · Salem · Visakhapatnam' },
      { title: 'CBSE Software Tech Parks Map', expression: 'Noida · Gandhinagar · Mumbai · Pune · Hyderabad · Bengaluru · Chennai · Thiruvananthapuram' },
    ],
    commonTrapsRectified: [
      'Aluminium smelting requires Bauxite (4–6 tonnes → 2 tonnes Alumina → 1 tonne Aluminium) + assured cheap ELECTRICITY.',
      'Every litre of wastewater discharged by industry pollutes 8 TIMES its quantity of freshwater!',
    ],
    diagramTitle: 'India Iron-Steel Plants & Software Tech Parks Map',
    diagramSubtitle: 'All CBSE board locating & labelling industrial steel hubs and 8 IT Software Parks',
    diagramCallouts: [
      { id: '1', label: 'Cotton Hubs (5)', detail: 'Mumbai, Indore, Surat, Kanpur, Coimbatore.' },
      { id: '2', label: 'Steel Belt (Chotanagpur + South)', detail: 'Bokaro, Jamshedpur, Durgapur, Burnpur, Rourkela, Bhilai, Vizag, Salem, Vijayanagar.' },
      { id: '3', label: '8 Software Parks', detail: 'Noida, Gandhinagar, Mumbai, Pune, Hyderabad, Bengaluru, Chennai, Thiruvananthapuram.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Exercise Q3(iii)',
        question: 'Discuss the steps to be taken to minimise environmental degradation by industry.',
        solutionSteps: [
          'Minimising freshwater use by reusing and recycling water in two or more successive stages.',
          'Rainwater harvesting + treating hot water and effluents (primary mechanical, secondary biological, tertiary chemical) before river discharge.',
          'Fitting smokestacks with electrostatic precipitators, fabric filters, scrubbers, and shifting coal to oil/gas; adding silencers on generators.',
        ],
        finalAnswer: 'Water recycling, 3-stage effluent treatment, stack scrubbers, and NTPC ash-pond management.',
      },
    ],
  },
  'sst-12': {
    chapterId: 'sst-12',
    rectifiedBadge: 'CBSE 2026–27 Geography (Map Work Only in Boards!) · PW & BYJU’S Notes',
    overview:
      'Important CBSE 2026–27 Rectification: Theory questions from Lifelines of National Economy are EXCLUDED from Board exams—ONLY Locating & Labelling of Major Sea Ports (10) and International Airports (7) on the India Map is evaluated in Boards!',
    keyPoints: [
      'Western Coast Ports (North → South): Kandla (Deendayal Port, tidal), Mumbai (biggest natural harbour), Marmagao (iron ore export), New Mangalore (Kudremukh iron ore), Kochi (extreme SW natural lagoon).',
      'Eastern Coast Ports (South → North): Tuticorin, Chennai (oldest artificial port), Visakhapatnam (deepest landlocked well-protected port), Paradip (Odisha iron ore), Haldia (subsidiary to decongest Kolkata).',
      '7 International Airports: Amritsar (Raja Sansi/Sri Guru Ram Dass Jee), Delhi (IGI), Mumbai (Chhatrapati Shivaji), Hyderabad (Rajiv Gandhi), Chennai (Meenambakkam), Kolkata (Netaji Subhash Chandra Bose), Thiruvananthapuram.',
    ],
    formulasAndFacts: [
      { title: 'CBSE Board Scope Note', expression: 'Theory: Interdisciplinary Project Only  |  Board Exam: 10 Sea Ports + 7 Airports Map' },
      { title: 'Port Specialities', expression: 'Tidal: Kandla | Oldest Artificial: Chennai | Deepest Landlocked: Visakhapatnam' },
    ],
    commonTrapsRectified: [
      'Students often waste hours memorising Golden Quadrilateral lengths or railway gauges—per CBSE 2026–27 circular, focus 100% on the 10 Sea Ports & 7 International Airports map locations!',
    ],
    diagramTitle: 'India Major Sea Ports (10) & International Airports (7) Map',
    diagramSubtitle: 'Coast-to-coast sequence of all 10 board ports and 7 international airports',
    diagramCallouts: [
      { id: '1', label: 'West Coast Ports (5)', detail: 'Kandla → Mumbai → Marmagao → New Mangalore → Kochi.' },
      { id: '2', label: 'East Coast Ports (5)', detail: 'Tuticorin → Chennai → Visakhapatnam → Paradip → Haldia.' },
      { id: '3', label: '7 International Airports', detail: 'Amritsar, Delhi, Mumbai, Hyderabad, Chennai, Kolkata, Thiruvananthapuram.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'CBSE Board Map Prep Q1',
        question: 'Identify the tidal port built after Independence to ease Mumbai’s trade volume, and the deepest landlocked port on the East Coast.',
        solutionSteps: [
          'After partition Karachi port was lost, Kandla (Deendayal Port) in Kachchh, Gujarat was developed as the first tidal port.',
          'On the East Coast in Andhra Pradesh, Visakhapatnam is the deepest landlocked and well-protected port.',
        ],
        finalAnswer: 'Tidal Port: Kandla (Gujarat) | Deepest Landlocked: Visakhapatnam (AP).',
      },
    ],
  },
  'sst-13': {
    chapterId: 'sst-13',
    rectifiedBadge: 'CBSE 2026–27 Political Science · PW & BYJU’S Notes',
    overview:
      'Compares Belgium’s wise Accommodation Model (4 constitutional amendments 1970–1993) with Sri Lanka’s destructive Majoritarianism (1956 Sinhala-Only Act), explains Prudential vs Moral reasons for power sharing, and details the 4 Forms of Power Sharing.',
    keyPoints: [
      'Belgium Ethnic Split: 59% Dutch (Flemish), 40% French (Wallonia), 1% German; Brussels capital reversed it (80% French, 20% Dutch).',
      'Belgium Accommodation: Equal Dutch & French ministers in Central Govt; State govts NOT subordinate; Equal Brussels representation; Community Govt for culture/language.',
      'Sri Lanka 1956 Act made Sinhala sole official language, favoured Sinhalas in jobs/universities, protected Buddhism—sparking civil war till 2009.',
      'Prudential reason = reduces social conflict & ensures political stability; Moral reason = very spirit of democracy (people have right to be consulted).',
    ],
    formulasAndFacts: [
      { title: '4 Forms of Power Sharing', expression: '1. Horizontal (Organs) · 2. Vertical (Federal) · 3. Social Groups · 4. Parties/Coalitions' },
    ],
    commonTrapsRectified: [
      'Horizontal Power Sharing (Legislature–Executive–Judiciary at SAME level) is called "Checks and Balances"; Vertical Power Sharing (Union–State–Local) is "Federal Division".',
    ],
    diagramTitle: 'Belgium Accommodation vs Sri Lanka Majoritarianism & 4 Sharing Forms',
    diagramSubtitle: 'Contrast between inclusive community federalism vs civil conflict alongside 4 power axes',
    diagramCallouts: [
      { id: '1', label: 'Horizontal (Checks & Balances)', detail: 'Legislature, Executive, Judiciary check each other at equal status.' },
      { id: '2', label: 'Vertical (Federal Tiers)', detail: 'Central → State → Municipality/Panchayat constitutional hierarchy.' },
      { id: '3', label: 'Community & Coalition', detail: 'Reserved constituencies + multi-party coalition cabinets.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Exercise Q2 / 5-Mark',
        question: 'State one prudential reason and one moral reason for power sharing with an example from the Indian context.',
        solutionSteps: [
          'Prudential Reason: Prevents violent conflict between social groups and preserves national stability. Example: Reserved constituencies for SC/ST in Parliament.',
          'Moral Reason: Power sharing is the very essence of democracy because citizens deserve a voice in how they are governed. Example: 73rd/74th Amendment Gram Panchayats.',
        ],
        finalAnswer: 'Prudential = stability (reserved seats); Moral = democratic spirit (decentralisation).',
      },
    ],
  },
  'sst-14': {
    chapterId: 'sst-14',
    rectifiedBadge: 'CBSE 2026–27 Political Science · PW & BYJU’S Notes',
    overview:
      'Covers 7 Key Features of Federalism, Coming Together (USA, Switzerland, Australia) vs Holding Together (India, Spain, Belgium) federations, Union/State/Concurrent/Residuary Lists, Linguistic States & Language Policy, Coalition Era (1990s), and 1992 Decentralisation Reforms.',
    keyPoints: [
      'Union List (100 subjects: Defence, Foreign Affairs, Banking, Currency); State List (Police, Trade, Agriculture); Concurrent List (Education, Forests, Marriage — Union prevails on conflict); Residuary (IT/Cyber software → Union Govt).',
      'India has NO National Language—Hindi & English are Official Languages, plus 22 Scheduled Languages in the 8th Schedule.',
      '1992 Decentralisation (73rd/74th Amendments): Mandatory regular elections, seats reserved for SC/ST/OBC, minimum 1/3rd (33%) seats reserved for WOMEN, State Election Commission formed, revenue sharing mandated.',
    ],
    formulasAndFacts: [
      { title: 'Rural Local Structure', expression: 'Gram Sabha → Gram Panchayat (Sarpanch) → Panchayat Samiti (Block) → Zilla Parishad (District)' },
      { title: 'Urban Local Structure', expression: 'Municipalities (Towns) · Municipal Corporations (Big Cities, headed by Mayor)' },
    ],
    commonTrapsRectified: [
      'The word "Federation" is NOT written in the Indian Constitution—Article 1 calls India a "Union of States" based on federal principles.',
    ],
    diagramTitle: '3-Tier Indian Federalism & Constitutional Subject Lists',
    diagramSubtitle: 'Union–State–Local pyramid plus 3 legislative lists and 1992 Panchayat reforms',
    diagramCallouts: [
      { id: '1', label: 'Tier 1: Union Govt', detail: 'Union List (Defence, Currency, Banking) + Residuary (Computer Software).' },
      { id: '2', label: 'Tier 2: State Govts', detail: 'State List (Police, Agriculture) + shared Concurrent List (Education, Forests).' },
      { id: '3', label: 'Tier 3: 1992 Local Bodies', detail: '36 lakh elected reps; mandatory 5-yr polls & 1/3rd women reservation.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Exercise Q4 / 5-Mark',
        question: 'State any five major steps taken towards decentralisation in India in 1992.',
        solutionSteps: [
          'Constitutional mandate to hold regular elections to local government bodies.',
          'Seats reserved in elected bodies and executive heads for SC, ST, and OBCs.',
          'At least one-third of all positions reserved for women.',
          'Independent State Election Commission created in each state.',
          'State governments required to share some powers and revenue with local bodies.',
        ],
        finalAnswer: '5-year mandatory polls, SC/ST/OBC + 33% women quotas, SEC, and fiscal sharing.',
      },
    ],
  },
  'sst-15': {
    chapterId: 'sst-15',
    rectifiedBadge: 'CBSE 2026–27 Political Science · PW & BYJU’S Notes',
    overview:
      'Examines three social differences: Gender (sexual division of labour, literacy/wage gaps, Nari Shakti Vandan Adhiniyam 2023), Religion (Gandhi’s moral politics vs Communalism vs Constitutional Secularism), and Caste (Caste in Politics & Politics in Caste).',
    keyPoints: [
      'Equal Remuneration Act (1976): Equal wages for equal work—yet women often paid less in unorganised/sports/cinema sectors.',
      'Nari Shakti Vandan Adhiniyam (Women’s Reservation Act, 2023): Reserves 33% seats for women in Lok Sabha, State Assemblies, and Delhi Assembly.',
      'Indian Secular State: No official religion (unlike Sri Lanka Buddhism / Pakistan Islam), freedom to profess/practise/propagate any religion, bans religious discrimination, allows state intervention to ban untouchability.',
      'Why Caste alone cannot win elections: No constituency has single-caste majority, voters split across parties, and party/leader performance often matters more.',
    ],
    formulasAndFacts: [
      { title: '4 Pillars of Indian Secularism', expression: 'No State Religion · Religious Freedom · Non-Discrimination · Reformative Equality' },
    ],
    commonTrapsRectified: [
      'Politics ALSO influences Caste ("Politics in Caste"): castes group into broader coalitions (Backward/Forward) and gain political bargaining power.',
    ],
    diagramTitle: 'Three Axes of Social Diversity & Democratic Safeguards',
    diagramSubtitle: 'Gender representation (33% quotas), Secular Constitutional Shield, and Two-Way Caste Dynamics',
    diagramCallouts: [
      { id: '1', label: 'Gender Equality', detail: '1976 Equal Wage Act + 33% local & 2023 Nari Shakti parliamentary quota.' },
      { id: '2', label: 'Secular Shield', detail: 'No official religion; state guarantees equality and reforms social evils.' },
      { id: '3', label: 'Caste ⇄ Politics', detail: 'Bidirectional link: parties target caste votes while caste groups reshape coalitions.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Exercise Q3',
        question: 'State how caste inequalities are still continuing in India.',
        solutionSteps: [
          'Most people still marry within their own caste or tribe.',
          'Untouchability has not ended completely despite constitutional prohibition.',
          'Historically advantaged upper castes dominate higher education and well-paid urban jobs, while marginalised castes lag economically.',
        ],
        finalAnswer: 'Endogamy, residual prejudice, and historical educational/economic disparities persist.',
      },
    ],
  },
  'sst-16': {
    chapterId: 'sst-16',
    rectifiedBadge: 'CBSE 2026–27 Political Science (Updated Parties) · PW & BYJU’S Notes',
    overview:
      'Covers Components & 7 Core Functions of Political Parties, Party Systems (One, Two, Multi-party), Election Commission Criteria for State vs National Parties (including updated 6 National Parties: BJP, INC, BSP, CPI(M), NPP, AAP), Four Challenges, and Institutional Reforms.',
    keyPoints: [
      'State Party Criteria: ≥ 6% valid votes in State Assembly election AND wins ≥ 2 seats.',
      'National Party Criteria: ≥ 6% valid votes in Lok Sabha OR 4-State Assembly elections AND wins ≥ 4 Lok Sabha seats.',
      '4 Challenges to Parties: (1) Lack of internal democracy, (2) Dynastic succession, (3) Money and muscle power, (4) Lack of meaningful ideological choice.',
      'Institutional Reforms Passed: Anti-Defection Law (MPs/MLAs lose seat on switching parties), Mandatory Affidavit (declaring property & criminal cases), Compulsory Income Tax & Organisational elections.',
    ],
    formulasAndFacts: [
      { title: 'EC National Party Threshold', expression: '≥ 6% votes in LS or 4 States  +  ≥ 4 Lok Sabha Seats' },
      { title: '6 Recognised National Parties (Updated)', expression: 'INC (1885) · BJP (1980) · BSP (1984) · CPI(M) (1964) · NPP (2013) · AAP (2012)' },
    ],
    commonTrapsRectified: [
      'Note per updated NCERT edition: CPI, NCP, and AITC lost national party status while AAP and NPP are now among the 6 National Parties.',
    ],
    diagramTitle: 'Political Party Criteria, 4 Challenges & Reform Flowchart',
    diagramSubtitle: 'State vs National EC thresholds paired with Anti-Defection & Affidavit reforms',
    diagramCallouts: [
      { id: '1', label: 'State Party Threshold', detail: '6% Assembly vote share + minimum 2 MLA seats.' },
      { id: '2', label: 'National Party Threshold', detail: '6% votes across 4 states/LS + minimum 4 Lok Sabha MPs.' },
      { id: '3', label: 'Active Reforms', detail: 'Anti-Defection Law, Mandatory Supreme Court Affidavits, EC tax filing.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Exercise Q1 / 5-Mark',
        question: 'State the various functions political parties perform in a democracy.',
        solutionSteps: [
          'Contest elections by selecting candidates.',
          'Put forward policies and programmes for voters to choose from.',
          'Play a decisive role in making laws in legislatures.',
          'Form and run governments (winner) OR act as constructive Opposition (loser).',
          'Shape public opinion and provide citizens access to welfare schemes.',
        ],
        finalAnswer: 'Contesting polls, policy framing, lawmaking, governing/opposition, and public outreach.',
      },
    ],
  },
  'sst-17': {
    chapterId: 'sst-17',
    rectifiedBadge: 'CBSE 2026–27 Political Science · PW & BYJU’S Notes',
    overview:
      'Evaluates democracy’s real-world outcomes: Accountable, Responsive & Legitimate Government (Transparency via RTI); Economic Growth vs Dictatorship; Reduction of Inequality & Poverty; Accommodation of Social Diversity; and Citizen Dignity & Freedom.',
    keyPoints: [
      'Legitimate Government: Even if slower or less efficient at times, democracy is people’s OWN government—generating unmatched legitimacy globally.',
      'Transparency: Citizens have the right & means (e.g., RTI Act 2005) to examine the decision-making process—absent in dictatorships.',
      'Economic Paradox: Dictatorships show slightly higher average growth rates, yet democracies are still preferred for political equality, rights, and self-correction.',
      'Two Conditions to Accommodate Diversity: (1) Majority must work WITH minority, (2) Rule by majority must NOT become rule by majority community (race/religion/language).',
    ],
    formulasAndFacts: [
      { title: 'Core Verdict Line (Board Quote)', expression: '"The fact that people are complaining is itself a testimony to the success of democracy."' },
    ],
    commonTrapsRectified: [
      'Democracies have achieved POLITICAL equality (1 vote = 1 value), but have NOT been very successful in eliminating ECONOMIC inequality.',
    ],
    diagramTitle: '5 Outcomes Pillars of Democratic Governance',
    diagramSubtitle: 'Political accountability, economic reality, inequality gap, diversity & citizen dignity',
    diagramCallouts: [
      { id: '1', label: 'Accountable & Transparent', detail: 'Rule-bound procedures & citizen audit rights outweigh arbitrary speed.' },
      { id: '2', label: 'Economic Inequality Gap', detail: 'Political equality exists, yet wealth remains concentrated at top.' },
      { id: '3', label: 'Dignity & Self-Correction', detail: 'Transforms passive subjects into active citizens demanding rights.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Exercise Q1',
        question: 'How does democracy produce an accountable, responsive and legitimate government?',
        solutionSteps: [
          'Accountable: Citizens elect rulers and can replace them in free, fair, regular elections.',
          'Responsive: Open public debate, RTI transparency, and Opposition pressure force governments to heed citizen needs.',
          'Legitimate: Decisions follow due procedures and consent of the governed, making it people’s own government.',
        ],
        finalAnswer: 'Elections ensure accountability; debate ensures responsiveness; consent grants legitimacy.',
      },
    ],
  },
  'sst-18': {
    chapterId: 'sst-18',
    rectifiedBadge: 'CBSE 2026–27 Economics · PW & BYJU’S Notes',
    overview:
      'Covers Conflicting Developmental Goals, Income vs Non-Material Goals (respect, freedom, security), World Bank Per Capita Income classification vs UNDP Human Development Index (HDI), Public Facilities (Kerala IMR & Literacy), BMI formula, and Environmental Sustainability.',
    keyPoints: [
      'World Bank (WDR) uses Per Capita Income (Total National Income ÷ Total Population) alone—hiding unequal income distribution.',
      'UNDP Human Development Report compares nations on THREE pillars: Per Capita Income (GNI), Health (Life Expectancy), and Education (Mean Years of Schooling).',
      'Kerala outperforms Haryana despite lower per capita income because Kerala invested heavily in Public Facilities (PDS, public schools, primary healthcare ⇒ lowest IMR).',
      'Body Mass Index (BMI) = Weight (kg) / [Height (m)]². Undernourished < 18.5; Overweight > 25.',
    ],
    formulasAndFacts: [
      { title: 'Per Capita Income & BMI', expression: 'PCI = National Income / Population   |   BMI = Weight(kg) / Height(m)²' },
      { title: 'Key State Indicators', expression: 'IMR (deaths before age 1 per 1000 live births) · Net Attendance Ratio (14–15 yrs)' },
    ],
    commonTrapsRectified: [
      '"Money in your pocket cannot buy all the goods and services that you may need to live well"—e.g., pollution-free air, disease prevention, unadulterated medicines require PUBLIC facilities.',
    ],
    diagramTitle: 'World Bank Income Metric vs UNDP HDI 3-Pillar Model',
    diagramSubtitle: 'Why Per Capita Income alone fails compared to Education, Health & Sustainability',
    diagramCallouts: [
      { id: '1', label: 'World Bank (PCI Only)', detail: 'Simple average hides rich-vs-poor disparity between two countries.' },
      { id: '2', label: 'UNDP HDI (3 Pillars)', detail: 'Combines Income + Health (Life Expectancy/IMR) + Education (Literacy).' },
      { id: '3', label: 'Sustainability Lens', detail: '"We have not inherited the world from our forefathers—we borrowed it from our children."' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Exercise Q4 / 5-Mark',
        question: 'What is the main criterion used by the World Bank in classifying different countries? What are the limitations of this criterion?',
        solutionSteps: [
          'World Bank uses Per Capita Income (Average Income = Total Income / Population).',
          'Limitation 1: Averages hide stark income inequality inside a country.',
          'Limitation 2: Ignores vital non-income factors like Infant Mortality Rate, literacy, healthcare, clean air, and equality.',
        ],
        finalAnswer: 'Uses Per Capita Income; ignores income distribution and non-material quality of life.',
      },
    ],
  },
  'sst-19': {
    chapterId: 'sst-19',
    rectifiedBadge: 'CBSE 2026–27 Economics · PW & BYJU’S Notes',
    overview:
      'Covers Primary, Secondary & Tertiary Sectors, GDP calculation (Final Goods only to avoid double counting), Historical shift in sector share vs Primary underemployment (Disguised Unemployment), MGNREGA 2005 (Right to Work), Organised vs Unorganised, and Public vs Private sectors.',
    keyPoints: [
      'GDP = Market value of ALL FINAL goods and services produced within a country during a year (Intermediate goods like wheat/flour sold to biscuit maker are excluded).',
      'Why Tertiary sector grew in India: (1) Essential services (hospitals, banks, post), (2) Agriculture/industry support (transport, storage), (3) Rising incomes (tourism, dining), (4) IT & communication boom.',
      'Disguised Unemployment: More people working than required (e.g., 5 people on a plot needing 2); removing 3 leaves output unchanged.',
      'MGNREGA 2005: Guarantees 100 days of wage employment/year to every rural household; pays unemployment allowance if work isn’t given within 15 days.',
    ],
    formulasAndFacts: [
      { title: 'GDP vs Employment Paradox', expression: 'Tertiary generates >50% of GDP yet Primary still employs ~44% of workers!' },
      { title: 'MGNREGA 2005 Guarantee', expression: '100 Days Guaranteed Rural Wage Work  or  Unemployment Allowance' },
    ],
    commonTrapsRectified: [
      'Unorganised sector lacks job security, paid leave, overtime, and medical benefits—protected by minimum-wage enforcement, cheap credit, and raw-material support.',
    ],
    diagramTitle: '3 Economic Sectors: GDP Contribution vs Employment Share',
    diagramSubtitle: 'Why Primary suffers disguised unemployment while Tertiary leads India’s GVA/GDP',
    diagramCallouts: [
      { id: '1', label: 'Primary (Agriculture/Mining)', detail: 'Employs largest workforce share (~44%) with widespread disguised unemployment.' },
      { id: '2', label: 'Secondary (Manufacturing)', detail: 'Transforms raw materials into finished goods in factories/workshops.' },
      { id: '3', label: 'Tertiary (Services + IT)', detail: 'Largest GDP contributor (>50%), driven by banking, transport, health & IT.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Exercise Q9',
        question: 'Explain the objective of implementing the NREGA / MGNREGA 2005.',
        solutionSteps: [
          'Guarantees 100 days of employment in a year to all able/willing rural household members.',
          'If government fails to provide employment within 15 days, it pays daily unemployment allowance.',
          'Prioritises rural infrastructure assets that raise long-term land productivity (check dams, wells, roads).',
        ],
        finalAnswer: 'Legal Right to Work: 100 rural workdays/year or mandatory unemployment allowance.',
      },
    ],
  },
  'sst-20': {
    chapterId: 'sst-20',
    rectifiedBadge: 'CBSE 2026–27 Economics · PW & BYJU’S Notes',
    overview:
      'Covers Barter’s Double Coincidence of Wants, Modern Currency & RBI monopoly, Demand Deposits & Cheques, Bank Loan Spread (Lenders vs Borrowers), Terms of Credit (Interest, Collateral, Docs, Mode of Repayment), Formal vs Informal Credit, and Self-Help Groups (SHGs).',
    keyPoints: [
      'Why Indian Rupee is widely accepted: Authorised by Government of India; RBI holds exclusive legal right to issue currency notes (except ₹1 notes/coins); no individual can legally refuse payment in rupees.',
      'Banks keep ~15% of deposits as cash reserve for daily withdrawals and lend the majority at higher interest—the interest difference is banks’ main income.',
      'Formal Sector (Banks, Cooperatives): Low/reasonable interest, RBI-supervised (monitors cash balance + ensures lending to small farmers/industries too), needs collateral.',
      'Self-Help Groups (15–20 rural members, mostly women): Pool small savings, give collateral-free small loans internally, and qualify for bank loans after 1–2 years of regular saving (e.g., Grameen Bank Bangladesh).',
    ],
    formulasAndFacts: [
      { title: 'Four Terms of Credit', expression: 'Interest Rate  ·  Collateral (Security Asset)  ·  Documentation  ·  Mode of Repayment' },
      { title: 'Salim vs Swapna Lesson', expression: 'Working-capital credit lifts income (Salim) vs crop-failure high-interest Debt Trap (Swapna)' },
    ],
    commonTrapsRectified: [
      'RBI supervises FORMAL lenders only—NO organisation supervises informal moneylenders, landlords, or traders!',
    ],
    diagramTitle: 'Banking Credit Spread & Rural SHG Empowerment Loop',
    diagramSubtitle: 'How banks intermediate Depositor Savings → Loans vs collateral-free Women SHG pools',
    diagramCallouts: [
      { id: '1', label: 'Depositors → Bank (~15% Reserve)', detail: 'Deposits earn savings interest; 15% liquid cash meets daily withdrawals.' },
      { id: '2', label: 'Bank → Borrowers (Higher Rate)', detail: 'Interest spread (Loan rate − Deposit rate) powers formal banking.' },
      { id: '3', label: 'SHG Collateral Shield', detail: '15–20 women pool savings; group accountability unlocks low-cost bank credit.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Exercise Q8 / 5-Mark',
        question: 'In what ways does the Reserve Bank of India supervise the functioning of banks? Why is this necessary?',
        solutionSteps: [
          'RBI ensures banks actually maintain the minimum cash balance (~15%) out of deposits received.',
          'RBI monitors that banks give loans NOT just to profit-making big businesses, but also to small cultivators, small-scale industries, and marginal borrowers.',
          'Banks must submit periodic reports on lending amounts, recipients, and interest rates to RBI.',
        ],
        finalAnswer: 'Protects depositor liquidity and ensures fair, affordable credit reaches small borrowers.',
      },
    ],
  },
  'sst-21': {
    chapterId: 'sst-21',
    rectifiedBadge: 'CBSE 2026–27 Rationalised (Core Factors Only) · PW & BYJU’S Notes',
    overview:
      'Focused per CBSE 2026–27 Board syllabus on: What is Globalisation, Interlinking of Production by MNCs, and Factors that Enabled Globalisation (Rapid Transportation/Containers, IT & Telecom Revolution, and 1991 Liberalisation / Trade Barrier Removal).',
    keyPoints: [
      'Globalisation = Rapid integration or interconnection between countries via foreign trade and foreign investment by Multinational Corporations (MNCs).',
      'How MNCs spread production: Set up joint partnerships with local firms, buy local companies outright (e.g., Cargill Foods bought Parakh Foods), or place orders with small local producers.',
      'Factor 1 — Technology: Containerisation cut port handling/air freight costs drastically; Internet, satellites & mobile telecom enabled instant global customer/design outsourcing.',
      'Factor 2 — Liberalisation (1991 India): Removing government trade barriers (import taxes/quotas) allowed freer import/export and foreign competition.',
    ],
    formulasAndFacts: [
      { title: 'CBSE 2026–27 Board Scope', expression: 'Evaluate ONLY: "What is Globalisation?" + "Factors that have Enabled Globalisation"' },
      { title: 'Trade Barrier Example', expression: 'Import Tax on Chinese Toys → Protects nascent domestic toy makers' },
    ],
    commonTrapsRectified: [
      'Sections on WTO/Impact/Struggle for Fair Globalisation are evaluated only in Interdisciplinary Project, not written Board paper—focus sharply on MNCs, Technology, and 1991 Liberalisation!',
    ],
    diagramTitle: 'Three Engines Enabling Globalisation (MNC · Tech · Liberalisation)',
    diagramSubtitle: 'Container logistics, ICT connectivity, and 1991 barrier removal driving cross-border integration',
    diagramCallouts: [
      { id: '1', label: 'MNC Investment Hubs', detail: 'Locate factories near cheap skilled labour, raw markets, and supportive policies.' },
      { id: '2', label: 'Transport & ICT Revolution', detail: 'Standardised containers + instant internet data slash delivery & service costs.' },
      { id: '3', label: '1991 Liberalisation', detail: 'Removing import tariffs/quotas opened India to global trade and FDI.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'NCERT Exercise Q4',
        question: 'What were the reasons for putting barriers to foreign trade and foreign investment by the Indian government? Why did it wish to remove these barriers in 1991?',
        solutionSteps: [
          'Post-Independence barriers protected budding Indian industries (1950s–60s) from being crushed by established foreign imports (only essentials like machinery/fertilisers allowed).',
          'Around 1991, government decided Indian producers were ready to compete globally—foreign competition would improve domestic product quality and efficiency.',
        ],
        finalAnswer: 'Initially shielded infant domestic industries; removed in 1991 to boost quality & competitiveness.',
      },
    ],
  },
  'sst-22': {
    chapterId: 'sst-22',
    rectifiedBadge: 'CBSE 2026–27 Mandatory Project Work · PW & BYJU’S Notes',
    overview:
      'Essential for CBSE Class 10 Consumer Awareness Project File & Viva: Covers Consumer Exploitation forms, Six Consumer Rights (Safety, Information, Choice, Seek Redressal, Represent, Education), COPRA 1986 3-Tier Quasi-Judicial Courts, and Quality Logos (ISI, Agmark, Hallmark).',
    keyPoints: [
      'Consumer Protection Act (COPRA 1986; amended 2019): Established 3-tier consumer courts for fast, inexpensive justice.',
      '6 Consumer Rights: Right to Safety, Right to be Informed (RTI + MRP/Expiry/Ingredients), Right to Choose, Right to Seek Redressal, Right to Represent, Right to Consumer Education.',
      'Quality Certification Marks: ISI (industrial/electrical appliances), Agmark (agricultural & food commodities), Hallmark (gold/silver jewellery purity).',
      'National Consumers’ Day in India: 24 December (COPRA enactment date in 1986); World Consumer Rights Day: 15 March.',
    ],
    formulasAndFacts: [
      { title: 'COPRA 3-Tier Jurisdiction (2019 Revised)', expression: 'District (≤ ₹50L / ₹1Cr)  →  State (up to ₹10Cr)  →  National (NCDRC > ₹10Cr)' },
      { title: 'Quality Marks Triad', expression: 'ISI (Industrial/LPG/Helmets) · AGMARK (Spices/Ghee/Pulses) · HALLMARK (Jewellery)' },
    ],
    commonTrapsRectified: [
      'Be ready for CBSE Project Viva: distinguish National Consumers’ Day (24 December) from World Consumer Rights Day (15 March).',
    ],
    diagramTitle: 'Six Consumer Rights, COPRA 3-Tier Courts & Quality Logos',
    diagramSubtitle: 'Complete CBSE Project Viva schematic linking District/State/National commissions & certification marks',
    diagramCallouts: [
      { id: '1', label: '6 Consumer Rights', detail: 'Safety, Information (MRP/Expiry), Choice, Redressal, Represent, Education.' },
      { id: '2', label: '3-Tier Consumer Courts', detail: 'District Forum → State Commission → National Commission (New Delhi).' },
      { id: '3', label: 'Certification Emblems', detail: 'Verify ISI (appliances), Agmark (farm food), Hallmark (gold) before buying.' },
    ],
    ncertSolutionsAndIntext: [
      {
        sourceLabel: 'Project Viva & NCERT Q5',
        question: 'Explain the three-tier quasi-judicial machinery set up under COPRA for redressal of consumer disputes.',
        solutionSteps: [
          '1. District Consumer Disputes Redressal Commission: Handles claims within district pecuniary limits.',
          '2. State Commission: Handles higher-value claims and appeals against District Forum orders.',
          '3. National Commission (NCDRC, New Delhi): Apex tier handling top-value claims and appeals from State Commissions (final appeal to Supreme Court).',
        ],
        finalAnswer: 'District → State → National (NCDRC) 3-tier hierarchy for speedy consumer justice.',
      },
    ],
  },
};
