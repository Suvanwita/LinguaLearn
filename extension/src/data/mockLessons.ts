import type { DifficultyLevel, LearningLanguage } from "../types/api";
import type {
  MockLessonBundle,
  TranslationSegmentItem,
} from "../types/learning";

const ORIGINAL_PASSAGE =
  "Photosynthesis is the biochemical process by which green plants, algae, and certain bacteria convert light energy into chemical energy. Inside chloroplasts, the pigment chlorophyll absorbs sunlight and drives the reaction between carbon dioxide and water to produce glucose and oxygen.";

const TRANSLATIONS_BY_LANG: Record<
  LearningLanguage,
  TranslationSegmentItem[]
> = {
  bn: [
    {
      id: "seg-1",
      sourceText:
        "Photosynthesis is the biochemical process by which green plants, algae, and certain bacteria convert light energy into chemical energy.",
      translatedText:
        "সালোকসংশ্লেষ হলো এমন একটি জৈব-রাসায়নিক প্রক্রিয়া, যার মাধ্যমে সবুজ উদ্ভিদ, শৈবাল এবং কিছু ব্যাকটেরিয়া আলোক শক্তিকে রাসায়নিক শক্তিতে রূপান্তরিত করে।",
    },
    {
      id: "seg-2",
      sourceText:
        "Inside chloroplasts, the pigment chlorophyll absorbs sunlight and drives the reaction between carbon dioxide and water to produce glucose and oxygen.",
      translatedText:
        "ক্লোরোপ্লাস্টের ভেতরে ক্লোরোফিল রঞ্জক সূর্যালোক শোষণ করে এবং কার্বন ডাই-অক্সাইড ও জলের মধ্যে বিক্রিয়ার মাধ্যমে গ্লুকোজ ও অক্সিজেন উৎপন্ন করে।",
    },
  ],
  hi: [
    {
      id: "seg-1",
      sourceText:
        "Photosynthesis is the biochemical process by which green plants, algae, and certain bacteria convert light energy into chemical energy.",
      translatedText:
        "प्रकाश संश्लेषण वह जैव-रासायनिक प्रक्रिया है जिसके द्वारा हरे पौधे, शैवाल और कुछ जीवाणु प्रकाश ऊर्जा को रासायनिक ऊर्जा में परिवर्तित करते हैं।",
    },
    {
      id: "seg-2",
      sourceText:
        "Inside chloroplasts, the pigment chlorophyll absorbs sunlight and drives the reaction between carbon dioxide and water to produce glucose and oxygen.",
      translatedText:
        "क्लोरोप्लास्ट के भीतर क्लोरोफिल वर्णक सूर्य के प्रकाश को अवशोषित करता है और कार्बन डाइऑक्साइड तथा जल की अभिक्रिया से ग्लूकोज़ और ऑक्सीजन का निर्माण करता है।",
    },
  ],
  en: [
    {
      id: "seg-1",
      sourceText:
        "Photosynthesis is the biochemical process by which green plants, algae, and certain bacteria convert light energy into chemical energy.",
      translatedText:
        "Plants, algae, and some bacteria capture sunlight and store that energy inside sugar molecules.",
      secondaryText:
        "সালোকসংশ্লেষ (BN) · प्रकाश संश्लेषण (HI)",
    },
    {
      id: "seg-2",
      sourceText:
        "Inside chloroplasts, the pigment chlorophyll absorbs sunlight and drives the reaction between carbon dioxide and water to produce glucose and oxygen.",
      translatedText:
        "Chlorophyll inside chloroplasts uses sunlight to turn CO₂ and water into glucose (food) and oxygen.",
      secondaryText:
        "ক্লোরোফিল (BN) · क्लोरोफिल (HI)",
    },
  ],
};

const EXPLANATION_BY_LEVEL: Record<
  DifficultyLevel,
  { summary: string; takeaways: string[]; analogy: string }
