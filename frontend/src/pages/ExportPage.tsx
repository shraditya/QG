import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getQuestions, getTopics } from "@/lib/api";
import MainLayout from "@/components/layout/MainLayout";
import PageHeader from "@/components/layout/PageHeader";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Download, FileText, CheckCircle, AlertCircle } from "lucide-react";
import { 
  EXPORT_FORMATS, 
  ExportOptions, 
  questionsToCSV, 
  downloadCSV, 
  filterQuestionsForExport, 
  generateFilename 
} from "@/lib/export-utils";
import { Question } from "@/lib/api";

const ExportPage = () => {
  const [exportOptions, setExportOptions] = useState<ExportOptions>({
    format: 'detailed',
    selection: 'all',
    latestCount: 10
  });
  const [selectedQuestions, setSelectedQuestions] = useState<Set<number>>(new Set());
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [topicFilter, setTopicFilter] = useState<number | null>(null);

  const { data: questions = [], isLoading } = useQuery({
    queryKey: ["questions", statusFilter, topicFilter],
    queryFn: () => getQuestions(topicFilter || undefined, statusFilter !== "all" ? statusFilter : undefined),
  });

  const { data: topics = [] } = useQuery({
    queryKey: ["topics"],
    queryFn: getTopics,
  });

  const handleQuestionSelection = (questionId: number, checked: boolean) => {
    const newSelected = new Set(selectedQuestions);
    if (checked) {
      newSelected.add(questionId);
    } else {
      newSelected.delete(questionId);
    }
    setSelectedQuestions(newSelected);
  };

  const handleSelectAll = () => {
    setSelectedQuestions(new Set(questions.map(q => q.id)));
  };

  const handleDeselectAll = () => {
    setSelectedQuestions(new Set());
  };

  const handleExport = () => {
    const options = {
      ...exportOptions,
      selectedQuestions: exportOptions.selection === 'selected' ? Array.from(selectedQuestions) : undefined
    };

    const filteredQuestions = filterQuestionsForExport(questions, options);
    
    if (filteredQuestions.length === 0) {
      alert('No questions selected for export');
      return;
    }

    const csvContent = questionsToCSV(filteredQuestions, topics, options.format);
    const filename = generateFilename(options);
    downloadCSV(csvContent, filename);
  };

  const filteredQuestions = filterQuestionsForExport(questions, exportOptions);
  const selectedCount = selectedQuestions.size;
  const totalCount = questions.length;

  return (
    <MainLayout>
      <PageHeader
        title="Export Questions"
        description="Export questions to CSV format with various selection options."
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Export Configuration */}
        <div className="lg:col-span-1 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5" />
                Export Configuration
              </CardTitle>
              <CardDescription>
                Configure your export settings and format
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Format Selection */}
              <div className="space-y-3">
                <Label>Export Format</Label>
                <RadioGroup
                  value={exportOptions.format}
                  onValueChange={(value) => setExportOptions(prev => ({ ...prev, format: value }))}
                >
                  {EXPORT_FORMATS.map((format) => (
                    <div key={format.id} className="flex items-center space-x-2">
                      <RadioGroupItem value={format.id} id={format.id} />
                      <Label htmlFor={format.id} className="flex flex-col">
                        <span className="font-medium">{format.name}</span>
                        <span className="text-sm text-muted-foreground">{format.description}</span>
                      </Label>
                    </div>
                  ))}
                </RadioGroup>
              </div>

              <Separator />

              {/* Selection Type */}
              <div className="space-y-3">
                <Label>Question Selection</Label>
                <RadioGroup
                  value={exportOptions.selection}
                  onValueChange={(value) => setExportOptions(prev => ({ 
                    ...prev, 
                    selection: value as 'all' | 'selected' | 'latest' 
                  }))}
                >
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="all" id="all" />
                    <Label htmlFor="all">All Questions ({totalCount})</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="selected" id="selected" />
                    <Label htmlFor="selected">Selected Questions ({selectedCount})</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="latest" id="latest" />
                    <Label htmlFor="latest">Latest N Questions</Label>
                  </div>
                </RadioGroup>

                {exportOptions.selection === 'latest' && (
                  <div className="ml-6 space-y-2">
                    <Label htmlFor="latestCount">Number of questions</Label>
                    <Input
                      id="latestCount"
                      type="number"
                      min="1"
                      max={totalCount}
                      value={exportOptions.latestCount}
                      onChange={(e) => setExportOptions(prev => ({ 
                        ...prev, 
                        latestCount: parseInt(e.target.value) || 10 
                      }))}
                    />
                  </div>
                )}
              </div>

              <Separator />

              {/* Filters */}
              <div className="space-y-3">
                <Label>Filters</Label>
                <div className="space-y-3">
                  <div>
                    <Label htmlFor="statusFilter">Status</Label>
                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                      <SelectTrigger>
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
                    <Label htmlFor="topicFilter">Topic</Label>
                    <Select
                      value={topicFilter?.toString() || "all"}
                      onValueChange={(value) => setTopicFilter(value === "all" ? null : parseInt(value))}
                    >
                      <SelectTrigger>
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
                </div>
              </div>

              <Separator />

              {/* Export Button */}
              <Button 
                onClick={handleExport} 
                className="w-full"
                disabled={filteredQuestions.length === 0}
              >
                <Download className="h-4 w-4 mr-2" />
                Export to CSV
              </Button>

              {filteredQuestions.length > 0 && (
                <Alert>
                  <CheckCircle className="h-4 w-4" />
                  <AlertDescription>
                    Ready to export {filteredQuestions.length} questions
                  </AlertDescription>
                </Alert>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Question List */}
        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Questions</CardTitle>
                  <CardDescription>
                    {exportOptions.selection === 'selected' && (
                      <span className="text-sm">
                        Select questions to export ({selectedCount} selected)
                      </span>
                    )}
                  </CardDescription>
                </div>
                {exportOptions.selection === 'selected' && (
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={handleSelectAll}>
                      Select All
                    </Button>
                    <Button variant="outline" size="sm" onClick={handleDeselectAll}>
                      Deselect All
                    </Button>
                  </div>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="text-center py-8">Loading questions...</div>
              ) : questions.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  No questions found
                </div>
              ) : (
                <div className="space-y-3 max-h-96 overflow-y-auto">
                  {questions.map((question) => (
                    <div
                      key={question.id}
                      className={`flex items-start space-x-3 p-3 rounded-lg border ${
                        selectedQuestions.has(question.id) 
                          ? 'bg-primary/5 border-primary/20' 
                          : 'bg-background'
                      }`}
                    >
                      {exportOptions.selection === 'selected' && (
                        <Checkbox
                          checked={selectedQuestions.has(question.id)}
                          onCheckedChange={(checked) => 
                            handleQuestionSelection(question.id, checked as boolean)
                          }
                          className="mt-1"
                        />
                      )}
                      
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-medium line-clamp-2">
                            {question.question_text}
                          </p>
                          <Badge
                            variant="outline"
                            className={
                              question.status === "accepted"
                                ? "bg-green-100 text-green-800 border-green-200"
                                : question.status === "rejected"
                                ? "bg-red-100 text-red-800 border-red-200"
                                : "bg-yellow-100 text-yellow-800 border-yellow-200"
                            }
                          >
                            {question.status}
                          </Badge>
                        </div>
                        
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                          <span className="text-muted-foreground whitespace-nowrap">
                            Topic: {topics.find(t => t.id === question.topic_id)?.name || `Topic ${question.topic_id}`}
                          </span>
                          
                          {question.main_tag && (
                            <Badge variant="secondary" className="px-1.5 py-0 bg-purple-50 text-purple-700 border-purple-100 h-5">
                              {question.main_tag}
                            </Badge>
                          )}
                          
                          {(question.sub_tags || question.tags || []).slice(0, 2).map((tag, i) => (
                            <Badge key={`${tag}-${i}`} variant="outline" className="px-1.5 py-0 bg-indigo-50 text-indigo-700 border-indigo-100 h-5">
                              {tag}
                            </Badge>
                          ))}
                          
                          <span className="text-muted-foreground ml-auto">
                            {new Date(question.generated_at).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </MainLayout>
  );
};

export default ExportPage; 