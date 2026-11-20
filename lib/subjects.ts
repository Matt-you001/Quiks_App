import { appVariant, variantConfigs } from "./app-variant";
import type { AppVariant, VariantConfig } from "./app-variant";
import { t } from "./i18n";
import type { AppLanguage, Difficulty, Subject, SubjectTopic, TopicValidationResult, UserCreatedCourse, UserProfile } from "../types/app";

const allGrades = [
  "Grade 1",
  "Grade 2",
  "Grade 3",
  "Grade 4",
  "Grade 5",
  "Grade 6",
  "Grade 7",
  "Grade 8",
  "Grade 9",
  "Grade 10",
  "Grade 11",
  "Grade 12",
  "High School",
  "University",
];

export const difficulties: Difficulty[] = [
  "Beginner",
  "Intermediate",
  "Advanced",
  "Expert",
];

const arithmeticTopics: SubjectTopic[] = [
  { id: "addition-subtraction", label: "Addition and Subtraction", description: "Practice basic operations, number bonds, and mental sums.", keywords: ["addition", "subtraction", "sum", "difference", "add", "subtract", "plus", "minus"] },
  { id: "multiplication-division", label: "Multiplication and Division", description: "Build fluency with times tables, sharing, and grouping.", keywords: ["multiplication", "division", "multiply", "divide", "times", "product", "quotient", "shared equally"] },
  { id: "fractions-decimals-percentages", label: "Fractions, Decimals and Percentages", description: "Learn parts of a whole, place value, and percent ideas.", keywords: ["fraction", "fractions", "decimal", "decimals", "percentage", "percent", "half", "quarter", "tenths"] },
  { id: "measurement-money-time", label: "Measurement, Money and Time", description: "Work on units, clocks, calendars, and money problems.", keywords: ["measurement", "length", "weight", "money", "coin", "naira", "time", "clock", "calendar", "perimeter"] },
  { id: "patterns-sequences", label: "Patterns and Sequence", description: "Find number rules, missing terms, and simple algebraic thinking.", keywords: ["pattern", "patterns", "sequence", "sequence", "next number", "comes before", "comes after", "odd", "even"] },
  { id: "place-value-rounding", label: "Place Value and Rounding", description: "Understand digit value, ordering, and rounding of numbers.", keywords: ["place value", "rounding", "tens", "hundreds", "thousands", "digit value"] },
  { id: "shapes-geometry", label: "Shapes and Geometry", description: "Learn properties of shapes, space, and simple angle ideas.", keywords: ["shape", "geometry", "angle", "triangle", "square", "circle", "rectangle"] },
];

const englishTopics: SubjectTopic[] = [
  { id: "grammar", label: "Grammar", description: "Focus on parts of speech, tense, agreement, and correct usage.", keywords: ["grammar", "tense", "verb", "noun", "pronoun", "adjective", "adverb", "plural", "subject verb agreement"] },
  { id: "vocabulary", label: "Vocabulary", description: "Grow word meaning, synonyms, antonyms, and spelling.", keywords: ["vocabulary", "word meaning", "synonym", "antonym", "spelling", "opposite", "means the same", "choose the correct spelling"] },
  { id: "reading-comprehension", label: "Reading Comprehension", description: "Understand passages, main ideas, and supporting details.", keywords: ["reading comprehension", "passage", "main idea", "detail", "author", "comprehension", "reading"] },
  { id: "writing-sentence-structure", label: "Writing and Sentence Structure", description: "Practice punctuation, capitalization, and sentence building.", keywords: ["sentence", "punctuation", "capital letter", "full stop", "question mark", "writing", "complete the sentence"] },
  { id: "figures-of-speech-literature", label: "Figures of Speech and Literature", description: "Meet imagery, rhyme, figurative meaning, and simple literary devices.", keywords: ["figure of speech", "simile", "metaphor", "personification", "poem", "rhyme", "literature"] },
  { id: "oral-english", label: "Oral English", description: "Practice sounds, stress, pronunciation, and spoken accuracy.", keywords: ["oral english", "pronunciation", "sound", "stress", "vowel", "consonant"] },
  { id: "summary-skills", label: "Summary Skills", description: "Condense ideas clearly while keeping the main meaning.", keywords: ["summary", "main point", "condense", "briefly", "paraphrase"] },
];

const mentalMathematicsTopics: SubjectTopic[] = [
  { id: "number-series", label: "Number Series", description: "Identify the rule connecting numbers and choose the missing or next value.", keywords: ["number series", "sequence", "missing number", "next number", "number pattern", "rule"] },
  { id: "quantitative-analogies", label: "Quantitative Analogies", description: "Compare pairs of numbers and apply the same relationship to a new pair.", keywords: ["quantitative analogy", "number analogy", "relationship", "pair", "same rule"] },
  { id: "number-matrices", label: "Number Matrices", description: "Use row, column, and grid relationships to find a missing value.", keywords: ["number matrix", "number grid", "missing value", "row", "column", "relationship"] },
  { id: "quantitative-word-reasoning", label: "Quantitative Word Reasoning", description: "Translate short situations into numerical relationships and reason to the answer.", keywords: ["quantitative reasoning", "word problem", "numerical relationship", "comparison", "logical calculation"] },
  { id: "data-interpretation", label: "Data Interpretation", description: "Reason from simple tables, charts, quantities, and comparisons.", keywords: ["data interpretation", "table", "chart", "quantity", "compare", "difference"] },
  { id: "ratios-proportions", label: "Ratios and Proportions", description: "Recognize proportional relationships and compare quantities logically.", keywords: ["ratio", "proportion", "rate", "equivalent", "quantity", "comparison"] },
  { id: "quantitative-logic", label: "Quantitative Logic", description: "Solve age-appropriate numerical puzzles using deduction rather than routine calculation.", keywords: ["quantitative logic", "numerical puzzle", "deduction", "constraint", "reasoning", "possible value"] },
];

const physicsTopics: SubjectTopic[] = [
  { id: "motion-forces", label: "Motion and Forces", description: "Study movement, pushes, pulls, speed, and gravity.", keywords: ["motion", "force", "gravity", "speed", "friction", "push", "pull", "move"] },
  { id: "energy-work-power", label: "Energy, Work and Power", description: "Understand forms of energy and how work is done.", keywords: ["energy", "work", "power", "heat", "chemical energy", "solar", "source of energy"] },
  { id: "light-sound", label: "Light and Sound", description: "Explore shadows, reflection, vision, and sound.", keywords: ["light", "shadow", "sound", "hear", "reflection", "lens", "see"] },
  { id: "electricity-magnetism", label: "Electricity and Magnetism", description: "Learn circuits, conductors, magnets, and electric safety.", keywords: ["electricity", "electric", "current", "circuit", "battery", "magnet", "conductor"] },
  { id: "matter-heat", label: "Matter and Heat", description: "Look at states of matter, temperature, and thermal change.", keywords: ["matter", "solid", "liquid", "gas", "temperature", "heat", "melting", "boiling"] },
  { id: "waves-optics", label: "Waves and Optics", description: "Study wave behavior, reflection, refraction, and image formation.", keywords: ["wave", "optics", "reflection", "refraction", "lens", "mirror"] },
  { id: "electronics", label: "Basic Electronics", description: "Explore circuit components and simple electrical behavior.", keywords: ["electronics", "resistor", "capacitor", "circuit", "voltage", "current"] },
];

const chemistryTopics: SubjectTopic[] = [
  { id: "matter-materials", label: "Matter and Materials", description: "Identify solids, liquids, gases, and common materials.", keywords: ["matter", "material", "solid", "liquid", "gas", "property", "states of matter"] },
  { id: "atoms-elements-compounds", label: "Atoms, Elements and Compounds", description: "Build foundation knowledge of substances and particles.", keywords: ["atom", "atoms", "element", "compound", "molecule", "periodic table", "symbol"] },
  { id: "mixtures-separation", label: "Mixtures and Separation", description: "Separate substances using simple techniques.", keywords: ["mixture", "solution", "separate", "filtration", "evaporation", "sieving", "distillation"] },
  { id: "acids-bases-salts", label: "Acids, Bases and Salts", description: "Recognize basic chemical groups and indicators.", keywords: ["acid", "base", "alkali", "salt", "indicator", "litmus", "neutralization"] },
  { id: "chemical-reactions", label: "Chemical Reactions", description: "Understand change, products, reactants, and evidence of reaction.", keywords: ["reaction", "reactant", "product", "rusting", "burning", "chemical change"] },
  { id: "periodic-table", label: "Periodic Table", description: "Study elements, symbols, and simple periodic trends.", keywords: ["periodic table", "element symbol", "group", "period", "metal", "non-metal"] },
  { id: "organic-chemistry", label: "Introductory Organic Chemistry", description: "Meet hydrocarbons and simple carbon compounds.", keywords: ["organic chemistry", "hydrocarbon", "carbon compound", "alkane", "alkene"] },
];

const biologyTopics: SubjectTopic[] = [
  { id: "living-things-classification", label: "Living Things and Classification", description: "Group organisms and learn their characteristics.", keywords: ["living things", "classification", "organism", "vertebrate", "invertebrate", "mammal", "animal"] },
  { id: "cells-body-systems", label: "Cells and Body Systems", description: "Explore cells, organs, and how systems work together.", keywords: ["cell", "cells", "organ", "system", "body system", "respiratory", "circulatory", "digestive"] },
  { id: "plants", label: "Plants", description: "Study plant parts, photosynthesis, and growth.", keywords: ["plant", "plants", "root", "stem", "leaf", "flower", "photosynthesis", "germination"] },
  { id: "human-health", label: "Human Health", description: "Learn nutrition, hygiene, disease prevention, and healthy living.", keywords: ["health", "nutrition", "hygiene", "disease", "balanced diet", "vitamin", "sanitation"] },
  { id: "ecosystems-heredity", label: "Ecosystems and Heredity", description: "Understand habitats, food chains, and inherited traits.", keywords: ["ecosystem", "habitat", "food chain", "environment", "inheritance", "trait", "heredity"] },
  { id: "reproduction-growth", label: "Reproduction and Growth", description: "Study life cycles, growth, and reproductive processes.", keywords: ["reproduction", "growth", "life cycle", "seed formation", "fertilization"] },
  { id: "evolution-adaptation", label: "Adaptation and Evolution", description: "Recognize survival traits and gradual biological change.", keywords: ["adaptation", "evolution", "survival", "variation", "natural selection"] },
];

const computerTopics: SubjectTopic[] = [
  { id: "computer-parts", label: "Computer Parts", description: "Recognize hardware and what each part does.", keywords: ["hardware", "keyboard", "monitor", "mouse", "cpu", "printer", "computer parts"] },
  { id: "software-operating-systems", label: "Software and Operating Systems", description: "Understand programs, apps, and system basics.", keywords: ["software", "operating system", "application", "program", "file", "folder"] },
  { id: "internet-digital-safety", label: "Internet and Digital Safety", description: "Practice responsible online behavior and safe browsing.", keywords: ["internet", "browser", "email", "digital safety", "password", "cyber", "online"] },
  { id: "algorithms-coding-logic", label: "Algorithms, Coding and Logic", description: "Follow step-by-step thinking and problem-solving patterns.", keywords: ["algorithm", "coding", "logic", "sequence", "flowchart", "programming", "debug"] },
  { id: "data-handling", label: "Data Handling", description: "Learn about information, storage, and simple data representation.", keywords: ["data", "information", "storage", "database", "spreadsheet", "chart"] },
  { id: "productivity-tools", label: "Productivity Tools", description: "Use word processing, spreadsheets, and presentation basics.", keywords: ["word processor", "spreadsheet", "presentation", "document", "typing"] },
  { id: "networking", label: "Computer Networking", description: "Understand connected devices, sharing, and communication.", keywords: ["network", "networking", "router", "server", "internet connection"] },
];

const globalPerspectivesTopics: SubjectTopic[] = [
  { id: "local-global-issues", label: "Local and Global Issues", description: "Explore how important issues affect communities, countries, and the wider world.", keywords: ["global issue", "local issue", "community", "world", "international", "global perspective"] },
  { id: "culture-identity-diversity", label: "Culture, Identity and Diversity", description: "Understand how culture and identity shape different viewpoints and experiences.", keywords: ["culture", "identity", "diversity", "tradition", "viewpoint", "perspective"] },
  { id: "sustainability-environment", label: "Sustainability and the Environment", description: "Consider responsible ways to protect resources and support a sustainable future.", keywords: ["sustainability", "environment", "climate", "resources", "conservation", "future"] },
  { id: "rights-equality-wellbeing", label: "Rights, Equality and Wellbeing", description: "Examine fairness, human rights, inclusion, health, and quality of life.", keywords: ["human rights", "equality", "inclusion", "fairness", "wellbeing", "quality of life"] },
  { id: "research-source-evaluation", label: "Research and Source Evaluation", description: "Ask useful questions and judge whether information and evidence are reliable.", keywords: ["research", "source", "evidence", "reliability", "bias", "fact", "opinion"] },
  { id: "communication-collaboration", label: "Communication and Collaboration", description: "Present ideas clearly, listen to others, and work together on shared problems.", keywords: ["communication", "collaboration", "teamwork", "discussion", "presentation", "shared solution"] },
  { id: "perspectives-solutions", label: "Perspectives and Solutions", description: "Compare viewpoints and develop thoughtful responses to complex problems.", keywords: ["perspective", "viewpoint", "solution", "decision", "argument", "global challenge"] },
];

const historyTopics: SubjectTopic[] = [
  { id: "ancient-civilizations", label: "Ancient Civilizations", description: "Learn about early societies, kingdoms, and empires.", keywords: ["ancient", "civilization", "empire", "kingdom", "pharaoh", "olden days"] },
  { id: "colonialism-independence", label: "Colonialism and Independence", description: "Study colonial rule, resistance, and independence movements.", keywords: ["colonialism", "colonial", "independence", "freedom", "nationalist", "self rule"] },
  { id: "leaders-reformers", label: "Leaders and Reformers", description: "Meet important people who shaped history.", keywords: ["leader", "reformer", "hero", "heroine", "activist", "statesman"] },
  { id: "world-events-wars", label: "World Events and Wars", description: "Explore major global turning points and their effects.", keywords: ["war", "world war", "battle", "treaty", "revolution", "global event"] },
  { id: "culture-heritage-timelines", label: "Culture, Heritage and Timelines", description: "Understand chronology, tradition, and historical records.", keywords: ["timeline", "century", "before", "after", "heritage", "culture", "tradition"] },
  { id: "african-history", label: "African History", description: "Explore major African societies, leaders, and transitions.", keywords: ["africa", "african history", "kingdom", "empire", "independence movement"] },
  { id: "national-history", label: "National History", description: "Study key events, people, and changes within the nation.", keywords: ["national history", "constitution history", "civil war", "independence", "federal"] },
];

const economicsTopics: SubjectTopic[] = [
  { id: "needs-wants-scarcity", label: "Needs, Wants and Scarcity", description: "Understand limited resources and everyday choices.", keywords: ["need", "want", "scarcity", "choice", "opportunity cost", "resource"] },
  { id: "money-banking-saving", label: "Money, Banking and Saving", description: "Practice spending, saving, and the role of banks.", keywords: ["money", "bank", "saving", "savings", "currency", "interest"] },
  { id: "demand-supply-pricing", label: "Demand, Supply and Pricing", description: "See how buyers and sellers affect prices.", keywords: ["demand", "supply", "price", "pricing", "market price"] },
  { id: "production-trade-markets", label: "Production, Trade and Markets", description: "Follow how goods and services are produced and exchanged.", keywords: ["production", "producer", "trade", "market", "goods", "services", "consumer"] },
  { id: "budgeting-income-profit", label: "Budgeting, Income and Profit", description: "Manage money plans, earnings, and business gain.", keywords: ["budget", "income", "profit", "expense", "revenue", "wages"] },
  { id: "market-structures", label: "Market Structures", description: "Compare competition, monopoly, and different market forms.", keywords: ["market structure", "competition", "monopoly", "oligopoly", "firm"] },
  { id: "national-economy", label: "National Economy", description: "Look at inflation, unemployment, and government economic goals.", keywords: ["inflation", "unemployment", "gdp", "government policy", "economy"] },
];

