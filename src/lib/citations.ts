import type { CitationReference, CitationStyle } from '../types';

export function formatCitation(ref: CitationReference, style: CitationStyle, index = 1): string {
  const authors = ref.authors.trim() || 'Unknown Author';
  const year = ref.year.trim() || 'n.d.';
  const title = ref.title.trim() || 'Untitled';
  const source = ref.source.trim();
  const volIssue = [
    ref.volume ? `${ref.volume}` : '',
    ref.issue ? `(${ref.issue})` : '',
  ]
    .filter(Boolean)
    .join('');
  const pages = ref.pages ? ref.pages.trim() : '';
  const doi = ref.doi ? `https://doi.org/${ref.doi.replace(/^https?:\/\/doi\.org\//i, '')}` : '';
  const link = doi || ref.url || '';

  switch (style) {
    case 'IEEE': {
      const parts = [
        `[${index}] ${authors},`,
        `"${title},"`,
        source ? `${source},` : '',
        ref.volume ? `vol. ${ref.volume},` : '',
        ref.issue ? `no. ${ref.issue},` : '',
        pages ? `pp. ${pages},` : '',
        `${year}.`,
        link ? `Available: ${link}` : '',
      ];
      return parts.filter(Boolean).join(' ');
    }
    case 'MLA': {
      const parts = [
        `${authors}.`,
        `"${title}."`,
        source ? `${source},` : '',
        ref.volume ? `vol. ${ref.volume},` : '',
        ref.issue ? `no. ${ref.issue},` : '',
        `${year},`,
        pages ? `pp. ${pages}.` : '',
        link ? `${link}.` : '',
      ];
      return parts.filter(Boolean).join(' ');
    }
    case 'Chicago': {
      const parts = [
        `${authors}.`,
        `"${title}."`,
        source ? `${source}` : '',
        volIssue ? `${volIssue}` : '',
        `(${year}):`,
        pages ? `${pages}.` : '',
        link ? `${link}.` : '',
      ];
      return parts.filter(Boolean).join(' ');
    }
    case 'Custom':
      return `${authors} (${year}). ${title}. ${source}${volIssue ? `, ${volIssue}` : ''}${pages ? `, ${pages}` : ''}${link ? `. ${link}` : ''}.`;
    case 'APA 7':
    default: {
      const parts = [
        `${authors} (${year}).`,
        `${title}.`,
        source ? `${source}${volIssue ? `, ${volIssue}` : ''}${pages ? `, ${pages}` : ''}.` : '',
        link,
      ];
      return parts.filter(Boolean).join(' ');
    }
  }
}

export function formatInTextCitation(ref: CitationReference, style: CitationStyle, index = 1): string {
  const firstAuthor = (ref.authors.split(',')[0] || 'Author').trim().split(' ')[0] || 'Author';
  const year = ref.year.trim() || 'n.d.';
  if (style === 'IEEE') return `[${index}]`;
  if (style === 'MLA') return `(${firstAuthor}${ref.pages ? ` ${ref.pages}` : ''})`;
  return `(${firstAuthor}, ${year})`;
}
