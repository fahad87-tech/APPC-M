import React, { useMemo } from 'react';
import katex from 'katex';

/** Escape unescaped `%` inside pure math strings so KaTeX does not treat `%` as a LaTeX comment. */
function sanitizeLatexMath(math: string): string {
  return math.replace(/(^|[^\\])%/g, '$1\\%');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br />');
}

export function renderMathContentToHtml(content: string, block = false): string {
  if (!content) return '';

  // If block is explicitly true and content has no $ or \( / \[ delimiters, render as a single formula block
  if (
    block &&
    !content.includes('$') &&
    !content.includes('\\(') &&
    !content.includes('\\[')
  ) {
    try {
      return katex.renderToString(sanitizeLatexMath(content), {
        displayMode: true,
        throwOnError: false,
      });
    } catch {
      return escapeHtml(content);
    }
  }

  // Split by $$...$$, $...$, \[...\], or \(...\)
  const regex = /(\$\$[\s\S]*?\$\$|\$[^$\n]+?\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\))/g;
  const parts = content.split(regex);

  return parts
    .map((part) => {
      if (!part) return '';
      if (part.startsWith('$$') && part.endsWith('$$') && part.length >= 4) {
        const math = sanitizeLatexMath(part.slice(2, -2).trim());
        try {
          return katex.renderToString(math, { displayMode: true, throwOnError: false });
        } catch {
          return escapeHtml(part);
        }
      }
      if (part.startsWith('$') && part.endsWith('$') && part.length >= 2) {
        const math = sanitizeLatexMath(part.slice(1, -1).trim());
        try {
          return katex.renderToString(math, { displayMode: false, throwOnError: false });
        } catch {
          return escapeHtml(part);
        }
      }
      if (part.startsWith('\\[') && part.endsWith('\\]') && part.length >= 4) {
        const math = sanitizeLatexMath(part.slice(2, -2).trim());
        try {
          return katex.renderToString(math, { displayMode: true, throwOnError: false });
        } catch {
          return escapeHtml(part);
        }
      }
      if (part.startsWith('\\(') && part.endsWith('\\)') && part.length >= 4) {
        const math = sanitizeLatexMath(part.slice(2, -2).trim());
        try {
          return katex.renderToString(math, { displayMode: false, throwOnError: false });
        } catch {
          return escapeHtml(part);
        }
      }
      return escapeHtml(part);
    })
    .join('');
}

interface MathRendererProps {
  content: string;
  block?: boolean;
  className?: string;
}

export const MathRenderer: React.FC<MathRendererProps> = ({
  content,
  block = false,
  className = '',
}) => {
  const renderedHtml = useMemo(
    () => renderMathContentToHtml(content, block),
    [content, block]
  );

  return (
    <span
      className={`katex-math-container ${className || ''}`}
      dangerouslySetInnerHTML={{ __html: renderedHtml }}
    />
  );
};