const geographyTopics: SubjectTopic[] = [
  { id: "maps-directions", label: "Maps and Directions", description: "Use symbols, keys, compass points, and location tools.", keywords: ["map", "direction", "compass", "east", "west", "north", "south", "legend", "key"] },
  { id: "weather-climate", label: "Weather and Climate", description: "Compare daily weather with long-term climate patterns.", keywords: ["weather", "climate", "rain", "temperature", "forecast", "sunny"] },
  { id: "landforms-water-bodies", label: "Landforms and Water Bodies", description: "Identify hills, rivers, oceans, deserts, and valleys.", keywords: ["landform", "hill", "mountain", "river", "lake", "ocean", "desert", "valley"] },
  { id: "environment-resources", label: "Environment and Resources", description: "Learn about natural resources and environmental care.", keywords: ["environment", "resource", "renewable", "pollution", "erosion", "forest"] },
  { id: "population-settlement", label: "Population and Settlement", description: "Understand why people live where they do.", keywords: ["population", "settlement", "village", "town", "city", "migration"] },
  { id: "regional-geography", label: "Regional Geography", description: "Compare different regions through climate, resources, and culture.", keywords: ["region", "regional geography", "continent", "zone", "location"] },
  { id: "map-work", label: "Map Work", description: "Interpret scale, symbols, contours, and location details on maps.", keywords: ["map work", "scale", "contour", "symbol", "bearing"] },
];

const governmentTopics: SubjectTopic[] = [
  { id: "arms-of-government", label: "Arms of Government", description: "Learn the roles of the executive, legislature, and judiciary.", keywords: ["executive", "legislature", "judiciary", "arm of government", "separation of powers"] },
  { id: "constitution-law", label: "Constitution and Law", description: "Understand rules, constitutions, and legal order.", keywords: ["constitution", "law", "rule of law", "legal", "amendment"] },
  { id: "elections-democracy", label: "Elections and Democracy", description: "Study voting, representation, and democratic systems.", keywords: ["election", "vote", "democracy", "ballot", "candidate", "political party"] },
  { id: "citizenship-rights", label: "Citizenship and Rights", description: "Know civic rights, duties, and public participation.", keywords: ["citizenship", "rights", "duties", "responsibility", "citizen"] },
  { id: "public-institutions", label: "Public Institutions", description: "Recognize agencies and structures that support society.", keywords: ["institution", "public service", "ministry", "court", "parliament", "agency"] },
  { id: "political-parties", label: "Political Parties", description: "Learn how parties organize ideas, candidates, and elections.", keywords: ["political party", "manifesto", "candidate", "party system", "election campaign"] },
  { id: "international-relations", label: "International Relations", description: "Study cooperation, diplomacy, and global institutions.", keywords: ["international relations", "diplomacy", "united nations", "foreign policy", "treaty"] },
];

const civicEducationTopics: SubjectTopic[] = [
  { id: "values-character", label: "Values and Character", description: "Build honesty, respect, discipline, and integrity.", keywords: ["honesty", "respect", "discipline", "integrity", "character", "value"] },
  { id: "community-service", label: "Community Service", description: "Learn how helpful action improves society.", keywords: ["community service", "service", "helping others", "volunteer", "community"] },
  { id: "peace-conflict-resolution", label: "Peace and Conflict Resolution", description: "Practice calm problem-solving and peaceful living.", keywords: ["peace", "conflict", "resolution", "tolerance", "settle disagreements"] },
  { id: "rights-responsibilities", label: "Rights and Responsibilities", description: "Balance freedom with duty at home, school, and society.", keywords: ["rights", "responsibilities", "duty", "citizen", "obeying laws"] },
  { id: "national-identity-unity", label: "National Identity and Unity", description: "Promote patriotism, unity, and shared purpose.", keywords: ["patriotism", "unity", "national identity", "nation", "flag", "togetherness"] },
  { id: "leadership-followership", label: "Leadership and Followership", description: "Build responsibility, service, and positive influence.", keywords: ["leadership", "followership", "service", "responsibility", "role model"] },
  { id: "democratic-values", label: "Democratic Values", description: "Understand fairness, justice, participation, and respect for others.", keywords: ["democracy", "justice", "fairness", "participation", "tolerance"] },
];

const homeEconomicsTopics: SubjectTopic[] = [
  { id: "home-management", label: "Home Management", description: "Learn how to keep the home neat, safe, and organized.", keywords: ["home management", "cleaning", "organization", "neat", "safe home", "household"] },
  { id: "food-nutrition", label: "Food and Nutrition", description: "Understand healthy meals, food groups, and kitchen habits.", keywords: ["food", "nutrition", "balanced diet", "meal", "food groups", "kitchen"] },
  { id: "clothing-care", label: "Clothing and Laundry", description: "Practice caring for clothes and personal appearance.", keywords: ["clothing", "laundry", "wash", "ironing", "dress", "appearance"] },
  { id: "family-living", label: "Family Living", description: "Build respectful habits, care, and responsibility in family life.", keywords: ["family", "care", "relationship", "responsibility", "home"] },
  { id: "consumer-skills", label: "Consumer Skills", description: "Make wise choices when using money and household items.", keywords: ["consumer", "shopping", "money", "budget", "buying", "needs and wants"] },
  { id: "child-care", label: "Child Care", description: "Learn safe care, cleanliness, and attention for young children.", keywords: ["child care", "baby", "care", "cleanliness", "feeding"] },
  { id: "home-safety", label: "Home Safety", description: "Recognize simple hazards and safe behavior around the home.", keywords: ["home safety", "hazard", "kitchen safety", "electric safety", "fire safety"] },
];

const integratedScienceTopics: SubjectTopic[] = [
  { id: "living-nonliving", label: "Living and Non-Living Things", description: "Recognize life processes and simple classification.", keywords: ["living things", "non-living", "classification", "organism", "life"] },
  { id: "matter-materials", label: "Matter and Materials", description: "Explore solids, liquids, gases, and common materials.", keywords: ["matter", "material", "solid", "liquid", "gas"] },
  { id: "energy-heat-light", label: "Energy, Heat and Light", description: "Learn basic forms of energy and how they affect daily life.", keywords: ["energy", "heat", "light", "sound", "source of energy"] },
  { id: "earth-environment", label: "Earth and Environment", description: "Study weather, land, water, and care for the environment.", keywords: ["earth", "environment", "weather", "soil", "water", "pollution"] },
  { id: "health-safety", label: "Health and Safety", description: "Practice hygiene, safety habits, and healthy living.", keywords: ["health", "safety", "hygiene", "clean", "disease prevention"] },
  { id: "simple-machines", label: "Simple Machines", description: "See how tools make work easier in everyday life.", keywords: ["simple machine", "lever", "pulley", "wheel", "inclined plane"] },
  { id: "human-body", label: "Human Body", description: "Learn basic body parts, functions, and body care.", keywords: ["human body", "body parts", "organs", "skeleton", "health"] },
];

const pheTopics: SubjectTopic[] = [
  { id: "physical-fitness", label: "Physical Fitness", description: "Build strength, flexibility, and healthy activity habits.", keywords: ["fitness", "exercise", "strength", "flexibility", "warm up"] },
  { id: "games-sports", label: "Games and Sports", description: "Understand simple rules, teamwork, and fair play in sports.", keywords: ["games", "sports", "teamwork", "fair play", "rules"] },
  { id: "health-education", label: "Health Education", description: "Learn body care, hygiene, and healthy choices.", keywords: ["health", "hygiene", "body care", "healthy choices", "cleanliness"] },
  { id: "safety-first-aid", label: "Safety and First Aid", description: "Recognize simple ways to stay safe and respond to minor injuries.", keywords: ["safety", "first aid", "injury", "danger", "emergency"] },
  { id: "movement-rhythm", label: "Movement and Rhythm", description: "Use coordinated movement, posture, and simple routines.", keywords: ["movement", "rhythm", "posture", "dance", "coordination"] },
  { id: "nutrition-wellness", label: "Nutrition and Wellness", description: "Connect food choices with strength, growth, and wellbeing.", keywords: ["nutrition", "wellness", "healthy food", "energy", "growth"] },
  { id: "recreation-leisure", label: "Recreation and Leisure", description: "Enjoy healthy free-time activities that refresh the body and mind.", keywords: ["recreation", "leisure", "games", "relaxation", "activity"] },
];

const brainteaserTopics: SubjectTopic[] = [
  { id: "word-analogies", label: "Word Analogies", description: "Identify relationships between words and apply the same relationship to another pair.", keywords: ["word analogy", "analogy", "word relationship", "is to", "pair of words"] },
  { id: "classification-odd-one-out", label: "Classification and Odd One Out", description: "Group words by meaning and identify the item that does not belong.", keywords: ["classification", "odd one out", "does not belong", "word group", "category"] },
  { id: "letter-series-codes", label: "Letter Series and Codes", description: "Recognize alphabetic patterns and decode simple word or letter rules.", keywords: ["letter series", "alphabet pattern", "code", "decode", "letter sequence"] },
  { id: "vocabulary-relationships", label: "Vocabulary Relationships", description: "Reason with synonyms, antonyms, meanings, and word associations.", keywords: ["synonym", "antonym", "word meaning", "association", "vocabulary relationship"] },
  { id: "verbal-inference", label: "Verbal Inference", description: "Read short statements and decide what must be true, may be true, or cannot be true.", keywords: ["verbal inference", "statement", "conclusion", "must be true", "cannot be true", "deduction"] },
  { id: "sentence-completion", label: "Sentence Completion", description: "Choose the word or phrase that completes a sentence logically.", keywords: ["sentence completion", "complete the sentence", "best word", "context clue", "logical sentence"] },
  { id: "word-riddles", label: "Word Riddles", description: "Interpret language clues, double meanings, and carefully worded riddles.", keywords: ["word riddle", "language clue", "wordplay", "double meaning", "what am i"] },
];

const furtherMathematicsTopics: SubjectTopic[] = [
  { id: "algebra", label: "Advanced Algebra", description: "Work with expressions, identities, and algebraic manipulation.", keywords: ["algebra", "expression", "equation", "factorization", "identity"] },
  { id: "trigonometry", label: "Trigonometry", description: "Study angles, ratios, and trigonometric relationships.", keywords: ["trigonometry", "sine", "cosine", "tangent", "angle"] },
  { id: "calculus", label: "Introductory Calculus", description: "Explore rates of change, gradients, and simple differentiation ideas.", keywords: ["calculus", "differentiate", "gradient", "rate of change", "function"] },
  { id: "coordinate-geometry", label: "Coordinate Geometry", description: "Analyze lines, points, and plane relationships.", keywords: ["coordinate geometry", "slope", "line", "graph", "point"] },
  { id: "statistics-probability", label: "Statistics and Probability", description: "Interpret data, variation, and chance.", keywords: ["statistics", "probability", "mean", "variance", "chance"] },
  { id: "vectors", label: "Vectors", description: "Represent magnitude and direction in mathematical form.", keywords: ["vector", "magnitude", "direction", "resultant", "component"] },
  { id: "matrices-determinants", label: "Matrices and Determinants", description: "Organize values and solve systems using matrices.", keywords: ["matrix", "matrices", "determinant", "inverse matrix", "simultaneous equation"] },
];

const commerceTopics: SubjectTopic[] = [
  { id: "trade", label: "Trade", description: "Understand buying, selling, and exchange.", keywords: ["trade", "buying", "selling", "exchange", "market"] },
  { id: "business-organizations", label: "Business Organizations", description: "Learn forms of business and how they operate.", keywords: ["business", "sole proprietorship", "partnership", "company", "organization"] },
  { id: "documents-payments", label: "Trade Documents and Payments", description: "Recognize invoices, receipts, cheques, and means of payment.", keywords: ["invoice", "receipt", "cheque", "payment", "document"] },
  { id: "advertising-sales", label: "Advertising and Sales", description: "Study promotion, distribution, and customer relations.", keywords: ["advertising", "sales", "promotion", "customer", "distribution"] },
  { id: "insurance-transport", label: "Insurance and Transport", description: "Explore risk protection and movement of goods.", keywords: ["insurance", "transport", "warehouse", "risk", "goods"] },
  { id: "banking-finance", label: "Banking and Finance", description: "Study savings, loans, accounts, and financial services.", keywords: ["banking", "finance", "loan", "savings account", "interest"] },
  { id: "warehousing-communication", label: "Warehousing and Communication", description: "Learn storage and business communication systems.", keywords: ["warehouse", "warehousing", "communication", "mail", "telephone", "storage"] },
];

const artsTopics: SubjectTopic[] = [
  { id: "drawing-design", label: "Drawing and Design", description: "Practice basic composition, shape, and visual planning.", keywords: ["drawing", "design", "composition", "shape", "line"] },
  { id: "color-painting", label: "Color and Painting", description: "Understand color use, blending, and painting techniques.", keywords: ["color", "painting", "blend", "shade", "tint"] },
  { id: "crafts", label: "Crafts", description: "Make creative objects using different materials and methods.", keywords: ["craft", "crafts", "materials", "weaving", "modeling"] },
  { id: "art-history", label: "Art History", description: "Learn about important styles, artists, and cultural expression.", keywords: ["art history", "artist", "style", "culture", "art movement"] },
  { id: "creative-expression", label: "Creative Expression", description: "Use art to communicate ideas, mood, and meaning.", keywords: ["creative", "expression", "illustration", "meaning", "visual message"] },
  { id: "printmaking", label: "Printmaking", description: "Explore repeated image making through simple print methods.", keywords: ["printmaking", "print", "block print", "stencil", "impression"] },
  { id: "textile-design", label: "Textile Design", description: "Study pattern, fabric decoration, and surface design.", keywords: ["textile", "fabric", "pattern", "tie and dye", "surface design"] },
];

const musicTopics: SubjectTopic[] = [
  { id: "notation", label: "Music Notation", description: "Read notes, staff positions, and rhythm signs.", keywords: ["notation", "staff", "note", "clef", "rhythm"] },
  { id: "rhythm-beat", label: "Rhythm and Beat", description: "Follow timing, pulse, and note values.", keywords: ["rhythm", "beat", "tempo", "pulse", "time signature"] },
  { id: "instruments", label: "Musical Instruments", description: "Recognize families of instruments and their uses.", keywords: ["instrument", "drum", "piano", "strings", "brass"] },
  { id: "singing-voice", label: "Singing and Voice", description: "Build vocal technique, pitch, and performance habits.", keywords: ["singing", "voice", "pitch", "choir", "vocal"] },
  { id: "music-theory", label: "Basic Music Theory", description: "Study scales, intervals, and simple harmonic ideas.", keywords: ["scale", "interval", "theory", "key", "harmony"] },
  { id: "ensemble-performance", label: "Ensemble and Performance", description: "Develop coordination and expression in group performance.", keywords: ["ensemble", "performance", "group singing", "band", "rehearsal"] },
  { id: "music-history-culture", label: "Music History and Culture", description: "Connect music to people, traditions, and changing styles.", keywords: ["music history", "culture", "traditional music", "style", "era"] },
];

const agriculturalScienceTopics: SubjectTopic[] = [
  { id: "crop-production", label: "Crop Production", description: "Learn planting, growth, and care of crops.", keywords: ["crop", "planting", "farm", "germination", "harvest"] },
  { id: "animal-husbandry", label: "Animal Husbandry", description: "Understand care and management of farm animals.", keywords: ["animal husbandry", "livestock", "poultry", "goat", "care"] },
  { id: "soil-fertilizer", label: "Soil and Fertilizer", description: "Study soil types, nutrients, and soil improvement.", keywords: ["soil", "fertilizer", "manure", "nutrient", "loam"] },
  { id: "farm-tools", label: "Farm Tools and Machinery", description: "Recognize basic agricultural tools and their uses.", keywords: ["farm tools", "hoe", "cutlass", "tractor", "machinery"] },
  { id: "agric-economics", label: "Agricultural Economics", description: "Connect farming to production, profit, and food supply.", keywords: ["agricultural economics", "profit", "farm management", "production", "market"] },
  { id: "pests-diseases", label: "Pests and Diseases", description: "Identify threats to crops and animals and simple control measures.", keywords: ["pests", "diseases", "crop disease", "livestock disease", "control"] },
  { id: "forestry-fisheries", label: "Forestry and Fisheries", description: "Explore tree resources, fish farming, and environmental care.", keywords: ["forestry", "fisheries", "fish farming", "tree", "timber"] },
];

const literatureInEnglishTopics: SubjectTopic[] = [
  { id: "poetry", label: "Poetry", description: "Interpret themes, imagery, and sound devices in poems.", keywords: ["poetry", "poem", "rhyme", "imagery", "stanza"] },
  { id: "prose", label: "Prose", description: "Read plot, character, and narrative meaning in stories and novels.", keywords: ["prose", "novel", "story", "plot", "character"] },
  { id: "drama", label: "Drama", description: "Study plays, dialogue, conflict, and stage action.", keywords: ["drama", "play", "dialogue", "conflict", "stage"] },
  { id: "literary-devices", label: "Literary Devices", description: "Recognize metaphor, irony, symbolism, and style.", keywords: ["metaphor", "irony", "symbolism", "literary device", "personification"] },
  { id: "themes-context", label: "Themes and Context", description: "Connect literature to society, culture, and ideas.", keywords: ["theme", "context", "culture", "message", "society"] },
  { id: "characterization", label: "Characterization", description: "Analyze how writers build personalities, motives, and change.", keywords: ["characterization", "character", "motive", "protagonist", "antagonist"] },
  { id: "critical-appreciation", label: "Critical Appreciation", description: "Interpret texts thoughtfully with evidence and informed judgment.", keywords: ["critical appreciation", "analysis", "interpretation", "evidence", "evaluation"] },
];

