from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from main import (
    parse_questions,
    questions_to_quiz_payload,
    save_missing_answers_report,
    save_report,
)


BASE_DIR = Path(__file__).resolve().parent
INPUT_DIR = BASE_DIR / "input"
OUTPUT_DIR = BASE_DIR / "output"


class ActiveTestPayload(BaseModel):
    filename: str


def refresh_state(app: FastAPI, preferred_filename: str | None = None) -> None:
    INPUT_DIR.mkdir(parents=True, exist_ok=True)
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    tests: list[dict[str, object]] = []
    all_questions = []

    for docx_path in sorted(INPUT_DIR.glob("*.docx")):
        questions = parse_questions(docx_path)
        all_questions.extend(questions)
        save_report(docx_path, questions, OUTPUT_DIR)

        tests.append(
            {
                "filename": docx_path.name,
                "questionsCount": len([question for question in questions if any(option.is_correct for option in question.options)]),
                "missingAnswersCount": sum(
                    1 for question in questions if not any(option.is_correct for option in question.options)
                ),
            }
        )

    save_missing_answers_report(all_questions, OUTPUT_DIR)

    available_filenames = [test["filename"] for test in tests]
    active_filename = preferred_filename or getattr(app.state, "active_filename", None)

    if active_filename not in available_filenames:
        active_filename = available_filenames[0] if available_filenames else None

    active_questions = []
    if active_filename is not None:
        active_docx_path = INPUT_DIR / active_filename
        active_questions = questions_to_quiz_payload(parse_questions(active_docx_path))

    app.state.tests = tests
    app.state.active_filename = active_filename
    app.state.questions = active_questions


@asynccontextmanager
async def lifespan(app: FastAPI):
    refresh_state(app)
    yield


app = FastAPI(title="Quiz API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def healthcheck() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/questions")
def get_questions() -> dict[str, object]:
    return {
        "activeFilename": app.state.active_filename,
        "questions": app.state.questions,
    }


@app.get("/api/tests")
def get_tests() -> dict[str, object]:
    return {
        "activeFilename": app.state.active_filename,
        "tests": app.state.tests,
    }


@app.post("/api/tests/active")
def set_active_test(payload: ActiveTestPayload) -> dict[str, object]:
    matching_test = next(
        (test for test in app.state.tests if test["filename"] == payload.filename),
        None,
    )
    if matching_test is None:
        raise HTTPException(status_code=404, detail="Файл теста не найден")

    refresh_state(app, preferred_filename=payload.filename)
    return {
        "activeFilename": app.state.active_filename,
        "questions": app.state.questions,
    }


@app.post("/api/tests/upload")
async def upload_test_file(file: UploadFile = File(...)) -> dict[str, object]:
    if not file.filename:
        raise HTTPException(status_code=400, detail="Файл не выбран")

    filename = Path(file.filename).name
    if Path(filename).suffix.lower() != ".docx":
        raise HTTPException(status_code=400, detail="Поддерживаются только .docx файлы")

    destination = INPUT_DIR / filename
    file_bytes = await file.read()
    destination.write_bytes(file_bytes)

    refresh_state(app, preferred_filename=filename)
    return {
        "activeFilename": app.state.active_filename,
        "tests": app.state.tests,
        "questions": app.state.questions,
    }
