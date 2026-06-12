
import { Document } from "@/lib/api";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileText, Trash, Eye } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";

interface DocumentCardProps {
  document: Document;
  onDelete?: (id: number) => void;
  onView?: () => void;
  onSelect?: (id: number) => void;
  isSelected?: boolean;
  className?: string;
}

const DocumentCard = ({
  document,
  onDelete,
  onView,
  onSelect,
  isSelected,
  className,
}: DocumentCardProps) => {
  const getFileIcon = (mimetype: string) => {
    return <FileText className="h-5 w-5 text-primary" />;
  };

  return (
    <Card
      className={cn(
        "overflow-hidden hover:shadow-md transition-all",
        isSelected && "ring-2 ring-primary/50",
        className
      )}
      onClick={() => onSelect && onSelect(document.id)}
    >
      <CardHeader className="p-4 pb-2 flex flex-row items-start justify-between">
        <div className="flex items-center space-x-2">
          {getFileIcon(document.mimetype)}
          <div className="truncate max-w-[200px]">
            <p className="font-medium text-sm truncate">
              {document.original_filename}
            </p>
            <p className="text-xs text-muted-foreground">
              Uploaded {formatDistanceToNow(new Date(document.uploaded_at), { addSuffix: true })}
            </p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-4 pt-2">
        <div className="flex items-center space-x-2">
          <div className="px-2 py-1 bg-muted rounded text-xs">
            {document.mimetype.split('/')[1]?.toUpperCase()}
          </div>
          <div className="px-2 py-1 bg-muted rounded text-xs">
            ID: {document.id}
          </div>
        </div>
      </CardContent>
      {onDelete && (
        <CardFooter className="p-4 pt-0 flex justify-end gap-2">
          {onView && (
            <Button
              variant="outline"
              size="sm"
              className="text-blue-600 hover:text-blue-700 hover:bg-blue-50"
              onClick={(e) => {
                e.stopPropagation();
                onView();
              }}
            >
              <Eye className="h-4 w-4 mr-1" /> View
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            className="text-red-600 hover:text-red-700 hover:bg-red-50"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(document.id);
            }}
          >
            <Trash className="h-4 w-4 mr-1" /> Remove
          </Button>
        </CardFooter>
      )}
    </Card>
  );
};

export default DocumentCard;