const statisticsTopics: SubjectTopic[] = [
  { id: "descriptive-statistics", label: "Descriptive Statistics", description: "Summarize data using averages, spread, and representation.", keywords: ["mean", "median", "mode", "range", "data summary"] },
  { id: "probability", label: "Probability", description: "Measure chance and likely outcomes in different contexts.", keywords: ["probability", "chance", "event", "outcome", "sample space"] },
  { id: "distributions", label: "Distributions", description: "Understand normal patterns, shapes, and variation in data.", keywords: ["distribution", "normal curve", "variance", "standard deviation"] },
  { id: "sampling-inference", label: "Sampling and Inference", description: "Use samples to estimate and reason about populations.", keywords: ["sample", "population", "inference", "estimate", "survey"] },
  { id: "regression-correlation", label: "Regression and Correlation", description: "Explore relationships between variables and trends.", keywords: ["regression", "correlation", "scatter plot", "relationship", "trend"] },
];

const accountingTopics: SubjectTopic[] = [
  { id: "bookkeeping", label: "Bookkeeping", description: "Record business transactions accurately and systematically.", keywords: ["bookkeeping", "transaction", "journal", "ledger", "posting"] },
  { id: "financial-statements", label: "Financial Statements", description: "Prepare and interpret income statements and balance sheets.", keywords: ["financial statement", "balance sheet", "income statement", "profit and loss"] },
  { id: "double-entry", label: "Double Entry", description: "Apply debit and credit rules in accounting systems.", keywords: ["double entry", "debit", "credit", "ledger", "trial balance"] },
  { id: "cost-accounting", label: "Cost Accounting", description: "Track production cost, overhead, and budgeting ideas.", keywords: ["cost accounting", "overhead", "cost", "budget", "production cost"] },
  { id: "bank-reconciliation", label: "Bank Reconciliation", description: "Compare business records with bank records and explain differences.", keywords: ["bank reconciliation", "cash book", "bank statement", "difference"] },
];

const sociologyTopics: SubjectTopic[] = [
  { id: "social-institutions", label: "Social Institutions", description: "Study family, education, religion, and government as parts of society.", keywords: ["social institution", "family", "education", "religion", "government"] },
  { id: "culture-society", label: "Culture and Society", description: "Understand norms, values, identity, and social behavior.", keywords: ["culture", "society", "norm", "value", "socialization"] },
  { id: "social-change", label: "Social Change", description: "Examine how societies change over time and why.", keywords: ["social change", "modernization", "development", "change in society"] },
  { id: "stratification", label: "Social Stratification", description: "Analyze inequality, class, and access in society.", keywords: ["stratification", "inequality", "class", "mobility", "status"] },
  { id: "research-methods", label: "Research Methods", description: "Learn how sociologists gather and interpret social data.", keywords: ["research method", "survey", "interview", "observation", "fieldwork"] },
];

const psychologyTopics: SubjectTopic[] = [
  { id: "learning-memory", label: "Learning and Memory", description: "Understand how people absorb, retain, and recall information.", keywords: ["learning", "memory", "recall", "conditioning", "retention"] },
  { id: "development", label: "Human Development", description: "Study physical, cognitive, and emotional growth across life stages.", keywords: ["development", "growth", "childhood", "adolescence", "lifespan"] },
  { id: "personality", label: "Personality", description: "Explore traits, behavior patterns, and identity differences.", keywords: ["personality", "trait", "behavior", "identity", "temperament"] },
  { id: "motivation-emotion", label: "Motivation and Emotion", description: "Look at drives, goals, feelings, and emotional response.", keywords: ["motivation", "emotion", "drive", "goal", "feeling"] },
  { id: "mental-health", label: "Mental Health", description: "Recognize wellbeing, stress, and healthy coping processes.", keywords: ["mental health", "stress", "wellbeing", "coping", "disorder"] },
];

const philosophyTopics: SubjectTopic[] = [
  { id: "logic-reasoning", label: "Logic and Reasoning", description: "Develop careful thinking, argument structure, and validity.", keywords: ["logic", "reasoning", "argument", "validity", "premise"] },
  { id: "ethics", label: "Ethics", description: "Reflect on right action, values, and moral responsibility.", keywords: ["ethics", "morality", "right action", "duty", "virtue"] },
  { id: "metaphysics", label: "Metaphysics", description: "Ask questions about reality, existence, and what is fundamental.", keywords: ["metaphysics", "reality", "existence", "being", "cause"] },
  { id: "epistemology", label: "Epistemology", description: "Study knowledge, belief, justification, and truth.", keywords: ["epistemology", "knowledge", "belief", "truth", "justification"] },
  { id: "political-philosophy", label: "Political Philosophy", description: "Explore justice, rights, authority, and the state.", keywords: ["justice", "rights", "authority", "state", "political philosophy"] },
];

const communicationStudiesTopics: SubjectTopic[] = [
  { id: "mass-communication", label: "Mass Communication", description: "Understand news, broadcasting, and public information systems.", keywords: ["mass communication", "broadcast", "news", "media", "journalism"] },
  { id: "public-speaking", label: "Public Speaking", description: "Build confident speech delivery, structure, and audience awareness.", keywords: ["public speaking", "speech", "audience", "delivery", "presentation"] },
  { id: "media-literacy", label: "Media Literacy", description: "Interpret messages, persuasion, and media influence critically.", keywords: ["media literacy", "message", "persuasion", "media influence", "bias"] },
  { id: "interpersonal-communication", label: "Interpersonal Communication", description: "Improve direct communication, listening, and relationship skills.", keywords: ["interpersonal communication", "listening", "feedback", "conversation", "relationship"] },
  { id: "writing-reporting", label: "Writing and Reporting", description: "Develop clear writing for information, reporting, and communication tasks.", keywords: ["writing", "reporting", "report", "editorial", "news writing"] },
];

const lawTopics: SubjectTopic[] = [
  { id: "constitutional-law", label: "Constitutional Law", description: "Study constitutional structure, rights, powers, and legal limits.", keywords: ["constitutional law", "constitution", "fundamental rights", "separation of powers", "judicial review"] },
  { id: "criminal-law", label: "Criminal Law", description: "Understand crimes, liability, punishment, and public order.", keywords: ["criminal law", "crime", "offence", "liability", "punishment", "mens rea", "actus reus"] },
  { id: "law-of-contract", label: "Law of Contract", description: "Learn agreement, offer, acceptance, consideration, and breach.", keywords: ["contract law", "offer", "acceptance", "consideration", "breach of contract"] },
  { id: "law-of-tort", label: "Law of Tort", description: "Explore civil wrongs, negligence, and remedies.", keywords: ["tort", "negligence", "duty of care", "damages", "civil wrong"] },
  { id: "property-land-law", label: "Property and Land Law", description: "Study ownership, transfer, and rights in land and property.", keywords: ["property law", "land law", "ownership", "lease", "title", "estate"] },
  { id: "commercial-law", label: "Commercial Law", description: "Examine trade law, business transactions, and corporate dealings.", keywords: ["commercial law", "business law", "corporate", "transaction", "sale of goods"] },
  { id: "family-law", label: "Family Law", description: "Understand marriage, custody, inheritance, and family obligations.", keywords: ["family law", "marriage", "custody", "inheritance", "divorce"] },
  { id: "international-law", label: "International Law", description: "Study treaties, states, jurisdiction, and global legal relations.", keywords: ["international law", "treaty", "state", "jurisdiction", "united nations"] },
];

const engineeringTopics: SubjectTopic[] = [
  { id: "civil-engineering", label: "Civil Engineering", description: "Explore structures, roads, water systems, and construction basics.", keywords: ["civil engineering", "structure", "bridge", "road", "construction", "surveying"] },
  { id: "mechanical-engineering", label: "Mechanical Engineering", description: "Study machines, motion, force, and thermal systems.", keywords: ["mechanical engineering", "machine", "mechanics", "thermodynamics", "manufacturing"] },
  { id: "electrical-engineering", label: "Electrical Engineering", description: "Understand circuits, power systems, and electrical design.", keywords: ["electrical engineering", "circuit", "voltage", "power system", "current"] },
  { id: "computer-engineering", label: "Computer Engineering", description: "Combine hardware, embedded systems, and digital logic.", keywords: ["computer engineering", "embedded systems", "digital logic", "hardware", "microprocessor"] },
  { id: "chemical-engineering", label: "Chemical Engineering", description: "Learn process design, reactions, and industrial production systems.", keywords: ["chemical engineering", "process design", "reactor", "separation process", "plant"] },
  { id: "materials-engineering", label: "Materials Engineering", description: "Study the structure, properties, and uses of engineering materials.", keywords: ["materials engineering", "metals", "ceramics", "polymers", "material properties"] },
  { id: "engineering-mathematics", label: "Engineering Mathematics", description: "Use calculus, modeling, and numerical reasoning in engineering contexts.", keywords: ["engineering mathematics", "calculus", "modeling", "differential equation", "matrix"] },
  { id: "engineering-design", label: "Engineering Design", description: "Practice systems thinking, design process, and technical communication.", keywords: ["engineering design", "technical drawing", "design process", "prototype", "specification"] },
];

const medicineTopics: SubjectTopic[] = [
  { id: "anatomy", label: "Anatomy", description: "Study the structure and organization of the human body.", keywords: ["anatomy", "body structure", "organ", "tissue", "skeleton"] },
  { id: "physiology", label: "Physiology", description: "Understand how body systems function in health.", keywords: ["physiology", "body function", "homeostasis", "system function"] },
  { id: "pathology", label: "Pathology", description: "Learn how disease develops and affects tissues and organs.", keywords: ["pathology", "disease process", "lesion", "abnormality", "diagnosis"] },
  { id: "pharmacology", label: "Pharmacology", description: "Study drugs, actions, dosage, and therapeutic effects.", keywords: ["pharmacology", "drug", "dosage", "therapeutic", "adverse effect"] },
  { id: "internal-medicine", label: "Internal Medicine", description: "Explore adult disease management and clinical reasoning.", keywords: ["internal medicine", "clinical", "adult medicine", "diagnosis", "management"] },
  { id: "surgery", label: "Surgery", description: "Understand operative care, surgical principles, and perioperative practice.", keywords: ["surgery", "operative", "sterile technique", "procedure", "perioperative"] },
  { id: "paediatrics", label: "Paediatrics", description: "Study child health, growth, development, and pediatric care.", keywords: ["paediatrics", "pediatrics", "child health", "growth", "vaccination"] },
  { id: "obstetrics-gynaecology", label: "Obstetrics and Gynaecology", description: "Learn reproductive health, pregnancy, childbirth, and women's care.", keywords: ["obstetrics", "gynaecology", "pregnancy", "labour", "reproductive health"] },
  { id: "public-health", label: "Public Health", description: "Examine prevention, epidemiology, and health systems for populations.", keywords: ["public health", "epidemiology", "prevention", "population health", "screening"] },
];

const managementStudiesTopics: SubjectTopic[] = [
  { id: "principles-of-management", label: "Principles of Management", description: "Study planning, organizing, leading, and controlling in organizations.", keywords: ["principles of management", "planning", "organizing", "leading", "controlling"] },
  { id: "human-resource-management", label: "Human Resource Management", description: "Learn staffing, training, performance, and workplace relations.", keywords: ["human resource management", "staffing", "recruitment", "training", "performance appraisal"] },
  { id: "marketing-management", label: "Marketing Management", description: "Understand customer value, branding, markets, and strategy.", keywords: ["marketing management", "branding", "customer", "market segmentation", "promotion"] },
  { id: "operations-management", label: "Operations Management", description: "Explore workflow, quality, production, and service systems.", keywords: ["operations management", "quality control", "production", "workflow", "process improvement"] },
  { id: "organizational-behavior", label: "Organizational Behavior", description: "Study motivation, teamwork, leadership, and workplace culture.", keywords: ["organizational behavior", "motivation", "teamwork", "leadership", "culture"] },
  { id: "strategic-management", label: "Strategic Management", description: "Learn long-term direction, competitive choices, and execution.", keywords: ["strategic management", "strategy", "competitive advantage", "vision", "implementation"] },
  { id: "project-management", label: "Project Management", description: "Understand scope, scheduling, risk, and delivery of projects.", keywords: ["project management", "scope", "schedule", "risk", "milestone"] },
  { id: "entrepreneurship", label: "Entrepreneurship", description: "Build skill in innovation, venture planning, and business opportunity.", keywords: ["entrepreneurship", "startup", "venture", "innovation", "business opportunity"] },
];

