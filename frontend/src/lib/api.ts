// API service for Question Generation backend
import { getApiBaseUrl } from './api-settings';

const getAPI_BASE_URL = () => getApiBaseUrl();

export interface Topic {
  id: number;
  name: string;
}

export interface Question {
  id: number;
  topic_id: number;
  question_text: string;
  options: string[];
  tags?: string[];
  main_tag?: string;
  sub_tags?: string[];
  difficulty?: string;
  bloom_category?: string;
  key_concepts?: string[];
  correct_answer: string;
  explanation: string;
  status: 'pending' | 'accepted' | 'rejected';
  generated_at: string;
  duplicate_of_id?: number | null;
  similarity_score?: number | null;
  quality_score?: number | null;
  quality_scores?: Record<string, number> | null;
  quality_decision?: string | null;
  diagram_type?: 'mermaid' | 'code' | 'ascii' | 'html' | 'svg' | 'sql';
  diagram_code?: string;
  category?: 'Code' | 'Flowchart' | 'Wireframe' | 'Database';
}

export interface Document {
  id: number;
  original_filename: string;
  stored_filename: string;
  filepath_relative: string;
  mimetype: string;
  uploaded_at: string;
  topic_id?: number | null;
  topic_name?: string | null;
}

export interface PaginatedDocumentsResponse {
  documents: Document[];
  pagination: {
    current_page: number;
    total_pages: number;
    total_count: number;
  };
}

export interface AuditLog {
  id: number;
  timestamp: string;
  event_type: string;
  question_id: number | null;
  topic_name_requested: string | null;
  num_requested: number | null;
  num_generated_valid: number | null;
  num_generated_invalid: number | null;
  llm_source: string | null;
  details: string | null;
  document_ids_used?: string | null;
}

export interface GenerateQuestionsRequest {
  topic: string;
  details?: string;
  document_ids?: number[];
  num_options: number;
  num_questions: number;
  session_id?: string;
  override_context?: string;
  strict_document_only?: boolean;
  use_agent_mode?: boolean;
  llm_provider?: 'local' | 'nvidia' | 'mistral';
  nvidia_api_key?: string;
  nvidia_model?: string;
  mistral_api_key?: string;
  mistral_model?: string;
  subtopics?: string[];
  use_pipeline?: boolean;
  mcq_styles?: string[];
  single_word_options?: boolean;
  difficulty?: string;
  categories?: string[];
}

export interface DecomposeTopicRequest {
  topic: string;
  num_subtopics: number;
  details?: string;
  document_ids?: number[];
  strict_document_only?: boolean;
  llm_provider?: 'local' | 'nvidia' | 'mistral';
  nvidia_api_key?: string;
  nvidia_model?: string;
  mistral_api_key?: string;
  mistral_model?: string;
}

export interface DecomposeTopicResponse {
  subtopics: string[];
  error: string | null;
}

export interface AgentMetadata {
  time_taken: number;
  questions_generated: number;
  questions_refined: number;
  avg_quality_score: number;
  agent_logs: Array<{
    agent: string;
    status: string;
    [key: string]: any;
  }>;
  langchain_metrics?: {
    total_tokens: number;
    total_llm_calls: number;
    tracing_enabled: boolean;
  };
  framework?: string;
}

export interface GenerateQuestionsResponse {
  message: string;
  audit_log_id: number;
  generated_questions: Question[];
  warning?: string;
  agent_metadata?: AgentMetadata;
}

export interface PipelineGenerateResponse {
  message: string;
  generated_questions: Question[];
  pipeline_stats?: {
    total_generated: number;
    target: number;
    average_quality: number;
    style_distribution: Record<string, number>;
    difficulty_distribution: Record<string, number>;
  };
}

export interface MCQStyle {
  value: string;
  label: string;
}

export interface PipelineProgressResponse {
  accepted: number;
  target: number;
  subtopic: string;
  plans_remaining: number;
  phase: string;
  done: boolean;
}

// ---- Assignment Pipeline ----

export interface AssignmentQuestion {
  question: string;
  steps?: string[];
  estimated_time: string;
  complexity: 'short' | 'medium' | 'long' | 'project';
  hints: string[];
  tested_concepts: string[];
  type: 'theory' | 'coding';
  subtopic: string;
}

export interface AssignmentStats {
  theory_count: number;
  coding_count: number;
  total_questions: number;
  complexity_distribution: Record<string, number>;
}

export interface AssignmentData {
  topic: string;
  summary: string;
  total_estimated_time: string;
  total_hours: number;
  subtopics: string[];
  questions: AssignmentQuestion[];
  stats: AssignmentStats;
}

export interface GenerateAssignmentResponse {
  message: string;
  assignment: AssignmentData;
}

export interface GenerateAssignmentRequest {
  topic: string;
  theory_count?: number;
  coding_count?: number;
}

