#!/usr/bin/env python3
"""Upload a PDF and generate MCQs from it in one step.

Usage:
    python scripts/generate_from_pdf.py path/to/document.pdf [--topic "My Topic"]
"""

import argparse
import asyncio
import sys

import httpx


async def generate_from_pdf(
    pdf_path: str,
    topic: str | None = None,
    api_url: str = "http://localhost:8501",
    num_questions: int = 10,
    provider: str = "local",
):
    async with httpx.AsyncClient() as client:
        # 1. Upload the PDF
        with open(pdf_path, "rb") as f:
            resp = await client.post(f"{api_url}/upload", files={"file": f})
        resp.raise_for_status()
        doc = resp.json()
        doc_id = doc.get("id") or doc.get("document_id")
        if not doc_id:
            print(f"Upload response: {resp.text}")
            return
        print(f"Uploaded '{pdf_path}' -> document #{doc_id}")

        if not topic:
            topic = doc.get("original_filename", "").rsplit(".", 1)[0]
            print(f"Using filename as topic: {topic}")

        # 2. Generate MCQs using the uploaded document
        payload = {
            "topic": topic,
            "num_questions": num_questions,
            "document_ids": [doc_id],
            "llm_provider": provider,
        }
        resp = await client.post(f"{api_url}/generate", json=payload)
        resp.raise_for_status()
        result = resp.json()
        questions = result.get("generated_questions", [])
        print(f"\nGenerated {len(questions)} questions for topic '{topic}'")
        for q in questions:
            print(f"  #{q['id']}: {q['question_text'][:80]}...")
        print(f"\nAudit log ID: {result.get('audit_log_id')}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Upload PDF and generate MCQs")
    parser.add_argument("pdf_path", help="Path to the PDF file")
    parser.add_argument("--topic", help="Topic name (defaults to filename)")
    parser.add_argument("--num-questions", type=int, default=10)
    parser.add_argument("--api-url", default="http://localhost:8501")
    parser.add_argument("--provider", default="local", choices=["local", "nvidia", "mistral"])
    args = parser.parse_args()
    asyncio.run(generate_from_pdf(
        args.pdf_path, args.topic, args.api_url, args.num_questions, args.provider
    ))