> = {
  beginner: {
    summary:
      "Plants make their own food using sunlight, water, and carbon dioxide from the air. A green pigment called chlorophyll catches the sunlight, helping the plant create sugar (glucose) for energy and release oxygen for us to breathe.",
    takeaways: [
      "Inputs: Sunlight + Water + Carbon Dioxide.",
      "Where it happens: Inside green leaf structures called chloroplasts.",
      "Outputs: Glucose (plant food) and Oxygen gas.",
    ],
    analogy:
      "Think of a chloroplast like a tiny solar-powered kitchen: sunlight is the electricity, and glucose is the cooked meal.",
  },
  intermediate: {
    summary:
      "Photosynthesis converts solar radiation into stored chemical bonds across two linked stages: light-dependent reactions in the thylakoid membranes and the Calvin cycle in the stroma. Chlorophyll-a and accessory pigments capture photons to drive ATP and NADPH synthesis, which then fix CO₂ into glucose.",
    takeaways: [
      "Light-dependent stage captures photons and splits H₂O, releasing O₂.",
      "ATP and NADPH power carbon fixation during the Calvin cycle.",
      "Chloroplasts compartmentalize both stages for high metabolic efficiency.",
    ],
    analogy:
      "Light reactions charge the cell's batteries (ATP/NADPH), and the Calvin cycle spends that charge to assemble sugar molecules.",
  },
  advanced: {
    summary:
      "Oxygenic photosynthesis couples photosystems II and I via the linear electron transport chain, establishing a proton motive force across the thylakoid lumen to drive ATP synthase. Resulting reducing equivalents (NADPH) and ATP fuel RuBisCO-catalyzed carboxylation of RuBP in the Calvin-Benson cycle.",
    takeaways: [
      "Water photolysis at PSII replenishes electrons and evolves molecular O₂.",
      "Chemiosmotic proton gradients couple electron flow to photophosphorylation.",
      "RuBisCO-mediated carbon fixation regulates net primary productivity.",
    ],
    analogy:
      "The thylakoid membrane acts as a biological photovoltaic-electrochemical transducer feeding carbon reduction.",
  },
};

