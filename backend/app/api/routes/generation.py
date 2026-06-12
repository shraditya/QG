"""Generation endpoints: standard, pipeline (with progress polling), styles,
topic decomposition, and diagram/reasoning MCQ generation."""

from collections import Counter

from fastapi import APIRouter, HTTPException

from app.api.deps import AppSettings, DbSession
from app.db.models import AuditLog
from app.repositories.audit import AuditLogRepository
from app.repositories.document import DocumentRepository
from app.schemas.generation import (
    DecomposeRequest,
    DecomposeResponse,
    DiagramGenerateRequest,
    DiagramGenerateResponse,
    GenerateRequest,
    GenerateResponse,
    MCQStyle,
    PipelineGenerateResponse,
    PipelineProgress,
    PipelineStats,
)
from app.schemas.question import QuestionOut
from app.services.decompose import decompose_topic
from app.services.diagram import VALID_DIAGRAM_STYLES, generate_diagram_mcqs
from app.services.generation import GenerationService
from app.services.llm import LLMError
from app.services.progress import progress_store

router = APIRouter(tags=["generation"])

MCQ_STYLES = [
    MCQStyle(value="single_correct", label="Single Correct Answer"),
    MCQStyle(value="choose_incorrect", label="Choose the Incorrect"),
    MCQStyle(value="scenario_based", label="Scenario Based"),
    MCQStyle(value="application_based", label="Application Based"),
    MCQStyle(value="algorithm_trace", label="Algorithm Trace"),
    MCQStyle(value="conceptual", label="Conceptual"),
    MCQStyle(value="assertion_reason", label="Assertion & Reason"),
    MCQStyle(value="code_trace", label="Code Trace (Diagram)"),
    MCQStyle(value="flowchart_trace", label="Flowchart Trace (Diagram)"),
    MCQStyle(value="sql_query", label="SQL Query (Diagram)"),
    MCQStyle(value="wireframe_analysis", label="Wireframe Analysis (Diagram)"),
]


@router.post("/generate", response_model=GenerateResponse)
async def generate_questions(
    request: GenerateRequest, session: DbSession, settings: AppSettings
) -> GenerateResponse:
    if request.mcq_styles and any(s in VALID_DIAGRAM_STYLES for s in request.mcq_styles):
        return await _generate_diagram(request, session, settings)
    service = GenerationService(session, settings)
    try:
        result = await service.generate(request)
    except LLMError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    if not result.questions:
        raise HTTPException(
            status_code=422,
            detail=result.warning or "No valid questions could be generated",
        )
    return GenerateResponse(
        message=f"Generated {len(result.questions)} questions",
        audit_log_id=result.audit_log_id,
        generated_questions=[QuestionOut.from_model(q) for q in result.questions],
        warning=result.warning,
    )


async def _generate_diagram(
    request: GenerateRequest, session: DbSession, settings: AppSettings
) -> GenerateResponse:
    from app.db.models import Question as QuestionModel
    from app.repositories.topic import TopicRepository
    from app.services.quality_scorer import score_question

    styles = [s for s in VALID_DIAGRAM_STYLES if s in (request.mcq_styles or [])]
    try:
        mcqs = await generate_diagram_mcqs(
            settings=settings,
            topic=request.topic,
            target_count=request.num_questions,
            styles=styles or None,
            categories=request.subtopics or None,
            details=request.details,
            llm_provider=request.llm_provider,
            nvidia_api_key=request.nvidia_api_key,
            nvidia_model=request.nvidia_model,
            mistral_api_key=request.mistral_api_key,
            mistral_model=request.mistral_model,
        )
    except LLMError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    topic = await TopicRepository(session).get_or_create(request.topic.strip())
    audit = AuditLogRepository(session)

    questions = []
    for mcq in mcqs:
        quality = score_question(mcq) if settings.quality_scoring_enabled else {}
        question = QuestionModel(
            topic_id=topic.id,
            question_text=mcq["question"],
            options=mcq["options"],
            correct_answer=mcq["correct_answer"],
            explanation=mcq["explanation"],
            difficulty=mcq.get("difficulty", "medium"),
            llm_source=f"{request.llm_provider}/diagram",
            status="pending",
            main_tag=request.topic,
            diagram_type=mcq.get("diagram_type", ""),
            diagram_code=mcq.get("diagram_code", ""),
            quality_score=quality.get("overall") if quality else None,
            quality_scores=quality if quality else None,
        )
        session.add(question)
        await session.flush()
        questions.append(question)

    audit_log = AuditLog(
        event_type="generate",
        topic_name_requested=request.topic,
        num_requested=request.num_questions,
        num_generated_valid=len(mcqs),
        num_generated_invalid=0,
        llm_source=f"{request.llm_provider}/diagram",
    )
    audit.add(audit_log)
    await session.commit()
    return GenerateResponse(
        message=f"Generated {len(questions)} diagram questions",
        audit_log_id=audit_log.id,
        generated_questions=[QuestionOut.from_model(q) for q in questions],
    )


