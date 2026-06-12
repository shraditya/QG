import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getTopics, getDocuments, generatePipelineQuestions, generateAssignment, getPipelineProgress, type GenerateQuestionsRequest, type AssignmentData } from "@/lib/api";
import { useGenerationStore } from "@/stores/generationStore";
import { useNavigate } from "react-router-dom";
import MainLayout from "@/components/layout/MainLayout";
import PageHeader from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Card, CardContent } from "@/components/ui/card";
import { FileText, FilePlus, Loader2, Target, Clock, Code, BookOpen, Lightbulb, GraduationCap, ExternalLink, FlaskConical } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";

const MCQ_STYLE_VALUES_SHORT = ["single_correct", "conceptual"];
const MCQ_STYLE_VALUES_LONG = [
  "assertion_reason", "choose_incorrect", "algorithm_trace",
  "scenario_based", "application_based"
];
const MCQ_STYLE_VALUES_DIAGRAM = [
  "code_trace", "flowchart_trace", "sql_query", "wireframe_analysis"
];
const DIAGRAM_CATEGORIES = ["Code", "Flowchart", "Wireframe", "Database"];

function renderSummary(text: string): string {
  return text
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br/>');
}

const GeneratePage = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [formData, setFormData] = useState<GenerateQuestionsRequest>({
    topic: "",
    details: "",
    document_ids: [],
    num_options: 4,
    num_questions: 5,
  });
  const [newTopic, setNewTopic] = useState("");
  const [showNewTopicInput, setShowNewTopicInput] = useState(false);

  const [pipelineMode, setPipelineMode] = useState<'quiz' | 'assignment'>('quiz');
  const [quizLength, setQuizLength] = useState<'short' | 'long' | 'diagram'>('short');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);

  const [enableTargetMode, setEnableTargetMode] = useState(false);
  const [targetQuestions, setTargetQuestions] = useState(100);

  const {
    isGenerating: isGeneratingBatch,
    progress: batchProgress,
    topic: storedTopic,
    startGeneration,
    updateProgress,
    updateHeartbeat,
    completeGeneration
  } = useGenerationStore();

  const heartbeatInterval = useRef<ReturnType<typeof setInterval> | null>(null);
  const progressPollInterval = useRef<ReturnType<typeof setInterval> | null>(null);
  const currentSessionId = useRef<string | null>(null);

  const startProgressPolling = (sessionId: string) => {
    stopProgressPolling();
    currentSessionId.current = sessionId;
    progressPollInterval.current = setInterval(async () => {
      try {
        const prog = await getPipelineProgress(sessionId);
        if (prog && prog.target > 0) {
          updateProgress(prog.accepted, 1);
          if (prog.done) stopProgressPolling();
        }
      } catch {
        // ignore poll errors
      }
    }, 2000);
  };

  const stopProgressPolling = () => {
    if (progressPollInterval.current) {
      clearInterval(progressPollInterval.current);
      progressPollInterval.current = null;
    }
    currentSessionId.current = null;
  };

  useEffect(() => {
    if (isGeneratingBatch) {
      setEnableTargetMode(true);
      if (storedTopic) setFormData((prev) => ({ ...prev, topic: storedTopic }));
      if (batchProgress.target > 0) setTargetQuestions(batchProgress.target);
      const { sessionId } = useGenerationStore.getState();
      if (sessionId) {
        startProgressPolling(sessionId);
        heartbeatInterval.current = setInterval(() => updateHeartbeat(), 5000);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isGeneratingBatch]);

  useEffect(() => {
    return () => {
      stopProgressPolling();
      if (heartbeatInterval.current) {
        clearInterval(heartbeatInterval.current);
        heartbeatInterval.current = null;
      }
    };
  }, []);

  const [llmProvider, setLlmProvider] = useState<'local' | 'nvidia' | 'mistral'>('local');
  const [nvidiaApiKey, setNvidiaApiKey] = useState('');
  const [nvidiaModel, setNvidiaModel] = useState('z-ai/glm4.7');
  const [mistralApiKey, setMistralApiKey] = useState('');
  const [mistralModel, setMistralModel] = useState('ministral-3b-latest');

  const { data: topics = [] } = useQuery({
    queryKey: ["topics"],
    queryFn: getTopics,
  });

  const { data: documentsData } = useQuery({
    queryKey: ["documents"],
    queryFn: () => getDocuments(1, 100),
  });

  const documents = documentsData?.documents || [];

  const [assignmentResult, setAssignmentResult] = useState<AssignmentData | null>(null);
  const [assignmentTheoryCount, setAssignmentTheoryCount] = useState(4);
  const [assignmentCodingCount, setAssignmentCodingCount] = useState(3);

  const generateAssignmentMutation = useMutation({
    mutationFn: async () => {
      const result = await generateAssignment({
        topic: formData.topic,
        theory_count: assignmentTheoryCount,
        coding_count: assignmentCodingCount,
      });
      return result;
    },
    onSuccess: (data) => {
      setAssignmentResult(data.assignment);
      toast.success(`Assignment generated: ${data.assignment.stats.total_questions} questions`, { duration: 5000 });
    },
    onError: (error: Error) => {
      toast.error(`Assignment generation failed: ${error.message}`);
    },
  });

  const generateMutation = useMutation({
    mutationFn: async (data: GenerateQuestionsRequest) => {
      const sessionId = `single-${Date.now()}`;
      startGeneration(sessionId, data.num_questions, data.topic, false);
      heartbeatInterval.current = setInterval(() => updateHeartbeat(), 5000);
      startProgressPolling(sessionId);

      try {
        const result = await generatePipelineQuestions({ ...data, session_id: sessionId });
        stopProgressPolling();
        if (heartbeatInterval.current) {
          clearInterval(heartbeatInterval.current);
          heartbeatInterval.current = null;
        }
        completeGeneration();
        return result;
      } catch (error) {
        stopProgressPolling();
        if (heartbeatInterval.current) {
          clearInterval(heartbeatInterval.current);
          heartbeatInterval.current = null;
        }
        completeGeneration();
        throw error;
      }
    },
    onSuccess: (data: any) => {
      if (data.warning) {
        toast.warning(data.warning, { duration: 8000 });
      }

      const count = data.generated_questions?.length || 0;

      if (count > 0) {
        toast.success(`${count} questions generated successfully!`, { duration: 4000 });
      } else {
        toast.info("Generation completed, but no questions were produced.");
      }

      queryClient.invalidateQueries({ queryKey: ["questions"] });
    },
    onError: (error: Error) => {
      toast.error(`Error generating questions: ${error.message}`);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (pipelineMode === 'assignment') {
      setAssignmentResult(null);
      generateAssignmentMutation.mutate();
      return;
    }

    if (enableTargetMode) {
      handleBatchGeneration();
    } else {
      const styles = quizLength === 'long' ? MCQ_STYLE_VALUES_LONG :
                     quizLength === 'diagram' ? MCQ_STYLE_VALUES_DIAGRAM :
                     MCQ_STYLE_VALUES_SHORT;
      const requestData: GenerateQuestionsRequest = {
        ...formData,
        use_pipeline: true,
        mcq_styles: styles,
        single_word_options: true,
        difficulty: quizLength === 'long' ? undefined : quizLength === 'diagram' ? undefined : 'easy',
        llm_provider: llmProvider,
        categories: quizLength === 'diagram' && selectedCategories.length > 0 ? selectedCategories : undefined,
        ...(llmProvider === 'nvidia' && {
          nvidia_api_key: nvidiaApiKey || undefined,
          nvidia_model: nvidiaModel || undefined,
        }),
        ...(llmProvider === 'mistral' && {
          mistral_api_key: mistralApiKey || undefined,
          mistral_model: mistralModel || undefined,
        }),
      };
      generateMutation.mutate(requestData);
    }
  };

  const handleBatchGeneration = async () => {
    const sessionId = `pipeline-${Date.now()}`;
    startGeneration(sessionId, targetQuestions, formData.topic, false);
    heartbeatInterval.current = setInterval(() => updateHeartbeat(), 5000);
    startProgressPolling(sessionId);

    try {
      const styles = quizLength === 'long' ? MCQ_STYLE_VALUES_LONG :
                     quizLength === 'diagram' ? MCQ_STYLE_VALUES_DIAGRAM :
                     MCQ_STYLE_VALUES_SHORT;
      const result = await generatePipelineQuestions({
        ...formData,
        num_questions: targetQuestions,
        use_pipeline: true,
        mcq_styles: styles,
        single_word_options: true,
        difficulty: quizLength === 'long' ? undefined : quizLength === 'diagram' ? undefined : 'easy',
        llm_provider: llmProvider,
        session_id: sessionId,
        categories: quizLength === 'diagram' && selectedCategories.length > 0 ? selectedCategories : undefined,
        ...(llmProvider === 'nvidia' && {
          nvidia_api_key: nvidiaApiKey || undefined,
          nvidia_model: nvidiaModel || undefined,
        }),
        ...(llmProvider === 'mistral' && {
          mistral_api_key: mistralApiKey || undefined,
          mistral_model: mistralModel || undefined,
        }),
      });
      const count = result.generated_questions?.length || 0;
      updateProgress(count, 1);
      toast.success(`Pipeline complete: ${count}/${targetQuestions} questions generated`, {
        duration: 5000,
      });
    } catch (error) {
      toast.error(`Pipeline failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }

    stopProgressPolling();
    if (heartbeatInterval.current) clearInterval(heartbeatInterval.current);
    completeGeneration();
    queryClient.invalidateQueries({ queryKey: ["questions"] });
  };

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleDocumentSelect = (id: number) => {
    setFormData((prev) => {
      const documentIds = prev.document_ids || [];
      return {
        ...prev,
        document_ids: documentIds.includes(id)
          ? documentIds.filter((docId) => docId !== id)
          : [...documentIds, id],
      };
    });
  };

  const isGenerating = generateMutation.isPending || generateAssignmentMutation.isPending || isGeneratingBatch;

  // ---- Render ----

  return (
    <MainLayout>
      <PageHeader
        title="Generate Questions"
        description="Create quiz MCQs or full assignment questions (theory + coding) with time-based complexity."
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="md:col-span-2">
          <CardContent className="p-6">
            <form onSubmit={handleSubmit} className="space-y-6">

              {/* ---- MODE SELECTOR (always at top) ---- */}
              <div>
                <Label className="text-sm font-semibold mb-3 block">Mode</Label>
                <div className="flex gap-3 mb-2">
                  <button
                    type="button"
                    onClick={() => setPipelineMode('quiz')}
                    className={`flex-1 flex items-center justify-center gap-2 rounded-lg border py-3 px-3 text-sm font-medium transition-all ${
                      pipelineMode === 'quiz'
                        ? 'border-amber-500 bg-amber-50 text-amber-800 shadow-sm ring-1 ring-amber-500/30'
                        : 'border-border bg-muted/30 text-muted-foreground hover:border-amber-400'
                    }`}
                  >
                    <FlaskConical className="h-5 w-5" />
                    <div className="text-left">
                      <div>Quiz</div>
                      <div className="text-[10px] font-normal opacity-70">Multiple-choice questions</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPipelineMode('assignment')}
                    className={`flex-1 flex items-center justify-center gap-2 rounded-lg border py-3 px-3 text-sm font-medium transition-all ${
                      pipelineMode === 'assignment'
                        ? 'border-indigo-500 bg-indigo-50 text-indigo-800 shadow-sm ring-1 ring-indigo-500/30'
                        : 'border-border bg-muted/30 text-muted-foreground hover:border-indigo-400'
                    }`}
                  >
                    <GraduationCap className="h-5 w-5" />
                    <div className="text-left">
                      <div>Assignment</div>
                      <div className="text-[10px] font-normal opacity-70">Theory + coding questions</div>
                    </div>
                  </button>
                </div>
              </div>

              {/* ---- TOPIC (always) ---- */}
              <div>
                <Label htmlFor="topic">Topic</Label>
                <div className="flex gap-2 mt-1.5">
                  {showNewTopicInput ? (
                    <>
                      <Input
                        id="newTopic"
                        value={newTopic}
                        onChange={(e) => setNewTopic(e.target.value)}
                        placeholder="Enter new topic name"
                        className="flex-1"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setFormData((prev) => ({ ...prev, topic: newTopic }));
                          setShowNewTopicInput(false);
                        }}
                      >
                        Use Topic
                      </Button>
                    </>
                  ) : (
                    <>
                      <Select
                        value={formData.topic}
                        onValueChange={(value) =>
                          setFormData((prev) => ({ ...prev, topic: value }))
                        }
                      >
                        <SelectTrigger className="flex-1">
                          <SelectValue placeholder="Select a topic" />
                        </SelectTrigger>
                        <SelectContent>
                          {topics.map((topic) => (
                            <SelectItem key={topic.id} value={topic.name}>
                              {topic.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setShowNewTopicInput(true)}
                      >
                        New Topic
                      </Button>
                    </>
                  )}
                </div>
              </div>

              {/* ---- DETAILS & CONTEXT (always) ---- */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="details">Additional Details</Label>
                  <Textarea
                    id="details"
                    name="details"
                    value={formData.details}
                    onChange={handleInputChange}
                    placeholder="Specific areas to focus on..."
                    className="mt-1.5"
                    rows={2}
                  />
                </div>

                <div>
                  <Label htmlFor="override_context">Custom Context</Label>
                  <Textarea
                    id="override_context"
                    name="override_context"
                    value={formData.override_context || ""}
                    onChange={handleInputChange}
                    placeholder="Paste text to generate from (overrides documents)..."
                    className="mt-1.5"
                    rows={2}
                  />
                </div>
              </div>

              {/* ---- QUIZ-SPECIFIC OPTIONS ---- */}
              {pipelineMode === 'quiz' && (
                <div className="border-t pt-4 space-y-4">
                  {/* Quiz Length */}
                  <div>
                    <Label className="text-sm font-semibold mb-2 block">Question Style</Label>
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => setQuizLength('short')}
                        className={`flex-1 flex items-center justify-center gap-2 rounded-lg border py-2 px-3 text-sm font-medium transition-all ${
                          quizLength === 'short'
                            ? 'border-amber-500 bg-amber-50 text-amber-800 shadow-sm'
                            : 'border-border bg-muted/30 text-muted-foreground hover:border-amber-400'
                        }`}
                      >
                        <div className="text-left">
                          <div className="font-medium">Short</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuizLength('long')}
                        className={`flex-1 flex items-center justify-center gap-2 rounded-lg border py-2 px-3 text-sm font-medium transition-all ${
                          quizLength === 'long'
                            ? 'border-amber-500 bg-amber-50 text-amber-800 shadow-sm'
                            : 'border-border bg-muted/30 text-muted-foreground hover:border-amber-400'
                        }`}
                      >
                        <div className="text-left">
                          <div className="font-medium">Long</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuizLength('diagram')}
                        className={`flex-1 flex items-center justify-center gap-2 rounded-lg border py-2 px-3 text-sm font-medium transition-all ${
                          quizLength === 'diagram'
                            ? 'border-violet-500 bg-violet-50 text-violet-800 shadow-sm'
                            : 'border-border bg-muted/30 text-muted-foreground hover:border-violet-400'
                        }`}
                      >
                        <div className="text-left">
                          <div className="font-medium">Diagram</div>
                          <div className="text-[10px] font-normal opacity-70">Code, Flowchart, SQL, Wireframe</div>
                        </div>
                      </button>
                    </div>

                    {quizLength === 'diagram' && (
                      <div className="mt-3 p-3 bg-violet-50 rounded-lg border border-violet-200">
                        <Label className="text-xs font-semibold text-violet-800 mb-2 block">
                          Categories (select at least one)
                        </Label>
                        <div className="flex flex-wrap gap-2">
                          {DIAGRAM_CATEGORIES.map((cat) => (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => {
                                setSelectedCategories((prev) =>
                                  prev.includes(cat)
                                    ? prev.filter((c) => c !== cat)
                                    : [...prev, cat]
                                );
                              }}
                              className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-all ${
                                selectedCategories.includes(cat)
                                  ? 'bg-violet-600 text-white border-violet-600'
                                  : 'bg-white text-violet-700 border-violet-300 hover:bg-violet-100'
                              }`}
                            >
                              {cat}
                            </button>
                          ))}
                        </div>
                        <p className="text-[10px] text-violet-600 mt-2">
                          Leave empty to auto-distribute across all categories.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Question Count */}
                  {!enableTargetMode && (
                    <div className="space-y-2">
                      <Label>Number of Questions: {formData.num_questions}</Label>
                      <Slider
                        value={[formData.num_questions]}
                        min={1}
                        max={20}
                        step={1}
                        onValueChange={(value) =>
                          setFormData((prev) => ({ ...prev, num_questions: value[0] }))
                        }
                      />
                    </div>
                  )}

                  {/* Options per question (always visible in quiz mode) */}
                  <div className="space-y-2">
                    <Label>Options per Question: {formData.num_options}</Label>
                    <Slider
                      value={[formData.num_options]}
                      min={2}
                      max={6}
                      step={1}
                      onValueChange={(value) =>
                        setFormData((prev) => ({ ...prev, num_options: value[0] }))
                      }
                    />
                  </div>

                  {/* Strict document-only mode */}
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="strict_document_only"
                      checked={formData.strict_document_only || false}
                      onCheckedChange={(checked) =>
                        setFormData(prev => ({ ...prev, strict_document_only: !!checked }))
                      }
                    />
                    <Label htmlFor="strict_document_only" className="text-sm font-normal cursor-pointer">
                      Strict mode (only from uploaded documents / custom context)
                    </Label>
                  </div>

                  {/* Target Mode */}
                  <div className="border-t pt-4">
                    <div className="flex items-center space-x-2 mb-4">
                      <Checkbox
                        id="enableTargetMode"
                        checked={enableTargetMode}
                        onCheckedChange={(checked) => setEnableTargetMode(!!checked)}
                        disabled={isGeneratingBatch}
                      />
                      <Label htmlFor="enableTargetMode" className="flex items-center cursor-pointer">
                        <Target className="h-4 w-4 mr-2 text-primary" />
                        <span className="font-medium">Set Target</span>
                        <span className="text-xs text-muted-foreground ml-2">(generate many questions at once)</span>
                      </Label>
                    </div>

                    {enableTargetMode && (
                      <div className="space-y-4 bg-muted/50 p-4 rounded-lg">
                        <div className="space-y-2">
                          <Label htmlFor="targetQuestions">
                            Target Questions: {targetQuestions}
                          </Label>
                          <Slider
                            id="targetQuestions"
                            value={[targetQuestions]}
                            min={100}
                            max={1000}
                            step={100}
                            onValueChange={(value) => setTargetQuestions(value[0])}
                            disabled={isGeneratingBatch}
                          />
                        </div>

                        {isGeneratingBatch && (
                          <div className="space-y-2">
                            <div className="flex items-center justify-between text-sm">
                              <span>Generating: {batchProgress.current}/{batchProgress.target} questions</span>
                            </div>
                            <Progress
                              value={(batchProgress.current / batchProgress.target) * 100}
                              className="h-2"
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ---- ASSIGNMENT-SPECIFIC OPTIONS ---- */}
              {pipelineMode === 'assignment' && (
                <div className="border-t pt-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <Label>Theory Questions: {assignmentTheoryCount}</Label>
                      <Slider
                        value={[assignmentTheoryCount]}
                        min={2}
                        max={10}
                        step={1}
                        onValueChange={(value) => setAssignmentTheoryCount(value[0])}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Coding Questions: {assignmentCodingCount}</Label>
                      <Slider
                        value={[assignmentCodingCount]}
                        min={1}
                        max={8}
                        step={1}
                        onValueChange={(value) => setAssignmentCodingCount(value[0])}
                      />
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground mt-3">
                    Each question is tagged with estimated time and complexity (short, medium, long, project).
                    Coding questions include a numbered step-by-step procedure.
                  </p>
                </div>
              )}

              {/* ---- LLM PROVIDER (collapsed by default) ---- */}
              <details className="border-t pt-4 group">
                <summary className="text-sm font-semibold cursor-pointer text-muted-foreground hover:text-foreground transition-colors">
                  LLM Provider
                </summary>
                <div className="mt-3 space-y-3">
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setLlmProvider('local')}
                      className={`flex-1 flex items-center justify-center gap-2 rounded-lg border py-2 px-3 text-sm font-medium transition-all ${
                        llmProvider === 'local'
                          ? 'border-primary bg-primary/10 text-primary shadow-sm'
                          : 'border-border bg-muted/30 text-muted-foreground hover:border-primary/50'
                      }`}
                    >
                      💻 Local
                    </button>
                    <button
                      type="button"
                      onClick={() => setLlmProvider('nvidia')}
                      className={`flex-1 flex items-center justify-center gap-2 rounded-lg border py-2 px-3 text-sm font-medium transition-all ${
                        llmProvider === 'nvidia'
                          ? 'border-green-500 bg-green-50 text-green-700 shadow-sm'
                          : 'border-border bg-muted/30 text-muted-foreground hover:border-green-400'
                      }`}
                    >
                      🌐 Cloud (NVIDIA)
                    </button>
                    <button
                      type="button"
                      onClick={() => setLlmProvider('mistral')}
                      className={`flex-1 flex items-center justify-center gap-2 rounded-lg border py-2 px-3 text-sm font-medium transition-all ${
                        llmProvider === 'mistral'
                          ? 'border-orange-500 bg-orange-50 text-orange-700 shadow-sm'
                          : 'border-border bg-muted/30 text-muted-foreground hover:border-orange-400'
                      }`}
                    >
                      ☁️ Mistral
                    </button>
                  </div>

                  {llmProvider === 'nvidia' && (
                    <div className="space-y-3 bg-green-50 border border-green-200 rounded-lg p-4">
                      <div className="flex items-start gap-2">
                        <span className="text-green-600 text-lg leading-none">🌐</span>
                        <div>
                          <p className="text-sm font-medium text-green-800">NVIDIA NIM Cloud API</p>
                          <p className="text-xs text-green-600 mt-0.5">
                            Uses NVIDIA's hosted inference endpoint. Requires an API key from
                            <a
                              href="https://build.nvidia.com"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="ml-1 underline"
                            >
                              build.nvidia.com
                            </a>.
                          </p>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="nvidiaApiKey" className="text-xs font-medium text-green-800">
                          API Key <span className="text-red-500">*</span>
                        </Label>
                        <Input
                          id="nvidiaApiKey"
                          type="password"
                          value={nvidiaApiKey}
                          onChange={(e) => setNvidiaApiKey(e.target.value)}
                          placeholder="nvapi-xxxxxxxxxxxxxxxxxxxx"
                          className="border-green-300 focus:border-green-500 text-sm"
                        />
                        <p className="text-xs text-green-600">
                          Leave blank to use the key set in the backend .env file.
                        </p>
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="nvidiaModel" className="text-xs font-medium text-green-800">
                          Model
                        </Label>
                        <Input
                          id="nvidiaModel"
                          value={nvidiaModel}
                          onChange={(e) => setNvidiaModel(e.target.value)}
                          placeholder="z-ai/glm4.7"
                          className="border-green-300 focus:border-green-500 text-sm"
                        />
                        <p className="text-xs text-green-600">
                          Default: <code className="bg-green-100 px-1 rounded">z-ai/glm4.7</code>
                        </p>
                      </div>
                    </div>
                  )}

                  {llmProvider === 'mistral' && (
                    <div className="space-y-3 bg-orange-50 border border-orange-200 rounded-lg p-4">
                      <div className="flex items-start gap-2">
                        <span className="text-orange-600 text-lg leading-none">☁️</span>
                        <div>
                          <p className="text-sm font-medium text-orange-800">Mistral AI API</p>
                          <p className="text-xs text-orange-600 mt-0.5">
                            Uses Mistral's hosted API. Requires an API key from
                            <a
                              href="https://console.mistral.ai"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="ml-1 underline"
                            >
                              console.mistral.ai
                            </a>.
                          </p>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="mistralApiKey" className="text-xs font-medium text-orange-800">
                          API Key <span className="text-red-500">*</span>
                        </Label>
                        <Input
                          id="mistralApiKey"
                          type="password"
                          value={mistralApiKey}
                          onChange={(e) => setMistralApiKey(e.target.value)}
                          placeholder="MISTRAL_API_KEY"
                          className="border-orange-300 focus:border-orange-500 text-sm"
                        />
                        <p className="text-xs text-orange-600">
                          Leave blank to use the key set in the backend .env file.
                        </p>
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="mistralModel" className="text-xs font-medium text-orange-800">
                          Model
                        </Label>
                        <Input
                          id="mistralModel"
                          value={mistralModel}
                          onChange={(e) => setMistralModel(e.target.value)}
                          placeholder="ministral-3b-latest"
                          className="border-orange-300 focus:border-orange-500 text-sm"
                        />
                        <p className="text-xs text-orange-600">
                          Default: <code className="bg-orange-100 px-1 rounded">ministral-3b-latest</code>
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </details>

              {/* ---- GENERATE BUTTON ---- */}
              <Button
                type="submit"
                className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700"
                disabled={isGenerating || !formData.topic}
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    {pipelineMode === 'assignment' ? 'Generating assignment...' : 'Generating questions...'}
                  </>
                ) : (
                  <>
                    {pipelineMode === 'assignment' ? (
                      <><GraduationCap className="mr-2 h-4 w-4" /> Generate Assignment</>
                    ) : enableTargetMode ? (
                      <><Target className="mr-2 h-4 w-4" /> Generate {targetQuestions} Questions</>
                    ) : (
                      <><FlaskConical className="mr-2 h-4 w-4" /> Generate Questions</>
                    )}
                  </>
                )}
              </Button>
            </form>

            {/* ---- ASSIGNMENT RESULTS ---- */}
            {assignmentResult && (
              <div className="mt-8 space-y-6 border-t pt-6">
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <h2 className="text-xl font-bold">{assignmentResult.topic}</h2>
                    <p
                      className="text-sm text-muted-foreground mt-1"
                      dangerouslySetInnerHTML={{ __html: renderSummary(assignmentResult.summary) }}
                    />
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0 ml-4">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Clock className="h-4 w-4" />
                      <span>{assignmentResult.total_estimated_time}</span>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => navigate('/assignments')}
                    >
                      <ExternalLink className="h-3 w-3 mr-1" />
                      All Assignments
                    </Button>
                  </div>
                </div>

                <div className="flex gap-4 text-sm">
                  <span className="flex items-center gap-1"><BookOpen className="h-4 w-4 text-blue-500" /> Theory: {assignmentResult.stats.theory_count}</span>
                  <span className="flex items-center gap-1"><Code className="h-4 w-4 text-emerald-500" /> Coding: {assignmentResult.stats.coding_count}</span>
                  <span className="flex items-center gap-1"><FileText className="h-4 w-4" /> Total: {assignmentResult.stats.total_questions}</span>
                </div>

                <div className="space-y-4">
                  {assignmentResult.questions.map((q, i) => (
                    <Card key={i} className={`border-l-4 ${q.type === 'theory' ? 'border-l-blue-500' : 'border-l-emerald-500'}`}>
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-2 flex-wrap">
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium ${q.type === 'theory' ? 'bg-blue-100 text-blue-700' : 'bg-emerald-100 text-emerald-700'}`}>
                                {q.type === 'theory' ? <BookOpen className="h-3 w-3" /> : <Code className="h-3 w-3" />}
                                {q.type}
                              </span>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-amber-100 text-amber-700">
                                <Clock className="h-3 w-3" />
                                {q.estimated_time}
                              </span>
                              <span className="text-xs text-muted-foreground">{q.subtopic}</span>
                            </div>

                            {q.type === 'theory' ? (
                              <p className="text-sm whitespace-pre-wrap">{q.question}</p>
                            ) : (
                              <>
                                <p className="text-sm font-semibold mb-3">{q.question}</p>
                                {q.steps && q.steps.length > 0 && (
                                  <ol className="space-y-2 mb-3">
                                    {q.steps.map((step, si) => (
                                      <li key={si} className="flex gap-2 text-sm">
                                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold shrink-0 mt-0.5">
                                          {si + 1}
                                        </span>
                                        <span className="text-muted-foreground">{step.replace(/^Step\s+\d+[:\s]*/i, '')}</span>
                                      </li>
                                    ))}
                                  </ol>
                                )}
                              </>
                            )}

                            {q.hints && q.hints.length > 0 && (
                              <div className="mt-2">
                                <span className="flex items-center gap-1 text-xs text-muted-foreground mb-1">
                                  <Lightbulb className="h-3 w-3" /> Hints:
                                </span>
                                <ul className="text-xs text-muted-foreground list-disc pl-4 space-y-0.5">
                                  {q.hints.map((h, hi) => <li key={hi}>{h}</li>)}
                                </ul>
                              </div>
                            )}
                            {q.tested_concepts && q.tested_concepts.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1">
                                {q.tested_concepts.map((c, ci) => (
                                  <span key={ci} className="px-1.5 py-0.5 rounded text-xs bg-muted text-muted-foreground">{c}</span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* ---- SIDEBAR ---- */}
        <div className="space-y-6">
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-medium flex items-center">
                  <FileText className="h-5 w-5 mr-2 text-primary" />
                  Available Documents
                </h3>
              </div>

              {documents.length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-muted-foreground mb-4">
                    No documents uploaded yet
                  </p>
                  <Button variant="outline" asChild>
                    <a href="/documents">Upload Documents</a>
                  </Button>
                </div>
              ) : (
                <div className="space-y-2 max-h-[400px] overflow-y-auto pr-2">
                  {documents.map((doc) => (
                    <div key={doc.id} className="flex items-center space-x-2">
                      <Checkbox
                        id={`doc-${doc.id}`}
                        checked={(formData.document_ids || []).includes(doc.id)}
                        onCheckedChange={() => handleDocumentSelect(doc.id)}
                      />
                      <Label
                        htmlFor={`doc-${doc.id}`}
                        className="flex-1 text-sm cursor-pointer truncate"
                      >
                        {doc.original_filename}
                      </Label>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <h3 className="text-lg font-medium mb-4">Tips</h3>
              <ul className="space-y-2 text-sm text-muted-foreground list-disc pl-4">
                <li>Be specific with your topic for better results</li>
                <li>Add details to focus on specific aspects of the topic</li>
                <li>Select relevant documents to provide context for generation</li>
                {pipelineMode === 'quiz' && (
                  <>
                    <li>The optimal number of options per question is typically 4</li>
                    <li>Use "Set Target" to generate large question banks at once</li>
                    <li>Use "Diagram" mode for reasoning questions with code, flowcharts, SQL schemas, or wireframes</li>
                    <li>Diagram mode works best with the Mistral API provider</li>
                  </>
                )}
                {pipelineMode === 'assignment' && (
                  <>
                    <li>Assignments include both theory and coding questions</li>
                    <li>Each question is tagged with estimated time and complexity</li>
                    <li>Generated assignments are saved and viewable in the Assignments page</li>
                  </>
                )}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
    </MainLayout>
  );
};

export default GeneratePage;
