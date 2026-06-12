
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getDocuments, uploadDocument, deleteDocument, getDocumentContent } from "@/lib/api";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import MainLayout from "@/components/layout/MainLayout";
import PageHeader from "@/components/layout/PageHeader";
import DocumentCard from "@/components/documents/DocumentCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { FileUp, Loader2, Trash } from "lucide-react";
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

const DocumentsPage = () => {
  const queryClient = useQueryClient();
  const [dragActive, setDragActive] = useState(false);
  const [documentToDelete, setDocumentToDelete] = useState<number | null>(null);
  const fileInputRef = useState<HTMLInputElement | null>(null);

  const { data: documentsData, isLoading } = useQuery({
    queryKey: ["documents"],
    queryFn: () => getDocuments(1, 100),
  });

  const documents = documentsData?.documents || [];

  const uploadMutation = useMutation({
    mutationFn: uploadDocument,
    onSuccess: () => {
      toast.success("Document uploaded successfully!");
      queryClient.invalidateQueries({ queryKey: ["documents"] });
    },
    onError: (error: Error) => {
      toast.error(`Error uploading document: ${error.message}`);
    },
  });

  const deleteMutation = useMutation<{ message: string; document_id: number; original_filename: string }, Error, number>({
    mutationFn: (documentId: number) => deleteDocument(documentId),
    onSuccess: () => {
      toast.success("Document deleted successfully!");
      queryClient.invalidateQueries({ queryKey: ["documents"] });
    },
    onError: (error: Error) => {
      toast.error(`Error deleting document: ${error.message}`);
    },
  });

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileUpload(e.dataTransfer.files[0]);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();

    if (e.target.files && e.target.files[0]) {
      handleFileUpload(e.target.files[0]);
    }
  };

  const handleFileUpload = (file: File) => {
    // Check if file is a valid type (txt, pdf, md)
    const validTypes = ["text/plain", "application/pdf", "text/markdown", "image/jpeg", "image/png"];
    if (!validTypes.includes(file.type)) {
      toast.error("Invalid file type. Only txt, pdf, md, jpg, and png files are supported.");
      return;
    }

    uploadMutation.mutate(file);
  };

  const handleDeleteDocument = (id: number) => {
    setDocumentToDelete(id);
  };

  const [selectedDocContent, setSelectedDocContent] = useState<{ title: string; content: string } | null>(null);
  const [isViewOpen, setIsViewOpen] = useState(false);

  const handleViewContent = async (id: number, filename: string) => {
    try {
      const data = await getDocumentContent(id);
      setSelectedDocContent({ title: filename, content: data.content });
      setIsViewOpen(true);
    } catch (error) {
      toast.error("Failed to load document content");
    }
  };

  const confirmDelete = () => {
    if (documentToDelete) {
      deleteMutation.mutate(documentToDelete);
      setDocumentToDelete(null);
    }
  };

  return (
    <MainLayout>
      <PageHeader
        title="Document Management"
        description="Upload and manage documents to use as context for question generation."
      />

      <div
        className={`p-8 mb-8 border-2 border-dashed rounded-lg flex flex-col items-center justify-center transition-all
          ${dragActive ? "border-primary bg-primary/5" : "border-muted-foreground/20"}
          ${uploadMutation.isPending ? "opacity-50" : ""}`}
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
      >
        {uploadMutation.isPending ? (
          <div className="flex flex-col items-center">
            <Loader2 className="h-10 w-10 text-primary animate-spin mb-4" />
            <p className="text-lg font-medium">Uploading Document...</p>
            <p className="text-sm text-muted-foreground">Please wait while your document is processed.</p>
          </div>
        ) : (
          <>
            <FileUp className="h-10 w-10 text-primary mb-4" />
            <h3 className="text-lg font-medium">Upload Documents</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Drag & drop your files here, or click to browse
            </p>
            <p className="text-xs text-muted-foreground mb-4">
              Supported formats: .txt, .pdf, .md, .jpg, .png (Max size: 16MB)
            </p>
            <Input
              type="file"
              className="hidden"
              accept=".txt,.pdf,.md,.jpg,.jpeg,.png"
              onChange={handleChange}
              ref={(el) => fileInputRef[1](el)}
            />
            <Button
              onClick={() => fileInputRef[0]?.click()}
              className="bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700"
            >
              <FileUp className="mr-2 h-4 w-4" />
              Choose File
            </Button>
          </>
        )}
      </div>

      <h3 className="text-lg font-medium mb-4">Your Documents</h3>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-40 bg-secondary rounded-lg"></div>
          ))}
        </div>
      ) : documents.length === 0 ? (
        <div className="text-center py-12 border rounded-lg">
          <p className="text-muted-foreground">
            No documents uploaded yet. Upload your first document to get started.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {documents.map((document) => (
            <DocumentCard
              key={document.id}
              document={document}
              onDelete={handleDeleteDocument}
              onView={() => handleViewContent(document.id, document.original_filename)}
            />
          ))}
        </div>
      )}

      <AlertDialog open={!!documentToDelete} onOpenChange={(open) => !open && setDocumentToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the document
              and remove it from our servers.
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

      <Dialog open={isViewOpen} onOpenChange={setIsViewOpen}>
        <DialogContent className="max-w-3xl h-[80vh]">
          <DialogHeader>
            <DialogTitle>{selectedDocContent?.title}</DialogTitle>
            <DialogDescription>
              Extracted content from the document.
            </DialogDescription>
          </DialogHeader>
          <ScrollArea className="h-full w-full rounded-md border p-4">
            <pre className="whitespace-pre-wrap text-sm font-mono">
              {selectedDocContent?.content || "No content found."}
            </pre>
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
};

export default DocumentsPage;