const allSubjects: Subject[] = [
  {
    id: "arithmetic",
    name: "Mathematics",
    tagline: "Speed, accuracy, and number sense",
    icon: "calculator-variant-outline",
    accent: ["#35B7D7", "#7AD7F0"],
    description: "Practice operations, fractions, percentages, and mental math.",
    aiPromptHint: "Focus on arithmetic fluency and step-by-step explanations.",
    topics: arithmeticTopics,
  },
  {
    id: "english",
    name: "English Language",
    tagline: "Vocabulary, grammar, and reading",
    icon: "book-open-page-variant-outline",
    accent: ["#1F8A70", "#5DD39E"],
    description: "Grow comprehension, sentence structure, and word power.",
    aiPromptHint: "Focus on grammar, reading comprehension, and vocabulary usage.",
    topics: englishTopics,
  },
  {
    id: "mental-mathematics",
    name: "Mental Mathematics",
    tagline: "Quantitative patterns and numerical reasoning",
    icon: "brain",
    accent: ["#F59E0B", "#FCD34D"],
    description: "Develop quantitative reasoning through number relationships, sequences, data interpretation, and logical word problems.",
    aiPromptHint: "Treat this subject as Quantitative Reasoning or Quantitative Analysis, not ordinary Mathematics. Generate reasoning-led number series, quantitative analogies, number matrices, data interpretation, proportional reasoning, and numerical logic problems. Do not generate routine arithmetic drills, direct calculation exercises, standard equations, or ordinary mathematics questions.",
    topics: mentalMathematicsTopics,
  },
  {
    id: "physics",
    name: "Physics",
    tagline: "Forces, energy, and motion",
    icon: "atom-variant",
    accent: ["#7755DD", "#A38BFF"],
    description: "Explore the laws that shape movement, light, and matter.",
    aiPromptHint: "Include real-life physical situations and conceptual reasoning.",
    topics: physicsTopics,
  },
  {
    id: "chemistry",
    name: "Chemistry",
    tagline: "Elements, reactions, and formulas",
    icon: "flask-outline",
    accent: ["#E56B6F", "#FFB4A2"],
    description: "Learn atoms, compounds, mixtures, and chemical change.",
    aiPromptHint: "Use chemistry terms carefully and avoid unsafe experiment prompts.",
    topics: chemistryTopics,
  },
  {
    id: "biology",
    name: "Biology",
    tagline: "Life systems and living things",
    icon: "leaf-circle-outline",
    accent: ["#2A9D8F", "#8FD694"],
    description: "Study organisms, cells, ecosystems, and body systems.",
    aiPromptHint: "Explain biological ideas with age-appropriate examples.",
    topics: biologyTopics,
  },
  {
    id: "computer",
    name: "Computer Science",
    tagline: "Digital literacy and logic",
    icon: "laptop",
    accent: ["#2D6CDF", "#6FA8FF"],
    description: "Build confidence in computing concepts, devices, and algorithms.",
    aiPromptHint: "Blend computer basics with problem-solving scenarios.",
    topics: computerTopics,
  },
  {
    id: "global-perspectives",
    name: "Global Perspectives",
    tagline: "Viewpoints, evidence, and shared global challenges",
    icon: "earth",
    accent: ["#0F766E", "#5EEAD4"],
    description: "Explore global issues, compare viewpoints, evaluate evidence, and develop thoughtful solutions.",
    aiPromptHint: "Use age-appropriate global issues, multiple viewpoints, source evaluation, and collaborative problem solving.",
    topics: globalPerspectivesTopics,
  },
  {
    id: "history",
    name: "History",
    tagline: "People, timelines, and turning points",
    icon: "bank-outline",
    accent: ["#A65E2E", "#E6A15C"],
    description: "Study key events, leaders, empires, and lessons from the past.",
    aiPromptHint: "Use clear timelines, important figures, and cause-and-effect thinking.",
    topics: historyTopics,
  },
  {
    id: "economics",
    name: "Economics",
    tagline: "Choices, markets, and money",
    icon: "chart-line",
    accent: ["#1E9B7A", "#7BD8AE"],
    description: "Learn needs and wants, trade, saving, prices, and production.",
    aiPromptHint: "Connect economic ideas to everyday family, school, and market decisions.",
    topics: economicsTopics,
  },
  {
    id: "home-economics",
    name: "Home Economics",
    tagline: "Healthy homes, food, and daily living",
    icon: "home-heart",
    accent: ["#F28F6B", "#FFD19A"],
    description: "Learn practical living skills, nutrition, care, and wise home choices.",
    aiPromptHint: "Use practical home situations, healthy habits, and child-friendly household examples.",
    topics: homeEconomicsTopics,
  },
  {
    id: "geography",
    name: "Geography",
    tagline: "Maps, places, and environments",
    icon: "earth",
    accent: ["#2D8AC7", "#78D1F2"],
    description: "Explore landforms, weather, resources, regions, and human settlement.",
    aiPromptHint: "Use map skills, location clues, and real-world environmental examples.",
    topics: geographyTopics,
  },
  {
    id: "integrated-science",
    name: "Sciences",
    tagline: "Simple science for everyday life",
    icon: "beaker-outline",
    accent: ["#36A37C", "#99E0C5"],
    description: "Explore nature, materials, health, and the world around you through science.",
    aiPromptHint: "Keep science broad, practical, and suitable for younger learners using everyday examples.",
    topics: integratedScienceTopics,
  },
  {
    id: "government",
    name: "Government",
    tagline: "Leadership, institutions, and public life",
    icon: "account-group-outline",
    accent: ["#4C63D2", "#8EA2FF"],
    description: "Understand branches of government, constitutions, elections, and civic order.",
    aiPromptHint: "Explain government structures, rights, responsibilities, and public institutions.",
    topics: governmentTopics,
  },
  {
    id: "civic-education",
    name: "Civic Education",
    tagline: "Citizenship, values, and community",
    icon: "hand-heart-outline",
    accent: ["#D96C57", "#F6AF8D"],
    description: "Build character, social responsibility, national values, and peaceful living.",
    aiPromptHint: "Focus on citizenship, values, community service, and responsible behavior.",
    topics: civicEducationTopics,
  },
  {
    id: "phe",
    name: "Physical Health Education",
    tagline: "Fitness, safety, and active living",
    icon: "run-fast",
    accent: ["#E35D8E", "#FFB7D1"],
    description: "Build healthy habits through movement, sports, safety, and body care.",
    aiPromptHint: "Use healthy living, body care, sportsmanship, and safety examples suitable for school-age children.",
    topics: pheTopics,
  },
  {
    id: "brainteaser",
    name: "Brainteaser",
    tagline: "Words, analogies, and verbal logic",
    icon: "puzzle-outline",
    accent: ["#7C3AED", "#C4B5FD"],
    description: "Develop verbal reasoning through word relationships, analogies, classifications, letter codes, inference, and language puzzles.",
    aiPromptHint: "Treat this subject as Verbal Reasoning. Generate word analogies, classifications, odd-one-out questions, letter series, verbal codes, vocabulary relationships, sentence completion, verbal inference, and word riddles. Do not generate arithmetic, number-series, mathematics, spatial, shape, or visual-rotation questions. Every question must test language-based reasoning and have one defensible answer.",
    topics: brainteaserTopics,
  },
  {
    id: "further-mathematics",
    name: "Advanced Mathematics",
    tagline: "Advanced problem solving and abstract reasoning",
    icon: "function-variant",
    accent: ["#274690", "#6D9EEB"],
    description: "Tackle advanced algebra, trigonometry, coordinate geometry, and introductory calculus ideas.",
    aiPromptHint: "Use secondary-school further mathematics style questions with multi-step reasoning and precise notation.",
    topics: furtherMathematicsTopics,
  },
  {
    id: "commerce",
    name: "Commerce",
    tagline: "Trade, business, and practical enterprise",
    icon: "storefront-outline",
    accent: ["#0C8C66", "#6ED2A3"],
    description: "Understand trade, business organizations, payments, insurance, and everyday commercial activity.",
    aiPromptHint: "Use secondary-school commerce questions rooted in business practice, trade, and economic life.",
    topics: commerceTopics,
  },
  {
    id: "arts",
    name: "Arts",
    tagline: "Creative design and visual expression",
    icon: "palette-outline",
    accent: ["#B24C63", "#F3A5B5"],
    description: "Explore design, color, craft, and visual creativity through practical art concepts.",
    aiPromptHint: "Use junior and senior secondary visual arts questions with creativity, technique, and appreciation.",
    topics: artsTopics,
  },
  {
    id: "music",
    name: "Music",
    tagline: "Rhythm, notation, and musical expression",
    icon: "music-note-outline",
    accent: ["#6A4C93", "#B8A4F0"],
    description: "Build skill in rhythm, notation, instruments, and basic music theory.",
    aiPromptHint: "Use school-level music questions with notation, rhythm, listening, and theory concepts.",
    topics: musicTopics,
  },
  {
    id: "agricultural-science",
    name: "Agricultural Science",
    tagline: "Farming systems, crops, and livestock",
    icon: "sprout-outline",
    accent: ["#477A1E", "#9ED67A"],
    description: "Learn crop production, animal husbandry, soil science, and farm management.",
    aiPromptHint: "Use secondary-school agricultural science questions with practical farm examples and clear terminology.",
    topics: agriculturalScienceTopics,
  },
  {
    id: "literature-in-english",
    name: "Literature-in-English",
    tagline: "Poetry, prose, drama, and meaning",
    icon: "book-education-outline",
    accent: ["#7B3FA1", "#D1A6F2"],
    description: "Study poems, stories, plays, literary devices, and deeper interpretation.",
    aiPromptHint: "Use secondary-school literature questions on theme, character, genre, and literary devices.",
    topics: literatureInEnglishTopics,
  },
  {
    id: "statistics",
    name: "Statistics",
    tagline: "Data, probability, and inference",
    icon: "chart-bell-curve-cumulative",
    accent: ["#22577A", "#7DCFB6"],
    description: "Study data analysis, distributions, probability, and statistical reasoning.",
    aiPromptHint: "Use introductory university statistics questions with interpretation, calculation, and inference.",
    topics: statisticsTopics,
  },
  {
    id: "accounting",
    name: "Accounting",
    tagline: "Records, statements, and financial control",
    icon: "calculator",
    accent: ["#3A6B35", "#99C24D"],
    description: "Learn bookkeeping, financial statements, and accounting procedures.",
    aiPromptHint: "Use secondary-school or introductory university accounting questions, matching the selected grade, with journals, ledgers, statements, calculations, and realistic business context.",
    topics: accountingTopics,
  },
  {
    id: "sociology",
    name: "Sociology",
    tagline: "Society, culture, and social change",
    icon: "account-group",
    accent: ["#8C3D75", "#D08BBB"],
    description: "Explore culture, institutions, inequality, and social behavior.",
    aiPromptHint: "Use introductory sociology questions with concepts, institutions, and social interpretation.",
    topics: sociologyTopics,
  },
  {
    id: "psychology",
    name: "Psychology",
    tagline: "Mind, behavior, and human development",
    icon: "head-cog-outline",
    accent: ["#5F4B8B", "#A393EB"],
    description: "Study learning, memory, development, personality, and mental health.",
    aiPromptHint: "Use introductory psychology questions with behavior, cognition, development, and wellbeing concepts.",
    topics: psychologyTopics,
  },
  {
    id: "philosophy",
    name: "Philosophy",
    tagline: "Ideas, logic, and reflective thinking",
    icon: "lightbulb-on-outline",
    accent: ["#8E6C3A", "#E8C07D"],
    description: "Engage questions about knowledge, ethics, logic, and reality.",
    aiPromptHint: "Use introductory philosophy questions with logic, ethics, knowledge, and conceptual analysis.",
    topics: philosophyTopics,
  },
  {
    id: "communication-studies",
    name: "Communication Studies",
    tagline: "Media, messaging, and public expression",
    icon: "microphone-message",
    accent: ["#1D6F8A", "#78C6E0"],
    description: "Develop understanding of media, speech, writing, and communication systems.",
    aiPromptHint: "Use introductory communication studies questions with media, speech, writing, and audience awareness.",
    topics: communicationStudiesTopics,
  },
  {
    id: "law",
    name: "Law",
    tagline: "Rules, rights, remedies, and reasoning",
    icon: "scale-balance",
    accent: ["#2B4162", "#6B8AB7"],
    description: "Study legal systems, rights, obligations, and case-based reasoning across major branches of law.",
    aiPromptHint: "Use introductory university law questions with legal principles, issue spotting, and clear reasoning without giving real legal advice.",
    topics: lawTopics,
  },
  {
    id: "engineering",
    name: "Engineering",
    tagline: "Design, systems, and applied problem solving",
    icon: "cog-outline",
    accent: ["#465362", "#92B4D4"],
    description: "Explore major engineering branches, technical design, and applied scientific reasoning.",
    aiPromptHint: "Use introductory university engineering questions with applied reasoning, design thinking, and branch-specific fundamentals.",
    topics: engineeringTopics,
  },
  {
    id: "medicine",
    name: "Medicine",
    tagline: "Human systems, diagnosis, and care",
    icon: "stethoscope",
    accent: ["#9C2F45", "#E58A9A"],
    description: "Learn core medical sciences, clinical foundations, and patient-centered reasoning across major medical branches.",
    aiPromptHint: "Use introductory medical education questions grounded in anatomy, physiology, pathology, and clinical understanding without giving personal medical advice.",
    topics: medicineTopics,
  },
  {
    id: "management-studies",
    name: "Management Studies",
    tagline: "Leadership, strategy, and organizational performance",
    icon: "briefcase-outline",
    accent: ["#6A4E23", "#D3A65A"],
    description: "Study management principles, people, operations, strategy, and entrepreneurship in organizations.",
    aiPromptHint: "Use introductory university management questions with organizational cases, decision-making, and business analysis.",
    topics: managementStudiesTopics,
  },
];

type LocalizedSubjectCopy = {
  name: string;
  tagline: string;
  description: string;
};

