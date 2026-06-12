import { useState } from "react";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	generateQuestions,
	getDocuments,
	getPendingQuestions,
	getTopics,
	updateQuestionTags,
	updateQuestionContent,
	type GenerateQuestionsRequest,
	type Question,
} from "@/lib/api";
import MainLayout from "@/components/layout/MainLayout";
import PageHeader from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { Loader2, Tag, X } from "lucide-react";
import { toast } from "sonner";

const TaggingMarksPage = () => {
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
	const [tagInputs, setTagInputs] = useState<Record<number, string>>({});
	const [editedTags, setEditedTags] = useState<Record<number, string[]>>({});
	const [editedOptions, setEditedOptions] = useState<Record<number, string[]>>({});
	const [editedCorrectAnswer, setEditedCorrectAnswer] = useState<Record<number, string>>({});

	const { data: topics = [] } = useQuery({
		queryKey: ["topics"],
		queryFn: getTopics,
	});

	const { data: documentsData } = useQuery({
		queryKey: ["documents"],
		queryFn: () => getDocuments(1, 100),
	});

	const documents = documentsData?.documents || [];

	const { data: pendingQuestions = [], isLoading: isPendingLoading } = useQuery({
		queryKey: ["pendingQuestions"],
		queryFn: () => getPendingQuestions(),
	});

	const generateMutation = useMutation({
		mutationFn: generateQuestions,
		onSuccess: () => {
			toast.success("Questions generated successfully!");
			queryClient.invalidateQueries({ queryKey: ["questions"] });
			queryClient.invalidateQueries({ queryKey: ["pendingQuestions"] });
		},
		onError: (error: Error) => {
			toast.error(`Error generating questions: ${error.message}`);
		},
	});

	const saveTagsMutation = useMutation({
		mutationFn: ({ questionId, tags }: { questionId: number; tags: string[] }) =>
			updateQuestionTags(questionId, tags),
		onSuccess: (response) => {
			setEditedTags((prev) => {
				const updated = { ...prev };
				delete updated[response.question.id];
				return updated;
			});
			toast.success("Tags saved successfully!");
			queryClient.invalidateQueries({ queryKey: ["questions"] });
			queryClient.invalidateQueries({ queryKey: ["pendingQuestions"] });
		},
		onError: (error: Error) => {
			toast.error(`Error saving tags: ${error.message}`);
		},
	});

	const saveContentMutation = useMutation({
		mutationFn: ({ questionId, options, correct_answer }: { questionId: number; options: string[]; correct_answer: string }) =>
			updateQuestionContent(questionId, options, correct_answer),
		onSuccess: (response) => {
			const qId = response.question.id;
			setEditedOptions((prev) => {
				const updated = { ...prev };
				delete updated[qId];
				return updated;
			});
			setEditedCorrectAnswer((prev) => {
				const updated = { ...prev };
				delete updated[qId];
				return updated;
			});
			toast.success("Question updated successfully!");
			queryClient.invalidateQueries({ queryKey: ["questions"] });
			queryClient.invalidateQueries({ queryKey: ["pendingQuestions"] });
		},
		onError: (error: Error) => {
			toast.error(`Error updating question: ${error.message}`);
		},
	});

	const handleSubmit = (e: React.FormEvent) => {
		e.preventDefault();
		generateMutation.mutate(formData);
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

	const getCurrentTags = (question: Question): string[] => {
		return editedTags[question.id] ?? question.sub_tags ?? question.tags ?? [];
	};

	const addTagToQuestion = (question: Question) => {
		const questionId = question.id;
		const rawInput = (tagInputs[questionId] || "").trim();
		if (!rawInput) {
			return;
		}

		const currentTags = getCurrentTags(question);
		if (currentTags.includes(rawInput)) {
			setTagInputs((prev) => ({ ...prev, [questionId]: "" }));
			return;
		}

		const nextTags = [...currentTags, rawInput];

		setEditedTags((prev) => ({
			...prev,
			[questionId]: nextTags,
		}));

		saveTagsMutation.mutate({
			questionId,
			tags: nextTags,
		});

		setTagInputs((prev) => ({ ...prev, [questionId]: "" }));
	};

	const removeTagFromQuestion = (question: Question, tagToRemove: string) => {
		const questionId = question.id;
		const currentTags = getCurrentTags(question);
		const nextTags = currentTags.filter((tag) => tag !== tagToRemove);
		setEditedTags((prev) => ({
			...prev,
			[questionId]: nextTags,
		}));

		saveTagsMutation.mutate({
			questionId,
			tags: nextTags,
		});
	};

	const getCurrentOptions = (question: Question) => {
		return editedOptions[question.id] ?? question.options;
	};

	const getCurrentCorrectAnswer = (question: Question) => {
		return editedCorrectAnswer[question.id] ?? question.correct_answer;
	};

	const updateOption = (question: Question, index: number, value: string) => {
		const currentOpts = getCurrentOptions(question);
		const newOpts = [...currentOpts];
		newOpts[index] = value;
		setEditedOptions((prev) => ({
			...prev,
			[question.id]: newOpts,
		}));
	};

	const setCorrectAnswer = (question: Question, option: string) => {
		setEditedCorrectAnswer((prev) => ({
			...prev,
			[question.id]: option,
		}));
	};

	const saveQuestionContent = (question: Question) => {
		const options = getCurrentOptions(question);
		const correct_answer = getCurrentCorrectAnswer(question);

		if (!options.every(opt => opt.trim())) {
			toast.error("All options must be filled");
			return;
		}

		if (!options.includes(correct_answer)) {
			toast.error("Correct answer must be one of the options");
			return;
		}

		saveContentMutation.mutate({
			questionId: question.id,
			options,
			correct_answer,
		});
	};

	const hasUnsavedChanges = (question: Question) => {
		return editedOptions[question.id] || editedCorrectAnswer[question.id];
	};

	return (
		<MainLayout>
			<PageHeader
				title="Tags"
				description="Generate questions and add custom tags for each question."
			/>
			<div className="mt-6 space-y-4">
				<h2 className="text-xl font-semibold">Pending Questions</h2>

				{isPendingLoading ? (
					<Card>
						<CardContent className="p-6 text-sm text-muted-foreground">
							Loading pending questions...
						</CardContent>
					</Card>
				) : pendingQuestions.length === 0 ? (
					<Card>
						<CardContent className="p-6 text-sm text-muted-foreground">
							No pending questions found. Generate questions from Generate page or above form.
						</CardContent>
					</Card>
				) : (
					pendingQuestions.map((question, index) => (
						<Card key={question.id}>
							<CardHeader className="pb-3">
								<div className="flex justify-between items-start">
									<CardTitle className="text-base">Q{index + 1}. {question.question_text}</CardTitle>
									<div className="flex gap-2">
										{question.difficulty && (
											<Badge
												variant="outline"
												className={cn(
													"capitalize text-[10px] h-5 font-bold",
													question.difficulty === 'hard' ? "bg-red-100 text-red-700 border-red-200" :
													question.difficulty === 'medium' ? "bg-orange-100 text-orange-700 border-orange-200" :
													"bg-green-100 text-green-700 border-green-200"
												)}
											>
												{question.difficulty}
											</Badge>
										)}
										{question.bloom_category && (
											<Badge variant="outline" className="capitalize text-[10px] h-5 italic">
												{question.bloom_category}
											</Badge>
										)}
									</div>
								</div>
								{question.main_tag && (
									<div className="text-xs font-medium text-purple-600 mt-1 flex flex-col gap-2">
										<span>Main Category: {question.main_tag}</span>
										
										{/* Sub-tags display moved here */}
										<div className="flex flex-wrap gap-2 items-center">
											<span className="text-[10px] text-muted-foreground uppercase tracking-wider">Sub Tags:</span>
											{getCurrentTags(question).map((tag) => (
												<Badge key={tag} variant="secondary" className="bg-indigo-50 text-indigo-700 border-indigo-100 flex items-center gap-1 h-6">
													{tag}
													<button
														type="button"
														onClick={() => removeTagFromQuestion(question, tag)}
														className="ml-1 opacity-60 hover:opacity-100"
														aria-label={`Remove tag ${tag}`}
													>
														<X className="h-3 w-3" />
													</button>
												</Badge>
											))}
										</div>
									</div>
								)}
							</CardHeader>
							<CardContent className="space-y-4">
								<div className="space-y-2">
									<div className="grid grid-cols-1 md:grid-cols-2 gap-2">
										{getCurrentOptions(question).map((option, optionIndex) => (
											<div
												key={optionIndex}
												className="flex items-center gap-2"
											>
												<input
													type="radio"
													name={`correct-${question.id}`}
													checked={option === getCurrentCorrectAnswer(question)}
													onChange={() => setCorrectAnswer(question, option)}
													className="h-4 w-4 text-green-600"
												/>
												<Input
													value={option}
													onChange={(e) => updateOption(question, optionIndex, e.target.value)}
													className={cn(
														"text-sm",
														option === getCurrentCorrectAnswer(question)
															? "border-green-500 bg-green-50"
															: ""
													)}
												/>
											</div>
										))}
									</div>
								</div>

								{hasUnsavedChanges(question) && (
									<Button
										type="button"
										onClick={() => saveQuestionContent(question)}
										disabled={saveContentMutation.isPending}
										size="sm"
										className="w-full"
									>
										{saveContentMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
										Save Changes
									</Button>
								)}

								<div className="flex flex-col sm:flex-row gap-2 pt-2 border-t">
									<Input
										value={tagInputs[question.id] || ""}
										onChange={(e) =>
											setTagInputs((prev) => ({
												...prev,
												[question.id]: e.target.value,
											}))
										}
										placeholder="Enter tag"
										onKeyDown={(e) => {
											if (e.key === "Enter") {
												e.preventDefault();
												addTagToQuestion(question);
											}
										}}
									/>
									<Button
										type="button"
										variant="outline"
										onClick={() => addTagToQuestion(question)}
									>
										<Tag className="mr-2 h-4 w-4" />
										Add Tag
									</Button>
								</div>
							</CardContent>
						</Card>
					))
				)}
			</div>
		</MainLayout>
	);
};

export default TaggingMarksPage;
