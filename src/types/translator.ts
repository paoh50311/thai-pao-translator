export type InputMode = "text" | "image" | "voice";

export type LangCode = "th" | "pao" | "my" | "shn";

export type ToneMode = "natural" | "polite" | "casual";

export interface TranslationWord {
  source: string;
  target: string;
  phonetic: string;
  note: string;
}

export interface TranslationResult {
  sourceText: string;
  detectedLanguage: string;
  translatedText: string;
  phonetic: string;
  wordBreakdown: TranslationWord[];
  culturalNote: string;
}

export interface HistoryItem {
  id: string;
  mode: InputMode;
  sourceLang: LangCode;
  targetLang: LangCode;
  tone: ToneMode;
  timestamp: number;
  result: TranslationResult;
}

export interface PhraseEntry {
  id: string;
  category: "Greetings" | "Market & Food" | "Travel" | "Courtesy";
  thai: string;
  thaiPhonetic: string;
  pao: string;
  paoPhonetic: string;
  english: string;
}
