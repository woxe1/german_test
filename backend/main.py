from __future__ import annotations

import re
import zipfile
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from pathlib import Path


NS = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}


@dataclass
class Option:
    text: str
    is_correct: bool


@dataclass
class Question:
    source_file: str
    table_index: int
    row_index: int
    number: str
    text: str
    options: list[Option]


def normalize_text(value: str) -> str:
    value = value.replace("\xa0", " ")
    value = re.sub(r"[ \t]+", " ", value)
    value = re.sub(r"\n{3,}", "\n\n", value)
    return value.strip()


def iter_docx_tables(docx_path: Path) -> list[ET.Element]:
    with zipfile.ZipFile(docx_path) as archive:
        root = ET.fromstring(archive.read("word/document.xml"))
    return root.findall(".//w:tbl", NS)


def cell_paragraphs(cell: ET.Element) -> list[Option]:
    paragraphs: list[Option] = []
    for paragraph in cell.findall("w:p", NS):
        parts: list[str] = []
        highlighted = False
        for run in paragraph.findall("w:r", NS):
            text = "".join(node.text or "" for node in run.findall("w:t", NS))
            if text:
                parts.append(text)
            if run.find("w:rPr/w:highlight", NS) is not None:
                highlighted = True

        text = normalize_text("".join(parts))
        if text:
            paragraphs.append(Option(text=text, is_correct=highlighted))
    return paragraphs


def parse_questions(docx_path: Path) -> list[Question]:
    questions: list[Question] = []
    tables = iter_docx_tables(docx_path)

    for table_index, table in enumerate(tables, start=1):
        rows = table.findall("w:tr", NS)
        for row_index, row in enumerate(rows[1:], start=2):
            cells = row.findall("w:tc", NS)
            if len(cells) < 3:
                continue

            number_parts = cell_paragraphs(cells[0])
            question_parts = cell_paragraphs(cells[1])
            options = cell_paragraphs(cells[2])

            number = normalize_text(" ".join(item.text for item in number_parts))
            question_text = normalize_text("\n".join(item.text for item in question_parts))

            if not question_text or not options:
                continue

            questions.append(
                Question(
                    source_file=docx_path.name,
                    table_index=table_index,
                    row_index=row_index,
                    number=number,
                    text=question_text,
                    options=options,
                )
            )

    return questions


def render_question(question: Question, index: int) -> str:
    lines = [
        f"Вопрос {index}",
        (
            f"Источник: {question.source_file} | "
            f"таблица {question.table_index} | строка {question.row_index}"
        ),
    ]
    if question.number:
        lines.append(f"Номер в документе: {question.number}")
    lines.extend(["Текст:", question.text, "", "Варианты:"])

    correct_answers: list[str] = []
    for option in question.options:
        prefix = "[x]" if option.is_correct else "[ ]"
        lines.append(f"{prefix} {option.text}")
        if option.is_correct:
            correct_answers.append(option.text)

    lines.append("")
    if correct_answers:
        lines.append("Правильный ответ:")
        lines.extend(correct_answers)
    else:
        lines.append("Правильный ответ: не найдено подсвеченных вариантов в исходном DOCX")

    return "\n".join(lines)


def save_report(docx_path: Path, questions: list[Question], output_dir: Path) -> Path:
    output_dir.mkdir(parents=True, exist_ok=True)
    output_path = output_dir / f"{docx_path.stem}.txt"

    missing_answer_count = sum(
        1 for question in questions if not any(option.is_correct for option in question.options)
    )

    chunks = [
        f"Файл: {docx_path.name}",
        f"Всего вопросов: {len(questions)}",
        f"Вопросов без найденной подсветки ответа: {missing_answer_count}",
        "",
    ]

    for index, question in enumerate(questions, start=1):
        chunks.append(render_question(question, index))
        chunks.append("")
        chunks.append("=" * 80)
        chunks.append("")

    output_path.write_text("\n".join(chunks).rstrip() + "\n", encoding="utf-8")
    return output_path


def save_missing_answers_report(all_questions: list[Question], output_dir: Path) -> Path:
    output_dir.mkdir(parents=True, exist_ok=True)
    output_path = output_dir / "_missing_answers_report.txt"

    missing = [question for question in all_questions if not any(opt.is_correct for opt in question.options)]
    lines = [f"Всего вопросов без найденной подсветки ответа: {len(missing)}", ""]

    for index, question in enumerate(missing, start=1):
        lines.extend(
            [
                f"{index}. {question.source_file} | таблица {question.table_index} | строка {question.row_index}",
                f"Номер в документе: {question.number or '-'}",
                f"Вопрос: {question.text}",
                "",
            ]
        )

    output_path.write_text("\n".join(lines).rstrip() + "\n", encoding="utf-8")
    return output_path


def question_to_dict(question: Question) -> dict[str, object]:
    return {
        "sourceFile": question.source_file,
        "tableIndex": question.table_index,
        "rowIndex": question.row_index,
        "number": question.number,
        "text": question.text,
        "options": [
            {
                "text": option.text,
                "isCorrect": option.is_correct,
            }
            for option in question.options
        ],
    }


def questions_to_quiz_payload(all_questions: list[Question]) -> list[dict[str, object]]:
    return [
        question_to_dict(question)
        for question in all_questions
        if any(option.is_correct for option in question.options)
    ]


def load_all_questions(base_dir: Path) -> list[Question]:
    input_dir = base_dir / "input"
    docx_files = sorted(input_dir.glob("*.docx"))
    if not docx_files:
        return []

    all_questions: list[Question] = []
    for docx_path in docx_files:
        all_questions.extend(parse_questions(docx_path))
    return all_questions


def save_reports(input_dir: Path, output_dir: Path) -> list[Question]:
    docx_files = sorted(input_dir.glob("*.docx"))
    all_questions: list[Question] = []

    for docx_path in docx_files:
        questions = parse_questions(docx_path)
        all_questions.extend(questions)
        save_report(docx_path, questions, output_dir)

    return all_questions


def main() -> None:
    base_dir = Path(__file__).resolve().parent
    input_dir = base_dir / "input"
    output_dir = base_dir / "output"

    docx_files = sorted(input_dir.glob("*.docx"))
    if not docx_files:
        print(f"No .docx files found in {input_dir}")
        return

    all_questions = save_reports(input_dir, output_dir)
    for docx_path in docx_files:
        questions = [question for question in all_questions if question.source_file == docx_path.name]
        output_path = output_dir / f"{docx_path.stem}.txt"
        missing = sum(1 for question in questions if not any(opt.is_correct for opt in question.options))
        print(f"{docx_path.name}: questions={len(questions)}, missing_answers={missing}, report={output_path.name}")

    missing_report = save_missing_answers_report(all_questions, output_dir)
    print(f"Missing answers report: {missing_report.name}")


if __name__ == "__main__":
    main()
