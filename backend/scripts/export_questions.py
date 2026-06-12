#!/usr/bin/env python3
"""Export questions from the v2 API to a JSON file.

Usage:
    python scripts/export_questions.py [--topic TOPIC] [--status pending|accepted|rejected]
                                       [--api-url http://localhost:8501] [--output /tmp]
"""

import argparse
import json
import sys
from datetime import datetime

import httpx


def export_questions(
    api_url: str = "http://localhost:8501",
    topic: str | None = None,
    status: str = "pending",
    output_dir: str = "/tmp",
) -> str | None:
    params = {"status": status}
    response = httpx.get(f"{api_url}/questions", params=params)
    response.raise_for_status()
    questions = response.json()

    if topic:
        questions = [q for q in questions if q.get("topic_name", "").lower() == topic.lower()]

    if not questions:
        print(f"No questions found (topic={topic}, status={status})")
        return None

    output = {
        "topic": topic or "all",
        "total_questions": len(questions),
        "timestamp": datetime.now().isoformat(),
        "status": status,
        "mcqs": [
            {
                "id": q["id"],
                "question": q["question_text"],
                "options": q["options"],
                "answer": q["correct_answer"],
                "explanation": q["explanation"],
                "difficulty": q.get("difficulty"),
                "main_tag": q.get("main_tag"),
                "sub_tags": q.get("sub_tags", []),
                "bloom_category": q.get("bloom_category"),
                "quality_score": q.get("quality_score"),
            }
            for q in questions
        ],
    }

    safe = topic.replace(" ", "_").lower() if topic else "all"
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    outpath = f"{output_dir}/mcqs_{safe}_{ts}.json"

    with open(outpath, "w") as f:
        json.dump(output, f, indent=2)

    print(f"Exported {len(questions)} questions to {outpath}")
    return outpath


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Export questions from QuestionGen API")
    parser.add_argument("--topic", default=None, help="Filter by topic name")
    parser.add_argument("--status", default="pending", choices=["pending", "accepted", "rejected"])
    parser.add_argument("--api-url", default="http://localhost:8501", help="API base URL")
    parser.add_argument("--output", default="/tmp", help="Output directory")
    args = parser.parse_args()
    sys.exit(0 if export_questions(args.api_url, args.topic, args.status, args.output) else 1)