const localizedSubjectCopy: Partial<Record<AppLanguage, Record<string, LocalizedSubjectCopy>>> = {
  fr: {
    arithmetic: { name: "Mathematiques", tagline: "Vitesse, precision et sens des nombres", description: "Travaille les operations, les fractions, les pourcentages et le calcul mental." },
    english: { name: "Langue anglaise", tagline: "Vocabulaire, grammaire et lecture", description: "Renforce la comprehension, la structure des phrases et la maitrise des mots." },
    physics: { name: "Physique", tagline: "Forces, energie et mouvement", description: "Explore les lois qui expliquent le mouvement, la lumiere et la matiere." },
    chemistry: { name: "Chimie", tagline: "Elements, reactions et formules", description: "Apprends les atomes, les composes, les melanges et les transformations chimiques." },
    biology: { name: "Biologie", tagline: "Systemes du vivant et etres vivants", description: "Etudie les organismes, les cellules, les ecosystemes et les systemes du corps." },
    computer: { name: "Informatique", tagline: "Culture numerique et logique", description: "Developpe ta confiance en informatique, en appareils et en algorithmes." },
    history: { name: "Histoire", tagline: "Personnes, chronologies et tournants", description: "Etudie les evenements marquants, les dirigeants, les empires et les lecons du passe." },
    economics: { name: "Economie", tagline: "Choix, marches et argent", description: "Apprends les besoins, les echanges, l'epargne, les prix et la production." },
    "home-economics": { name: "Economie domestique", tagline: "Maison saine, alimentation et vie quotidienne", description: "Apprends des competences pratiques, la nutrition, les soins et les bons choix a la maison." },
    geography: { name: "Geographie", tagline: "Cartes, lieux et environnements", description: "Explore les reliefs, le temps, les ressources, les regions et l'installation humaine." },
    "integrated-science": { name: "Sciences", tagline: "Science simple pour la vie quotidienne", description: "Explore la nature, les materiaux, la sante et le monde qui t'entoure grace a la science." },
    government: { name: "Gouvernement", tagline: "Direction, institutions et vie publique", description: "Comprends les pouvoirs publics, les constitutions, les elections et l'ordre civique." },
    "civic-education": { name: "Education civique", tagline: "Citoyennete, valeurs et communaute", description: "Developpe le caractere, la responsabilite sociale, les valeurs nationales et la paix." },
    phe: { name: "Education physique et sante", tagline: "Forme, securite et vie active", description: "Developpe de bonnes habitudes par le mouvement, le sport, la securite et le soin du corps." },
    "further-mathematics": { name: "Mathematiques approfondies", tagline: "Resolution avancee et raisonnement abstrait", description: "Travaille l'algebre avancee, la trigonometrie, la geometrie analytique et des idees initiales du calcul." },
    commerce: { name: "Commerce", tagline: "Echanges, affaires et pratique entrepreneuriale", description: "Comprends le commerce, les organisations d'entreprise, les paiements, les assurances et l'activite commerciale quotidienne." },
    arts: { name: "Arts", tagline: "Creation visuelle et expression artistique", description: "Explore le design, la couleur, l'artisanat et la creativite visuelle a travers des notions pratiques." },
    music: { name: "Musique", tagline: "Rythme, notation et expression musicale", description: "Developpe tes competences en rythme, notation, instruments et theorie musicale de base." },
    "agricultural-science": { name: "Sciences agricoles", tagline: "Agriculture, cultures et elevage", description: "Apprends la production vegetale, l'elevage, la science du sol et la gestion agricole." },
    "literature-in-english": { name: "Litterature anglaise", tagline: "Poesie, prose, theatre et sens", description: "Etudie les poemes, les histoires, les pieces, les procedes litteraires et l'interpretation approfondie." },
    statistics: { name: "Statistiques", tagline: "Donnees, probabilites et inference", description: "Etudie l'analyse des donnees, les distributions, les probabilites et le raisonnement statistique." },
    accounting: { name: "Comptabilite", tagline: "Registres, etats financiers et controle", description: "Apprends la tenue des livres, les etats financiers et les procedures comptables." },
    sociology: { name: "Sociologie", tagline: "Societe, culture et changement social", description: "Explore la culture, les institutions, les inegalites et les comportements sociaux." },
    psychology: { name: "Psychologie", tagline: "Esprit, comportement et developpement humain", description: "Etudie l'apprentissage, la memoire, le developpement, la personnalite et la sante mentale." },
    philosophy: { name: "Philosophie", tagline: "Idees, logique et reflexion", description: "Reflechis a la connaissance, a l'ethique, a la logique et a la realite." },
    "communication-studies": { name: "Sciences de la communication", tagline: "Medias, messages et expression publique", description: "Developpe une comprehension des medias, de la parole, de l'ecriture et des systemes de communication." },
    law: { name: "Droit", tagline: "Regles, droits, recours et raisonnement", description: "Etudie les systemes juridiques, les droits, les obligations et le raisonnement fonde sur les cas dans les grandes branches du droit." },
    engineering: { name: "Ingenierie", tagline: "Conception, systemes et resolution appliquee", description: "Explore les grandes branches de l'ingenierie, la conception technique et le raisonnement scientifique applique." },
    medicine: { name: "Medecine", tagline: "Systemes humains, diagnostic et soins", description: "Apprends les sciences medicales fondamentales, les bases cliniques et le raisonnement centre sur le patient." },
    "mental-mathematics": { name: "Mathematiques mentales", tagline: "Motifs quantitatifs et raisonnement numerique", description: "Developpe le raisonnement quantitatif avec les relations entre nombres, les suites, l'interpretation de donnees et les problemes logiques." },
    "global-perspectives": { name: "Perspectives mondiales", tagline: "Points de vue, preuves et defis communs", description: "Explore les enjeux mondiaux, compare les points de vue, evalue les preuves et propose des solutions reflechies." },
    brainteaser: { name: "Casse-tete", tagline: "Mots, analogies et logique verbale", description: "Developpe le raisonnement verbal avec les relations entre mots, les analogies, les classifications, les codes de lettres et les deductions." },
    "management-studies": { name: "Etudes de gestion", tagline: "Leadership, strategie et performance organisationnelle", description: "Etudie les principes de gestion, les personnes, les operations, la strategie et l'entrepreneuriat." },
  },
  es: {
    arithmetic: { name: "Matematicas", tagline: "Velocidad, precision y sentido numerico", description: "Practica operaciones, fracciones, porcentajes y calculo mental." },
    english: { name: "Lengua inglesa", tagline: "Vocabulario, gramatica y lectura", description: "Mejora la comprension, la estructura de oraciones y el dominio de palabras." },
    physics: { name: "Fisica", tagline: "Fuerzas, energia y movimiento", description: "Explora las leyes que explican el movimiento, la luz y la materia." },
    chemistry: { name: "Quimica", tagline: "Elementos, reacciones y formulas", description: "Aprende atomos, compuestos, mezclas y cambios quimicos." },
    biology: { name: "Biologia", tagline: "Sistemas de vida y seres vivos", description: "Estudia organismos, celulas, ecosistemas y sistemas del cuerpo." },
    computer: { name: "Ciencias de la computacion", tagline: "Alfabetizacion digital y logica", description: "Desarrolla confianza en conceptos informaticos, dispositivos y algoritmos." },
    history: { name: "Historia", tagline: "Personas, cronologias y momentos decisivos", description: "Estudia acontecimientos clave, lideres, imperios y lecciones del pasado." },
    economics: { name: "Economia", tagline: "Decisiones, mercados y dinero", description: "Aprende sobre necesidades, comercio, ahorro, precios y produccion." },
    "home-economics": { name: "Economia domestica", tagline: "Hogar saludable, alimentacion y vida diaria", description: "Aprende habilidades practicas, nutricion, cuidado y decisiones sabias en el hogar." },
    geography: { name: "Geografia", tagline: "Mapas, lugares y entornos", description: "Explora relieves, clima, recursos, regiones y asentamientos humanos." },
    "integrated-science": { name: "Ciencias", tagline: "Ciencia sencilla para la vida diaria", description: "Explora la naturaleza, los materiales, la salud y el mundo que te rodea por medio de la ciencia." },
    government: { name: "Gobierno", tagline: "Liderazgo, instituciones y vida publica", description: "Comprende las ramas del gobierno, las constituciones, las elecciones y el orden civico." },
    "civic-education": { name: "Educacion civica", tagline: "Ciudadania, valores y comunidad", description: "Fortalece el caracter, la responsabilidad social, los valores nacionales y la convivencia pacifica." },
    phe: { name: "Educacion fisica y salud", tagline: "Condicion fisica, seguridad y vida activa", description: "Desarrolla habitos saludables mediante el movimiento, el deporte, la seguridad y el cuidado corporal." },
    "further-mathematics": { name: "Matematicas avanzadas", tagline: "Resolucion avanzada y razonamiento abstracto", description: "Trabaja algebra avanzada, trigonometria, geometria analitica e ideas iniciales de calculo." },
    commerce: { name: "Comercio", tagline: "Intercambio, negocios y empresa practica", description: "Comprende el comercio, las organizaciones empresariales, los pagos, los seguros y la actividad comercial diaria." },
    arts: { name: "Artes", tagline: "Diseno creativo y expresion visual", description: "Explora el diseno, el color, las manualidades y la creatividad visual mediante conceptos artisticos practicos." },
    music: { name: "Musica", tagline: "Ritmo, notacion y expresion musical", description: "Desarrolla habilidades en ritmo, notacion, instrumentos y teoria musical basica." },
    "agricultural-science": { name: "Ciencias agricolas", tagline: "Agricultura, cultivos y ganaderia", description: "Aprende produccion de cultivos, ganaderia, ciencia del suelo y gestion agricola." },
    "literature-in-english": { name: "Literatura en ingles", tagline: "Poesia, prosa, teatro y significado", description: "Estudia poemas, relatos, obras, recursos literarios e interpretacion profunda." },
    statistics: { name: "Estadistica", tagline: "Datos, probabilidad e inferencia", description: "Estudia analisis de datos, distribuciones, probabilidad y razonamiento estadistico." },
    accounting: { name: "Contabilidad", tagline: "Registros, estados financieros y control", description: "Aprende teneduria, estados financieros y procedimientos contables." },
    sociology: { name: "Sociologia", tagline: "Sociedad, cultura y cambio social", description: "Explora cultura, instituciones, desigualdad y comportamiento social." },
    psychology: { name: "Psicologia", tagline: "Mente, conducta y desarrollo humano", description: "Estudia aprendizaje, memoria, desarrollo, personalidad y salud mental." },
    philosophy: { name: "Filosofia", tagline: "Ideas, logica y reflexion", description: "Reflexiona sobre conocimiento, etica, logica y realidad." },
    "communication-studies": { name: "Estudios de comunicacion", tagline: "Medios, mensajes y expresion publica", description: "Desarrolla comprension de medios, habla, escritura y sistemas de comunicacion." },
    law: { name: "Derecho", tagline: "Reglas, derechos, remedios y razonamiento", description: "Estudia sistemas juridicos, derechos, obligaciones y razonamiento basado en casos en las principales ramas del derecho." },
    engineering: { name: "Ingenieria", tagline: "Diseno, sistemas y resolucion aplicada", description: "Explora las principales ramas de la ingenieria, el diseno tecnico y el razonamiento cientifico aplicado." },
    medicine: { name: "Medicina", tagline: "Sistemas humanos, diagnostico y cuidado", description: "Aprende ciencias medicas fundamentales, bases clinicas y razonamiento centrado en el paciente." },
    "mental-mathematics": { name: "Calculo mental", tagline: "Patrones cuantitativos y razonamiento numerico", description: "Desarrolla el razonamiento cuantitativo mediante relaciones numericas, secuencias, interpretacion de datos y problemas logicos." },
    "global-perspectives": { name: "Perspectivas globales", tagline: "Puntos de vista, evidencias y desafios compartidos", description: "Explora problemas globales, compara puntos de vista, evalua evidencias y desarrolla soluciones reflexivas." },
    brainteaser: { name: "Acertijos", tagline: "Palabras, analogias y logica verbal", description: "Desarrolla el razonamiento verbal mediante relaciones de palabras, analogias, clasificaciones, codigos de letras e inferencias." },
    "management-studies": { name: "Estudios de gestion", tagline: "Liderazgo, estrategia y rendimiento organizacional", description: "Estudia principios de gestion, personas, operaciones, estrategia y emprendimiento." },
  },
  pt: {
    arithmetic: { name: "Matematica", tagline: "Velocidade, precisao e sentido numerico", description: "Pratique operacoes, fracoes, percentagens e calculo mental." },
    english: { name: "Lingua inglesa", tagline: "Vocabulario, gramatica e leitura", description: "Fortalece a compreensao, a estrutura das frases e o dominio das palavras." },
    physics: { name: "Fisica", tagline: "Forcas, energia e movimento", description: "Explora as leis que explicam o movimento, a luz e a materia." },
    chemistry: { name: "Quimica", tagline: "Elementos, reacoes e formulas", description: "Aprende atomos, compostos, misturas e mudancas quimicas." },
    biology: { name: "Biologia", tagline: "Sistemas de vida e seres vivos", description: "Estuda organismos, celulas, ecossistemas e sistemas do corpo." },
    computer: { name: "Ciencia da computacao", tagline: "Literacia digital e logica", description: "Desenvolve confianca em conceitos de computacao, dispositivos e algoritmos." },
    history: { name: "Historia", tagline: "Pessoas, cronologias e momentos decisivos", description: "Estuda eventos importantes, lideres, imperios e licoes do passado." },
    economics: { name: "Economia", tagline: "Escolhas, mercados e dinheiro", description: "Aprende sobre necessidades, comercio, poupanca, precos e producao." },
    "home-economics": { name: "Economia domestica", tagline: "Lar saudavel, alimentacao e vida diaria", description: "Aprende competencias praticas, nutricao, cuidado e escolhas sabias para o lar." },
    geography: { name: "Geografia", tagline: "Mapas, lugares e ambientes", description: "Explora relevos, clima, recursos, regioes e povoamento humano." },
    "integrated-science": { name: "Ciencias", tagline: "Ciencia simples para a vida diaria", description: "Explora a natureza, os materiais, a saude e o mundo a tua volta atraves da ciencia." },
    government: { name: "Governo", tagline: "Lideranca, instituicoes e vida publica", description: "Compreende os ramos do governo, as constituicoes, as eleicoes e a ordem civica." },
    "civic-education": { name: "Educacao civica", tagline: "Cidadania, valores e comunidade", description: "Fortalece o carater, a responsabilidade social, os valores nacionais e a convivencia pacifica." },
    phe: { name: "Educacao fisica e saude", tagline: "Forma fisica, seguranca e vida ativa", description: "Desenvolve habitos saudaveis por meio do movimento, do desporto, da seguranca e do cuidado do corpo." },
    "further-mathematics": { name: "Matematica avancada", tagline: "Resolucao avancada e raciocinio abstrato", description: "Trabalha algebra avancada, trigonometria, geometria analitica e ideias iniciais de calculo." },
    commerce: { name: "Comercio", tagline: "Troca, negocios e pratica empresarial", description: "Compreende o comercio, as organizacoes empresariais, os pagamentos, os seguros e a atividade comercial do dia a dia." },
    arts: { name: "Artes", tagline: "Design criativo e expressao visual", description: "Explora o design, a cor, o artesanato e a criatividade visual atraves de conceitos artisticos praticos." },
    music: { name: "Musica", tagline: "Ritmo, notacao e expressao musical", description: "Desenvolve competencias em ritmo, notacao, instrumentos e teoria musical basica." },
    "agricultural-science": { name: "Ciencias agricolas", tagline: "Agricultura, culturas e pecuaria", description: "Aprende producao vegetal, criacao animal, ciencia do solo e gestao agricola." },
    "literature-in-english": { name: "Literatura em ingles", tagline: "Poesia, prosa, drama e significado", description: "Estuda poemas, historias, pecas, recursos literarios e interpretacao aprofundada." },
    statistics: { name: "Estatistica", tagline: "Dados, probabilidade e inferencia", description: "Estuda analise de dados, distribuicoes, probabilidade e raciocinio estatistico." },
    accounting: { name: "Contabilidade", tagline: "Registos, demonstracoes e controlo financeiro", description: "Aprende escrituracao, demonstracoes financeiras e procedimentos contabilisticos." },
    sociology: { name: "Sociologia", tagline: "Sociedade, cultura e mudanca social", description: "Explora cultura, instituicoes, desigualdade e comportamento social." },
    psychology: { name: "Psicologia", tagline: "Mente, comportamento e desenvolvimento humano", description: "Estuda aprendizagem, memoria, desenvolvimento, personalidade e saude mental." },
    philosophy: { name: "Filosofia", tagline: "Ideias, logica e reflexao", description: "Reflete sobre conhecimento, etica, logica e realidade." },
    "communication-studies": { name: "Estudos da comunicacao", tagline: "Media, mensagens e expressao publica", description: "Desenvolve compreensao sobre media, fala, escrita e sistemas de comunicacao." },
    law: { name: "Direito", tagline: "Regras, direitos, recursos e raciocinio", description: "Estuda sistemas juridicos, direitos, obrigacoes e raciocinio baseado em casos nas principais areas do direito." },
    engineering: { name: "Engenharia", tagline: "Projeto, sistemas e resolucao aplicada", description: "Explora os principais ramos da engenharia, o design tecnico e o raciocinio cientifico aplicado." },
    medicine: { name: "Medicina", tagline: "Sistemas humanos, diagnostico e cuidado", description: "Aprende ciencias medicas fundamentais, bases clinicas e raciocinio centrado no paciente." },
    "mental-mathematics": { name: "Calculo mental", tagline: "Padroes quantitativos e raciocinio numerico", description: "Desenvolve o raciocinio quantitativo com relacoes numericas, sequencias, interpretacao de dados e problemas logicos." },
    "global-perspectives": { name: "Perspetivas globais", tagline: "Pontos de vista, evidencias e desafios partilhados", description: "Explora questoes globais, compara pontos de vista, avalia evidencias e desenvolve solucoes ponderadas." },
    brainteaser: { name: "Quebra-cabecas", tagline: "Palavras, analogias e logica verbal", description: "Desenvolve o raciocinio verbal com relacoes entre palavras, analogias, classificacoes, codigos de letras e inferencias." },
    "management-studies": { name: "Estudos de gestao", tagline: "Lideranca, estrategia e desempenho organizacional", description: "Estuda principios de gestao, pessoas, operacoes, estrategia e empreendedorismo." },
  },
  sw: {
    arithmetic: { name: "Hisabati", tagline: "Kasi, usahihi na hisia za namba", description: "Fanya mazoezi ya operesheni, sehemu, asilimia na hesabu ya haraka akilini." },
    english: { name: "Lugha ya Kiingereza", tagline: "Msamiati, sarufi na usomaji", description: "Boresha ufahamu, muundo wa sentensi na matumizi ya maneno." },
    physics: { name: "Fizikia", tagline: "Nguvu, nishati na mwendo", description: "Chunguza sheria zinazoeleza mwendo, mwanga na maada." },
    chemistry: { name: "Kemia", tagline: "Vipengele, miitikio na fomula", description: "Jifunze atomi, michanganyiko, mchanganyiko wa dutu na mabadiliko ya kemikali." },
    biology: { name: "Biolojia", tagline: "Mifumo ya uhai na viumbe hai", description: "Jifunze viumbe, seli, mifumo ya ikolojia na mifumo ya mwili." },
    computer: { name: "Sayansi ya Kompyuta", tagline: "Uelewa wa kidijitali na mantiki", description: "Jenga ujasiri katika dhana za kompyuta, vifaa na algoriti." },
    history: { name: "Historia", tagline: "Watu, ratiba za matukio na nyakati za mabadiliko", description: "Jifunze matukio muhimu, viongozi, falme na mafunzo kutoka zamani." },
    economics: { name: "Uchumi", tagline: "Maamuzi, masoko na fedha", description: "Jifunze mahitaji, biashara, akiba, bei na uzalishaji." },
    "home-economics": { name: "Sayansi ya nyumbani", tagline: "Nyumba yenye afya, lishe na maisha ya kila siku", description: "Jifunze stadi za maisha, lishe, uangalizi na maamuzi bora ya nyumbani." },
    geography: { name: "Jiografia", tagline: "Ramani, maeneo na mazingira", description: "Chunguza maumbo ya ardhi, hali ya hewa, rasilimali, kanda na makazi ya watu." },
    "integrated-science": { name: "Sayansi", tagline: "Sayansi rahisi kwa maisha ya kila siku", description: "Chunguza asili, vifaa, afya na dunia inayokuzunguka kupitia sayansi." },
    government: { name: "Serikali", tagline: "Uongozi, taasisi na maisha ya umma", description: "Elewa mihimili ya serikali, katiba, uchaguzi na utaratibu wa kiraia." },
    "civic-education": { name: "Elimu ya uraia", tagline: "Uraia, maadili na jamii", description: "Jenga tabia, uwajibikaji wa kijamii, maadili ya kitaifa na kuishi kwa amani." },
    phe: { name: "Elimu ya afya na michezo", tagline: "Utimamu, usalama na maisha hai", description: "Jenga tabia za afya kupitia harakati, michezo, usalama na utunzaji wa mwili." },
    "further-mathematics": { name: "Hisabati ya juu", tagline: "Utatuzi wa juu na fikra za kubuni", description: "Jifunze aljebra ya juu, trigonometria, jiometria ya analitiki na mawazo ya awali ya kalkulas." },
    commerce: { name: "Biashara", tagline: "Ubadilishanaji, biashara na ujasiriamali wa vitendo", description: "Elewa biashara, mashirika ya biashara, malipo, bima na shughuli za kibiashara za kila siku." },
    arts: { name: "Sanaa", tagline: "Ubunifu wa kuona na maonyesho ya kisanii", description: "Chunguza usanifu, rangi, kazi za mikono na ubunifu wa kuona kupitia dhana za vitendo." },
    music: { name: "Muziki", tagline: "Mdundo, noti na maonyesho ya kimuziki", description: "Jenga stadi katika mdundo, uandishi wa noti, ala na nadharia ya msingi ya muziki." },
    "agricultural-science": { name: "Sayansi ya kilimo", tagline: "Kilimo, mazao na mifugo", description: "Jifunze uzalishaji wa mazao, ufugaji, sayansi ya udongo na usimamizi wa shamba." },
    "literature-in-english": { name: "Fasihi ya Kiingereza", tagline: "Ushairi, nathari, tamthilia na maana", description: "Jifunze mashairi, hadithi, tamthilia, mbinu za kifasihi na tafsiri ya kina." },
    statistics: { name: "Takwimu", tagline: "Data, uwezekano na hitimisho", description: "Jifunze uchambuzi wa data, usambazaji, uwezekano na hoja za kitakwimu." },
    accounting: { name: "Uhasibu", tagline: "Rekodi, taarifa za fedha na udhibiti", description: "Jifunze uandishi wa hesabu, taarifa za fedha na taratibu za uhasibu." },
    sociology: { name: "Sosholojia", tagline: "Jamii, utamaduni na mabadiliko ya kijamii", description: "Chunguza utamaduni, taasisi, ukosefu wa usawa na tabia ya kijamii." },
    psychology: { name: "Saikolojia", tagline: "Akili, tabia na maendeleo ya binadamu", description: "Jifunze kujifunza, kumbukumbu, maendeleo, utu na afya ya akili." },
    philosophy: { name: "Falsafa", tagline: "Mawazo, mantiki na tafakari", description: "Tafakari juu ya maarifa, maadili, mantiki na uhalisia." },
    "communication-studies": { name: "Masomo ya mawasiliano", tagline: "Vyombo vya habari, ujumbe na maonyesho ya umma", description: "Jenga uelewa wa vyombo vya habari, usemi, uandishi na mifumo ya mawasiliano." },
    law: { name: "Sheria", tagline: "Kanuni, haki, tiba na hoja", description: "Jifunze mifumo ya sheria, haki, wajibu na hoja za kesi katika matawi makuu ya sheria." },
    engineering: { name: "Uhandisi", tagline: "Ubunifu, mifumo na utatuzi wa matumizi", description: "Chunguza matawi makuu ya uhandisi, usanifu wa kiufundi na fikra za kisayansi za matumizi." },
    medicine: { name: "Tiba", tagline: "Mifumo ya mwili, utambuzi na huduma", description: "Jifunze sayansi za msingi za tiba, misingi ya kliniki na hoja zinazomweka mgonjwa katikati." },
    "mental-mathematics": { name: "Hesabu ya akili", tagline: "Mifumo ya kiasi na hoja za namba", description: "Jenga hoja za kiasi kupitia mahusiano ya namba, mfuatano, uchambuzi wa data na matatizo ya kimantiki." },
    "global-perspectives": { name: "Mitazamo ya kimataifa", tagline: "Mitazamo, ushahidi na changamoto za pamoja", description: "Chunguza masuala ya dunia, linganisha mitazamo, tathmini ushahidi na unda suluhisho zenye kufikiriwa." },
    brainteaser: { name: "Vitendawili", tagline: "Maneno, analojia na mantiki ya lugha", description: "Jenga hoja za lugha kupitia mahusiano ya maneno, analojia, uainishaji, misimbo ya herufi na hitimisho." },
    "management-studies": { name: "Masomo ya usimamizi", tagline: "Uongozi, mkakati na utendaji wa shirika", description: "Jifunze kanuni za usimamizi, watu, operesheni, mkakati na ujasiriamali." },
  },
  de: {
    arithmetic: { name: "Mathematik", tagline: "Tempo, Genauigkeit und Zahlensinn", description: "Übe Rechenoperationen, Brüche, Prozente und Kopfrechnen." },
    english: { name: "Englische Sprache", tagline: "Wortschatz, Grammatik und Lesen", description: "Stärke Textverständnis, Satzbau und Sprachsicherheit." },
    physics: { name: "Physik", tagline: "Kräfte, Energie und Bewegung", description: "Erkunde Gesetze zu Bewegung, Licht und Materie." },
    chemistry: { name: "Chemie", tagline: "Elemente, Reaktionen und Formeln", description: "Lerne Atome, Verbindungen, Gemische und chemische Veränderungen kennen." },
    biology: { name: "Biologie", tagline: "Lebenssysteme und Lebewesen", description: "Untersuche Organismen, Zellen, Ökosysteme und Körpersysteme." },
    computer: { name: "Informatik", tagline: "Digitale Kompetenz und Logik", description: "Baue Sicherheit in Computerkonzepten, Geräten und Algorithmen auf." },
    history: { name: "Geschichte", tagline: "Menschen, Zeitlinien und Wendepunkte", description: "Lerne wichtige Ereignisse, Führungsfiguren, Reiche und Lehren aus der Vergangenheit." },
    economics: { name: "Wirtschaft", tagline: "Entscheidungen, Märkte und Geld", description: "Lerne Bedürfnisse, Handel, Sparen, Preise und Produktion kennen." },
    "home-economics": { name: "Hauswirtschaft", tagline: "Gesundes Zuhause, Ernährung und Alltag", description: "Lerne praktische Alltagsfähigkeiten, Ernährung, Fürsorge und kluge Entscheidungen im Haushalt." },
    geography: { name: "Geographie", tagline: "Karten, Orte und Umwelten", description: "Erkunde Landschaftsformen, Wetter, Ressourcen, Regionen und Siedlungen." },
    "integrated-science": { name: "Naturwissenschaften", tagline: "Einfache Wissenschaft für den Alltag", description: "Entdecke Natur, Materialien, Gesundheit und die Welt um dich herum durch Wissenschaft." },
    government: { name: "Politik", tagline: "Führung, Institutionen und öffentliches Leben", description: "Verstehe Staatsgewalten, Verfassungen, Wahlen und gesellschaftliche Ordnung." },
    "civic-education": { name: "Bürgerkunde", tagline: "Bürgersinn, Werte und Gemeinschaft", description: "Stärke Charakter, soziale Verantwortung, nationale Werte und friedliches Zusammenleben." },
    phe: { name: "Sport und Gesundheit", tagline: "Fitness, Sicherheit und aktives Leben", description: "Entwickle gesunde Gewohnheiten durch Bewegung, Sport, Sicherheit und Körperpflege." },
    "further-mathematics": { name: "Höhere Mathematik", tagline: "Fortgeschrittenes Problemlösen und abstraktes Denken", description: "Bearbeite fortgeschrittene Algebra, Trigonometrie, analytische Geometrie und erste Ideen der Analysis." },
    commerce: { name: "Handel", tagline: "Wirtschaft, Unternehmen und praktische Unternehmenskunde", description: "Verstehe Handel, Unternehmensformen, Zahlungen, Versicherungen und wirtschaftliche Aktivitäten des Alltags." },
    arts: { name: "Kunst", tagline: "Kreatives Design und visueller Ausdruck", description: "Erkunde Gestaltung, Farbe, Handwerk und visuelle Kreativität durch praktische Kunstkonzepte." },
    music: { name: "Musik", tagline: "Rhythmus, Notation und musikalischer Ausdruck", description: "Baue Fähigkeiten in Rhythmus, Notenschrift, Instrumenten und grundlegender Musiktheorie auf." },
    "agricultural-science": { name: "Agrarwissenschaft", tagline: "Landwirtschaft, Pflanzenbau und Tierhaltung", description: "Lerne Pflanzenproduktion, Tierhaltung, Bodenkunde und Betriebsführung im Agrarbereich." },
    "literature-in-english": { name: "Englische Literatur", tagline: "Lyrik, Prosa, Drama und Bedeutung", description: "Untersuche Gedichte, Geschichten, Dramen, Stilmittel und tiefere Interpretation." },
    statistics: { name: "Statistik", tagline: "Daten, Wahrscheinlichkeit und Schlussfolgerung", description: "Lerne Datenanalyse, Verteilungen, Wahrscheinlichkeit und statistisches Denken." },
    accounting: { name: "Rechnungswesen", tagline: "Buchführung, Abschlüsse und finanzielle Kontrolle", description: "Lerne Buchführung, Finanzberichte und Verfahren des Rechnungswesens." },
    sociology: { name: "Soziologie", tagline: "Gesellschaft, Kultur und sozialer Wandel", description: "Erkunde Kultur, Institutionen, Ungleichheit und soziales Verhalten." },
    psychology: { name: "Psychologie", tagline: "Geist, Verhalten und menschliche Entwicklung", description: "Lerne über Lernen, Gedächtnis, Entwicklung, Persönlichkeit und mentale Gesundheit." },
    philosophy: { name: "Philosophie", tagline: "Ideen, Logik und reflektiertes Denken", description: "Beschäftige dich mit Fragen zu Wissen, Ethik, Logik und Wirklichkeit." },
    "communication-studies": { name: "Kommunikationswissenschaft", tagline: "Medien, Botschaften und öffentlicher Ausdruck", description: "Entwickle Verständnis für Medien, Sprache, Schreiben und Kommunikationssysteme." },
    law: { name: "Rechtswissenschaft", tagline: "Regeln, Rechte, Rechtsmittel und Argumentation", description: "Studiere Rechtssysteme, Rechte, Pflichten und fallbezogenes Denken in den Hauptbereichen des Rechts." },
    engineering: { name: "Ingenieurwesen", tagline: "Entwurf, Systeme und angewandtes Problemlösen", description: "Erkunde große Ingenieursdisziplinen, technisches Design und angewandtes wissenschaftliches Denken." },
    medicine: { name: "Medizin", tagline: "Menschliche Systeme, Diagnose und Versorgung", description: "Lerne zentrale medizinische Grundlagen, klinische Basisfächer und patientenorientiertes Denken über wichtige Fachgebiete hinweg." },
    "mental-mathematics": { name: "Kopfrechnen", tagline: "Quantitative Muster und Zahlenlogik", description: "Entwickle quantitatives Denken mit Zahlenbeziehungen, Folgen, Datenauswertung und logischen Sachaufgaben." },
    "global-perspectives": { name: "Globale Perspektiven", tagline: "Sichtweisen, Belege und gemeinsame globale Herausforderungen", description: "Untersuche globale Themen, vergleiche Sichtweisen, bewerte Belege und entwickle durchdachte Lösungen." },
    brainteaser: { name: "Denksportaufgaben", tagline: "Wörter, Analogien und verbale Logik", description: "Entwickle verbales Denken mit Wortbeziehungen, Analogien, Klassifikationen, Buchstabencodes und Schlussfolgerungen." },
    "management-studies": { name: "Management", tagline: "Führung, Strategie und Organisationsleistung", description: "Lerne Managementprinzipien, Menschenführung, Prozesse, Strategie und Unternehmertum in Organisationen." },
  },
  zh: {
    arithmetic: { name: "数学", tagline: "速度、准确与数感", description: "练习运算、分数、百分比和心算。" },
    english: { name: "英语", tagline: "词汇、语法与阅读", description: "提升阅读理解、句子结构和词汇能力。" },
    physics: { name: "物理", tagline: "力、能量与运动", description: "探索支配运动、光和物质的规律。" },
    chemistry: { name: "化学", tagline: "元素、反应与公式", description: "学习原子、化合物、混合物和化学变化。" },
    biology: { name: "生物", tagline: "生命系统与生物体", description: "学习生物体、细胞、生态系统和人体系统。" },
    computer: { name: "计算机科学", tagline: "数字素养与逻辑", description: "建立对计算机概念、设备和算法的信心。" },
    history: { name: "历史", tagline: "人物、时间线与转折点", description: "学习重要事件、领袖、帝国以及历史带来的启示。" },
    economics: { name: "经济学", tagline: "选择、市场与金钱", description: "学习需求、贸易、储蓄、价格和生产。" },
    "home-economics": { name: "家政", tagline: "健康家庭、饮食与日常生活", description: "学习实用生活技能、营养、照护和明智的家庭选择。" },
    geography: { name: "地理", tagline: "地图、地点与环境", description: "探索地貌、天气、资源、区域和人类聚居。" },
    "integrated-science": { name: "科学", tagline: "面向生活的基础科学", description: "通过科学探索自然、材料、健康和你周围的世界。" },
    government: { name: "政府", tagline: "治理、机构与公共生活", description: "理解政府分支、宪法、选举和公共秩序。" },
    "civic-education": { name: "公民教育", tagline: "公民意识、价值与社区", description: "培养品格、社会责任、国家价值观和和平相处能力。" },
    phe: { name: "体育与健康教育", tagline: "体能、安全与积极生活", description: "通过运动、体育、安全和身体护理建立健康习惯。" },
    "further-mathematics": { name: "高等数学基础", tagline: "高级解题与抽象思维", description: "学习更高阶的代数、三角、解析几何和微积分入门思想。" },
    commerce: { name: "商业", tagline: "贸易、企业与实用经营", description: "理解贸易、企业组织、支付、保险和日常商业活动。" },
    arts: { name: "艺术", tagline: "创意设计与视觉表达", description: "通过实践艺术概念探索设计、色彩、手工和视觉创造力。" },
    music: { name: "音乐", tagline: "节奏、记谱与音乐表达", description: "提升节奏、乐谱、乐器和基础乐理技能。" },
    "agricultural-science": { name: "农业科学", tagline: "农业体系、作物与畜牧", description: "学习作物生产、畜牧、土壤科学和农场管理。" },
    "literature-in-english": { name: "英语文学", tagline: "诗歌、散文、戏剧与意义", description: "学习诗歌、故事、戏剧、文学手法和更深层的解读。" },
    statistics: { name: "统计学", tagline: "数据、概率与推断", description: "学习数据分析、分布、概率和统计推理。" },
    accounting: { name: "会计", tagline: "账务、报表与财务控制", description: "学习记账、财务报表和会计程序。" },
    sociology: { name: "社会学", tagline: "社会、文化与社会变迁", description: "探索文化、制度、不平等和社会行为。" },
    psychology: { name: "心理学", tagline: "心智、行为与人类发展", description: "学习学习过程、记忆、发展、人格和心理健康。" },
    philosophy: { name: "哲学", tagline: "思想、逻辑与反思", description: "思考有关知识、伦理、逻辑和现实的问题。" },
    "communication-studies": { name: "传播学", tagline: "媒体、信息与公共表达", description: "培养对媒体、演讲、写作和传播系统的理解。" },
    law: { name: "法学", tagline: "规则、权利、救济与推理", description: "学习法律体系、权利、义务以及各主要法学分支中的案例推理。" },
    engineering: { name: "工程学", tagline: "设计、系统与应用型解题", description: "探索主要工程分支、技术设计和应用科学推理。" },
    medicine: { name: "医学", tagline: "人体系统、诊断与照护", description: "学习核心医学科学、临床基础以及以患者为中心的推理。" },
    "mental-mathematics": { name: "心算", tagline: "数量规律与数字推理", description: "通过数字关系、数列、数据解读和逻辑应用题培养数量推理能力。" },
    "global-perspectives": { name: "全球视野", tagline: "观点、证据与共同的全球挑战", description: "探索全球问题，比较不同观点，评估证据并提出深思熟虑的解决方案。" },
    brainteaser: { name: "益智谜题", tagline: "词语、类比与语言逻辑", description: "通过词语关系、类比、分类、字母编码和推断培养语言推理能力。" },
    "management-studies": { name: "管理学", tagline: "领导力、战略与组织绩效", description: "学习管理原则、人员管理、运营、战略与创业。" },
  },
  ar: {
    arithmetic: { name: "الرياضيات", tagline: "السرعة والدقة والحس العددي", description: "تدرّب على العمليات، والكسور، والنسب المئوية، والحساب الذهني." },
    english: { name: "اللغة الإنجليزية", tagline: "المفردات والقواعد والقراءة", description: "طوّر الفهم القرائي وبناء الجملة والقوة اللغوية." },
    physics: { name: "الفيزياء", tagline: "القوى والطاقة والحركة", description: "استكشف القوانين التي تحكم الحركة والضوء والمادة." },
    chemistry: { name: "الكيمياء", tagline: "العناصر والتفاعلات والصيغ", description: "تعلّم الذرات والمركبات والمخاليط والتغيرات الكيميائية." },
    biology: { name: "الأحياء", tagline: "أنظمة الحياة والكائنات الحية", description: "ادرس الكائنات الحية والخلايا والأنظمة البيئية وأجهزة الجسم." },
    computer: { name: "علوم الحاسوب", tagline: "المعرفة الرقمية والمنطق", description: "ابنِ ثقة في مفاهيم الحاسوب والأجهزة والخوارزميات." },
    history: { name: "التاريخ", tagline: "الأشخاص والخطوط الزمنية والتحولات", description: "ادرس الأحداث المهمة والقادة والإمبراطوريات والدروس المستفادة من الماضي." },
    economics: { name: "الاقتصاد", tagline: "الاختيارات والأسواق والمال", description: "تعلّم الاحتياجات والرغبات والتجارة والادخار والأسعار والإنتاج." },
    "home-economics": { name: "الاقتصاد المنزلي", tagline: "منزل صحي وغذاء وحياة يومية", description: "تعلّم مهارات الحياة العملية، والتغذية، والرعاية، والاختيارات المنزلية الحكيمة." },
    geography: { name: "الجغرافيا", tagline: "الخرائط والأماكن والبيئات", description: "استكشف التضاريس والطقس والموارد والأقاليم والاستيطان البشري." },
    "integrated-science": { name: "العلوم", tagline: "علم بسيط للحياة اليومية", description: "استكشف الطبيعة والمواد والصحة والعالم من حولك من خلال العلم." },
    government: { name: "الحكومة", tagline: "القيادة والمؤسسات والحياة العامة", description: "افهم فروع الحكومة والدساتير والانتخابات والنظام المدني." },
    "civic-education": { name: "التربية المدنية", tagline: "المواطنة والقيم والمجتمع", description: "ابنِ الشخصية والمسؤولية الاجتماعية والقيم الوطنية والعيش السلمي." },
    phe: { name: "التربية البدنية والصحية", tagline: "اللياقة والسلامة والحياة النشطة", description: "كوّن عادات صحية من خلال الحركة والرياضة والسلامة والعناية بالجسم." },
    "further-mathematics": { name: "الرياضيات المتقدمة", tagline: "حل متقدم للمشكلات وتفكير تجريدي", description: "تعلّم الجبر المتقدم، والمثلثات، والهندسة التحليلية، وأفكاراً تمهيدية في التفاضل والتكامل." },
    commerce: { name: "التجارة", tagline: "التبادل والأعمال والمشروعات العملية", description: "افهم التجارة، وأنواع الأعمال، ووسائل الدفع، والتأمين، والنشاط التجاري اليومي." },
    arts: { name: "الفنون", tagline: "التصميم الإبداعي والتعبير البصري", description: "استكشف التصميم واللون والحِرف والإبداع البصري من خلال مفاهيم فنية عملية." },
    music: { name: "الموسيقى", tagline: "الإيقاع والتدوين والتعبير الموسيقي", description: "طوّر مهاراتك في الإيقاع، والتدوين الموسيقي، والآلات، وأساسيات النظرية الموسيقية." },
    "agricultural-science": { name: "العلوم الزراعية", tagline: "الزراعة والمحاصيل والثروة الحيوانية", description: "تعلّم إنتاج المحاصيل، وتربية الحيوانات، وعلوم التربة، وإدارة المزارع." },
    "literature-in-english": { name: "الأدب الإنجليزي", tagline: "الشعر والنثر والمسرح والمعنى", description: "ادرس القصائد والقصص والمسرحيات والأساليب الأدبية والتفسير العميق." },
    statistics: { name: "الإحصاء", tagline: "البيانات والاحتمالات والاستدلال", description: "ادرس تحليل البيانات، والتوزيعات، والاحتمالات، والتفكير الإحصائي." },
    accounting: { name: "المحاسبة", tagline: "السجلات والقوائم والرقابة المالية", description: "تعلّم مسك الدفاتر، والقوائم المالية، وإجراءات المحاسبة." },
    sociology: { name: "علم الاجتماع", tagline: "المجتمع والثقافة والتغير الاجتماعي", description: "استكشف الثقافة والمؤسسات وعدم المساواة والسلوك الاجتماعي." },
    psychology: { name: "علم النفس", tagline: "العقل والسلوك والتطور الإنساني", description: "ادرس التعلم، والذاكرة، والنمو، والشخصية، والصحة النفسية." },
    philosophy: { name: "الفلسفة", tagline: "الأفكار والمنطق والتفكير التأملي", description: "تأمل أسئلة المعرفة والأخلاق والمنطق والواقع." },
    "communication-studies": { name: "دراسات الاتصال", tagline: "الإعلام والرسائل والتعبير العام", description: "طوّر فهماً للإعلام، والخطاب، والكتابة، وأنظمة الاتصال." },
    law: { name: "القانون", tagline: "القواعد والحقوق والإنصاف والاستدلال", description: "ادرس الأنظمة القانونية، والحقوق، والالتزامات، والاستدلال القائم على القضايا عبر فروع القانون." },
    engineering: { name: "الهندسة", tagline: "التصميم والأنظمة وحل المشكلات التطبيقية", description: "استكشف فروع الهندسة الرئيسية، والتصميم التقني، والتفكير العلمي التطبيقي." },
    medicine: { name: "الطب", tagline: "أنظمة الجسم والتشخيص والرعاية", description: "تعلّم العلوم الطبية الأساسية، والأسس السريرية، والتفكير المتمركز حول المريض." },
    "mental-mathematics": { name: "الحساب الذهني", tagline: "الأنماط الكمية والاستدلال العددي", description: "طوّر الاستدلال الكمي من خلال العلاقات العددية والمتتاليات وتفسير البيانات والمسائل المنطقية." },
    "global-perspectives": { name: "منظورات عالمية", tagline: "وجهات النظر والأدلة والتحديات العالمية المشتركة", description: "استكشف القضايا العالمية، وقارن وجهات النظر، وقيّم الأدلة، وطوّر حلولاً مدروسة." },
    brainteaser: { name: "ألغاز ذهنية", tagline: "الكلمات والتناظر والمنطق اللفظي", description: "طوّر الاستدلال اللفظي من خلال علاقات الكلمات والتناظر والتصنيف ورموز الحروف والاستنتاج." },
    "management-studies": { name: "دراسات الإدارة", tagline: "القيادة والاستراتيجية والأداء المؤسسي", description: "ادرس مبادئ الإدارة، وإدارة الأفراد، والعمليات، والاستراتيجية، وريادة الأعمال." },
  },
};

