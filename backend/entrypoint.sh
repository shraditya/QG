#!/bin/sh
set -e

echo "Running database migrations..."
alembic upgrade head

echo "Starting QuestionGen API on port ${BACKEND_PORT:-8501}..."
exec uvicorn app.main:app --host 0.0.0.0 --port "${BACKEND_PORT:-8501}"
