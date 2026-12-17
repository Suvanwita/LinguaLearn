export type ArticleBlock =
  | {
      id: string;
      type: "heading";
      level: number;
      text: string;
    }
  | {
      id: string;
      type: "paragraph";
      text: string;
      containsMath?: boolean;
    }
  | {
      id: string;
      type: "list";
      ordered: boolean;
      items: string[];
    }
  | {
      id: string;
      type: "code";
      language: string | null;
      code: string;
    }
  | {
      id: string;
      type: "math";
      expression: string;
    };

export interface ArticleChunk {
  id: string;
  index: number;
  heading: string | null;
  blocks: ArticleBlock[];
  text: string;
  wordCount: number;
  charCount: number;
  containsCode: boolean;
  containsMath: boolean;
}

export interface ArticleExtractionStats {
  headingCount: number;
  paragraphCount: number;
  listCount: number;
  codeBlockCount: number;
  mathExpressionCount: number;
  chunkCount: number;
  wordCount: number;
  charCount: number;
}

export interface ExtractedArticlePayload {
  title: string;
  byline: string | null;
  siteName: string | null;
  sourceUrl: string;
  sourceType: "webpage";
  usedReadability: boolean;
  blocks: ArticleBlock[];
  chunks: ArticleChunk[];
  previewText: string;
  stats: ArticleExtractionStats;
  extractedAt: string;
}
