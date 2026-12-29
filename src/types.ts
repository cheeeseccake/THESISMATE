import type { Timestamp } from 'firebase/firestore';

export type ResearchType =
  | 'Capstone Project'
  | 'Undergraduate Thesis'
  | "Master's Thesis"
  | 'Dissertation'
  | 'Technical Paper';

export type ProjectStatus =
  | 'Drafting'
  | 'Under Review'
  | 'Revision'
  | 'Defense Ready'
  | 'Completed';

export type CitationStyle = 'APA 7' | 'IEEE' | 'MLA' | 'Chicago' | 'Custom';

export type ChapterStatus = 'Not Started' | 'Drafting' | 'For Review' | 'Approved';

export type BaseWritingStyle =
  | 'Natural Writing'
  | 'High School Level'
  | 'College Level'
  | 'Avoid Jargon'
  | 'Simple English';

export type Formality = 'Casual' | 'Balanced' | 'Formal';
export type SentenceLength = 'Short' | 'Balanced' | 'Detailed';
export type VocabularyComplexity = 'Basic' | 'Moderate' | 'Advanced';
export type TechnicalTerminology = 'Avoid' | 'Explain' | 'Allow';
export type ParagraphLength = 'Short' | 'Medium' | 'Long';
export type WritingPerspective = 'First-person plural' | 'Third-person' | 'Neutral';

export type WritingOperation =
  | 'Style Rewrite'
  | 'Grammar Correction'
  | 'Academic Tone Improvement'
  | 'Simplification'
  | 'Expansion'
  | 'Conciseness'
  | 'Transition Improvement'
  | 'Repetition Detection'
  | 'Clarity Improvement'
  | 'Terminology Consistency'
  | 'Paragraph Coherence';

export type Severity = 'Low' | 'Medium' | 'High' | 'Critical';
export type TaskStatus = 'Pending' | 'In Progress' | 'For Review' | 'Resolved' | 'Verified';

export type PanelistRole =
  | 'General Panelist'
  | 'Technical Panelist'
  | 'Research Methodology Panelist'
  | 'Database and Architecture Panelist'
  | 'System Analyst Panelist'
  | 'Critical Examiner';

export type DiagramType =
  | 'System Architecture'
  | 'Use Case Diagram'
  | 'ERD'
  | 'DFD'
  | 'Context Diagram'
  | 'Flowchart'
  | 'Activity Diagram'
  | 'Sequence Diagram'
  | 'Deployment Diagram'
  | 'Class Diagram'
  | 'Network Diagram'
  | 'System Workflow';

export type DocumentCategory =
  | 'Formatting Guide'
  | 'Sample Manuscript'
  | 'Literature PDF'
  | 'Testing Evidence'
  | 'Research Notes'
  | 'Other';

export type ReferenceType =
  | 'Journal Article'
  | 'Book'
  | 'Conference Paper'
  | 'Thesis'
  | 'Website'
  | 'Report'
  | 'Standard';

