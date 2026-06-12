"""MCQ generation orchestration.

Flow (mirrors the legacy Flask pipeline, async instead of threads):

    request -> document context -> batched LLM calls (bounded concurrency)
            -> parse/validate -> intra+cross-batch dedup -> dedup vs DB
            -> flag near-duplicates -> save as pending -> audit log
"""

import asyncio
import logging
import random
from dataclasses import dataclass, field

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.db.models import AuditLog, Question
from app.prompts.loader import render_prompt
from app.repositories.audit import AuditLogRepository
from app.repositories.document import DocumentRepository
from app.repositories.question import QuestionRepository
from app.repositories.topic import TopicRepository
from app.schemas.generation import GenerateRequest
from app.services import rag, similarity, tagging
from app.services.quality_scorer import score_question
from app.services.llm import ChatCompletionClient, LLMError, build_llm_client
from app.services.parsing import parse_mcq_response, shuffle_options
from app.services.progress import progress_store

logger = logging.getLogger(__name__)

# Generate 20% extra per batch so dedup losses still meet the request count.
_OVERGENERATION_FACTOR = 1.2
_DOCUMENT_CONTEXT_CHAR_LIMIT = 6000

# Bloom's taxonomy cycling across batches forces cognitive diversity
# (legacy BLOOM_CYCLE + EnhancedMCQPrompts bloom_line).
BLOOM_CYCLE = ["remember", "understand", "apply", "analyze", "evaluate", "create"]
BLOOM_DESCRIPTIONS = {
    "remember": 'recall facts, definitions, and basic terminology (e.g. "What is X?")',
    "understand": 'explain concepts and describe how/why things work (e.g. "How does X work?")',
    "apply": "apply a rule or procedure to a scenario "
    '(e.g. "Which approach should be used when X?")',
    "analyze": "compare, contrast or break down components "
    '(e.g. "What is the difference between X and Y?")',
    "evaluate": "judge trade-offs, diagnose problems, or recommend solutions "
    '(e.g. "Which option is best when X?")',
    "create": "design or combine concepts to solve a novel problem "
    '(e.g. "How would you design X to satisfy Y?")',
}


@dataclass
class GenerationResult:
    questions: list[Question] = field(default_factory=list)
    audit_log_id: int = 0
    num_invalid: int = 0
    errors: list[str] = field(default_factory=list)

    @property
    def warning(self) -> str | None:
        return "; ".join(self.errors) if self.errors else None


def difficulty_distribution(num_questions: int) -> dict[str, int]:
    """Balanced easy/medium/hard split, matching legacy behaviour."""
    if num_questions <= 2:
        return {"medium": num_questions}
    easy = max(1, round(num_questions * 0.3))
    hard = max(1, round(num_questions * 0.3))
    return {"easy": easy, "medium": num_questions - easy - hard, "hard": hard}


