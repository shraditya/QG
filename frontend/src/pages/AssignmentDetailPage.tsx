
import { useParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { getAssignment } from "@/lib/api";
import MainLayout from "@/components/layout/MainLayout";
import PageHeader from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, BookOpen, Code, Clock, ArrowLeft, Lightbulb, Tags } from "lucide-react";

const AssignmentDetailPage = () => {
  const { id } = useParams<{ id: string }>();

  const { data: assignment, isLoading, error } = useQuery({
    queryKey: ["assignment", id],
    queryFn: () => getAssignment(Number(id)),
    enabled: !!id,
  });

  if (isLoading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 text-primary animate-spin" />
        </div>
      </MainLayout>
    );
  }

  if (error || !assignment) {
    return (
      <MainLayout>
        <PageHeader title="Assignment Not Found" description="The assignment could not be loaded.">
          <Link to="/assignments">
            <Button variant="outline"><ArrowLeft className="mr-2 h-4 w-4" />Back</Button>
          </Link>
        </PageHeader>
      </MainLayout>
    );
  }

  const createdAt = new Date(assignment.created_at).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <MainLayout>
      <PageHeader
        title={assignment.topic}
        description={`Generated on ${createdAt}`}
      >
        <Link to="/assignments">
          <Button variant="outline"><ArrowLeft className="mr-2 h-4 w-4" />All Assignments</Button>
        </Link>
      </PageHeader>

      {assignment.summary && (
        <Card className="p-5 mb-6">
          <p className="text-muted-foreground">{assignment.summary}</p>
        </Card>
      )}

      <div className="flex flex-wrap gap-4 mb-6">
        <Card className="p-4 flex-1 min-w-[140px]">
          <div className="flex items-center gap-2 text-blue-600 font-medium mb-1">
            <BookOpen className="h-4 w-4" />
            Theory
          </div>
          <span className="text-2xl font-bold">{assignment.stats.theory_count}</span>
        </Card>
        <Card className="p-4 flex-1 min-w-[140px]">
          <div className="flex items-center gap-2 text-green-600 font-medium mb-1">
            <Code className="h-4 w-4" />
            Coding
          </div>
          <span className="text-2xl font-bold">{assignment.stats.coding_count}</span>
        </Card>
        <Card className="p-4 flex-1 min-w-[140px]">
          <div className="flex items-center gap-2 text-orange-600 font-medium mb-1">
            <Clock className="h-4 w-4" />
            Est. Time
          </div>
          <span className="text-2xl font-bold">{assignment.total_estimated_time}</span>
        </Card>
        <Card className="p-4 flex-1 min-w-[140px]">
          <div className="flex items-center gap-2 text-muted-foreground font-medium mb-1">
            <Tags className="h-4 w-4" />
            Total
          </div>
          <span className="text-2xl font-bold">{assignment.stats.total_questions}</span>
        </Card>
      </div>

      {assignment.subtopics && assignment.subtopics.length > 0 && (
        <div className="mb-6">
          <h3 className="text-sm font-medium text-muted-foreground mb-2">Subtopics Covered</h3>
          <div className="flex flex-wrap gap-2">
            {assignment.subtopics.map((s, i) => (
              <Badge key={i} variant="secondary">{s}</Badge>
            ))}
          </div>
        </div>
      )}

      {assignment.stats.complexity_distribution && Object.keys(assignment.stats.complexity_distribution).length > 0 && (
        <Card className="p-4 mb-6">
          <h3 className="text-sm font-medium text-muted-foreground mb-2">Complexity Distribution</h3>
          <div className="flex flex-wrap gap-3">
            {Object.entries(assignment.stats.complexity_distribution).map(([level, count]) => (
              <Badge key={level} className={
                level === "short" ? "bg-green-100 text-green-800" :
                level === "medium" ? "bg-yellow-100 text-yellow-800" :
                level === "long" ? "bg-orange-100 text-orange-800" :
                "bg-red-100 text-red-800"
              }>
                {level}: {count}
              </Badge>
            ))}
          </div>
        </Card>
      )}

      <h2 className="text-xl font-semibold mb-4">Questions</h2>

      <div className="space-y-4">
        {assignment.questions.map((q, i) => (
          <Card
            key={i}
            className={`p-5 border-l-4 ${q.type === "theory" ? "border-l-blue-500" : "border-l-green-500"}`}
          >
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-muted-foreground">#{i + 1}</span>
                <Badge variant="secondary" className={
                  q.type === "theory"
                    ? "bg-blue-100 text-blue-800"
                    : "bg-green-100 text-green-800"
                }>
                  {q.type === "theory" ? (
                    <><BookOpen className="h-3 w-3 mr-1" /> Theory</>
                  ) : (
                    <><Code className="h-3 w-3 mr-1" /> Coding</>
                  )}
                </Badge>
                <Badge className={
                  q.complexity === "short" ? "bg-green-100 text-green-800" :
                  q.complexity === "medium" ? "bg-yellow-100 text-yellow-800" :
                  q.complexity === "long" ? "bg-orange-100 text-orange-800" :
                  "bg-red-100 text-red-800"
                }>
                  <Clock className="h-3 w-3 mr-1" />
                  {q.complexity} ({q.estimated_time})
                </Badge>
              </div>
            </div>

            {q.type === 'theory' ? (
              <p className="text-base font-medium mb-3">{q.question}</p>
            ) : (
              <>
                <p className="text-base font-semibold mb-3">{q.question}</p>
                {q.steps && q.steps.length > 0 && (
                  <ol className="space-y-2 mb-4">
                    {q.steps.map((step, si) => (
                      <li key={si} className="flex gap-3 text-sm">
                        <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold shrink-0">
                          {si + 1}
                        </span>
                        <span className="text-muted-foreground pt-0.5">{step.replace(/^Step\s+\d+[:\s]*/i, '')}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </>
            )}

            {q.subtopic && (
              <p className="text-xs text-muted-foreground mb-2">Subtopic: {q.subtopic}</p>
            )}

            {q.hints && q.hints.length > 0 && (
              <div className="mb-3">
                <div className="flex items-center gap-1 text-sm text-muted-foreground mb-1">
                  <Lightbulb className="h-4 w-4 text-yellow-500" />
                  <span className="font-medium">Hints:</span>
                </div>
                <ul className="list-disc list-inside text-sm text-muted-foreground space-y-1">
                  {q.hints.map((hint, j) => (
                    <li key={j}>{hint}</li>
                  ))}
                </ul>
              </div>
            )}

            {q.tested_concepts && q.tested_concepts.length > 0 && (
              <div className="flex flex-wrap gap-1">
                <span className="text-xs text-muted-foreground mr-1">Concepts:</span>
                {q.tested_concepts.map((concept, j) => (
                  <Badge key={j} variant="outline" className="text-xs">{concept}</Badge>
                ))}
              </div>
            )}
          </Card>
        ))}
      </div>
    </MainLayout>
  );
};

export default AssignmentDetailPage;
