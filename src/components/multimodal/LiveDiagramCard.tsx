import { ArrowRight, X } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { LiveDiagramPayload } from '../../lib/multimodal/types';

interface LiveDiagramCardProps {
  diagram: LiveDiagramPayload;
  onDismiss: () => void;
}

export function LiveDiagramCard({ diagram, onDismiss }: LiveDiagramCardProps) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900/90">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-emerald-600 dark:text-emerald-400">
            {diagram.kind}
          </p>
          <h4 className="mt-0.5 truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            {diagram.title}
          </h4>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close visual card"
          className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {diagram.summary && (
        <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
          {diagram.summary}
        </p>
      )}

      {diagram.kind === 'equation' && diagram.latex && (
        <div className="mt-2.5 overflow-x-auto rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-center text-sm dark:border-zinc-800 dark:bg-zinc-950">
          <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
            {`$$${diagram.latex}$$`}
          </ReactMarkdown>
        </div>
      )}

      {diagram.kind === 'flowchart' && diagram.items && diagram.items.length > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {diagram.items.map((item, idx) => (
            <div key={`${item}-${idx}`} className="flex items-center gap-1.5">
              <span className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-100">
                {idx + 1}. {item}
              </span>
              {idx < diagram.items!.length - 1 && (
                <ArrowRight className="h-3 w-3 shrink-0 text-emerald-500" />
              )}
            </div>
          ))}
        </div>
      )}

      {diagram.kind === 'concept' && diagram.items && diagram.items.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs text-zinc-700 dark:text-zinc-300">
          {diagram.items.map((item, idx) => (
            <li key={`${item}-${idx}`} className="flex gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}

      {diagram.kind === 'graph' && diagram.points && diagram.points.length > 0 && (
        <div className="mt-2.5 h-40 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={diagram.points}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(161,161,170,0.2)" />
              <XAxis dataKey="label" tick={{ fontSize: 10 }} stroke="#71717A" />
              <YAxis tick={{ fontSize: 10 }} stroke="#71717A" width={30} />
              <Tooltip />
              <Bar dataKey="value" fill="#10B981" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
