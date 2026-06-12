import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getQuestions, getTopics } from "@/lib/api";
import MainLayout from "@/components/layout/MainLayout";
import PageHeader from "@/components/layout/PageHeader";
import { DataTable } from "@/components/ui/data-table";
import { ColumnDef } from "@tanstack/react-table";
import { Question } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import QuestionCard from "@/components/questions/QuestionCard";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ArrowUpDown, Search } from "lucide-react";

const LibraryPage = () => {
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [topicFilter, setTopicFilter] = useState<number | null>(null);
  const [selectedQuestion, setSelectedQuestion] = useState<Question | null>(null);

  const { data: questions = [], isLoading } = useQuery({
    queryKey: ["questions", statusFilter, topicFilter],
    queryFn: () => getQuestions(topicFilter || undefined, statusFilter),
  });

  const { data: topics = [] } = useQuery({
    queryKey: ["topics"],
    queryFn: getTopics,
  });

  const columns: ColumnDef<Question>[] = [
    {
      accessorKey: "question_text",
      header: ({ column }) => {
        return (
          <Button
            variant="ghost"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Question
            <ArrowUpDown className="ml-2 h-4 w-4" />
          </Button>
        );
      },
      cell: ({ row }) => {
        const question = row.original;
        return (
          <div className="truncate max-w-[400px]">
            <span
              className="cursor-pointer hover:text-primary"
              onClick={() => setSelectedQuestion(question)}
            >
              {question.question_text}
            </span>
          </div>
        );
      },
    },
    {
      accessorKey: "topic_id",
      header: "Topic",
      cell: ({ row }) => {
        const topicId = row.original.topic_id;
        const topic = topics.find((t) => t.id === topicId);
        return <div>{topic?.name || `Topic ID: ${topicId}`}</div>;
      },
    },
    {
      accessorKey: "status",
      header: ({ column }) => {
        return (
          <Button
            variant="ghost"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Status
            <ArrowUpDown className="ml-2 h-4 w-4" />
          </Button>
        );
      },
      cell: ({ row }) => {
        const status = row.getValue("status") as string;
        return (
          <Badge
            variant="outline"
            className={
              status === "accepted"
                ? "bg-green-100 text-green-800 border-green-200"
                : status === "rejected"
                  ? "bg-red-100 text-red-800 border-red-200"
                  : "bg-yellow-100 text-yellow-800 border-yellow-200"
            }
          >
            {status}
          </Badge>
        );
      },
    },
    {
      accessorKey: "generated_at",
      header: ({ column }) => {
        return (
          <Button
            variant="ghost"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Generated At
            <ArrowUpDown className="ml-2 h-4 w-4" />
          </Button>
        );
      },
      cell: ({ row }) => {
        return (
          <div>
            {new Date(row.getValue("generated_at")).toLocaleDateString()}
          </div>
        );
      },
    },
    {
      id: "actions",
      cell: ({ row }) => {
        return (
          <Button
            variant="ghost"
            className="h-8 w-8 p-0"
            onClick={() => setSelectedQuestion(row.original)}
          >
            <span className="sr-only">View details</span>
            <Search className="h-4 w-4" />
          </Button>
        );
      },
    },
  ];

  return (
    <MainLayout>
      <PageHeader
        title="Question Library"
        description="Browse and search all generated questions."
      />

      <Card className="p-6">
        <div className="flex flex-col sm:flex-row gap-4 mb-6">
          <div>
            <Select
              value={statusFilter}
              onValueChange={setStatusFilter}
            >
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="accepted">Accepted</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <Select
              value={topicFilter?.toString() || "all"}
              onValueChange={(value) =>
                setTopicFilter(value === "all" ? null : parseInt(value))
              }
            >
              <SelectTrigger className="w-[180px]">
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
          </div>

          <div className="text-sm text-muted-foreground flex items-center">
            {questions.length} questions found
          </div>
        </div>

        <DataTable
          columns={columns}
          data={questions}
          searchColumn="question_text"
          searchPlaceholder="Search questions..."
        />
      </Card>

      <Dialog open={!!selectedQuestion} onOpenChange={(open) => !open && setSelectedQuestion(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Question Details</DialogTitle>
          </DialogHeader>
          {selectedQuestion && (
            <QuestionCard question={selectedQuestion} showActions={false} />
          )}
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
};

export default LibraryPage;
