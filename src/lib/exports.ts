import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import type {
  Chapter,
  CitationReference,
  ConsistencyCheck,
  EvaluationSnapshot,
  ResearchProject,
} from '../types';
import { formatCitation } from './citations';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function safeFileName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'thesismate-export';
}

export async function exportManuscriptDocx(
  project: ResearchProject,
  chapters: Chapter[],
  references: CitationReference[],
): Promise<void> {
  const sorted = [...chapters].sort((a, b) => a.order - b.order);

  const children: Paragraph[] = [
    new Paragraph({
      text: project.title,
      heading: HeadingLevel.TITLE,
      spacing: { after: 200 },
    }),
  ];

  if (project.subtitle) {
    children.push(
      new Paragraph({
        children: [new TextRun({ text: project.subtitle, italics: true, size: 24 })],
        spacing: { after: 200 },
      }),
    );
  }

  children.push(
    new Paragraph({
      children: [
        new TextRun({
          text: `${project.researchType} · ${project.degreeProgram || 'Academic Program'} · ${project.institution || 'Institution'}`,
          size: 20,
          color: '475569',
        }),
      ],
      spacing: { after: 400 },
    }),
  );

  if (project.abstract) {
    children.push(
      new Paragraph({ text: 'Abstract', heading: HeadingLevel.HEADING_1, spacing: { before: 240, after: 120 } }),
      new Paragraph({ text: project.abstract, spacing: { after: 240 } }),
    );
  }

  for (const ch of sorted) {
    children.push(
      new Paragraph({
        text: `${ch.code}: ${ch.title}`,
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 320, after: 160 },
        pageBreakBefore: true,
      }),
    );

    const lines = (ch.plainText || '')
      .split(/\n{1,}/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      children.push(new Paragraph({ text: '[Chapter content pending]', spacing: { after: 160 } }));
    } else {
      for (const line of lines) {
        children.push(new Paragraph({ text: line, spacing: { after: 160, line: 360 } }));
      }
    }
  }

  if (references.length > 0) {
    children.push(
      new Paragraph({
        text: `References (${project.citationStyle})`,
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 320, after: 160 },
        pageBreakBefore: true,
      }),
    );
    references.forEach((ref, idx) => {
      children.push(
        new Paragraph({
          text: formatCitation(ref, project.citationStyle, idx + 1),
          spacing: { after: 120 },
        }),
      );
    });
  }

  const doc = new Document({
    sections: [{ properties: {}, children }],
  });
  const blob = await Packer.toBlob(doc);
  triggerDownload(blob, `${safeFileName(project.title)}-manuscript.docx`);
}

export function exportReportMarkdown(
  project: ResearchProject,
  evaluation: EvaluationSnapshot | null,
  consistency: ConsistencyCheck | null,
): void {
  const lines: string[] = [
    `# THESISMATE AI Report: ${project.title}`,
    `Generated: ${new Date().toLocaleString()}`,
    `Institution: ${project.institution || 'Not specified'}`,
    `Program: ${project.degreeProgram || 'Not specified'}`,
    `Citation Style: ${project.citationStyle}`,
    '',
  ];

  if (evaluation) {
    lines.push(`## Evaluation Summary (Overall: ${evaluation.overallScore}/100)`);
    lines.push(evaluation.evidenceSummary, '');
    lines.push('| Dimension | Score | Basis | Priority Action |');
    lines.push('| --- | ---: | --- | --- |');
    for (const s of evaluation.scores) {
      lines.push(`| ${s.dimension} | ${s.score} | ${s.calculationBasis.replaceAll('|', '/')} | ${s.priorityAction.replaceAll('|', '/')} |`);
    }
    lines.push('');
  }

  if (consistency) {
    lines.push('## Consistency Checker Findings');
    lines.push(consistency.summary, '');
    for (const f of consistency.findings) {
      lines.push(`### [${f.severity}] ${f.chapter} — ${f.category}`);
      lines.push(`- Explanation: ${f.explanation}`);
      lines.push(`- Evidence: ${f.evidence}`);
      lines.push(`- Recommended Correction: ${f.recommendedCorrection}`);
      lines.push('');
    }
  }

  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
  triggerDownload(blob, `${safeFileName(project.title)}-report.md`);
}

export function exportTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  triggerDownload(blob, filename);
}
