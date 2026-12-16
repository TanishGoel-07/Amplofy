// ========================================================
// SECURE & INTERACTIVE AI MARKDOWN RENDERER
// Code blocks with one-click copy, internal router links,
// typography, and sanitization
// ========================================================

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, ExternalLink } from 'lucide-react';

interface AIMarkdownRendererProps {
  content: string;
  className?: string;
}

export default function AIMarkdownRenderer({ content, className = '' }: AIMarkdownRendererProps) {
  // Split content by code blocks first
  const parts = content.split(/(```[\s\S]*?```)/g);

  return (
    <div className={`space-y-3 leading-relaxed text-sm ${className}`}>
      {parts.map((part, index) => {
        if (part.startsWith('```') && part.endsWith('```')) {
          return <CodeBlock key={index} raw={part} />;
        }
        return <ProseBlock key={index} text={part} />;
      })}
    </div>
  );
}

function CodeBlock({ raw }: { raw: string }) {
  const [copied, setCopied] = useState(false);

  // Extract language and code
  const match = raw.match(/^```(\w*)\n?([\s\S]*?)```$/);
  const lang = match ? match[1] || 'code' : 'code';
  const code = match ? match[2].trim() : raw.replace(/```/g, '').trim();

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="my-3 rounded-xl overflow-hidden border border-slate-700/60 bg-slate-900/90 shadow-md text-xs">
      <div className="flex items-center justify-between px-3 py-1.5 bg-slate-800/80 border-b border-slate-700/50 text-slate-400 font-mono">
        <span className="uppercase text-[10px] tracking-wider font-semibold text-teal-400">{lang}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1 text-[11px] hover:text-white transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-emerald-400">Copied!</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-3 overflow-x-auto font-mono text-slate-200 text-xs leading-5">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function ProseBlock({ text }: { text: string }) {
  const lines = text.split('\n');

  return (
    <div className="space-y-2">
      {lines.map((line, idx) => {
        const trimmed = line.trim();

        if (!trimmed) {
          return <div key={idx} className="h-1.5" />;
        }

        // Heading 3: ###
        if (trimmed.startsWith('### ')) {
          return (
            <h4 key={idx} className="text-base font-bold text-slate-900 dark:text-white mt-3 mb-1 tracking-tight">
              {renderInline(trimmed.replace(/^### /, ''))}
            </h4>
          );
        }

        // Heading 4: ####
        if (trimmed.startsWith('#### ')) {
          return (
            <h5 key={idx} className="text-sm font-semibold text-slate-800 dark:text-slate-200 mt-2.5 mb-1">
              {renderInline(trimmed.replace(/^#### /, ''))}
            </h5>
          );
        }

        // Bulleted list: - or *
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-2">
              <span className="w-1.5 h-1.5 rounded-full bg-teal-500 mt-2 shrink-0" />
              <span className="flex-1 text-slate-700 dark:text-slate-300">
                {renderInline(trimmed.replace(/^[-*] /, ''))}
              </span>
            </div>
          );
        }

        // Numbered list: 1. 2. etc.
        const numMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
        if (numMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-2">
              <span className="text-xs font-bold text-teal-600 dark:text-teal-400 font-mono mt-0.5 shrink-0">
                {numMatch[1]}.
              </span>
              <span className="flex-1 text-slate-700 dark:text-slate-300">
                {renderInline(numMatch[2])}
              </span>
            </div>
          );
        }

        // Blockquote: >
        if (trimmed.startsWith('> ')) {
          return (
            <blockquote
              key={idx}
              className="border-l-2 border-teal-500/80 pl-3 py-1 my-1.5 bg-teal-500/5 dark:bg-teal-500/10 rounded-r text-slate-700 dark:text-slate-300 italic text-xs"
            >
              {renderInline(trimmed.replace(/^>\s*/, ''))}
            </blockquote>
          );
        }

        // Standard Paragraph
        return (
          <p key={idx} className="text-slate-700 dark:text-slate-300 leading-relaxed">
            {renderInline(line)}
          </p>
        );
      })}
    </div>
  );
}

/**
 * Inline Parser for Bold, Italic, Inline Code, and Router Links
 */
function renderInline(str: string): React.ReactNode {
  // Regex to match links [label](url), bold **bold**, inline code `code`, and italic *italic*
  const pattern = /(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  const tokens = str.split(pattern);

  return tokens.map((token, i) => {
    // 1. Link [label](url)
    const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      const label = linkMatch[1];
      const url = linkMatch[2];
      const isInternal = url.startsWith('/') || url.startsWith('#');

      if (isInternal) {
        return (
          <Link
            key={i}
            to={url}
            className="inline-flex items-center gap-0.5 font-semibold text-[#0F766E] dark:text-teal-400 hover:text-teal-700 dark:hover:text-teal-300 underline underline-offset-2 transition-colors"
          >
            {label}
          </Link>
        );
      }

      return (
        <a
          key={i}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-0.5 font-semibold text-[#0F766E] dark:text-teal-400 hover:underline"
        >
          {label}
          <ExternalLink className="w-3 h-3 inline ml-0.5 opacity-70" />
        </a>
      );
    }

    // 2. Bold **text**
    if (token.startsWith('**') && token.endsWith('**')) {
      return (
        <strong key={i} className="font-bold text-slate-900 dark:text-white">
          {token.slice(2, -2)}
        </strong>
      );
    }

    // 3. Inline code `code`
    if (token.startsWith('`') && token.endsWith('`')) {
      return (
        <code
          key={i}
          className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-mono text-xs text-teal-700 dark:text-teal-300 border border-slate-200 dark:border-slate-700/80"
        >
          {token.slice(1, -1)}
        </code>
      );
    }

    // 4. Italic *text*
    if (token.startsWith('*') && token.endsWith('*')) {
      return (
        <em key={i} className="italic text-slate-800 dark:text-slate-200">
          {token.slice(1, -1)}
        </em>
      );
    }

    return token;
  });
}