const topicTokenTranslations: Partial<Record<AppLanguage, Record<string, string>>> = {
  de: {
    addition: "Addition",
    subtraction: "Subtraktion",
    multiplication: "Multiplikation",
    division: "Division",
    fractions: "Bruche",
    decimals: "Dezimalzahlen",
    percentages: "Prozentsatze",
    measurement: "Messen",
    money: "Geld",
    time: "Zeit",
    patterns: "Muster",
    sequences: "Folgen",
    place: "Stellen",
    value: "Wert",
    rounding: "Runden",
    shapes: "Formen",
    geometry: "Geometrie",
    grammar: "Grammatik",
    vocabulary: "Wortschatz",
    reading: "Lesen",
    comprehension: "Verstehen",
    writing: "Schreiben",
    sentence: "Satz",
    structure: "Struktur",
    figures: "Sprachbilder",
    speech: "Sprache",
    literature: "Literatur",
    oral: "Mundlich",
    english: "Englisch",
    summary: "Zusammenfassung",
    skills: "Fahigkeiten",
    motion: "Bewegung",
    forces: "Krafte",
    energy: "Energie",
    work: "Arbeit",
    power: "Leistung",
    light: "Licht",
    sound: "Schall",
    electricity: "Elektrizitat",
    magnetism: "Magnetismus",
    matter: "Materie",
    heat: "Warme",
    waves: "Wellen",
    optics: "Optik",
    electronics: "Elektronik",
    chemistry: "Chemie",
    biology: "Biologie",
    computer: "Computer",
    history: "Geschichte",
    economics: "Wirtschaft",
    geography: "Geografie",
    government: "Politik",
    health: "Gesundheit",
    law: "Recht",
    engineering: "Ingenieurwesen",
    medicine: "Medizin",
    management: "Management",
    communication: "Kommunikation",
  },
  fr: {
    addition: "Addition",
    subtraction: "Soustraction",
    multiplication: "Multiplication",
    division: "Division",
    fractions: "Fractions",
    decimals: "Decimaux",
    percentages: "Pourcentages",
    measurement: "Mesure",
    money: "Argent",
    time: "Temps",
    patterns: "Motifs",
    sequences: "Suites",
    place: "Valeur",
    value: "de position",
    rounding: "Arrondi",
    shapes: "Formes",
    geometry: "Geometrie",
    grammar: "Grammaire",
    vocabulary: "Vocabulaire",
    reading: "Lecture",
    comprehension: "Comprehension",
    writing: "Ecriture",
    sentence: "Phrase",
    structure: "Structure",
    figures: "Figures",
    speech: "de style",
    literature: "Litterature",
    oral: "Oral",
    english: "Anglais",
    summary: "Resume",
    skills: "Competences",
    motion: "Mouvement",
    forces: "Forces",
    energy: "Energie",
    work: "Travail",
    power: "Puissance",
    light: "Lumiere",
    sound: "Son",
    electricity: "Electricite",
    magnetism: "Magnetisme",
    matter: "Matiere",
    heat: "Chaleur",
    waves: "Ondes",
    optics: "Optique",
    electronics: "Electronique",
    chemistry: "Chimie",
    biology: "Biologie",
    computer: "Informatique",
    history: "Histoire",
    economics: "Economie",
    geography: "Geographie",
    government: "Gouvernement",
    health: "Sante",
    law: "Droit",
    engineering: "Ingenierie",
    medicine: "Medecine",
    management: "Gestion",
    communication: "Communication",
  },
  es: {
    addition: "Suma",
    subtraction: "Resta",
    multiplication: "Multiplicacion",
    division: "Division",
    fractions: "Fracciones",
    decimals: "Decimales",
    percentages: "Porcentajes",
    measurement: "Medicion",
    money: "Dinero",
    time: "Tiempo",
    patterns: "Patrones",
    sequences: "Secuencias",
    place: "Valor",
    value: "posicional",
    rounding: "Redondeo",
    shapes: "Formas",
    geometry: "Geometria",
    grammar: "Gramatica",
    vocabulary: "Vocabulario",
    reading: "Lectura",
    comprehension: "comprensiva",
    writing: "Escritura",
    sentence: "Oracion",
    structure: "estructura",
    figures: "Figuras",
    speech: "retoricas",
    literature: "Literatura",
    oral: "Oral",
    english: "Ingles",
    summary: "Resumen",
    skills: "destrezas",
    motion: "Movimiento",
    forces: "Fuerzas",
    energy: "Energia",
    work: "Trabajo",
    power: "Potencia",
    light: "Luz",
    sound: "Sonido",
    electricity: "Electricidad",
    magnetism: "Magnetismo",
    matter: "Materia",
    heat: "Calor",
    waves: "Ondas",
    optics: "Optica",
    electronics: "Electronica",
    chemistry: "Quimica",
    biology: "Biologia",
    computer: "Computacion",
    history: "Historia",
    economics: "Economia",
    geography: "Geografia",
    government: "Gobierno",
    health: "Salud",
    law: "Derecho",
    engineering: "Ingenieria",
    medicine: "Medicina",
    management: "Gestion",
    communication: "Comunicacion",
  },
  pt: {
    addition: "Adicao",
    subtraction: "Subtracao",
    multiplication: "Multiplicacao",
    division: "Divisao",
    fractions: "Fracoes",
    decimals: "Decimais",
    percentages: "Percentagens",
    measurement: "Medicao",
    money: "Dinheiro",
    time: "Tempo",
    patterns: "Padroes",
    sequences: "Sequencias",
    place: "Valor",
    value: "posicional",
    rounding: "Arredondamento",
    shapes: "Formas",
    geometry: "Geometria",
    grammar: "Gramatica",
    vocabulary: "Vocabulario",
    reading: "Leitura",
    comprehension: "compreensao",
    writing: "Escrita",
    sentence: "Frase",
    structure: "estrutura",
    figures: "Figuras",
    speech: "de linguagem",
    literature: "Literatura",
    oral: "Oral",
    english: "Ingles",
    summary: "Resumo",
    skills: "competencias",
    motion: "Movimento",
    forces: "Forcas",
    energy: "Energia",
    work: "Trabalho",
    power: "Potencia",
    light: "Luz",
    sound: "Som",
    electricity: "Eletricidade",
    magnetism: "Magnetismo",
    matter: "Materia",
    heat: "Calor",
    waves: "Ondas",
    optics: "Optica",
    electronics: "Eletronica",
    chemistry: "Quimica",
    biology: "Biologia",
    computer: "Informatica",
    history: "Historia",
    economics: "Economia",
    geography: "Geografia",
    government: "Governo",
    health: "Saude",
    law: "Direito",
    engineering: "Engenharia",
    medicine: "Medicina",
    management: "Gestao",
    communication: "Comunicacao",
  },
  sw: {
    addition: "Jumla",
    subtraction: "Toa",
    multiplication: "Kuzidisha",
    division: "Kugawa",
    fractions: "Sehemu",
    decimals: "Desimali",
    percentages: "Asilimia",
    measurement: "Vipimo",
    money: "Fedha",
    time: "Muda",
    patterns: "Mifumo",
    sequences: "Mfuatano",
    place: "Thamani",
    value: "ya nafasi",
    rounding: "Makadirio",
    shapes: "Maumbo",
    geometry: "Jiometri",
    grammar: "Sarufi",
    vocabulary: "Msamiati",
    reading: "Usomaji",
    comprehension: "ufahamu",
    writing: "Uandishi",
    sentence: "Sentensi",
    structure: "muundo",
    figures: "Tamathali",
    speech: "za semi",
    literature: "Fasihi",
    oral: "Mdomo",
    english: "Kiingereza",
    summary: "Muhtasari",
    skills: "ujuzi",
    motion: "Mwendo",
    forces: "Nguvu",
    energy: "Nishati",
    work: "Kazi",
    power: "Uwezo",
    light: "Mwanga",
    sound: "Sauti",
    electricity: "Umeme",
    magnetism: "Sumaku",
    matter: "Maada",
    heat: "Joto",
    waves: "Mawimbi",
    optics: "Optiki",
    electronics: "Elektroniki",
    chemistry: "Kemia",
    biology: "Biolojia",
    computer: "Kompyuta",
    history: "Historia",
    economics: "Uchumi",
    geography: "Jiografia",
    government: "Serikali",
    health: "Afya",
    law: "Sheria",
    engineering: "Uhandisi",
    medicine: "Tiba",
    management: "Usimamizi",
    communication: "Mawasiliano",
  },
};

