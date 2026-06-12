import { Question, Topic } from './api';

export interface ExportFormat {
  id: string;
  name: string;
  description: string;
}

export const EXPORT_FORMATS: ExportFormat[] = [
  {
    id: 'detailed',
    name: 'Detailed Format',
    description: 'question, correct_answer, incorrect_options, topic, main_tag, sub_tags, difficulty, bloom_category, explanation'
  },
  {
    id: 'compact',
    name: 'Compact Format',
    description: 'question, correct_answer, incorrect_options, topic, explanation'
  }
];

export interface ExportOptions {
  format: string;
  selection: 'all' | 'selected' | 'latest';
  latestCount?: number;
  selectedQuestions?: number[];
}

// Convert questions to CSV format
export const questionsToCSV = (
  questions: Question[], 
  topics: Topic[], 
  format: string
): string => {
  const topicMap = new Map(topics.map(t => [t.id, t.name]));
  
  if (format === 'detailed') {
    return detailedFormatToCSV(questions, topicMap);
  } else {
    return compactFormatToCSV(questions, topicMap);
  }
};

const detailedFormatToCSV = (questions: Question[], topicMap: Map<number, string>): string => {
  const headers = ['question', 'correct_answer', 'ic1', 'ic2', 'ic3', 'ic4', 'ic5', 'topic', 'main_tag', 'sub_tags', 'difficulty', 'bloom_category', 'explanation'];
  
  const rows = questions.map(q => {
    const topic = topicMap.get(q.topic_id) || `Topic ${q.topic_id}`;
    const incorrectOptions = q.options.filter(opt => opt !== q.correct_answer);
    
    return [
      escapeCSVField(q.question_text),
      escapeCSVField(q.correct_answer),
      escapeCSVField(incorrectOptions[0] || ''),
      escapeCSVField(incorrectOptions[1] || ''),
      escapeCSVField(incorrectOptions[2] || ''),
      escapeCSVField(incorrectOptions[3] || ''),
      escapeCSVField(incorrectOptions[4] || ''),
      escapeCSVField(topic),
      escapeCSVField(q.main_tag || ''),
      escapeCSVField((q.sub_tags || q.tags || []).join(', ')),
      escapeCSVField(q.difficulty || ''),
      escapeCSVField(q.bloom_category || ''),
      escapeCSVField(q.explanation)
    ];
  });
  
  return [headers, ...rows].map(row => row.join(',')).join('\n');
};

const compactFormatToCSV = (questions: Question[], topicMap: Map<number, string>): string => {
  const headers = ['question', 'correct_answer', 'incorrect_options', 'topic', 'explanation'];

  const rows = questions.map(q => {
    const topic = topicMap.get(q.topic_id) || `Topic ${q.topic_id}`;
    const incorrectOptions = q.options.filter(opt => opt !== q.correct_answer);

    return [
      escapeCSVField(q.question_text),
      escapeCSVField(q.correct_answer),
      escapeCSVField(incorrectOptions.join(' | ')),
      escapeCSVField(topic),
      escapeCSVField(q.explanation)
    ];
  });

  return [headers, ...rows].map(row => row.join(',')).join('\n');
};

const escapeCSVField = (field: string): string => {
  if (field.includes(',') || field.includes('"') || field.includes('\n')) {
    return `"${field.replace(/"/g, '""')}"`;
  }
  return field;
};

// Download CSV file
export const downloadCSV = (csvContent: string, filename: string): void => {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  
  if (link.download !== undefined) {
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
};

// Filter questions based on export options
export const filterQuestionsForExport = (
  questions: Question[],
  options: ExportOptions
): Question[] => {
  switch (options.selection) {
    case 'all':
      return questions;
    case 'selected':
      if (!options.selectedQuestions) return [];
      return questions.filter(q => options.selectedQuestions!.includes(q.id));
    case 'latest':
      const count = options.latestCount || 10;
      return questions
        .sort((a, b) => new Date(b.generated_at).getTime() - new Date(a.generated_at).getTime())
        .slice(0, count);
    default:
      return questions;
  }
};

// Generate filename based on export options
export const generateFilename = (options: ExportOptions): string => {
  const timestamp = new Date().toISOString().split('T')[0];
  const format = options.format === 'detailed' ? 'detailed' : 'compact';
  
  switch (options.selection) {
    case 'all':
      return `questions_${format}_all_${timestamp}.csv`;
    case 'selected':
      return `questions_${format}_selected_${timestamp}.csv`;
    case 'latest':
      return `questions_${format}_latest_${options.latestCount}_${timestamp}.csv`;
    default:
      return `questions_${format}_${timestamp}.csv`;
  }
}; 