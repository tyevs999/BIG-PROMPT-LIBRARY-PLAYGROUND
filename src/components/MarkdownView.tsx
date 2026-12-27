import React from 'react';

interface MarkdownViewProps {
  content: string;
  className?: string;
}

function parseInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRegex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\((https?:\/\/[^\s)]+)\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${idx++}`;
    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="font-mono text-[0.87em] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--text-primary)] border border-[var(--border-hairline)]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-[var(--text-primary)]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(token);
      if (linkMatch) {
        nodes.push(
          <a
            key={key}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--accent-text)] underline underline-offset-2 hover:opacity-80"
          >
            {linkMatch[1]}
          </a>
        );
      } else {
        nodes.push(token);
      }
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

export function MarkdownView({ content, className = '' }: MarkdownViewProps) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const elements: React.ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (line.trim().startsWith('```')) {
      const lang = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing fence
      elements.push(
        <div
          key={`code-${blockKey++}`}
          className="my-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] overflow-hidden"
        >
          {lang && (
            <div className="px-3 py-1.5 text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border-hairline)]">
              {lang}
            </div>
          )}
          <pre className="p-3.5 overflow-x-auto text-[12.5px] leading-relaxed font-mono text-[var(--text-primary)]">
            <code>{codeLines.join('\n')}</code>
          </pre>
        </div>
      );
      continue;
    }

    // Blank line
    if (!line.trim()) {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
      elements.push(
        <hr key={`hr-${blockKey++}`} className="my-5 border-[var(--border-hairline)]" />
      );
      i++;
      continue;
    }

    // Headings
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(line);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2].trim();
      const k = `h-${blockKey++}`;
      if (level === 1) {
        elements.push(
          <h1 key={k} className="text-xl font-bold tracking-tight text-[var(--text-primary)] mt-5 mb-2.5 first:mt-0">
            {parseInline(text, k)}
          </h1>
        );
      } else if (level === 2) {
        elements.push(
          <h2 key={k} className="text-[16.5px] font-semibold tracking-tight text-[var(--text-primary)] mt-5 mb-2 pb-1.5 border-b border-[var(--border-hairline)] first:mt-0">
            {parseInline(text, k)}
          </h2>
        );
      } else if (level === 3) {
        elements.push(
          <h3 key={k} className="text-[14.5px] font-semibold text-[var(--text-primary)] mt-4 mb-1.5 first:mt-0">
            {parseInline(text, k)}
          </h3>
        );
      } else {
        elements.push(
          <h4 key={k} className="text-[13px] font-semibold uppercase tracking-wide text-[var(--text-secondary)] mt-3 mb-1">
            {parseInline(text, k)}
          </h4>
        );
      }
      i++;
      continue;
    }

    // Blockquote
    if (line.trim().startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      const k = `bq-${blockKey++}`;
      elements.push(
        <blockquote
          key={k}
          className="my-3 pl-3.5 py-1 border-l-2 border-[var(--border-strong)] text-[13.5px] text-[var(--text-secondary)] italic bg-[var(--bg-subtle)]/50 rounded-r"
        >
          {parseInline(quoteLines.join(' '), k)}
        </blockquote>
      );
      continue;
    }

    // Markdown table
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|[\s|:-]+\|?\s*$/.test(lines[i + 1])
    ) {
      const splitRow = (row: string) =>
        row
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());

      const headers = splitRow(line);
      i += 2; // skip header and separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        rows.push(splitRow(lines[i]));
        i++;
      }
      const k = `tbl-${blockKey++}`;
      elements.push(
        <div key={k} className="my-3 overflow-x-auto rounded-lg border border-[var(--border-hairline)]">
          <table className="w-full text-left text-[13px] border-collapse">
            <thead className="bg-[var(--bg-subtle)] border-b border-[var(--border-hairline)]">
              <tr>
                {headers.map((h, hi) => (
                  <th
                    key={`${k}-h-${hi}`}
                    className="px-3 py-2 text-[11.5px] font-semibold uppercase tracking-wide text-[var(--text-muted)]"
                  >
                    {parseInline(h, `${k}-h-${hi}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {rows.map((row, ri) => (
                <tr key={`${k}-r-${ri}`}>
                  {headers.map((_, ci) => (
                    <td
                      key={`${k}-r-${ri}-c-${ci}`}
                      className="px-3 py-2 text-[var(--text-secondary)] align-top"
                    >
                      {parseInline(row[ci] ?? '', `${k}-r-${ri}-c-${ci}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Unordered list
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, ''));
        i++;
      }
      const k = `ul-${blockKey++}`;
      elements.push(
        <ul key={k} className="my-2.5 ml-5 list-disc space-y-1 text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
          {items.map((item, idx) => (
            <li key={`${k}-${idx}`}>{parseInline(item, `${k}-${idx}`)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i++;
      }
      const k = `ol-${blockKey++}`;
      elements.push(
        <ol key={k} className="my-2.5 ml-5 list-decimal space-y-1 text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
          {items.map((item, idx) => (
            <li key={`${k}-${idx}`}>{parseInline(item, `${k}-${idx}`)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph (gather contiguous normal lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('```') &&
      !/^(#{1,4})\s+/.test(lines[i]) &&
      !lines[i].trim().startsWith('>') &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !/^(-{3,}|\*{3,}|_{3,})$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    const k = `p-${blockKey++}`;
    elements.push(
      <p key={k} className="my-2 text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
        {parseInline(paraLines.join(' '), k)}
      </p>
    );
  }

  return <div className={`min-w-0 break-words ${className}`}>{elements}</div>;
}