const localizedTopicLabelOverrides: Partial<Record<AppLanguage, Record<string, string>>> = {
  fr: {
    "statistics-probability": "Statistiques et probabilites",
    "coordinate-geometry": "Geometrie analytique",
    "matrices-determinants": "Matrices et determinants",
    "critical-appreciation": "Appreciation critique",
    "descriptive-statistics": "Statistiques descriptives",
    "sampling-inference": "Echantillonnage et inference",
    "regression-correlation": "Regression et correlation",
    "financial-statements": "Etats financiers",
    "double-entry": "Partie double",
    "cost-accounting": "Comptabilite analytique",
    "bank-reconciliation": "Rapprochement bancaire",
    "social-institutions": "Institutions sociales",
    "culture-society": "Culture et societe",
    "social-change": "Changement social",
    "research-methods": "Methodes de recherche",
    "learning-memory": "Apprentissage et memoire",
    "motivation-emotion": "Motivation et emotion",
    "mental-health": "Sante mentale",
    "logic-reasoning": "Logique et raisonnement",
    ethics: "Ethique",
    metaphysics: "Metaphysique",
    epistemology: "Epistemologie",
    "political-philosophy": "Philosophie politique",
    "mass-communication": "Communication de masse",
    "public-speaking": "Prise de parole en public",
    "media-literacy": "Education aux medias",
    "interpersonal-communication": "Communication interpersonnelle",
    "writing-reporting": "Ecriture et reportage",
    "constitutional-law": "Droit constitutionnel",
    "criminal-law": "Droit penal",
    "law-of-contract": "Droit des contrats",
    "law-of-tort": "Droit de la responsabilite civile",
    "property-land-law": "Droit des biens et foncier",
    "commercial-law": "Droit commercial",
    "family-law": "Droit de la famille",
    "international-law": "Droit international",
    "civil-engineering": "Genie civil",
    "mechanical-engineering": "Genie mecanique",
    "electrical-engineering": "Genie electrique",
    "computer-engineering": "Genie informatique",
    "chemical-engineering": "Genie chimique",
    "materials-engineering": "Genie des materiaux",
    "engineering-mathematics": "Mathematiques pour l'ingenieur",
    "engineering-design": "Conception en ingenierie",
    anatomy: "Anatomie",
    physiology: "Physiologie",
    pathology: "Pathologie",
    pharmacology: "Pharmacologie",
    "internal-medicine": "Medecine interne",
    surgery: "Chirurgie",
    paediatrics: "Pediatrie",
    "obstetrics-gynaecology": "Obstetrique et gynecologie",
    "public-health": "Sante publique",
    "principles-of-management": "Principes de gestion",
    "human-resource-management": "Gestion des ressources humaines",
    "marketing-management": "Gestion du marketing",
    "operations-management": "Gestion des operations",
    "organizational-behavior": "Comportement organisationnel",
    "strategic-management": "Gestion strategique",
    "project-management": "Gestion de projet",
    entrepreneurship: "Entrepreneuriat",
  },
  es: {
    "statistics-probability": "Estadistica y probabilidad",
    "coordinate-geometry": "Geometria analitica",
    "matrices-determinants": "Matrices y determinantes",
    "critical-appreciation": "Apreciacion critica",
    "descriptive-statistics": "Estadistica descriptiva",
    "sampling-inference": "Muestreo e inferencia",
    "regression-correlation": "Regresion y correlacion",
    "financial-statements": "Estados financieros",
    "double-entry": "Partida doble",
    "cost-accounting": "Contabilidad de costos",
    "bank-reconciliation": "Conciliacion bancaria",
    "social-institutions": "Instituciones sociales",
    "culture-society": "Cultura y sociedad",
    "social-change": "Cambio social",
    "research-methods": "Metodos de investigacion",
    "learning-memory": "Aprendizaje y memoria",
    "motivation-emotion": "Motivacion y emocion",
    "mental-health": "Salud mental",
    "logic-reasoning": "Logica y razonamiento",
    ethics: "Etica",
    metaphysics: "Metafisica",
    epistemology: "Epistemologia",
    "political-philosophy": "Filosofia politica",
    "mass-communication": "Comunicacion de masas",
    "public-speaking": "Oratoria",
    "media-literacy": "Alfabetizacion mediática",
    "interpersonal-communication": "Comunicacion interpersonal",
    "writing-reporting": "Redaccion y reportaje",
    "constitutional-law": "Derecho constitucional",
    "criminal-law": "Derecho penal",
    "law-of-contract": "Derecho contractual",
    "law-of-tort": "Derecho de danos",
    "property-land-law": "Derecho inmobiliario y de la propiedad",
    "commercial-law": "Derecho mercantil",
    "family-law": "Derecho de familia",
    "international-law": "Derecho internacional",
    "civil-engineering": "Ingenieria civil",
    "mechanical-engineering": "Ingenieria mecanica",
    "electrical-engineering": "Ingenieria electrica",
    "computer-engineering": "Ingenieria informatica",
    "chemical-engineering": "Ingenieria quimica",
    "materials-engineering": "Ingenieria de materiales",
    "engineering-mathematics": "Matematicas para ingenieria",
    "engineering-design": "Diseno de ingenieria",
    anatomy: "Anatomia",
    physiology: "Fisiologia",
    pathology: "Patologia",
    pharmacology: "Farmacologia",
    "internal-medicine": "Medicina interna",
    surgery: "Cirugia",
    paediatrics: "Pediatria",
    "obstetrics-gynaecology": "Obstetricia y ginecologia",
    "public-health": "Salud publica",
    "principles-of-management": "Principios de gestion",
    "human-resource-management": "Gestion de recursos humanos",
    "marketing-management": "Gestion de marketing",
    "operations-management": "Gestion de operaciones",
    "organizational-behavior": "Comportamiento organizacional",
    "strategic-management": "Gestion estrategica",
    "project-management": "Gestion de proyectos",
    entrepreneurship: "Emprendimiento",
  },
  pt: {
    "statistics-probability": "Estatistica e probabilidade",
    "coordinate-geometry": "Geometria analitica",
    "matrices-determinants": "Matrizes e determinantes",
    "critical-appreciation": "Apreciacao critica",
    "descriptive-statistics": "Estatistica descritiva",
    "sampling-inference": "Amostragem e inferencia",
    "regression-correlation": "Regressao e correlacao",
    "financial-statements": "Demonstracoes financeiras",
    "double-entry": "Partida dobrada",
    "cost-accounting": "Contabilidade de custos",
    "bank-reconciliation": "Conciliacao bancaria",
    "social-institutions": "Instituicoes sociais",
    "culture-society": "Cultura e sociedade",
    "social-change": "Mudanca social",
    "research-methods": "Metodos de pesquisa",
    "learning-memory": "Aprendizagem e memoria",
    "motivation-emotion": "Motivacao e emocao",
    "mental-health": "Saude mental",
    "logic-reasoning": "Logica e raciocinio",
    ethics: "Etica",
    metaphysics: "Metafisica",
    epistemology: "Epistemologia",
    "political-philosophy": "Filosofia politica",
    "mass-communication": "Comunicacao de massa",
    "public-speaking": "Oratoria",
    "media-literacy": "Literacia mediática",
    "interpersonal-communication": "Comunicacao interpessoal",
    "writing-reporting": "Escrita e reportagem",
    "constitutional-law": "Direito constitucional",
    "criminal-law": "Direito penal",
    "law-of-contract": "Direito contratual",
    "law-of-tort": "Direito civil extracontratual",
    "property-land-law": "Direito da propriedade e da terra",
    "commercial-law": "Direito comercial",
    "family-law": "Direito da familia",
    "international-law": "Direito internacional",
    "civil-engineering": "Engenharia civil",
    "mechanical-engineering": "Engenharia mecanica",
    "electrical-engineering": "Engenharia eletrica",
    "computer-engineering": "Engenharia informatica",
    "chemical-engineering": "Engenharia quimica",
    "materials-engineering": "Engenharia de materiais",
    "engineering-mathematics": "Matematica para engenharia",
    "engineering-design": "Projeto de engenharia",
    anatomy: "Anatomia",
    physiology: "Fisiologia",
    pathology: "Patologia",
    pharmacology: "Farmacologia",
    "internal-medicine": "Medicina interna",
    surgery: "Cirurgia",
    paediatrics: "Pediatria",
    "obstetrics-gynaecology": "Obstetricia e ginecologia",
    "public-health": "Saude publica",
    "principles-of-management": "Principios de gestao",
    "human-resource-management": "Gestao de recursos humanos",
    "marketing-management": "Gestao de marketing",
    "operations-management": "Gestao de operacoes",
    "organizational-behavior": "Comportamento organizacional",
    "strategic-management": "Gestao estrategica",
    "project-management": "Gestao de projetos",
    entrepreneurship: "Empreendedorismo",
  },
  sw: {
    "statistics-probability": "Takwimu na uwezekano",
    "coordinate-geometry": "Jiometri ya uratibu",
    "matrices-determinants": "Matriksi na determinanti",
    "critical-appreciation": "Uchanganuzi wa kina",
    "descriptive-statistics": "Takwimu elezi",
    "sampling-inference": "Sampuli na hitimisho",
    "regression-correlation": "Rejresheni na uhusiano",
    "financial-statements": "Taarifa za fedha",
    "double-entry": "Uingizaji wa pande mbili",
    "cost-accounting": "Uhasibu wa gharama",
    "bank-reconciliation": "Ulinganishi wa benki",
    "social-institutions": "Taasisi za kijamii",
    "culture-society": "Utamaduni na jamii",
    "social-change": "Mabadiliko ya kijamii",
    "research-methods": "Mbinu za utafiti",
    "learning-memory": "Ujifunzaji na kumbukumbu",
    "motivation-emotion": "Motisha na hisia",
    "mental-health": "Afya ya akili",
    "logic-reasoning": "Mantiki na hoja",
    ethics: "Maadili",
    metaphysics: "Metafizikia",
    epistemology: "Epistemolojia",
    "political-philosophy": "Falsafa ya siasa",
    "mass-communication": "Mawasiliano ya umma",
    "public-speaking": "Hotuba ya hadharani",
    "media-literacy": "Uelewa wa vyombo vya habari",
    "interpersonal-communication": "Mawasiliano baina ya watu",
    "writing-reporting": "Uandishi na uripoti",
    "constitutional-law": "Sheria ya katiba",
    "criminal-law": "Sheria ya jinai",
    "law-of-contract": "Sheria ya mikataba",
    "law-of-tort": "Sheria ya madhara ya kiraia",
    "property-land-law": "Sheria ya mali na ardhi",
    "commercial-law": "Sheria ya biashara",
    "family-law": "Sheria ya familia",
    "international-law": "Sheria ya kimataifa",
    "civil-engineering": "Uhandisi wa kiraia",
    "mechanical-engineering": "Uhandisi wa mitambo",
    "electrical-engineering": "Uhandisi wa umeme",
    "computer-engineering": "Uhandisi wa kompyuta",
    "chemical-engineering": "Uhandisi wa kemikali",
    "materials-engineering": "Uhandisi wa vifaa",
    "engineering-mathematics": "Hisabati ya uhandisi",
    "engineering-design": "Ubunifu wa uhandisi",
    anatomy: "Anatomia",
    physiology: "Fiziolojia",
    pathology: "Patholojia",
    pharmacology: "Farmakolojia",
    "internal-medicine": "Tiba ya ndani",
    surgery: "Upasuaji",
    paediatrics: "Afya ya watoto",
    "obstetrics-gynaecology": "Uzazi na afya ya wanawake",
    "public-health": "Afya ya jamii",
    "principles-of-management": "Misingi ya usimamizi",
    "human-resource-management": "Usimamizi wa rasilimali watu",
    "marketing-management": "Usimamizi wa masoko",
    "operations-management": "Usimamizi wa shughuli",
    "organizational-behavior": "Tabia za shirika",
    "strategic-management": "Usimamizi wa kimkakati",
    "project-management": "Usimamizi wa miradi",
    entrepreneurship: "Ujasiriamali",
  },
};