class GenerationService:
    def __init__(self, session: AsyncSession, settings: Settings):
        self.session = session
        self.settings = settings
        self.questions = QuestionRepository(session)
        self.topics = TopicRepository(session)
        self.documents = DocumentRepository(session)
        self.audit = AuditLogRepository(session)

    async def generate(self, request: GenerateRequest) -> GenerationResult:
        settings = self.settings
        session_id = request.session_id
        client = build_llm_client(
            settings,
            provider=request.llm_provider,
            nvidia_api_key=request.nvidia_api_key,
            nvidia_model=request.nvidia_model,
            mistral_api_key=request.mistral_api_key,
            mistral_model=request.mistral_model,
        )

        topic = await self.topics.get_or_create(request.topic.strip())

        await self._progress(session_id, phase="preparing", target=request.num_questions)

        document_context = await self._build_document_context(request)
        existing = await self.questions.list_texts_for_dedup(
            topic.id, settings.existing_questions_context_limit
        )
        previous_questions = "\n".join(f"- {text}" for _, text, _ in existing[:50])

        # --- Batched LLM generation with bounded concurrency ---
        await self._progress(session_id, phase="generating")
        batches = self._plan_batches(request.num_questions)
        semaphore = asyncio.Semaphore(settings.max_concurrent_llm_calls)
        accepted_so_far = 0

        async def run_batch(
            batch_size: int, subtopic: str | None, bloom_level: str | None
        ) -> tuple[list[dict], int, str | None]:
            nonlocal accepted_so_far
            async with semaphore:
                try:
                    mcqs, invalid = await self._generate_batch(
                        client, request, batch_size, subtopic,
                        document_context, previous_questions, bloom_level,
                    )
                except LLMError as exc:
                    return [], batch_size, str(exc)
            accepted_so_far += len(mcqs)
            await self._progress(
                session_id,
                accepted=min(accepted_so_far, request.num_questions),
                subtopic=subtopic or "",
            )
            return mcqs, invalid, None

        subtopics = request.subtopics or [None] * len(batches)
        # Cycle Bloom levels only across multiple batches; a single batch
        # keeps a natural mix (legacy behaviour).
        results = await asyncio.gather(
            *(
                run_batch(
                    size,
                    subtopics[i % len(subtopics)],
                    BLOOM_CYCLE[i % len(BLOOM_CYCLE)] if len(batches) > 1 else None,
                )
                for i, size in enumerate(batches)
            )
        )

        all_mcqs: list[dict] = []
        num_invalid = 0
        errors: list[str] = []
        for mcqs, invalid, error in results:
            all_mcqs.extend(mcqs)
            num_invalid += invalid
            if error:
                errors.append(error)

        # --- Deduplication ---
        await self._progress(session_id, phase="deduplicating")
        before = len(all_mcqs)
        all_mcqs = similarity.dedup_batch(all_mcqs, settings.dedup_threshold)
        all_mcqs, removed_vs_db = similarity.filter_against_existing(
            all_mcqs, existing, settings.dedup_threshold
        )
        logger.info(
            "Dedup: %d generated -> %d kept (%d intra-batch, %d vs DB)",
            before, len(all_mcqs), before - len(all_mcqs) - removed_vs_db, removed_vs_db,
        )
        all_mcqs = all_mcqs[: request.num_questions]

        # --- Persist ---
        await self._progress(session_id, phase="saving")
        result = await self._save(request, topic.id, client, all_mcqs, num_invalid, errors)

        await self._progress(
            session_id, phase="done", done=True,
            accepted=len(result.questions), target=request.num_questions,
        )
        return result

    # ------------------------------------------------------------------ #

    async def _generate_batch(
        self,
        client: ChatCompletionClient,
        request: GenerateRequest,
        batch_size: int,
        subtopic: str | None,
        document_context: str,
        previous_questions: str,
        bloom_level: str | None = None,
    ) -> tuple[list[dict], int]:
        ask_for = max(batch_size, int(batch_size * _OVERGENERATION_FACTOR))
        distribution = difficulty_distribution(ask_for)
        template = (
            "mcq_generation_enhanced"
            if request.mcq_styles
            else "mcq_generation"
        )
        prompt = render_prompt(
            template,
            topic=request.topic,
            num_questions=ask_for,
            num_options=request.num_options,
            difficulty_lines="\n".join(f"- {n} {level}" for level, n in distribution.items()),
            document_context=document_context,
            strict_document_only=request.strict_document_only,
            details=request.details,
            subtopic=subtopic or "",
            bloom_level=bloom_level or "",
            bloom_description=BLOOM_DESCRIPTIONS.get(bloom_level or "", ""),
            previous_questions=previous_questions,
            key_concepts=", ".join(request.mcq_styles) if request.mcq_styles else "",
        )
        max_tokens = min(
            self.settings.mcq_token_overhead + ask_for * self.settings.mcq_tokens_per_question,
            self.settings.mcq_max_tokens_cap,
        )
        raw = await client.complete(
            prompt, max_tokens=max_tokens, temperature=self.settings.generation_temperature
        )
        mcqs, invalid = parse_mcq_response(raw, request.num_options)
        rng = random.Random()
        for mcq in mcqs:
            shuffle_options(mcq, rng)
            if subtopic:
                mcq["subtopic"] = subtopic
            if bloom_level:
                # The batch-level Bloom constraint wins over later tagging,
                # matching legacy behaviour.
                mcq["bloom_category"] = bloom_level.capitalize()
        return mcqs, invalid

    def _plan_batches(self, total: int) -> list[int]:
        size = self.settings.mcq_batch_size
        full, remainder = divmod(total, size)
        return [size] * full + ([remainder] if remainder else [])

    async def _build_document_context(self, request: GenerateRequest) -> str:
        if request.override_context:
            return request.override_context[:_DOCUMENT_CONTEXT_CHAR_LIMIT]
        if not request.document_ids:
            return ""
        docs = await self.documents.list_by_ids(request.document_ids)
        texts = [doc.extracted_text for doc in docs if doc.extracted_text]
        # Retrieval, not truncation: rank chunks against the request so large
        # documents contribute their most relevant sections.
        query = f"{request.topic} {request.details}".strip()
        return rag.retrieve_context(texts, query, _DOCUMENT_CONTEXT_CHAR_LIMIT)

    async def _save(
        self,
        request: GenerateRequest,
        topic_id: int,
        client: ChatCompletionClient,
        mcqs: list[dict],
        num_invalid: int,
        errors: list[str],
    ) -> GenerationResult:
        llm_source = f"{request.llm_provider}/{client.model}"
        saved_ids: list[int] = []

        # Auto-tagging (Groq, optional). Failures yield empty dicts and the
        # fallback below keeps the topic name as main_tag — legacy behaviour.
        tags = await tagging.tag_questions(mcqs, self.settings)

        # Level-4 flagging uses the 5-metric enhanced checker against full
        # question records (options + explanation), like the legacy
        # EnhancedSimilarityChecker pass over the vector store.
        enhanced_candidates = await self.questions.list_for_enhanced_check(
            topic_id, self.settings.existing_questions_context_limit
        )

        for mcq, tag in zip(mcqs, tags, strict=True):
            quality_scores = score_question(mcq) if self.settings.quality_scoring_enabled else {}
            question = Question(
                topic_id=topic_id,
                question_text=mcq["question"],
                options=mcq["options"],
                correct_answer=mcq["correct_answer"],
                explanation=mcq["explanation"],
                difficulty=mcq.get("difficulty", "medium"),
                llm_source=llm_source,
                status="pending",
                main_tag=tag.get("main_tag") or request.topic,
                sub_tags=tag.get("sub_tags")
                or ([mcq["subtopic"]] if mcq.get("subtopic") else []),
                # Batch-level Bloom constraint wins over tagging (legacy rule).
                bloom_category=mcq.get("bloom_category") or tag.get("bloom_category"),
                key_concepts=tag.get("key_concepts", []),
                quality_score=quality_scores.get("overall") if quality_scores else None,
                quality_scores=quality_scores if quality_scores else None,
            )
            # Flag (don't drop) near-duplicates below the hard-dedup threshold
            # so reviewers see them side by side, as in the legacy app.
            dup_id, score = similarity.best_enhanced_match(
                {
                    "question_text": mcq["question"],
                    "correct_answer": mcq["correct_answer"],
                    "explanation": mcq["explanation"],
                    "options": mcq["options"],
                },
                enhanced_candidates,
            )
            if dup_id is not None and score >= self.settings.duplicate_flag_threshold:
                question.duplicate_of_id = dup_id
                question.similarity_score = round(score, 4)

            self.questions.add(question)
            await self.session.flush()
            saved_ids.append(question.id)
            # Saved questions become candidates for the rest of this request,
            # so near-duplicates within one generation run get flagged too.
            enhanced_candidates.append(
                {
                    "id": question.id,
                    "question_text": question.question_text,
                    "correct_answer": question.correct_answer,
                    "explanation": question.explanation,
                    "options": question.options,
                }
            )

        audit_log = AuditLog(
            event_type="generate",
            topic_name_requested=request.topic,
            num_requested=request.num_questions,
            num_generated_valid=len(mcqs),
            num_generated_invalid=num_invalid,
            llm_source=llm_source,
            document_ids_used=",".join(map(str, request.document_ids)) or None,
            details="; ".join(errors) if errors else None,
        )
        self.audit.add(audit_log)
        await self.session.commit()

        return GenerationResult(
            questions=await self.questions.list_by_ids(saved_ids),
            audit_log_id=audit_log.id,
            num_invalid=num_invalid,
            errors=errors,
        )

    async def _progress(self, session_id: str | None, **fields) -> None:
        if session_id:
            await progress_store.update(session_id, **fields)
