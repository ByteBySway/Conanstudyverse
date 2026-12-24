import { memo, useMemo, useState, type ReactNode } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import rehypeKatex from 'rehype-katex';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import { Check, Copy } from 'lucide-react';

interface ConanMarkdownRendererProps {
  content: string;
}

const REMARK_PLUGINS = [remarkGfm, remarkMath];
const REHYPE_PLUGINS = [
  [
    rehypeKatex,
    {
      trust: false,
      strict: false,
      maxExpand: 500,
      maxSize: 10,
    },
  ],
] as NonNullable<React.ComponentProps<typeof ReactMarkdown>['rehypePlugins']>;

const CODE_KEYWORDS = new Set([
  'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue',
  'def', 'default', 'delete', 'elif', 'else', 'enum', 'export', 'extends',
  'false', 'finally', 'for', 'from', 'function', 'if', 'import', 'in',
  'interface', 'is', 'lambda', 'let', 'new', 'none', 'None', 'null', 'or',
  'and', 'not', 'pass', 'private', 'public', 'readonly', 'return', 'select',
  'SELECT', 'FROM', 'WHERE', 'INSERT', 'UPDATE', 'DELETE', 'JOIN', 'ORDER',
  'GROUP', 'BY', 'AS', 'CREATE', 'TABLE', 'static', 'switch', 'this', 'throw',
  'true', 'True', 'False', 'try', 'type', 'typeof', 'undefined', 'var', 'void',
  'while', 'with', 'yield',
]);

