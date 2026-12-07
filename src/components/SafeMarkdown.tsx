import React, {useState} from 'react';
import {Check, Copy} from 'lucide-react';

interface SafeMarkdownProps {
  content: string;
}

function isSafeUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const CodeBlock: React.FC<{lang: string; code: string}> = ({lang, code}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-slate-200 dark:border-white/10 bg-slate-900 text-slate-100">
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-white/10 text-xs text-slate-400">
        <span className="font-mono">{lang || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-[#00D9FF]" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto text-[13px] leading-relaxed font-mono">
        <code>{code}</code>
      </pre>
    </div>
  );
};

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Matches `code`, **bold**, *italic*, [label](url)
  const tokenRegex = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[[^\]\n]+\]\(([^)\s]+)\))/g;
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
          className="px-1.5 py-0.5 rounded-md bg-slate-200/80 dark:bg-white/10 text-[#0B5FCC] dark:text-[#7DD3FC] font-mono text-[0.88em]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-slate-950 dark:text-white">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]\n]+)\]\(([^)\s]+)\)$/);
      if (linkMatch && isSafeUrl(linkMatch[2])) {
        nodes.push(
          <a
            key={key}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#168BFF] dark:text-[#00D9FF] underline underline-offset-2 hover:opacity-80"
          >
            {linkMatch[1]}
          </a>,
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

export const SafeMarkdown: React.FC<SafeMarkdownProps> = ({content}) => {
  const blocks: React.ReactNode[] = [];
  const fenceRegex = /```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let blockId = 0;

  const pushProse = (prose: string) => {
    const lines = prose.split('\n');
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) {
        i++;
        continue;
      }

      if (/^---+$|^\*\*\*+$/.test(trimmed)) {
        blocks.push(
          <hr key={`hr-${blockId++}`} className="my-3 border-slate-200 dark:border-white/10" />,
        );
        i++;
        continue;
      }

      const headingMatch = trimmed.match(/^(#{1,3})\s+(.*)$/);
      if (headingMatch) {
        const level = headingMatch[1].length;
        const hText = headingMatch[2];
        const cls =
          level === 1
            ? 'text-lg font-semibold mt-4 mb-1.5 text-slate-950 dark:text-white'
            : level === 2
              ? 'text-base font-semibold mt-3.5 mb-1.5 text-slate-950 dark:text-white'
              : 'text-[15px] font-semibold mt-3 mb-1 text-slate-900 dark:text-slate-100';
        blocks.push(
          <div key={`h-${blockId++}`} className={cls}>
            {renderInline(hText, `hi-${blockId}`)}
          </div>,
        );
        i++;
        continue;
      }

      // Unordered list
      if (/^[-*•]\s+/.test(trimmed)) {
        const items: string[] = [];
        while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
          i++;
        }
        blocks.push(
          <ul key={`ul-${blockId++}`} className="my-2 ps-5 space-y-1.5 list-disc marker:text-[#168BFF]">
            {items.map((it, idx) => (
              <li key={idx} className="leading-relaxed">
                {renderInline(it, `uli-${blockId}-${idx}`)}
              </li>
            ))}
          </ul>,
        );
        continue;
      }

      // Ordered list
      if (/^\d+\.\s+/.test(trimmed)) {
        const items: string[] = [];
        while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
          i++;
        }
        blocks.push(
          <ol key={`ol-${blockId++}`} className="my-2 ps-5 space-y-1.5 list-decimal marker:text-[#168BFF] marker:font-mono marker:text-xs">
            {items.map((it, idx) => (
              <li key={idx} className="leading-relaxed">
                {renderInline(it, `oli-${blockId}-${idx}`)}
              </li>
            ))}
          </ol>,
        );
        continue;
      }

      // Paragraph accumulation
      const paraLines: string[] = [];
      while (
        i < lines.length &&
        lines[i].trim() !== '' &&
        !/^(#{1,3})\s+/.test(lines[i].trim()) &&
        !/^[-*•]\s+/.test(lines[i].trim()) &&
        !/^\d+\.\s+/.test(lines[i].trim()) &&
        !/^---+$|^\*\*\*+$/.test(lines[i].trim())
      ) {
        paraLines.push(lines[i]);
        i++;
      }

      blocks.push(
        <p key={`p-${blockId++}`} className="my-1.5 leading-[1.7] whitespace-pre-wrap break-words">
          {renderInline(paraLines.join('\n'), `pi-${blockId}`)}
        </p>,
      );
    }
  };

  while ((match = fenceRegex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      pushProse(content.slice(lastIndex, match.index));
    }
    blocks.push(
      <CodeBlock
        key={`cb-${blockId++}`}
        lang={(match[1] || '').trim()}
        code={(match[2] || '').replace(/\n$/, '')}
      />,
    );
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < content.length) {
    pushProse(content.slice(lastIndex));
  }

  return <div className="text-[15px] text-slate-800 dark:text-slate-100">{blocks}</div>;
};
