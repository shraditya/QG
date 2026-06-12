import { useState } from "react";
import { cn } from "@/lib/utils";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getPendingQuestions, acceptQuestion, rejectQuestion, getTopics, checkPendingSimilarity } from "@/lib/api";
import MainLayout from "@/components/layout/MainLayout";
import PageHeader from "@/components/layout/PageHeader";
import QuestionCard from "@/components/questions/QuestionCard";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { CheckCircle, XCircle, Loader2 } from "lucide-react";

const ReviewPage = () => {
  const queryClient = useQueryClient();
  const [selectedTopicId, setSelectedTopicId] = useState<string>("all");
  const [showOnlySimilar, setShowOnlySimilar] = useState(false);
  const [similarityLevel, setSimilarityLevel] = useState<string>("high"); // high, medium, low

  const queryTopicId = selectedTopicId === "all" ? undefined : parseInt(selectedTopicId);

  const { data: questions = [], isLoading } = useQuery({
    queryKey: ["pendingQuestions", queryTopicId],
    queryFn: () => getPendingQuestions(queryTopicId),
  });

  // Filter by duplicate status and similarity level
  const displayedQuestions = showOnlySimilar
    ? questions.filter(q => {
        if (!q.duplicate_of_id || !q.similarity_score) return false;

        // Filter by similarity level
        const score = q.similarity_score;
        if (similarityLevel === "high") return score >= 0.90;
        if (similarityLevel === "medium") return score >= 0.80 && score < 0.90;
        if (similarityLevel === "low") return score >= 0.70 && score < 0.80;

        return true;
      })
    : questions;

  const { data: topics = [] } = useQuery({
    queryKey: ["topics"],
    queryFn: getTopics,
  });

  const acceptMutation = useMutation({
    mutationFn: acceptQuestion,
    onSuccess: () => {
      toast.success("Question accepted successfully!");
      queryClient.invalidateQueries({ queryKey: ["pendingQuestions"] });
      queryClient.invalidateQueries({ queryKey: ["questions"] });
    },
    onError: (error: Error) => {
      toast.error(`Error accepting question: ${error.message}`);
    },
  });

  const rejectMutation = useMutation({
    mutationFn: rejectQuestion,
    onSuccess: () => {
      toast.success("Question rejected successfully!");
      queryClient.invalidateQueries({ queryKey: ["pendingQuestions"] });
      queryClient.invalidateQueries({ queryKey: ["questions"] });
    },
    onError: (error: Error) => {
      toast.error(`Error rejecting question: ${error.message}`);
    },
  });

  const checkSimilarityMutation = useMutation({
    mutationFn: ({ topicId, threshold }: { topicId: number; threshold: number }) =>
      checkPendingSimilarity(topicId, threshold, true),
    onSuccess: (data) => {
      const { summary, duplicates_updated, question_count } = data;

      toast.success(
        `Similarity check complete!`,
        {
          description: `Analyzed ${question_count} questions. Found ${summary.total} similar pairs (High: ${summary.high}, Medium: ${summary.medium}, Low: ${summary.low}). Updated ${duplicates_updated} duplicates.`,
          duration: 8000,
        }
      );

      // Refresh the questions list to show updated duplicate_of_id
      queryClient.invalidateQueries({ queryKey: ["pendingQuestions"] });

      // Auto-enable "Show Similar" if duplicates found
      if (duplicates_updated > 0) {
        setShowOnlySimilar(true);
        setSimilarityLevel("high"); // Show high similarity by default
      }
    },
    onError: (error: Error) => {
      toast.error(`Error checking similarity: ${error.message}`);
    },
  });

  const handleAcceptAll = () => {
    if (questions.length === 0) return;

    // Display confirmation toast
    toast("Accept all questions?", {
      action: {
        label: "Confirm",
        onClick: () => {
          // Create a chain of promises for each acceptance
          questions.reduce(
            (promise, question) =>
              promise.then(() => acceptMutation.mutateAsync(question.id)),
            Promise.resolve()
          ).then(() => {
            toast.success(`Accepted ${questions.length} questions!`);
          });
        },
      },
    });
  };

  const highSimilarityQuestions = questions.filter(
    q => q.duplicate_of_id && q.similarity_score && q.similarity_score >= 0.90
  );
  const highSimilarityCount = highSimilarityQuestions.length;

  const handleRejectAllHighSimilarity = () => {
    if (highSimilarityCount === 0) return;
    toast(`Reject all ${highSimilarityCount} high similarity questions?`, {
      action: {
        label: "Confirm",
        onClick: () => {
          highSimilarityQuestions.reduce(
            (promise, q) =>
              promise.then(() => rejectMutation.mutateAsync(q.id)),
            Promise.resolve()
          ).then(() => {
            toast.success(`Rejected ${highSimilarityCount} high similarity questions!`);
          });
        },
      },
    });
  };

  const handleCheckSimilarity = () => {
    if (!queryTopicId) {
      toast.error("Please select a topic first to check similarity");
      return;
    }

    if (questions.length < 2) {
      toast.error("Need at least 2 questions to check similarity");
      return;
    }

    // Show loading toast
    const loadingToast = toast.loading(
      `Checking similarity for ${questions.length} questions... This may take 30-60 seconds.`,
      { duration: Infinity }
    );

    checkSimilarityMutation.mutate(
      { topicId: queryTopicId, threshold: 0.80 },
      {
        onSettled: () => {
          toast.dismiss(loadingToast);
        },
      }
    );
  };

  return (
    <MainLayout>
      <PageHeader
        title="Review Questions"
        description="Review and manage pending questions before they're added to your library."
      >
        <div className="flex gap-2 items-center">
          {questions.length > 0 && (
            <div className="flex gap-2">
              <Button
                onClick={handleCheckSimilarity}
                disabled={checkSimilarityMutation.isPending || !queryTopicId}
                className="bg-gradient-to-r from-blue-800 to-blue-700 hover:from-blue-900 hover:to-blue-800 text-white"
              >
                {checkSimilarityMutation.isPending && (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                )}
                Check Similarity
              </Button>
              <Select
                value={showOnlySimilar ? similarityLevel : "none"}
                onValueChange={(value) => {
                  if (value === "none") {
                    setShowOnlySimilar(false);
                  } else {
                    setShowOnlySimilar(true);
                    setSimilarityLevel(value as "high" | "medium" | "low");
                  }
                }}
              >
                <SelectTrigger className={cn(
                  "w-[150px] border-0 text-white font-medium",
                  !showOnlySimilar ? "bg-gradient-to-r from-gray-600 to-gray-500 hover:from-gray-700 hover:to-gray-600" :
                  similarityLevel === "high" ? "bg-gradient-to-r from-red-600 to-red-500 hover:from-red-700 hover:to-red-600" :
                  similarityLevel === "medium" ? "bg-gradient-to-r from-yellow-600 to-yellow-500 hover:from-yellow-700 hover:to-yellow-600" :
                  "bg-gradient-to-r from-green-600 to-green-500 hover:from-green-700 hover:to-green-600"
                )}>
                  <span className="flex items-center gap-2">
                    Show Similar
                  </span>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="high">
                    <span className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-red-500"></span>
                      High
                    </span>
                  </SelectItem>
                  <SelectItem value="medium">
                    <span className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-yellow-500"></span>
                      Medium
                    </span>
                  </SelectItem>
                  <SelectItem value="low">
                    <span className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-green-500"></span>
                      Low
                    </span>
                  </SelectItem>
                  <SelectItem value="none">Clear Filter</SelectItem>
                </SelectContent>
              </Select>
              {highSimilarityCount > 0 && (
                <Button
                  onClick={handleRejectAllHighSimilarity}
                  className="bg-gradient-to-r from-red-700 to-red-600 hover:from-red-800 hover:to-red-700 text-white"
                >
                  <XCircle className="h-4 w-4 mr-1" /> Reject All High ({highSimilarityCount})
                </Button>
              )}
              <Button
                onClick={handleAcceptAll}
                className="bg-gradient-to-r from-green-600 to-green-500 hover:from-green-700 hover:to-green-600 text-white"
              >
                <CheckCircle className="h-4 w-4 mr-1" /> Accept All
              </Button>
            </div>
          )}
        </div>
      </PageHeader>

      <div className="mb-6">
        <div className="flex items-center gap-2 mb-4">
          <Select
            value={selectedTopicId}
            onValueChange={setSelectedTopicId}
          >
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="Filter by topic" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Topics</SelectItem>
              {topics.map((topic) => (
                <SelectItem key={topic.id} value={topic.id.toString()}>
                  {topic.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="text-sm text-muted-foreground">
            {displayedQuestions.length} {showOnlySimilar ? (
              similarityLevel === "high" ? "high similarity" :
              similarityLevel === "medium" ? "medium similarity" :
              "low similarity"
            ) : "pending"} questions
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-6 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-64 bg-secondary rounded-lg"></div>
          ))}
        </div>
      ) : questions.length === 0 ? (
        <div className="text-center py-12 border rounded-lg bg-background">
          <h3 className="text-lg font-medium mb-2">No Questions to Review</h3>
          <p className="text-muted-foreground mb-6">
            All caught up! There are no pending questions to review.
          </p>
          <Button asChild variant="outline">
            <a href="/generate">Generate New Questions</a>
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6">
          {displayedQuestions.map((question, index) => (
            <QuestionCard
              key={question.id}
              question={question}
              questionNumber={index + 1}
              onAccept={(id) => acceptMutation.mutate(id)}
              onReject={(id) => rejectMutation.mutate(id)}
            />
          ))}
        </div>
      )}
    </MainLayout>
  );
};

export default ReviewPage;