const TOKEN_RE =
  /(\/\/.*$|#.*$|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b(?=\s*\()|\b[A-Za-z_][A-Za-z0-9_]*\b)/gm;

function renderHighlightedCode(code: string, language?: string): ReactNode {
  const isCommentHashLang =
    language && /^(py|python|sh|bash|zsh|yaml|yml|toml|r|ruby|rb)$/i.test(language);

  const lines = code.split('\n');
  return lines.map((line, lineIdx) => {
    const tokens: ReactNode[] = [];
    let lastIndex = 0;
    TOKEN_RE.lastIndex = 0;

    let match: RegExpExecArray | null;
    let tokIdx = 0;
    while ((match = TOKEN_RE.exec(line)) !== null) {
      if (match.index > lastIndex) {
        tokens.push(line.slice(lastIndex, match.index));
      }
      const part = match[0];
      let className = '';

      if (part.startsWith('//') || part.startsWith('/*') || (isCommentHashLang && part.startsWith('#'))) {
        className = 'text-slate-500 italic';
      } else if (part.startsWith('"') || part.startsWith("'") || part.startsWith('`')) {
        className = 'text-emerald-700 dark:text-emerald-300';
      } else if (/^\d/.test(part)) {
        className = 'text-amber-700 dark:text-amber-300';
      } else if (CODE_KEYWORDS.has(part)) {
        className = 'text-blue-700 dark:text-blue-400 font-medium';
      } else if (line.slice(match.index + part.length).trimStart().startsWith('(')) {
        className = 'text-sky-700 dark:text-sky-300';
      }

      tokens.push(
        className ? (
          <span key={`${lineIdx}_${tokIdx}`} className={className}>
            {part}
          </span>
        ) : (
          part
        ),
      );
      tokIdx += 1;
      lastIndex = match.index + part.length;
    }

    if (lastIndex < line.length) {
      tokens.push(line.slice(lastIndex));
    }

    return (
      <span key={lineIdx} className="block min-h-[1.5em]">
        {tokens.length > 0 ? tokens : ' '}
      </span>
    );
  });
}

function CodeBlock({
  className,
  children,
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const text = String(children ?? '').replace(/\n$/, '');
  const langMatch = /language-([\w-]+)/.exec(className || '');
  const language = langMatch?.[1] || '';

  const highlighted = useMemo(() => renderHighlightedCode(text, language), [text, language]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  return (
    <div className="my-3.5 overflow-hidden rounded-xl border border-slate-900/10 bg-[#f4f6f9] dark:border-white/10 dark:bg-[#0c0e13]">
      <div className="flex items-center justify-between border-b border-slate-900/8 bg-slate-900/[0.03] px-3.5 py-2 text-[11px] text-slate-600 dark:border-white/8 dark:bg-white/[0.025] dark:text-slate-400">
        <span className="font-mono-tabular font-medium tracking-wider lowercase">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-900/8 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" aria-hidden="true" />
              <span>Copy code</span>
            </>
          )}
        </button>
      </div>
      <pre className="font-mono-tabular overflow-x-auto p-3.5 text-[12.5px] leading-relaxed text-slate-900 dark:text-slate-100">
        <code className={className}>{highlighted}</code>
      </pre>
    </div>
  );
}

const MARKDOWN_COMPONENTS: Components = {
  h1: ({ children }) => (
    <h1 className="font-display mt-5 mb-2 text-xl font-semibold tracking-tight text-slate-950 dark:text-white">
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className="font-display mt-4 mb-2 text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="font-display mt-3.5 mb-1.5 text-base font-semibold text-slate-900 dark:text-slate-100">
      {children}
    </h3>
  ),
  p: ({ children }) => (
    <p className="leading-[1.72] text-slate-800 dark:text-slate-200">{children}</p>
  ),
  ul: ({ children }) => (
    <ul className="my-2 list-disc space-y-1.5 pl-5 text-slate-800 dark:text-slate-200">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="my-2 list-decimal space-y-1.5 pl-5 text-slate-800 dark:text-slate-200">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  strong: ({ children }) => (
    <strong className="font-semibold text-slate-950 dark:text-white">{children}</strong>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-3 rounded-xl border border-slate-900/10 bg-slate-900/[0.025] px-4 py-2.5 text-sm text-slate-700 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300">
      {children}
    </blockquote>
  ),
  table: ({ children }) => (
    <div className="my-3.5 overflow-x-auto rounded-xl border border-slate-900/10 dark:border-white/10">
      <table className="w-full border-collapse text-left text-xs sm:text-sm">{children}</table>
    </div>
  ),
  thead: ({ children }) => (
    <thead className="border-b border-slate-900/10 bg-slate-900/[0.04] text-slate-900 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100">
      {children}
    </thead>
  ),
  th: ({ children }) => <th className="px-3.5 py-2.5 font-semibold">{children}</th>,
  td: ({ children }) => (
    <td className="border-t border-slate-900/8 px-3.5 py-2 text-slate-700 dark:border-white/8 dark:text-slate-300">
      {children}
    </td>
  ),
  code: ({ className, children, ...props }) => {
    const isBlock = Boolean(className) || String(children ?? '').includes('\n');
    if (isBlock) {
      return <CodeBlock className={className}>{children}</CodeBlock>;
    }
    return (
      <code
        className="font-mono-tabular rounded-md border border-slate-900/10 bg-slate-900/[0.05] px-1.5 py-0.5 text-[13px] text-blue-700 dark:border-white/10 dark:bg-white/[0.07] dark:text-blue-300"
        {...props}
      >
        {children}
      </code>
    );
  },
  a: ({ href, children }) => {
    const safeHref = href && /^https?:\/\//i.test(href) ? href : undefined;
    if (!safeHref) return <span>{children}</span>;
    return (
      <a
        href={safeHref}
        target="_blank"
        rel="noopener noreferrer"
        className="text-blue-700 underline underline-offset-2 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300"
      >
        {children}
      </a>
    );
  },
};

function normalizeMathDelimiters(raw: string): string {
  if (!raw || (!raw.includes('\\(') && !raw.includes('\\['))) {
    return raw;
  }
  const segments = raw.split(/(```[\s\S]*?```|`[^`\n]+`)/g);
  return segments
    .map((segment, index) => {
      if (index % 2 === 1) return segment;
      return segment
        .replace(/\\\[([\s\S]+?)\\\]/g, (_m, expr: string) => `\n$$\n${expr.trim()}\n$$\n`)
        .replace(/\\\((.+?)\\\)/g, (_m, expr: string) => `$${expr.trim()}$`);
    })
    .join('');
}

export const ConanMarkdownRenderer = memo(function ConanMarkdownRenderer({
  content,
}: ConanMarkdownRendererProps) {
  const normalizedContent = useMemo(() => normalizeMathDelimiters(content), [content]);
  return (
    <div className="conan-markdown space-y-3 text-[15px] leading-[1.72] text-slate-900 dark:text-slate-100">
      <ReactMarkdown
        remarkPlugins={REMARK_PLUGINS}
        rehypePlugins={REHYPE_PLUGINS}
        components={MARKDOWN_COMPONENTS}
      >
        {normalizedContent}
      </ReactMarkdown>
    </div>
  );
});
