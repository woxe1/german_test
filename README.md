## Quiz App

Структура проекта:

- `backend/` - FastAPI, парсинг `.docx`, API и отчеты
- `frontend/` - React + Vite интерфейс
- `docker-compose.yml` - запуск обоих сервисов из корня

### Запуск

```bash
docker compose up --build
```

### Адреса

- Frontend: `http://localhost:15173`
- Backend API: `http://localhost:18000/api/questions`
- Healthcheck: `http://localhost:18000/api/health`

### Backend

- читает `.docx` из `backend/input`
- извлекает вопросы и правильные ответы
- сохраняет отчеты в `backend/output`
- отдает данные для React через API


логин: german
пароль: strelnikov