// ---- Functions ----

// Generate questions using the refactored pipeline
export const generatePipelineQuestions = async (data: GenerateQuestionsRequest): Promise<PipelineGenerateResponse> => {
  const response = await fetch(`${getAPI_BASE_URL()}/generate/pipeline`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || 'Pipeline generation failed');
  }

  return response.json();
};

// Poll pipeline generation progress by session_id
export const getPipelineProgress = async (sessionId: string): Promise<PipelineProgressResponse> => {
  const response = await fetch(`${getAPI_BASE_URL()}/generate/pipeline/progress/${encodeURIComponent(sessionId)}`);
  if (!response.ok) return { accepted: 0, target: 0, subtopic: "", plans_remaining: 0, phase: "", done: false };
  return response.json();
};

// Generate assignment
export const generateAssignment = async (data: GenerateAssignmentRequest): Promise<GenerateAssignmentResponse> => {
  const response = await fetch(`${getAPI_BASE_URL()}/generate/assignment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || 'Assignment generation failed');
  }

  return response.json();
};

// Get available MCQ styles
export const getMCQStyles = async (): Promise<{ styles: MCQStyle[] }> => {
  const response = await fetch(`${getAPI_BASE_URL()}/generate/styles`);
  if (!response.ok) throw new Error('Failed to fetch styles');
  return response.json();
};

// Decompose a topic into broad subtopics
export const decomposeTopic = async (data: DecomposeTopicRequest): Promise<DecomposeTopicResponse> => {
  const response = await fetch(`${getAPI_BASE_URL()}/decompose`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || 'Failed to decompose topic');
  }

  return response.json();
};

// Generate questions
export const generateQuestions = async (data: GenerateQuestionsRequest): Promise<GenerateQuestionsResponse> => {
  const response = await fetch(`${getAPI_BASE_URL()}/generate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error || 'Failed to generate questions');
  }

  return response.json();
};

// Get a single question by ID
export const getQuestion = async (questionId: number): Promise<Question> => {
  const response = await fetch(`${getAPI_BASE_URL()}/questions/${questionId}`);
  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error || 'Failed to fetch question');
  }
  return response.json();
};

// Get questions with filtering
export const getQuestions = async (topicId?: number, status?: string): Promise<Question[]> => {
  let url = `${getAPI_BASE_URL()}/questions`;
  const params = new URLSearchParams();

  if (topicId) params.append('topic_id', topicId.toString());
  if (status) params.append('status', status);

  if (params.toString()) {
    url += `?${params.toString()}`;
  }

  const response = await fetch(url);

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error || 'Failed to fetch questions');
  }

  return response.json();
};

// Get pending questions
export const getPendingQuestions = async (topicId?: number): Promise<Question[]> => {
  let url = `${getAPI_BASE_URL()}/questions/pending`;

  if (topicId) {
    url += `?topic_id=${topicId}`;
  }

  const response = await fetch(url);

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error || 'Failed to fetch pending questions');
  }

  return response.json();
};

// Accept a question
export const acceptQuestion = async (questionId: number): Promise<{ message: string; question: Question }> => {
  const response = await fetch(`${getAPI_BASE_URL()}/questions/${questionId}/accept`, {
    method: 'POST',
  });

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error || 'Failed to accept question');
  }

  return response.json();
};

// Reject a question
export const rejectQuestion = async (questionId: number): Promise<{ message: string; question: Question }> => {
  const response = await fetch(`${getAPI_BASE_URL()}/questions/${questionId}/reject`, {
    method: 'POST',
  });

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error || 'Failed to reject question');
  }

  return response.json();
};

// Update tags for a question
export const updateQuestionTags = async (
  questionId: number,
  tags: string[]
): Promise<{ message: string; question: Question }> => {
  const response = await fetch(`${getAPI_BASE_URL()}/questions/${questionId}/tags`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ tags }),
  });

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error || 'Failed to update question tags');
  }

  return response.json();
};

// Update question options and correct answer
export const updateQuestionContent = async (
  questionId: number,
  options: string[],
  correct_answer: string
): Promise<{ message: string; question: Question }> => {
  const response = await fetch(`${getAPI_BASE_URL()}/questions/${questionId}/content`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ options, correct_answer }),
  });

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error || 'Failed to update question content');
  }

  return response.json();
};

// Get all topics
export const getTopics = async (): Promise<Topic[]> => {
  const response = await fetch(`${getAPI_BASE_URL()}/topics`);

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error || 'Failed to fetch topics');
  }

  return response.json();
};