export function getMockLessonBundle(
  language: LearningLanguage,
  difficultyLevel: DifficultyLevel,
  customText?: string,
  customTitle?: string,
): MockLessonBundle {
  const levelContent = EXPLANATION_BY_LEVEL[difficultyLevel];
  const segments = TRANSLATIONS_BY_LANG[language];

  const vocabularyTerms = [
    {
      id: "voc-1",
      term: "Photosynthesis",
      translatedTerm:
        language === "bn"
          ? "সালোকসংশ্লেষ"
          : language === "hi"
            ? "प्रकाश संश्लेषण"
            : "সালোকসংশ্লেষ / प्रकाश संश्लेषण",
      partOfSpeech: "noun · biology",
      definition:
        "Process used by plants and algae to convert light energy into chemical energy stored in glucose.",
      exampleSentence:
        "Leaves carry out photosynthesis during daylight hours.",
    },
    {
      id: "voc-2",
      term: "Chlorophyll",
      translatedTerm:
        language === "bn"
          ? "ক্লোরোফিল"
          : language === "hi"
            ? "क्लोरोफिल"
            : "ক্লোরোফিল / क्लोरोफिल",
      partOfSpeech: "noun · biochemistry",
      definition:
        "Green pigment in chloroplasts that absorbs blue and red wavelengths of sunlight.",
      exampleSentence:
        "Chlorophyll gives healthy plant leaves their characteristic green color.",
    },
    {
      id: "voc-3",
      term: "Chloroplast",
      translatedTerm:
        language === "bn"
          ? "ক্লোরোপ্লাস্ট"
          : language === "hi"
            ? "हरितलवक"
            : "ক্লোরোপ্লাস্ট / हरितलवक",
      partOfSpeech: "noun · cell biology",
      definition:
        "Specialized organelle in plant cells where photosynthesis takes place.",
      exampleSentence:
        "Each leaf cell can contain dozens of active chloroplasts.",
    },
    {
      id: "voc-4",
      term: "Glucose",
      translatedTerm:
        language === "bn"
          ? "গ্লুকোজ"
          : language === "hi"
            ? "ग्लूकोज़"
            : "গ্লুকোজ / ग्लूकोज़",
      partOfSpeech: "noun · chemistry",
      definition:
        "Simple sugar molecule (C₆H₁₂O₆) produced as the primary chemical energy store.",
      exampleSentence:
        "Plants convert excess glucose into starch for long-term storage.",
    },
  ];

  const concepts = [
    {
      id: "con-1",
      title: "Light Energy Conversion",
      translatedTitle:
        language === "bn"
          ? "আলোক শক্তি রূপান্তর"
          : language === "hi"
            ? "प्रकाश ऊर्जा रूपांतरण"
            : "Solar -> Chemical Energy",
      summary:
        "Photons from sunlight excite electrons in chlorophyll, initiating chemical reactions that store energy in molecular bonds.",
      importanceScore: 0.96,
      relations: [
        { label: "Chlorophyll Absorption", relation: "prerequisite" as const },
        { label: "Glucose Synthesis", relation: "leads_to" as const },
      ],
    },
    {
      id: "con-2",
      title: "Chloroplast & Chlorophyll",
      translatedTitle:
        language === "bn"
          ? "ক্লোরোপ্লাস্ট ও ক্লোরোফিল"
          : language === "hi"
            ? "क्लोरोप्लास्ट और क्लोरोफिल"
            : "Pigment & Organelle",
      summary:
        "Chloroplasts house stacks of thylakoid membranes rich in chlorophyll pigments that capture solar light.",
      importanceScore: 0.89,
      relations: [
        { label: "Plant Cell Structure", relation: "part_of" as const },
        { label: "Light Energy Conversion", relation: "leads_to" as const },
      ],
    },
    {
      id: "con-3",
      title: "Carbon Fixation & Oxygen Release",
      translatedTitle:
        language === "bn"
          ? "কার্বন স্থিতিকরণ ও অক্সিজেন নির্গমন"
          : language === "hi"
            ? "कार्बन स्थिरीकरण और ऑक्सीजन"
            : "CO₂ + H₂O -> Glucose + O₂",
      summary:
        "Carbon dioxide and water react to build glucose molecules while releasing oxygen gas as an essential byproduct.",
      importanceScore: 0.85,
      relations: [
        { label: "Cellular Respiration", relation: "leads_to" as const },
      ],
    },
  ];

  const quiz = [
    {
      id: "quiz-1",
      prompt:
        "Which pigment absorbs sunlight inside chloroplasts to power photosynthesis?",
      options: ["Hemoglobin", "Chlorophyll", "Keratin", "Melanin"],
      correctIndex: 1,
      explanation:
        "Chlorophyll is the green pigment in chloroplasts responsible for absorbing light energy.",
    },
    {
      id: "quiz-2",
      prompt:
        "What are the two main products created by photosynthesis from CO₂ and water?",
      options: [
        "Glucose and oxygen",
        "Nitrogen and starch",
        "Lactic acid and carbon monoxide",
        "Calcium and hydrogen",
      ],
      correctIndex: 0,
      explanation:
        "Photosynthesis produces glucose as chemical energy storage and releases oxygen as a byproduct.",
    },
    {
      id: "quiz-3",
      prompt:
        "Where inside a plant cell does photosynthesis take place?",
      options: ["Mitochondria", "Ribosomes", "Chloroplasts", "Nucleolus"],
      correctIndex: 2,
      explanation:
        "Chloroplasts are the specialized organelles containing chlorophyll and the enzymes for photosynthesis.",
    },
  ];

  return {
    title: customTitle?.trim() || "Photosynthesis & Cellular Energy",
    sourceType: "webpage",
    sourceUrl: "https://en.wikipedia.org/wiki/Photosynthesis",
    originalText: customText?.trim() || ORIGINAL_PASSAGE,
    language,
    difficultyLevel,
    translationSegments: segments,
    simplifiedSummary: levelContent.summary,
    keyTakeaways: levelContent.takeaways,
    analogyNote: levelContent.analogy,
    vocabulary: vocabularyTerms,
    concepts,
    quiz,
  };
}
