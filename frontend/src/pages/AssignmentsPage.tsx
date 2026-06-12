
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getAssignments, deleteAssignment, type AssignmentListItem } from "@/lib/api";
import MainLayout from "@/components/layout/MainLayout";
import PageHeader from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { BookOpen, Code, Clock, Trash, Eye, Loader2, FileText } from "lucide-react";
import { Link } from "react-router-dom";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const AssignmentsPage = () => {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [assignmentToDelete, setAssignmentToDelete] = useState<number | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["assignments", page],
    queryFn: () => getAssignments(page, 20),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteAssignment,
    onSuccess: () => {
      toast.success("Assignment deleted");
      queryClient.invalidateQueries({ queryKey: ["assignments"] });
    },
    onError: (err: Error) => toast.error(`Delete failed: ${err.message}`),
  });

  const confirmDelete = () => {
    if (assignmentToDelete) {
      deleteMutation.mutate(assignmentToDelete);
      setAssignmentToDelete(null);
    }
  };

  const assignments = data?.assignments || [];
  const pagination = data?.pagination;

  return (
    <MainLayout>
      <PageHeader
        title="Assignments"
        description="View and manage generated assignments."
      >
        <Link to="/generate">
          <Button className="bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700">
            <FileText className="mr-2 h-4 w-4" />
            Generate New
          </Button>
        </Link>
      </PageHeader>

      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 text-primary animate-spin" />
        </div>
      ) : assignments.length === 0 ? (
        <Card className="p-12 text-center">
          <BookOpen className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-medium mb-2">No Assignments Yet</h3>
          <p className="text-muted-foreground mb-6">
            Generate your first assignment from the Generate page.
          </p>
          <Link to="/generate">
            <Button>Generate Assignment</Button>
          </Link>
        </Card>
      ) : (
        <div className="space-y-4">
          {assignments.map((a) => (
            <AssignmentCard
              key={a.id}
              assignment={a}
              onDelete={() => setAssignmentToDelete(a.id)}
            />
          ))}

          {pagination && pagination.total_pages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-4">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </Button>
              <span className="text-sm text-muted-foreground">
                Page {pagination.current_page} of {pagination.total_pages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= pagination.total_pages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </div>
      )}

      <AlertDialog open={!!assignmentToDelete} onOpenChange={(open) => !open && setAssignmentToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Assignment?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. The assignment will be permanently deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} className="bg-red-600 hover:bg-red-700">
              <Trash className="mr-2 h-4 w-4" />
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </MainLayout>
  );
};

const AssignmentCard = ({ assignment, onDelete }: { assignment: AssignmentListItem; onDelete: () => void }) => {
  const createdAt = new Date(assignment.created_at).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <Card className="p-5 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <h3 className="text-lg font-semibold truncate">{assignment.topic}</h3>
          </div>
          {assignment.summary && (
            <p className="text-sm text-muted-foreground line-clamp-2 mb-3">
              {assignment.summary}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
            <span className="flex items-center gap-1">
              <BookOpen className="h-4 w-4 text-blue-500" />
              Theory: {assignment.stats.theory_count}
            </span>
            <span className="flex items-center gap-1">
              <Code className="h-4 w-4 text-green-500" />
              Coding: {assignment.stats.coding_count}
            </span>
            <span className="flex items-center gap-1">
              <FileText className="h-4 w-4" />
              Total: {assignment.stats.total_questions}
            </span>
            <span className="flex items-center gap-1">
              <Clock className="h-4 w-4" />
              {assignment.total_estimated_time}
            </span>
            <span className="text-xs">{createdAt}</span>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Link to={`/assignments/${assignment.id}`}>
            <Button variant="outline" size="sm">
              <Eye className="h-4 w-4 mr-1" />
              View
            </Button>
          </Link>
          <Button variant="ghost" size="sm" onClick={onDelete}>
            <Trash className="h-4 w-4 text-red-500" />
          </Button>
        </div>
      </div>
    </Card>
  );
};

export default AssignmentsPage;
