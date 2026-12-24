import React, { useMemo } from 'react';
import katex from 'katex';

interface MathTextProps {
  text: string;
  className?: string;
}

interface Segment {
  kind: 'text' | 'inline' | 'display';
  value: string;
}

function splitLatexSegments(input: string): Segment[] {
  if (!input) return [];
  const regex = /(\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$(?!\$)(?:\\.|[^$\\])+\$)/g;
  const out: Segment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      out.push({ kind: 'text', value: input.slice(lastIndex, match.index) });
    }
    const token = match[0];
    if (token.startsWith('$$') && token.endsWith('$$')) {
      out.push({ kind: 'display', value: token.slice(2, -2).trim() });
    } else if (token.startsWith('\\[') && token.endsWith('\\]')) {
      out.push({ kind: 'display', value: token.slice(2, -2).trim() });
    } else if (token.startsWith('\\(') && token.endsWith('\\)')) {
      out.push({ kind: 'inline', value: token.slice(2, -2).trim() });
    } else if (token.startsWith('$') && token.endsWith('$')) {
      out.push({ kind: 'inline', value: token.slice(1, -1).trim() });
    }
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < input.length) {
    out.push({ kind: 'text', value: input.slice(lastIndex) });
  }
  return out;
}

/**
 * Safe KaTeX renderer for mixed prose and LaTeX math expressions.
 * Plain text is always rendered as React text nodes.
 */
export const MathText: React.FC<MathTextProps> = ({ text, className = '' }) => {
  const segments = useMemo(() => splitLatexSegments(text), [text]);

  return (
    <span className={`whitespace-pre-wrap leading-relaxed ${className}`}>
      {segments.map((seg, idx) => {
        if (seg.kind === 'text') {
          return <React.Fragment key={idx}>{seg.value}</React.Fragment>;
        }
        try {
          const html = katex.renderToString(seg.value, {
            displayMode: seg.kind === 'display',
            throwOnError: false,
            strict: false,
            trust: false,
          });
          if (seg.kind === 'display') {
            return (
              <span
                key={idx}
                className="block my-2 overflow-x-auto"
                dangerouslySetInnerHTML={{ __html: html }}
              />
            );
          }
          return <span key={idx} dangerouslySetInnerHTML={{ __html: html }} />;
        } catch {
          return (
            <code key={idx} className="font-mono text-xs bg-[#E9EEF4] px-1 py-0.5 rounded">
              {seg.value}
            </code>
          );
        }
      })}
    </span>
  );
};
