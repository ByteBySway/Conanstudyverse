import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  HelpCircle,
  Layers,
  RotateCcw,
  Sigma,
  Table2,
  X,
} from 'lucide-react';
import type { MindmapBranch, SkydiveBoardData } from '../../lib/skydive/types';

interface SkydiveBoardPanelProps {
  board: SkydiveBoardData | null;
  onClose: () => void;
  onSaveBoardToNotes: (board: SkydiveBoardData) => void;
  onAskBoardFollowUp: (prompt: string) => void;
}

type BoardSectionTab = 'all' | 'mindmap' | 'formulas' | 'table' | 'practice';

function MindmapNode({ branch, depth = 0 }: { branch: MindmapBranch; depth?: number }) {
  const [expanded, setExpanded] = useState(true);
  const hasChildren = Boolean(branch.children && branch.children.length > 0);

  return (
    <div className={depth > 0 ? 'ml-4 border-l border-[#222222] pl-3' : ''}>
      <button
        type="button"
        onClick={() => hasChildren && setExpanded((v) => !v)}
        className={`flex w-full items-start gap-2 rounded-lg border border-[#222222] px-3 py-2.5 text-left transition-colors duration-150 ${
          hasChildren ? 'hover:border-[#303030] hover:bg-[#171717] cursor-pointer' : 'cursor-default'
        } ${depth === 0 ? 'bg-[#121212]' : 'bg-[#0E0E0E]'}`}
      >
        {hasChildren ? (
          expanded ? (
            <ChevronDown className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#10B981]" />
          ) : (
            <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#A1A1AA]" />
          )
        ) : (
          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#059669]" />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-[#F4F4F5]">{branch.title}</p>
          {branch.summary && (
            <p className="mt-0.5 text-xs leading-relaxed text-[#A1A1AA]">{branch.summary}</p>
          )}
        </div>
      </button>

      {hasChildren && expanded && (
        <div className="mt-1.5 flex flex-col gap-1.5">
          {branch.children!.map((child) => (
            <MindmapNode key={child.id} branch={child} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function SkydiveBoardPanel({
  board,
  onClose,
  onSaveBoardToNotes,
  onAskBoardFollowUp,
}: SkydiveBoardPanelProps) {
  const [section, setSection] = useState<BoardSectionTab>('all');
  const [revealedCards, setRevealedCards] = useState<Record<string, boolean>>({});
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [savedFlag, setSavedFlag] = useState(false);

  const handleSave = () => {
    if (!board) return;
    onSaveBoardToNotes(board);
    setSavedFlag(true);
    window.setTimeout(() => setSavedFlag(false), 1800);
  };

  if (!board) {
    return (
      <div className="flex h-full flex-col bg-[#0D0D0D]">
        <div className="flex h-13 shrink-0 items-center justify-between border-b border-[#222222] px-4">
          <span className="text-sm font-semibold tracking-tight text-[#F4F4F5]">
            Interactive Board
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Interactive Board"
            className="rounded-lg p-1.5 text-[#A1A1AA] transition-colors duration-150 hover:bg-[#171717] hover:text-[#F4F4F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
          <Layers className="h-7 w-7 text-[#059669]" />
          <p className="text-sm font-medium text-[#F4F4F5]">No visual board yet</p>
          <p className="max-w-xs text-xs leading-relaxed text-[#A1A1AA]">
            Switch to Skydive mode or tap Show Visual Board below any reply to generate mindmaps, formula cards, tables, and quick quizzes.
          </p>
          <button
            type="button"
            onClick={() => onAskBoardFollowUp('Generate a visual board with mindmap, formula cards, comparison table, and 1 quiz question for this topic.')}
            className="mt-1 rounded-lg bg-[#059669] px-4 py-2 text-xs font-medium text-white transition-colors duration-150 hover:bg-[#10B981]"
          >
            Build Board for Topic
          </button>
        </div>
      </div>
    );
  }

  const tabs: Array<{ id: BoardSectionTab; label: string; available: boolean }> = [
    { id: 'all', label: 'All', available: true },
    { id: 'mindmap', label: 'Mindmap', available: Boolean(board.mindmap?.length) },
    { id: 'formulas', label: 'Formulas', available: Boolean(board.formulas?.length) },
    { id: 'table', label: 'Table', available: Boolean(board.table) },
    {
      id: 'practice',
      label: 'Practice',
      available: Boolean(board.flashcards?.length || board.quiz),
    },
  ];

  const showMindmap = (section === 'all' || section === 'mindmap') && Boolean(board.mindmap?.length);
  const showFormulas = (section === 'all' || section === 'formulas') && Boolean(board.formulas?.length);
  const showTable = (section === 'all' || section === 'table') && Boolean(board.table);
  const showPractice =
    (section === 'all' || section === 'practice') && Boolean(board.flashcards?.length || board.quiz);

  return (
    <div className="flex h-full flex-col bg-[#0D0D0D]">
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#222222] px-4 py-3">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold text-[#F4F4F5]">{board.title}</h2>
          {board.subtitle && (
            <p className="truncate text-xs text-[#A1A1AA]">{board.subtitle}</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={handleSave}
            title="Save board to notes"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#222222] bg-[#121212] px-2.5 py-1.5 text-xs font-medium text-[#F4F4F5] transition-colors duration-150 hover:border-[#303030] hover:bg-[#171717]"
          >
            {savedFlag ? (
              <Check className="h-3.5 w-3.5 text-[#10B981]" />
            ) : (
              <Bookmark className="h-3.5 w-3.5 text-[#A1A1AA]" />
            )}
            <span>{savedFlag ? 'Saved' : 'Save'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Interactive Board"
            className="rounded-lg p-1.5 text-[#A1A1AA] transition-colors duration-150 hover:bg-[#171717] hover:text-[#F4F4F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Section Filter Tabs */}
      <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-[#222222] px-3 py-2">
        {tabs
          .filter((t) => t.available)
          .map((tab) => {
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSection(tab.id)}
                className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors duration-150 ${
                  active
                    ? 'bg-[#059669]/20 text-[#10B981]'
                    : 'text-[#A1A1AA] hover:bg-[#171717] hover:text-[#F4F4F5]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
      </div>

      {/* Scrollable Structured Blocks */}
      <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-4 py-4">
        {/* 1. Mindmap / Tree Nodes */}
        {showMindmap && board.mindmap && (
          <section className="flex flex-col gap-2.5">
            <div className="flex items-center gap-2 text-xs font-medium text-[#A1A1AA]">
              <Layers className="h-3.5 w-3.5 text-[#10B981]" />
              <span>Mindmap Nodes</span>
            </div>
            <div className="flex flex-col gap-2">
              {board.mindmap.map((branch) => (
                <MindmapNode key={branch.id} branch={branch} />
              ))}
            </div>
          </section>
        )}

        {/* 2. Formula / Equation Cards */}
        {showFormulas && board.formulas && (
          <section className="flex flex-col gap-2.5">
            <div className="flex items-center gap-2 text-xs font-medium text-[#A1A1AA]">
              <Sigma className="h-3.5 w-3.5 text-[#10B981]" />
              <span>Key Formulas</span>
            </div>
            <div className="flex flex-col gap-2.5">
              {board.formulas.map((f) => (
                <div
                  key={f.id}
                  className="rounded-xl border border-[#222222] bg-[#121212] p-3.5"
                >
                  <p className="text-xs font-medium text-[#A1A1AA]">{f.label}</p>
                  <div className="mt-2 overflow-x-auto rounded-lg bg-[#0A0A0A] px-3 py-2.5 text-sm text-[#F4F4F5]">
                    <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                      {`$$${f.equation}$$`}
                    </ReactMarkdown>
                  </div>
                  {f.steps && f.steps.length > 0 && (
                    <ul className="mt-2.5 space-y-1 text-xs leading-relaxed text-[#D4D4D8]">
                      {f.steps.map((step, i) => (
                        <li key={`${f.id}_s${i}`} className="flex gap-2">
                          <span className="font-mono-tabular text-[#10B981]">{i + 1}.</span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {f.unitNote && (
                    <p className="mt-2 text-[11px] text-[#71717A]">{f.unitNote}</p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 3. Comparison Table */}
        {showTable && board.table && (
          <section className="flex flex-col gap-2.5">
            <div className="flex items-center gap-2 text-xs font-medium text-[#A1A1AA]">
              <Table2 className="h-3.5 w-3.5 text-[#10B981]" />
              <span>{board.table.title}</span>
            </div>
            <div className="overflow-x-auto rounded-xl border border-[#222222] bg-[#121212]">
              <table className="w-full min-w-[320px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#222222] bg-[#0F0F0F]">
                    {board.table.headers.map((header) => (
                      <th
                        key={header}
                        className="px-3 py-2.5 font-semibold text-[#F4F4F5] whitespace-nowrap"
                      >
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1D1D1D]">
                  {board.table.rows.map((row, rIdx) => (
                    <tr key={`r_${rIdx}`} className="hover:bg-[#171717]/70">
                      {row.map((cell, cIdx) => (
                        <td
                          key={`c_${rIdx}_${cIdx}`}
                          className={`px-3 py-2.5 align-top leading-relaxed ${
                            cIdx === 0
                              ? 'font-medium text-[#E4E4E7] whitespace-nowrap'
                              : 'text-[#A1A1AA] font-mono-tabular'
                          }`}
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* 4. Flashcards & Interactive Quiz */}
        {showPractice && (
          <section className="flex flex-col gap-3">
            <div className="flex items-center gap-2 text-xs font-medium text-[#A1A1AA]">
              <HelpCircle className="h-3.5 w-3.5 text-[#10B981]" />
              <span>Flashcards & Quick Check</span>
            </div>

            {board.flashcards?.map((card) => {
              const revealed = Boolean(revealedCards[card.id]);
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() =>
                    setRevealedCards((prev) => ({ ...prev, [card.id]: !prev[card.id] }))
                  }
                  className="w-full rounded-xl border border-[#222222] bg-[#121212] p-3.5 text-left transition-colors duration-150 hover:border-[#059669]/60"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#71717A]">
                    <span>{revealed ? 'Answer' : 'Flashcard'}</span>
                    <span className="text-[#10B981]">
                      {revealed ? 'Tap to hide' : 'Tap to reveal'}
                    </span>
                  </div>
                  <p className="mt-2 text-xs font-medium leading-relaxed text-[#F4F4F5]">
                    {revealed ? card.back : card.front}
                  </p>
                </button>
              );
            })}

            {board.quiz && (
              <div className="rounded-xl border border-[#222222] bg-[#121212] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[#A1A1AA]">1-Question Check</span>
                  {selectedOption !== null && (
                    <button
                      type="button"
                      onClick={() => setSelectedOption(null)}
                      className="inline-flex items-center gap-1 text-[11px] text-[#A1A1AA] hover:text-[#F4F4F5]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Reset</span>
                    </button>
                  )}
                </div>
                <p className="mt-2 text-sm font-medium leading-snug text-[#F4F4F5]">
                  {board.quiz.question}
                </p>

                <div className="mt-3 flex flex-col gap-1.5">
                  {board.quiz.options.map((option, idx) => {
                    const answered = selectedOption !== null;
                    const isCorrect = idx === board.quiz!.correctIndex;
                    const isSelected = idx === selectedOption;

                    let style = 'border-[#222222] bg-[#0A0A0A] text-[#E4E4E7] hover:border-[#3A3A3A]';
                    if (answered && isCorrect) {
                      style = 'border-[#10B981] bg-[#059669]/15 text-[#F4F4F5]';
                    } else if (answered && isSelected && !isCorrect) {
                      style = 'border-rose-500/70 bg-rose-500/10 text-rose-200';
                    }

                    return (
                      <button
                        key={`${board.quiz!.id}_${idx}`}
                        type="button"
                        onClick={() => setSelectedOption(idx)}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors duration-150 ${style}`}
                      >
                        <span>
                          <span className="mr-2 font-mono-tabular text-[#71717A]">
                            {String.fromCharCode(65 + idx)}.
                          </span>
                          {option}
                        </span>
                        {answered && isCorrect && (
                          <span className="text-[11px] font-medium text-[#10B981]">Correct</span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {selectedOption !== null && (
                  <p className="mt-3 rounded-lg bg-[#0A0A0A] px-3 py-2 text-xs leading-relaxed text-[#A1A1AA]">
                    {board.quiz.explanation}
                  </p>
                )}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