export interface UserProfile {
  ownerId: string;
  email: string;
  displayName: string;
  institution: string;
  department: string;
  defaultCitationStyle: CitationStyle;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ResearchProject {
  id: string;
  ownerId: string;
  title: string;
  subtitle?: string;
  researchType: ResearchType;
  degreeProgram: string;
  institution: string;
  adviser?: string;
  academicYear?: string;
  status: ProjectStatus;
  citationStyle: CitationStyle;
  customCitationNote?: string;
  defaultWritingProfileId?: string;
  abstract?: string;
  problemStatement?: string;
  objectives?: string;
  scopeAndLimitations?: string;
  targetWordCount?: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Chapter {
  id: string;
  ownerId: string;
  projectId: string;
  order: number;
  code: string;
  title: string;
  contentHtml: string;
  plainText: string;
  wordCount: number;
  writingProfileOverrideId?: string;
  status: ChapterStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Revision {
  id: string;
  ownerId: string;
  projectId: string;
  chapterId: string;
  chapterTitle: string;
  label: string;
  contentHtml: string;
  wordCount: number;
  authorName: string;
  createdAt?: Timestamp;
}

export interface LibraryDocument {
  id: string;
  ownerId: string;
  projectId: string;
  name: string;
  category: DocumentCategory;
  fileType: string;
  fileSize: number;
  extractedSummary: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SystemProfile {
  id: string;
  ownerId: string;
  projectId: string;
  archiveName: string;
  fileCount: number;
  totalSizeBytes: number;
  languages?: { name: string; files: number; percentage: number }[];
  frameworks?: string[];
  dependencies?: string[];
  modules?: { name: string; purpose: string; evidencePath: string }[];
  databaseTables?: { name: string; columnsSummary: string; relationships: string; evidencePath: string }[];
  apiEndpoints?: { method: string; path: string; purpose: string; evidencePath: string }[];
  authSummary?: string;
  rolesSummary?: string;
  workflows?: { name: string; steps: string; evidencePath: string }[];
  features?: { name: string; status: string; evidence: string; filePath: string }[];
  architectureNotes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface FormatDiscrepancy {
  location: string;
  actualFormatting: string;
  requiredFormatting: string;
  severity: string;
  suggestedCorrection: string;
}

export interface FormatProfile {
  id: string;
  ownerId: string;
  projectId: string;
  sourceFileName: string;
  isScannedOcr: boolean;
  paperSize?: string;
  margins?: string;
  fontFamily?: string;
  fontSize?: string;
  lineSpacing?: string;
  paragraphSpacing?: string;
  indentation?: string;
  headingRules?: string;
  chapterTitleRules?: string;
  pageNumbering?: string;
  headersFooters?: string;
  captionRules?: string;
  citationStyle?: string;
  referenceRules?: string;
  preliminaryPages?: string;
  appendices?: string;
  uncertainRules?: string[];
  discrepancies?: FormatDiscrepancy[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ConsistencyFinding {
  severity: string;
  chapter: string;
  category: string;
  explanation: string;
  evidence: string;
  recommendedCorrection: string;
}

export interface ConsistencyCheck {
  id: string;
  ownerId: string;
  projectId: string;
  summary: string;
  chapterScores: { chapter: string; alignmentNote: string; issueCount: number; status: string }[];
  findings: ConsistencyFinding[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface EvaluationDimension {
  dimension: string;
  score: number;
  calculationBasis: string;
  supportingEvidence: string;
  priorityAction: string;
}

export interface EvaluationSnapshot {
  id: string;
  ownerId: string;
  projectId: string;
  overallScore: number;
  scores: EvaluationDimension[];
  evidenceSummary: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface WritingProfile {
  id: string;
  ownerId: string;
  projectId: string;
  name: string;
  baseStyle: BaseWritingStyle;
  formality: Formality;
  sentenceLength: SentenceLength;
  vocabularyComplexity: VocabularyComplexity;
  technicalTerminology: TechnicalTerminology;
  paragraphLength: ParagraphLength;
  perspective: WritingPerspective;
  notes?: string;
  isDefault: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AiSuggestion {
  id: string;
  ownerId: string;
  projectId: string;
  chapterId?: string;
  chapterTitle?: string;
  operation: string;
  styleName: string;
  originalText: string;
  suggestedText: string;
  explanation: string;
  status: 'Pending Review' | 'Approved' | 'Rejected';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface DefenseMessage {
  role: 'panelist' | 'candidate' | 'evaluation';
  text: string;
  intent?: string;
  evidenceReferenced?: string;
  score?: number;
  criteria?: {
    accuracy: number;
    completeness: number;
    technicalUnderstanding: number;
    clarity: number;
    relevance: number;
  };
  missingPoints?: string[];
  suggestedImprovements?: string[];
  timestamp: string;
}

export interface DefenseSession {
  id: string;
  ownerId: string;
  projectId: string;
  panelistRole: PanelistRole;
  focusTopic: string;
  messages: DefenseMessage[];
  averageScore: number;
  status: 'Active' | 'Completed';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface FigurePrompt {
  id: string;
  ownerId: string;
  projectId: string;
  figureNumber: string;
  title: string;
  diagramType: string;
  placement: string;
  promptText: string;
  mermaidSource: string;
  plantUmlSource: string;
  components?: string;
  visualStyle?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ImprovementTask {
  id: string;
  ownerId: string;
  projectId: string;
  title: string;
  description?: string;
  chapter: string;
  category: string;
  severity: Severity;
  status: TaskStatus;
  sourceModule: string;
  evidence?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CitationReference {
  id: string;
  ownerId: string;
  projectId: string;
  type: ReferenceType;
  title: string;
  authors: string;
  year: string;
  source: string;
  volume?: string;
  issue?: string;
  pages?: string;
  doi?: string;
  url?: string;
  notes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type ModuleId =
  | 'dashboard'
  | 'projects'
  | 'editor'
  | 'library'
  | 'zip-analyzer'
  | 'pdf-analyzer'
  | 'consistency'
  | 'writing-assistant'
  | 'style-selector'
  | 'style-analyzer'
  | 'evaluation'
  | 'defense-readiness'
  | 'defense-simulator'
  | 'figure-prompts'
  | 'tracker'
  | 'citations'
  | 'history'
  | 'reports'
  | 'settings';

export const WRITING_STYLES: {
  id: BaseWritingStyle;
  description: string;
  defaults: {
    formality: Formality;
    sentenceLength: SentenceLength;
    vocabularyComplexity: VocabularyComplexity;
    technicalTerminology: TechnicalTerminology;
    paragraphLength: ParagraphLength;
    perspective: WritingPerspective;
  };
}[] = [
  {
    id: 'Natural Writing',
    description: 'Clear, human-sounding academic prose without stiff or robotic phrasing.',
    defaults: {
      formality: 'Balanced',
      sentenceLength: 'Balanced',
      vocabularyComplexity: 'Moderate',
      technicalTerminology: 'Explain',
      paragraphLength: 'Medium',
      perspective: 'Third-person',
    },
  },
  {
    id: 'High School Level',
    description: 'Accessible structure with straightforward vocabulary and direct explanations.',
    defaults: {
      formality: 'Balanced',
      sentenceLength: 'Short',
      vocabularyComplexity: 'Basic',
      technicalTerminology: 'Explain',
      paragraphLength: 'Short',
      perspective: 'Neutral',
    },
  },
  {
    id: 'College Level',
    description: 'Formal scholarly voice suited for undergraduate and graduate thesis chapters.',
    defaults: {
      formality: 'Formal',
      sentenceLength: 'Detailed',
      vocabularyComplexity: 'Advanced',
      technicalTerminology: 'Allow',
      paragraphLength: 'Medium',
      perspective: 'Third-person',
    },
  },
  {
    id: 'Avoid Jargon',
    description: 'Translates dense engineering or domain buzzwords into plain academic wording.',
    defaults: {
      formality: 'Balanced',
      sentenceLength: 'Balanced',
      vocabularyComplexity: 'Basic',
      technicalTerminology: 'Avoid',
      paragraphLength: 'Medium',
      perspective: 'Neutral',
    },
  },
  {
    id: 'Simple English',
    description: 'Crisp, concise sentences optimized for clarity and effortless readability.',
    defaults: {
      formality: 'Casual',
      sentenceLength: 'Short',
      vocabularyComplexity: 'Basic',
      technicalTerminology: 'Explain',
      paragraphLength: 'Short',
      perspective: 'Neutral',
    },
  },
];

export const WRITING_OPERATIONS: WritingOperation[] = [
  'Style Rewrite',
  'Grammar Correction',
  'Academic Tone Improvement',
  'Simplification',
  'Expansion',
  'Conciseness',
  'Transition Improvement',
  'Repetition Detection',
  'Clarity Improvement',
  'Terminology Consistency',
  'Paragraph Coherence',
];

export const PANELIST_ROLES: { role: PanelistRole; focus: string }[] = [
  { role: 'General Panelist', focus: 'Overall problem significance, research objectives, and defense clarity.' },
  { role: 'Technical Panelist', focus: 'Implementation correctness, algorithms, security, and technical choices.' },
  { role: 'Research Methodology Panelist', focus: 'Design rigor, sampling, instruments, testing, and evaluation validity.' },
  { role: 'Database and Architecture Panelist', focus: 'Normalization, ERD accuracy, API boundaries, scalability, and isolation.' },
  { role: 'System Analyst Panelist', focus: 'Workflows, requirements traceability, user roles, and edge cases.' },
  { role: 'Critical Examiner', focus: 'Unsupported claims, gaps, contradictions, and challenging counter-questions.' },
];

export const DIAGRAM_TYPES: DiagramType[] = [
  'System Architecture',
  'Use Case Diagram',
  'ERD',
  'DFD',
  'Context Diagram',
  'Flowchart',
  'Activity Diagram',
  'Sequence Diagram',
  'Deployment Diagram',
  'Class Diagram',
  'Network Diagram',
  'System Workflow',
];

export const TASK_STATUSES: TaskStatus[] = [
  'Pending',
  'In Progress',
  'For Review',
  'Resolved',
  'Verified',
];

export const DEFAULT_CHAPTERS: { order: number; code: string; title: string; placeholderHtml: string }[] = [
  {
    order: 1,
    code: 'Chapter 1',
    title: 'Introduction & Background of the Study',
    placeholderHtml: '<h2>1.1 Background of the Study</h2><p>Outline the context, domain problem, and rationale for developing this research system.</p><h2>1.2 Statement of the Problem</h2><p>State the primary research problem and specific sub-questions.</p><h2>1.3 Objectives of the Study</h2><p>List the general and specific objectives to be verified against the implemented system.</p><h2>1.4 Scope and Limitations</h2><p>Specify system boundaries, target users, and known constraints.</p>',
  },
  {
    order: 2,
    code: 'Chapter 2',
    title: 'Review of Related Literature & Systems',
    placeholderHtml: '<h2>2.1 Related Literature</h2><p>Synthesize peer-reviewed studies and theoretical frameworks using verified citations.</p><h2>2.2 Related Systems</h2><p>Compare existing systems and identify the research gap addressed by this project.</p>',
  },
  {
    order: 3,
    code: 'Chapter 3',
    title: 'Methodology & System Architecture',
    placeholderHtml: '<h2>3.1 Research and Development Methodology</h2><p>Describe the chosen software development lifecycle and evaluation plan.</p><h2>3.2 System Architecture</h2><p>Document the actual frontend, backend, database, and external service layers.</p><h2>3.3 Database Design</h2><p>List normalized tables, primary/foreign keys, and entity relationships matching the source code.</p>',
  },
  {
    order: 4,
    code: 'Chapter 4',
    title: 'Results, Implementation & Testing',
    placeholderHtml: '<h2>4.1 System Implementation</h2><p>Present verified modules, screens, workflows, and integration evidence.</p><h2>4.2 Testing and Evaluation Results</h2><p>Summarize functional, security, and usability test outcomes based on real evidence.</p>',
  },
  {
    order: 5,
    code: 'Chapter 5',
    title: 'Summary, Conclusions & Recommendations',
    placeholderHtml: '<h2>5.1 Summary of Findings</h2><p>Recap verified results aligned with each objective from Chapter 1.</p><h2>5.2 Conclusions</h2><p>State grounded conclusions supported strictly by implementation and testing evidence.</p><h2>5.3 Recommendations</h2><p>Propose actionable future work and institutional improvements.</p>',
  },
];