@router.post("/generate/pipeline", response_model=PipelineGenerateResponse)
async def generate_pipeline(
    request: GenerateRequest, session: DbSession, settings: AppSettings
) -> PipelineGenerateResponse:
    service = GenerationService(session, settings)
    try:
        result = await service.generate(request)
    except LLMError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    questions = [QuestionOut.from_model(q) for q in result.questions]
    difficulty_counts = Counter(q.difficulty or "medium" for q in questions)
    quality_scores = [q.quality_score for q in questions if q.quality_score is not None]

    return PipelineGenerateResponse(
        message=f"Generated {len(questions)} questions",
        generated_questions=questions,
        pipeline_stats=PipelineStats(
            total_generated=len(questions),
            target=request.num_questions,
            average_quality=round(sum(quality_scores) / len(quality_scores), 1)
            if quality_scores
            else 0.0,
            style_distribution={},
            difficulty_distribution=dict(difficulty_counts),
        ),
    )


@router.post("/generate/diagram", response_model=DiagramGenerateResponse)
async def generate_diagram(
    request: DiagramGenerateRequest, session: DbSession, settings: AppSettings
) -> DiagramGenerateResponse:
    try:
        mcqs = await generate_diagram_mcqs(
            settings=settings,
            topic=request.topic,
            target_count=request.num_questions,
            styles=request.styles or None,
            categories=request.categories or None,
            details=request.details,
            llm_provider=request.llm_provider,
            nvidia_api_key=request.nvidia_api_key,
            nvidia_model=request.nvidia_model,
            mistral_api_key=request.mistral_api_key,
            mistral_model=request.mistral_model,
        )
    except LLMError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    if not mcqs:
        raise HTTPException(
            status_code=422,
            detail="No valid diagram questions could be generated",
        )

    from app.db.models import Question

    questions = []
    for mcq in mcqs:
        question = Question(
            topic_id=0,
            question_text=mcq["question"],
            options=mcq["options"],
            correct_answer=mcq["correct_answer"],
            explanation=mcq["explanation"],
            difficulty=mcq.get("difficulty", "medium"),
            llm_source=f"{request.llm_provider}/diagram",
            status="pending",
            main_tag=request.topic,
            diagram_type=mcq.get("diagram_type", ""),
            diagram_code=mcq.get("diagram_code", ""),
        )
        session.add(question)
        await session.flush()
        questions.append(question)

    await session.commit()

    return DiagramGenerateResponse(
        message=f"Generated {len(questions)} diagram questions",
        generated_questions=[QuestionOut.from_model(q) for q in questions],
    )


@router.get("/generate/pipeline/progress/{session_id}", response_model=PipelineProgress)
async def pipeline_progress(session_id: str) -> PipelineProgress:
    return PipelineProgress(**await progress_store.get(session_id))


@router.get("/generate/styles")
async def list_styles() -> dict:
    return {"styles": [style.model_dump() for style in MCQ_STYLES]}


@router.post("/decompose", response_model=DecomposeResponse)
async def decompose(
    request: DecomposeRequest, session: DbSession, settings: AppSettings
) -> DecomposeResponse:
    document_context = ""
    if request.document_ids:
        docs = await DocumentRepository(session).list_by_ids(request.document_ids)
        document_context = "\n\n".join(d.extracted_text for d in docs if d.extracted_text)

    subtopics, error = await decompose_topic(request, settings, document_context)
    return DecomposeResponse(subtopics=subtopics, error=error)
