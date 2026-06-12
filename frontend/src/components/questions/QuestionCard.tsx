
import { Question } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CheckCircle, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatDistanceToNow } from "date-fns";
import SimilarityBadge from "./SimilarityBadge";
import MermaidDiagram from "./MermaidDiagram";

interface QuestionCardProps {
  question: Question;
  questionNumber?: number;
  onAccept?: (id: number) => void;
  onReject?: (id: number) => void;
  className?: string;
  showActions?: boolean;
}

const QuestionCard = ({
  question,
  questionNumber,
  onAccept,
  onReject,
  className,
  showActions = true
}: QuestionCardProps) => {
  const hasDiagramData = (question: Question): boolean => {
  return !!(question as any).diagram_type && !!(question as any).diagram_code;
};

const renderDiagram = (question: Question) => {
  const diagramType = (question as any).diagram_type as string;
  const diagramCode = (question as any).diagram_code as string;

  if (!diagramType || !diagramCode) return null;

  if (diagramType === 'mermaid') {
    return (
      <div className="my-4">
        <div className="text-xs font-medium text-slate-600 mb-2 flex items-center gap-2">
          <Badge variant="outline" className="text-xs">Diagram</Badge>
          <span className="text-slate-400">•</span>
          <span>Interactive Flowchart</span>
        </div>
        <MermaidDiagram chart={diagramCode} />
      </div>
    );
  }

  if (diagramType === 'code') {
    return (
      <div className="my-4">
        <div className="text-xs font-medium text-slate-600 mb-2 flex items-center gap-2">
          <Badge variant="outline" className="text-xs">Code</Badge>
        </div>
        <pre className="p-4 rounded-md bg-slate-900 text-slate-100 text-sm font-mono overflow-x-auto whitespace-pre">
          {diagramCode}
        </pre>
      </div>
    );
  }

  if (diagramType === 'ascii') {
    return (
      <div className="my-4">
        <div className="text-xs font-medium text-slate-600 mb-2 flex items-center gap-2">
          <Badge variant="outline" className="text-xs">ASCII Diagram</Badge>
        </div>
        <pre className="p-4 rounded-md bg-slate-50 border border-slate-200 text-sm font-mono overflow-x-auto whitespace-pre">
          {diagramCode}
        </pre>
      </div>
    );
  }

  if (diagramType === 'html' || diagramType === 'svg') {
    return (
      <div className="my-4">
        <div className="text-xs font-medium text-slate-600 mb-2 flex items-center gap-2">
          <Badge variant="outline" className="text-xs">{diagramType.toUpperCase()}</Badge>
        </div>
        <div
          className="p-4 rounded-md bg-white border border-slate-200 overflow-x-auto"
          dangerouslySetInnerHTML={{ __html: diagramCode }}
        />
      </div>
    );
  }

  if (diagramType === 'sql') {
    return (
      <div className="my-4">
        <div className="text-xs font-medium text-slate-600 mb-2 flex items-center gap-2">
          <Badge variant="outline" className="text-xs">SQL Schema</Badge>
        </div>
        <pre className="p-4 rounded-md bg-slate-900 text-emerald-100 text-sm font-mono overflow-x-auto whitespace-pre">
          {diagramCode}
        </pre>
      </div>
    );
  }

  return null;
};

const renderQuestionText = (text: string) => {
  if (!text.includes("```")) {
    return <span className="whitespace-pre-wrap">{text}</span>;
  }
  const parts = text.split(/```[a-zA-Z]*\n?/);
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <pre
        key={i}
        className="my-2 p-3 rounded-md bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto whitespace-pre"
      >
        {part.replace(/\n$/, "")}
      </pre>
    ) : (
      <span key={i} className="whitespace-pre-wrap">
        {part}
      </span>
    )
  );
};

const statusColors = {
    pending: "bg-yellow-100 text-yellow-800 border-yellow-200",
    accepted: "bg-green-100 text-green-800 border-green-200",
    rejected: "bg-red-100 text-red-800 border-red-200"
  };

  return (
    <Card className={cn("overflow-hidden transition-all hover:shadow-md", className)}>
      <CardHeader className="p-4 bg-secondary/50 flex flex-row items-center justify-between">
        <div className="flex flex-col gap-1 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            {questionNumber && (
              <Badge
                variant="outline"
                className="px-2 py-0.5 text-xs font-bold bg-blue-100 text-blue-800 border-blue-200"
              >
                Q{questionNumber}
              </Badge>
            )}
            <Badge
              variant="outline"
              className={cn(
                "px-2 py-0.5 text-xs font-medium capitalize w-fit",
                statusColors[question.status]
              )}
            >
              {question.status}
            </Badge>
            {question.difficulty && (
              <Badge
                variant="outline"
                className={cn(
                  "px-2 py-0.5 text-xs font-bold capitalize",
                  question.difficulty === 'hard' ? "bg-red-100 text-red-700 border-red-200" :
                  question.difficulty === 'medium' ? "bg-orange-100 text-orange-700 border-orange-200" :
                  "bg-green-100 text-green-700 border-green-200"
                )}
              >
                {question.difficulty}
              </Badge>
            )}
            {question.quality_score !== null && question.quality_score !== undefined && (
              <Badge
                variant="outline"
                className={cn(
                  "px-2 py-0.5 text-xs font-mono font-bold",
                  question.quality_score >= 70 ? "bg-emerald-100 text-emerald-700 border-emerald-200" :
                  question.quality_score >= 40 ? "bg-amber-100 text-amber-700 border-amber-200" :
                  "bg-red-100 text-red-700 border-red-200"
                )}
                title={
                  question.quality_scores
                    ? `Relevance: ${question.quality_scores.relevance ?? '?'}\nClarity: ${question.quality_scores.clarity ?? '?'}\nDistraction: ${question.quality_scores.distraction_quality ?? '?'}\nDifficulty Match: ${question.quality_scores.difficulty_match ?? '?'}\nAnswerability: ${question.quality_scores.answerability ?? '?'}`
                    : `Quality score: ${question.quality_score}`
                }
              >
                Q:{question.quality_score}
              </Badge>
            )}
            {question.duplicate_of_id && question.similarity_score !== null && (
              <SimilarityBadge
                duplicateOfId={question.duplicate_of_id}
                similarityScore={question.similarity_score}
                currentQuestion={question}
              />
            )}
          </div>
          {/* Hierarchical Tagging Display */}
          <div className="flex flex-wrap items-center gap-1 mt-1">
            {question.main_tag && (
              <Badge
                variant="secondary"
                className="px-2 py-0.5 text-xs font-semibold bg-purple-100 text-purple-800 border-purple-200"
              >
                {question.main_tag}
              </Badge>
            )}
            
            {(question.sub_tags || question.tags || []).slice(0, 4).map((tag, i) => (
              <Badge
                key={`${tag}-${i}`}
                variant="outline"
                className="px-2 py-0.5 text-xs bg-indigo-50 text-indigo-700 border-indigo-100"
              >
                {tag}
              </Badge>
            ))}

            {question.bloom_category && (
              <Badge
                variant="outline"
                className="px-2 py-0.5 text-xs italic bg-slate-50 text-slate-600 border-slate-200"
              >
                {question.bloom_category}
              </Badge>
            )}
          </div>
          <p className="text-[10px] text-muted-foreground mt-1.5 opacity-70">
            Generated {formatDistanceToNow(new Date(question.generated_at), { addSuffix: true })}
          </p>
        </div>
      </CardHeader>
      <CardContent className="p-4">
        <div className="space-y-4">
          <div>
            <div className="font-medium text-base">
              {renderQuestionText(question.question_text)}
            </div>
          </div>

          {hasDiagramData(question) && renderDiagram(question)}

          <div className="space-y-2">
            {question.options.map((option, index) => (
              <div
                key={index}
                className={cn(
                  "p-3 rounded-md border text-sm flex items-start gap-2",
                  option === question.correct_answer
                    ? "bg-green-50 border-green-200"
                    : "bg-gray-50 border-gray-200"
                )}
              >
                {option === question.correct_answer && (
                  <CheckCircle className="h-4 w-4 text-green-500 mt-0.5 flex-shrink-0" />
                )}
                <span className={option === question.correct_answer ? "font-medium" : ""}>
                  {option}
                </span>
              </div>
            ))}
          </div>
          {question.explanation && (
            <div className="mt-4 p-3 bg-purple-50 rounded-md border border-purple-200">
              <h4 className="text-sm font-medium text-purple-700 mb-1">Explanation:</h4>
              <p className="text-sm text-purple-800">{question.explanation}</p>
            </div>
          )}
        </div>
      </CardContent>
      {showActions && question.status === 'pending' && onAccept && onReject && (
        <CardFooter className="p-4 bg-secondary/30 flex justify-end gap-2">
          <Button
            variant="outline"
            onClick={() => onReject(question.id)}
            className="text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200"
            size="sm"
          >
            <XCircle className="h-4 w-4 mr-1" /> Reject
          </Button>
          <Button
            onClick={() => onAccept(question.id)}
            className="bg-gradient-to-r from-green-600 to-green-500 hover:from-green-700 hover:to-green-600 text-white"
            size="sm"
          >
            <CheckCircle className="h-4 w-4 mr-1" /> Accept
          </Button>
        </CardFooter>
      )}
    </Card>
  );
};

export default QuestionCard;
