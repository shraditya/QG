
import MainLayout from "@/components/layout/MainLayout";
import PageHeader from "@/components/layout/PageHeader";
import StatCard from "@/components/dashboard/StatCard";
import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import { getQuestions, getTopics, getDocuments, getAuditLogs } from "@/lib/api";
import { FilePlus, BookOpen, FileText, BarChart3 } from "lucide-react";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import QuestionCard from "@/components/questions/QuestionCard";

const Dashboard = () => {
  const { data: pendingQuestionsData = [] } = useQuery({
    queryKey: ["questions", "pending"],
    queryFn: () => getQuestions(undefined, 'pending'),
  });

  const { data: acceptedQuestionsData = [] } = useQuery({
    queryKey: ["questions", "accepted"],
    queryFn: () => getQuestions(undefined, 'accepted'),
  });

  const { data: topicsData = [] } = useQuery({
    queryKey: ["topics"],
    queryFn: getTopics,
  });

  const { data: documentsData } = useQuery({
    queryKey: ["documents"],
    queryFn: () => getDocuments(1, 1), // Just need the count
  });

  const documentsCount = documentsData?.pagination.total_count || 0;

  const { data: auditLogsData = [] } = useQuery({
    queryKey: ["auditLogs"],
    queryFn: () => getAuditLogs(),
  });

  // Count questions by status
  const pendingCount = pendingQuestionsData.length;
  const acceptedCount = acceptedQuestionsData.length;
  const totalCount = pendingCount + acceptedCount;

  // Get combined latest questions
  const latestQuestions = [...pendingQuestionsData, ...acceptedQuestionsData]
    .sort((a, b) => new Date(b.generated_at).getTime() - new Date(a.generated_at).getTime())
    .slice(0, 2);

  return (
    <MainLayout>
      <PageHeader
        title="Dashboard"
        description="Overview of your question generation system."
      >
        <Link to="/generate">
          <Button className="bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700">
            <FilePlus className="mr-2 h-4 w-4" />
            Generate Questions
          </Button>
        </Link>
      </PageHeader>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard
          title="Total Topics"
          value={topicsData.length}
          description="Available topics"
          icon={<BookOpen className="h-4 w-4 text-primary" />}
        />
        <StatCard
          title="Accepted Questions"
          value={acceptedCount}
          description={`${((acceptedCount / totalCount) * 100 || 0).toFixed(1)}% of total`}
          icon={<BookOpen className="h-4 w-4 text-primary" />}
        />
        <StatCard
          title="Available Documents"
          value={documentsCount}
          description="For context generation"
          icon={<FileText className="h-4 w-4 text-primary" />}
        />
        <StatCard
          title="Pending Review"
          value={pendingCount}
          description="Questions awaiting review"
          icon={<BarChart3 className="h-4 w-4 text-primary" />}
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <Card className="md:col-span-2 p-4">
          <h2 className="text-xl font-semibold mb-4">Latest Questions</h2>
          <div className="space-y-4">
            {latestQuestions.length > 0 ? (
              latestQuestions.map(question => (
                <QuestionCard
                  key={question.id}
                  question={question}
                  showActions={false}
                />
              ))
            ) : (
              <p className="text-muted-foreground">No questions generated yet.</p>
            )}
          </div>
          <div className="mt-4">
            <Link to="/library">
              <Button variant="outline" className="w-full">
                View All Questions
              </Button>
            </Link>
          </div>
        </Card>

        <Card className="p-4">
          <h2 className="text-xl font-semibold mb-4">Quick Actions</h2>
          <div className="space-y-3">
            <Link to="/generate">
              <Button className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700">
                <FilePlus className="mr-2 h-4 w-4" />
                Generate Questions
              </Button>
            </Link>
            <Link to="/review">
              <Button variant="outline" className="w-full">
                Review Questions ({pendingCount})
              </Button>
            </Link>
            <Link to="/documents">
              <Button variant="outline" className="w-full">
                Manage Documents
              </Button>
            </Link>
            <Link to="/library">
              <Button variant="outline" className="w-full">
                Browse Library
              </Button>
            </Link>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="p-4">
          <h2 className="text-xl font-semibold mb-4">Topics</h2>
          <div className="grid grid-cols-2 gap-2">
            {topicsData.slice(0, 6).map((topic) => (
              <div key={topic.id} className="p-3 rounded-md bg-secondary">
                <span className="font-medium">{topic.name}</span>
              </div>
            ))}
          </div>
          {topicsData.length > 6 && (
            <p className="text-sm text-muted-foreground mt-3">
              And {topicsData.length - 6} more topics...
            </p>
          )}
        </Card>

        <Card className="p-4">
          <h2 className="text-xl font-semibold mb-4">Recent Activity</h2>
          <div className="space-y-3">
            {auditLogsData.slice(0, 5).map((log) => (
              <div key={log.id} className="text-sm border-b pb-3">
                <div className="font-medium">
                  {log.event_type}
                </div>
                <div className="text-xs text-muted-foreground">
                  {new Date(log.timestamp).toLocaleString()}
                </div>
                {log.topic_name_requested && (
                  <div className="text-xs mt-1">
                    Topic: {log.topic_name_requested}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>
      </div>
    </MainLayout>
  );
};

export default Dashboard;