function localizeTopicLabel(topic: SubjectTopic, language: AppLanguage) {
  const override = localizedTopicLabelOverrides[language]?.[topic.id];
  if (override) {
    return override;
  }

  const tokens = topic.id.split("-");
  const dictionary = topicTokenTranslations[language];
  if (!dictionary) {
    return topic.label;
  }

  const translated = tokens.map((token) => {
    if (dictionary[token]) {
      return dictionary[token];
    }

    return token
      .split(/(?=[A-Z])/)
      .join(" ")
      .replace(/^\w/, (char) => char.toUpperCase());
  });
  const changed = translated.some((token, index) => token !== tokens[index]);

  if (!changed) {
    return topic.label;
  }

  return translated.join(" / ");
}

function localizeTopic(topic: SubjectTopic, language: AppLanguage): SubjectTopic {
  const label = localizeTopicLabel(topic, language);
  const description =
    language === "en" ? topic.description : t(language, "topicPracticeDescription", { topic: label });

  return {
    ...topic,
    label,
    description,
  };
}

function localizeSubject(subject: Subject, language: AppLanguage, variant: VariantConfig = appVariant) {
  const localized = localizedSubjectCopy[language]?.[subject.id];
  return {
    ...subject,
    name: variant.subjectNameOverrides?.[subject.id] ?? localized?.name ?? subject.name,
    tagline: localized?.tagline ?? subject.tagline,
    description: localized?.description ?? subject.description,
    topics: subject.topics.map((topic) => localizeTopic(topic, language)),
  };
}

export const grades = allGrades.filter((grade) => appVariant.allowedGrades.includes(grade));

export function getLocalizedSubjects(language: AppLanguage = "en"): Subject[] {
  return getSubjectsForVariant(appVariant.id, language);
}

export function getSubjectsForVariant(variantId: AppVariant, language: AppLanguage = "en"): Subject[] {
  const variant = variantConfigs[variantId];
  return allSubjects
    .filter((subject) => variant.allowedSubjectIds.includes(subject.id))
    .map((subject) => localizeSubject(subject, language, variant));
}

export const subjects: Subject[] = getLocalizedSubjects("en");

export const QUESTIONS_PER_LEVEL = 10;
export const SCORE_THRESHOLD = 50;
export const BASE_QUIZ_TIME_SECONDS = 120;
export const TIME_INCREMENT_PER_LEVEL = 5;

function createdCourseToSubject(course: UserCreatedCourse): Subject {
  const normalizedName = course.name.trim();
  return {
    id: course.id,
    name: normalizedName,
    tagline: course.subtitle.trim() || "Personal course",
    icon: course.icon || "book-education-outline",
    accent: ["#335C81", "#5BC0BE"],
    description: course.description.trim() || `A personal course created for focused study in ${normalizedName}.`,
    aiPromptHint: `Treat ${normalizedName} as the learner's user-created course. Stay within this course description and the selected topic. Course description: ${course.description.trim() || normalizedName}. Match the selected grade and difficulty.`,
    topics: course.topics.map((topic, index) => ({
      id: `created-topic-${index + 1}-${topic.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "topic"}`,
      label: topic,
      description: `Study ${topic} within ${normalizedName}.`,
      keywords: [topic.toLowerCase()],
    })),
  };
}

export function getCreatedCourseSubjects(profile?: UserProfile | null): Subject[] {
  return (profile?.createdCourses ?? []).map(createdCourseToSubject);
}

export function getSubjectById(id?: string | string[], language: AppLanguage = "en", profile?: UserProfile | null) {
  if (!id || Array.isArray(id)) {
    return undefined;
  }

  return getLocalizedSubjects(language).find((subject) => subject.id === id)
    ?? getCreatedCourseSubjects(profile).find((subject) => subject.id === id);
}

export function getSubjectDisplayName(
  subjectId: string | undefined,
  storedName: string,
  language: AppLanguage = "en"
) {
  return getSubjectById(subjectId, language)?.name ?? storedName;
}

export function getTopicById(subject: Subject | undefined, topicId?: string | string[]) {
  if (!subject || !topicId || Array.isArray(topicId)) {
    return undefined;
  }

  return subject.topics.find((topic) => topic.id === topicId);
}

function normalizeTopicLookupValue(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function levenshteinDistance(left: string, right: string) {
  if (left === right) {
    return 0;
  }

  if (!left.length) {
    return right.length;
  }

  if (!right.length) {
    return left.length;
  }

  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  const current = new Array(right.length + 1).fill(0);

  for (let row = 1; row <= left.length; row += 1) {
    current[0] = row;
    for (let column = 1; column <= right.length; column += 1) {
      const cost = left[row - 1] === right[column - 1] ? 0 : 1;
      current[column] = Math.min(
        current[column - 1] + 1,
        previous[column] + 1,
        previous[column - 1] + cost
      );
    }

    for (let index = 0; index < previous.length; index += 1) {
      previous[index] = current[index];
    }
  }

  return previous[right.length];
}

function getTopicAliases(topic: SubjectTopic) {
  return [topic.label, ...topic.keywords]
    .map(normalizeTopicLookupValue)
    .filter(Boolean);
}

function getTopicMatchScore(input: string, topic: SubjectTopic) {
  const aliases = getTopicAliases(topic);
  let bestDistance = Number.POSITIVE_INFINITY;
  let exact = false;
  let contains = false;

  for (const alias of aliases) {
    if (alias === input) {
      exact = true;
      bestDistance = 0;
      break;
    }

    if (alias.includes(input) || input.includes(alias)) {
      contains = true;
    }

    bestDistance = Math.min(bestDistance, levenshteinDistance(input, alias));
  }

  return {
    exact,
    contains,
    distance: bestDistance,
  };
}

function isAcceptableFuzzyMatch(input: string, match: { contains: boolean; distance: number }) {
  if (match.contains) {
    return true;
  }

  if (!Number.isFinite(match.distance)) {
    return false;
  }

  const maxDistance = input.length <= 5 ? 2 : input.length <= 10 ? 3 : 4;
  return match.distance <= maxDistance;
}

function getCrossSubjectLabelMatch(input: string, topic: SubjectTopic) {
  const label = normalizeTopicLookupValue(topic.label);
  const aliases = getTopicAliases(topic);
  const distance = levenshteinDistance(input, label);
  const maxDistance = input.length <= 5 ? 1 : input.length <= 10 ? 2 : 3;

  return {
    exact: aliases.includes(input),
    closeTypo: distance <= maxDistance,
  };
}

export function validateTopicInput(
  subject: Subject | undefined,
  input: string,
  language: AppLanguage = "en"
): TopicValidationResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return {
      status: "empty",
      input: trimmed,
    };
  }

  if (!subject) {
    return {
      status: "unknown",
      input: trimmed,
    };
  }

  const normalizedInput = normalizeTopicLookupValue(trimmed);
  const localizedSubjects = getLocalizedSubjects(language);
  const currentSubject = localizedSubjects.find((entry) => entry.id === subject.id) ?? subject;

  let bestCurrentMatch:
    | {
        topic: SubjectTopic;
        score: ReturnType<typeof getTopicMatchScore>;
      }
    | undefined;

  for (const topic of currentSubject.topics) {
    const score = getTopicMatchScore(normalizedInput, topic);
    if (!bestCurrentMatch || score.distance < bestCurrentMatch.score.distance || (score.exact && !bestCurrentMatch.score.exact)) {
      bestCurrentMatch = { topic, score };
    }

    if (score.exact) {
      return {
        status: "valid",
        input: trimmed,
        matchedTopicId: topic.id,
        matchedTopicLabel: topic.label,
      };
    }
  }

  if (bestCurrentMatch && isAcceptableFuzzyMatch(normalizedInput, bestCurrentMatch.score)) {
    return {
      status: "valid",
      input: trimmed,
      matchedTopicId: bestCurrentMatch.topic.id,
      matchedTopicLabel: bestCurrentMatch.topic.label,
      correctedFrom: bestCurrentMatch.topic.label !== trimmed ? trimmed : undefined,
    };
  }

  for (const otherSubject of localizedSubjects) {
    if (otherSubject.id === currentSubject.id) {
      continue;
    }

    for (const topic of otherSubject.topics) {
      const labelMatch = getCrossSubjectLabelMatch(normalizedInput, topic);
      if (labelMatch.exact || labelMatch.closeTypo) {
        return {
          status: "wrong-subject",
          input: trimmed,
          matchedTopicId: topic.id,
          matchedTopicLabel: topic.label,
          matchedSubjectId: otherSubject.id,
          matchedSubjectName: otherSubject.name,
        };
      }
    }
  }

  return {
    status: "custom",
    input: trimmed,
    matchedTopicId: bestCurrentMatch?.topic.id,
    matchedTopicLabel:
      bestCurrentMatch && isAcceptableFuzzyMatch(normalizedInput, bestCurrentMatch.score)
        ? bestCurrentMatch.topic.label
        : undefined,
  };
}