// Get audit logs
export const getAuditLogs = async (eventType?: string, questionId?: number): Promise<AuditLog[]> => {
  let url = `${getAPI_BASE_URL()}/auditlogs`;
  const params = new URLSearchParams();

  if (eventType) params.append('event_type', eventType);
  if (questionId) params.append('question_id', questionId.toString());

  if (params.toString()) {
    url += `?${params.toString()}`;
  }

  const response = await fetch(url);

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error || 'Failed to fetch audit logs');
  }

  return response.json();
};

// Upload a document
export const uploadDocument = async (file: File): Promise<{
  message: string;
  document_id: number;
  original_filename: string;
  num_chunks_added: number
}> => {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(`${getAPI_BASE_URL()}/upload`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error || 'Failed to upload document');
  }

  return response.json();
};

// Get all documents
export const getDocuments = async (page = 1, limit = 10, search = ''): Promise<PaginatedDocumentsResponse> => {
  let url = `${getAPI_BASE_URL()}/documents?page=${page}&limit=${limit}`;
  if (search) url += `&search=${encodeURIComponent(search)}`;

  const response = await fetch(url);

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error || 'Failed to fetch documents');
  }

  return response.json();
};

// Delete a document
export const deleteDocument = async (documentId: number): Promise<{
  message: string;
  document_id: number;
  original_filename: string
}> => {
  const response = await fetch(`${getAPI_BASE_URL()}/documents/${documentId}`, {
    method: 'DELETE',
  });

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error || 'Failed to delete document');
  }

  return response.json();
};

// Get document content
export const getDocumentContent = async (documentId: number): Promise<{ content: string }> => {
  const response = await fetch(`${getAPI_BASE_URL()}/documents/${documentId}/content`);

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error || 'Failed to fetch document content');
  }

  return response.json();
};

// Similarity checking interfaces
export interface SimilarityCheckResponse {
  topic_id: number;
  question_count: number;
  similar_pairs: Array<{
    id1: number;
    id2: number;
    text1: string;
    text2: string;
    score: number;
    label: string;
    question_sim: number;
    answer_sim: number;
  }>;
  duplicates_updated: number;
  summary: {
    total: number;
    high: number;
    medium: number;
    low: number;
  };
  threshold: number;
}

export interface DuplicateQuestion {
  duplicate_question: Question;
  original_question: Question;
  similarity_score: number;
  similarity_level: 'HIGH' | 'MEDIUM' | 'LOW';
}

export interface DuplicatesResponse {
  count: number;
  duplicates: DuplicateQuestion[];
}

// Check similarity for pending questions in a topic
export const checkPendingSimilarity = async (
  topicId: number,
  threshold: number = 0.80,
  saveToDb: boolean = true
): Promise<SimilarityCheckResponse> => {
  const response = await fetch(`${getAPI_BASE_URL()}/questions/pending/check-similarity`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      topic_id: topicId,
      threshold,
      save_to_db: saveToDb,
    }),
  });

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error || 'Failed to check similarity');
  }

  return response.json();
};

// Get duplicate questions for a topic
export const getPendingDuplicates = async (topicId?: number): Promise<DuplicatesResponse> => {
  let url = `${getAPI_BASE_URL()}/questions/pending/duplicates`;

  if (topicId) {
    url += `?topic_id=${topicId}`;
  }

  const response = await fetch(url);

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error || 'Failed to fetch duplicates');
  }

  return response.json();
};

// ---- Assignments ----

export interface AssignmentListItem {
  id: number;
  topic: string;
  summary: string;
  total_estimated_time: string;
  total_hours: number;
  stats: {
    theory_count: number;
    coding_count: number;
    total_questions: number;
    complexity_distribution: Record<string, number>;
  };
  created_at: string;
}

export interface AssignmentDetail extends AssignmentListItem {
  questions: AssignmentQuestion[];
  subtopics: string[];
}

export interface PaginatedAssignmentsResponse {
  assignments: AssignmentListItem[];
  pagination: {
    current_page: number;
    total_pages: number;
    total_count: number;
  };
}

// Get all assignments (paginated)
export const getAssignments = async (page = 1, limit = 20): Promise<PaginatedAssignmentsResponse> => {
  const response = await fetch(`${getAPI_BASE_URL()}/assignments?page=${page}&limit=${limit}`);

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error || 'Failed to fetch assignments');
  }

  return response.json();
};

// Get a single assignment with full details
export const getAssignment = async (assignmentId: number): Promise<AssignmentDetail> => {
  const response = await fetch(`${getAPI_BASE_URL()}/assignments/${assignmentId}`);

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error || 'Failed to fetch assignment');
  }

  return response.json();
};

// Delete an assignment
export const deleteAssignment = async (assignmentId: number): Promise<{ message: string }> => {
  const response = await fetch(`${getAPI_BASE_URL()}/assignments/${assignmentId}`, {
    method: 'DELETE',
  });

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error || 'Failed to delete assignment');
  }

  return response.json();
};
