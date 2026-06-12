
import { useQuery } from "@tanstack/react-query";
import { getAuditLogs } from "@/lib/api";
import MainLayout from "@/components/layout/MainLayout";
import PageHeader from "@/components/layout/PageHeader";
import { DataTable } from "@/components/ui/data-table";
import { ColumnDef } from "@tanstack/react-table";
import { AuditLog } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ArrowUpDown, FileText } from "lucide-react";
import { format } from "date-fns";

const AuditLogPage = () => {
  const { data: auditLogs = [], isLoading } = useQuery({
    queryKey: ["auditLogs"],
    queryFn: () => getAuditLogs(),
  });

  const columns: ColumnDef<AuditLog>[] = [
    {
      accessorKey: "id",
      header: "ID",
      cell: ({ row }) => <div>{row.getValue("id")}</div>,
    },
    {
      accessorKey: "event_type",
      header: ({ column }) => {
        return (
          <Button
            variant="ghost"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Event Type
            <ArrowUpDown className="ml-2 h-4 w-4" />
          </Button>
        );
      },
      cell: ({ row }) => <div>{row.getValue("event_type")}</div>,
    },
    {
      accessorKey: "timestamp",
      header: ({ column }) => {
        return (
          <Button
            variant="ghost"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Timestamp
            <ArrowUpDown className="ml-2 h-4 w-4" />
          </Button>
        );
      },
      cell: ({ row }) => {
        const timestamp = new Date(row.getValue("timestamp"));
        return <div>{format(timestamp, "MMM dd, yyyy h:mm a")}</div>;
      },
    },
    {
      accessorKey: "topic_name_requested",
      header: "Topic",
      cell: ({ row }) => <div>{row.getValue("topic_name_requested") || "-"}</div>,
    },
    {
      accessorKey: "num_requested",
      header: "Requested",
      cell: ({ row }) => <div>{row.getValue("num_requested") || "-"}</div>,
    },
    {
      accessorKey: "num_generated_valid",
      header: "Valid",
      cell: ({ row }) => <div>{row.getValue("num_generated_valid") || "-"}</div>,
    },
    {
      accessorKey: "llm_source",
      header: "LLM Source",
      cell: ({ row }) => <div>{row.getValue("llm_source") || "-"}</div>,
    },
    {
      id: "details",
      cell: ({ row }) => {
        const details = row.original.details;
        
        return details ? (
          <Button
            variant="ghost"
            className="h-8 w-8 p-0"
            title={details}
          >
            <FileText className="h-4 w-4" />
          </Button>
        ) : null;
      },
    },
  ];

  return (
    <MainLayout>
      <PageHeader
        title="Audit Logs"
        description="Review the history of question generation and management activities."
      />

      <Card className="p-6">
        <div className="mb-6">
          <h2 className="text-lg font-medium mb-2">System Activity</h2>
          <p className="text-sm text-muted-foreground">
            This log tracks all question generation, acceptance, and rejection events.
          </p>
        </div>

        <DataTable
          columns={columns}
          data={auditLogs}
          searchColumn="event_type"
          searchPlaceholder="Search by event type..."
        />
      </Card>
    </MainLayout>
  );
};

export default AuditLogPage;
