import { useState } from "react";
import { AlertTriangle, CheckCircle, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { useQuery } from "@tanstack/react-query";
import { getQuestion, type Question } from "@/lib/api";
import { cn } from "@/lib/utils";

interface SimilarityBadgeProps {
    duplicateOfId: number;
    similarityScore: number;
    currentQuestion?: Question;
    className?: string;
}

const getSeverityColor = (score: number) => {
    if (score >= 0.90) return "bg-red-100 text-red-800 border-red-200";
    if (score >= 0.80) return "bg-orange-100 text-orange-800 border-orange-200";
    return "bg-yellow-100 text-yellow-800 border-yellow-200";
};

const getSeverityLabel = (score: number) => {
    if (score >= 0.90) return "Very High";
    if (score >= 0.80) return "High";
    return "Moderate";
};

// Mini question view used inside the comparison dialog
const MiniQuestion = ({ question, label }: { question: Question; label: string }) => (
    <div className="flex-1 min-w-0 space-y-2">
        <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
            {label}
        </div>
        <div className="flex flex-wrap gap-1 mb-1">
            <Badge variant="outline" className={cn("text-[10px] h-5 capitalize", {
                "bg-yellow-50 text-yellow-700 border-yellow-200": question.status === "pending",
                "bg-green-50 text-green-700 border-green-200": question.status === "accepted",
                "bg-red-50 text-red-700 border-red-200": question.status === "rejected",
            })}>
                Q#{question.id} · {question.status}
            </Badge>
            {question.main_tag && (
                <Badge variant="secondary" className="text-[10px] h-5 bg-purple-100 text-purple-700">
                    {question.main_tag}
                </Badge>
            )}
            {question.difficulty && (
                <Badge variant="outline" className="text-[10px] h-5 capitalize">
                    {question.difficulty}
                </Badge>
            )}
        </div>
        <p className="font-medium text-sm leading-snug">{question.question_text}</p>
        <div className="space-y-1 mt-2">
            {question.options.map((option, i) => (
                <div
                    key={i}
                    className={cn(
                        "flex items-start gap-1.5 text-xs p-1.5 rounded border",
                        option === question.correct_answer
                            ? "bg-green-50 border-green-200 font-medium"
                            : "bg-muted/30 border-muted"
                    )}
                >
                    {option === question.correct_answer
                        ? <CheckCircle className="h-3 w-3 text-green-500 mt-0.5 flex-shrink-0" />
                        : <XCircle className="h-3 w-3 text-muted-foreground/40 mt-0.5 flex-shrink-0" />
                    }
                    {option}
                </div>
            ))}
        </div>
        {question.explanation && (
            <p className="text-xs text-muted-foreground italic border-l-2 border-purple-200 pl-2 mt-1">
                {question.explanation}
            </p>
        )}
    </div>
);

const SimilarityBadge = ({
    duplicateOfId,
    similarityScore,
    currentQuestion,
    className = "",
}: SimilarityBadgeProps) => {
    const [open, setOpen] = useState(false);

    const { data: refQuestion, isLoading } = useQuery({
        queryKey: ["question", duplicateOfId],
        queryFn: () => getQuestion(duplicateOfId),
        enabled: open,
    });

    return (
        <>
            <Badge
                variant="outline"
                className={cn(
                    "px-2 py-0.5 text-xs font-medium cursor-pointer select-none",
                    getSeverityColor(similarityScore),
                    className
                )}
                onClick={(e) => { e.stopPropagation(); setOpen(true); }}
            >
                <AlertTriangle className="h-3 w-3 mr-1" />
                {(similarityScore * 100).toFixed(1)}% similar to Q#{duplicateOfId}
            </Badge>

            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-base">
                            <AlertTriangle className={cn("h-4 w-4", similarityScore >= 0.90 ? "text-red-500" : similarityScore >= 0.80 ? "text-orange-500" : "text-yellow-500")} />
                            Similarity Comparison —{" "}
                            <span className={cn("font-bold", similarityScore >= 0.90 ? "text-red-700" : similarityScore >= 0.80 ? "text-orange-700" : "text-yellow-700")}>
                                {(similarityScore * 100).toFixed(1)}% {getSeverityLabel(similarityScore)} Match
                            </span>
                        </DialogTitle>
                    </DialogHeader>

                    {/* Score bar */}
                    <div className="flex items-center gap-3 py-2 px-3 rounded-lg bg-muted/50 border">
                        <span className="text-xs text-muted-foreground w-28 shrink-0">Similarity Score</span>
                        <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
                            <div
                                className={cn("h-full rounded-full transition-all", similarityScore >= 0.90 ? "bg-red-500" : similarityScore >= 0.80 ? "bg-orange-500" : "bg-yellow-500")}
                                style={{ width: `${(similarityScore * 100).toFixed(1)}%` }}
                            />
                        </div>
                        <span className="text-xs font-bold w-12 text-right">{(similarityScore * 100).toFixed(1)}%</span>
                    </div>

                    {/* Side-by-side comparison */}
                    <div className="flex gap-4 mt-2">
                        {/* Current question */}
                        {currentQuestion ? (
                            <MiniQuestion question={currentQuestion} label="This question (pending)" />
                        ) : (
                            <div className="flex-1 text-xs text-muted-foreground italic">Current question data unavailable.</div>
                        )}

                        {/* Divider */}
                        <div className="w-px bg-border shrink-0 self-stretch" />

                        {/* Reference question */}
                        <div className="flex-1 min-w-0">
                            {isLoading ? (
                                <div className="space-y-2 animate-pulse">
                                    <div className="h-3 bg-muted rounded w-1/3" />
                                    <div className="h-4 bg-muted rounded w-full" />
                                    <div className="h-4 bg-muted rounded w-4/5" />
                                </div>
                            ) : refQuestion ? (
                                <MiniQuestion question={refQuestion} label={`Reference Q#${duplicateOfId}`} />
                            ) : (
                                <div className="text-xs text-muted-foreground italic">Could not load Q#{duplicateOfId}.</div>
                            )}
                        </div>
                    </div>

                    <p className="text-xs text-muted-foreground mt-2 pt-2 border-t">
                        <strong>Tip:</strong>{" "}
                        {similarityScore >= 0.90
                            ? "These questions are very likely duplicates. Consider rejecting the pending one."
                            : similarityScore >= 0.80
                            ? "These questions are highly similar. Review carefully — they may test the same concept differently."
                            : "These questions are moderately similar. They may cover related but distinct concepts."}
                    </p>
                </DialogContent>
            </Dialog>
        </>
    );
};

export default SimilarityBadge;
