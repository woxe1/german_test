import { useEffect, useState } from 'react';

const AUTH_LOGIN = 'german';
const AUTH_PASSWORD = 'strelnikov';

function App() {
  const [questions, setQuestions] = useState([]);
  const [tests, setTests] = useState([]);
  const [activeFilename, setActiveFilename] = useState('');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [selectedOption, setSelectedOption] = useState(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadError, setUploadError] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [isSwitchingTest, setIsSwitchingTest] = useState(false);

  useEffect(() => {
    async function loadInitialData() {
      try {
        const [questionsResponse, testsResponse] = await Promise.all([
          fetch('/api/questions'),
          fetch('/api/tests'),
        ]);

        if (!questionsResponse.ok || !testsResponse.ok) {
          throw new Error('Не удалось загрузить данные тестов');
        }

        const questionsData = await questionsResponse.json();
        const testsData = await testsResponse.json();

        setQuestions(questionsData.questions);
        setActiveFilename(questionsData.activeFilename || '');
        setTests(testsData.tests);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Ошибка загрузки');
      } finally {
        setIsLoading(false);
      }
    }

    loadInitialData();
  }, []);

  const currentQuestion = questions[currentIndex];

  function resetQuizState() {
    setCurrentIndex(0);
    setScore(0);
    setSelectedOption(null);
    setIsAnswered(false);
    setIsFinished(false);
  }

  function applyQuizPayload(payload) {
    setQuestions(payload.questions || []);
    setActiveFilename(payload.activeFilename || '');
    resetQuizState();
  }

  function handleLoginSubmit(event) {
    event.preventDefault();

    if (login === AUTH_LOGIN && password === AUTH_PASSWORD) {
      setIsAuthorized(true);
      setAuthError('');
      return;
    }

    setAuthError('Неверный логин или пароль');
  }

  async function handleActivateTest(filename) {
    setIsSwitchingTest(true);
    setUploadError('');

    try {
      const response = await fetch('/api/tests/active', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ filename }),
      });

      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.detail || 'Не удалось переключить тест');
      }

      applyQuizPayload(payload);
      setIsModalOpen(false);
    } catch (switchError) {
      setUploadError(switchError instanceof Error ? switchError.message : 'Ошибка переключения теста');
    } finally {
      setIsSwitchingTest(false);
    }
  }

  async function handleUploadSubmit(event) {
    event.preventDefault();

    if (!selectedFile) {
      setUploadError('Сначала выберите .docx файл');
      return;
    }

    setIsUploading(true);
    setUploadError('');

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);

      const response = await fetch('/api/tests/upload', {
        method: 'POST',
        body: formData,
      });

      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.detail || 'Не удалось загрузить файл');
      }

      setTests(payload.tests || []);
      applyQuizPayload(payload);
      setSelectedFile(null);
      setIsModalOpen(false);
    } catch (uploadRequestError) {
      setUploadError(uploadRequestError instanceof Error ? uploadRequestError.message : 'Ошибка загрузки файла');
    } finally {
      setIsUploading(false);
    }
  }

  function handleAnswer(optionIndex) {
    if (isAnswered || !currentQuestion) {
      return;
    }

    const option = currentQuestion.options[optionIndex];
    setSelectedOption(optionIndex);
    setIsAnswered(true);

    if (option.isCorrect) {
      setScore((currentScore) => currentScore + 1);
    }
  }

  function handleNextQuestion() {
    if (currentIndex === questions.length - 1) {
      setIsFinished(true);
      return;
    }

    setCurrentIndex((index) => index + 1);
    setSelectedOption(null);
    setIsAnswered(false);
  }

  function handleRestart() {
    resetQuizState();
  }

  function getOptionClassName(option, optionIndex) {
    if (!isAnswered) {
      return 'option-button';
    }

    if (option.isCorrect) {
      return 'option-button option-button-correct';
    }

    if (selectedOption === optionIndex) {
      return 'option-button option-button-wrong';
    }

    return 'option-button option-button-disabled';
  }

  function renderAuth() {
    return (
      <main className="page-shell">
        <section className="quiz-card auth-card">
          <span className="badge">Вход</span>
          <h1 className="question-title">Авторизация</h1>

          <form className="auth-form" onSubmit={handleLoginSubmit}>
            <label className="auth-label" htmlFor="login">
              Логин
            </label>
            <input
              id="login"
              className="auth-input"
              type="text"
              value={login}
              onChange={(event) => setLogin(event.target.value)}
              autoComplete="username"
            />

            <label className="auth-label" htmlFor="password">
              Пароль
            </label>
            <input
              id="password"
              className="auth-input"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
            />

            {authError ? <p className="auth-error">{authError}</p> : null}

            <button className="primary-button auth-button" type="submit">
              Войти
            </button>
          </form>
        </section>
      </main>
    );
  }

  function renderModal() {
    if (!isModalOpen) {
      return null;
    }

    return (
      <div className="modal-overlay" onClick={() => setIsModalOpen(false)}>
        <section className="modal-card" onClick={(event) => event.stopPropagation()}>
          <div className="modal-header">
            <div>
              <span className="badge">Тесты</span>
              <h2 className="modal-title">Управление тестами</h2>
            </div>
            <button className="ghost-button" type="button" onClick={() => setIsModalOpen(false)}>
              Закрыть
            </button>
          </div>

          <div className="modal-section">
            <h3 className="modal-subtitle">Выбор активного файла</h3>
            <div className="tests-list">
              {tests.map((test) => (
                <button
                  key={test.filename}
                  className={`test-item ${test.filename === activeFilename ? 'test-item-active' : ''}`}
                  type="button"
                  onClick={() => handleActivateTest(test.filename)}
                  disabled={isSwitchingTest}
                >
                  <span className="test-name">{test.filename}</span>
                  <span className="test-meta">
                    Вопросов: {test.questionsCount} | без ответа: {test.missingAnswersCount}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <form className="modal-section" onSubmit={handleUploadSubmit}>
            <h3 className="modal-subtitle">Загрузка нового теста</h3>
            <input
              className="auth-input"
              type="file"
              accept=".docx"
              onChange={(event) => setSelectedFile(event.target.files?.[0] || null)}
            />
            {selectedFile ? <p className="file-hint">Выбран файл: {selectedFile.name}</p> : null}
            {uploadError ? <p className="auth-error">{uploadError}</p> : null}

            <button className="primary-button" type="submit" disabled={isUploading}>
              {isUploading ? 'Загрузка...' : 'Загрузить и выбрать'}
            </button>
          </form>
        </section>
      </div>
    );
  }

  if (!isAuthorized) {
    return renderAuth();
  }

  if (isLoading) {
    return (
      <main className="page-shell">
        <section className="quiz-card">
          <p className="status-text">Загрузка вопросов...</p>
        </section>
      </main>
    );
  }

  if (error) {
    return (
      <main className="page-shell">
        <section className="quiz-card">
          <p className="status-text">{error}</p>
        </section>
      </main>
    );
  }

  if (!questions.length) {
    return (
      <main className="page-shell">
        {renderModal()}
        <section className="quiz-card">
          <div className="quiz-header">
            <span className="badge">Тест</span>
            <button className="ghost-button" type="button" onClick={() => setIsModalOpen(true)}>
              Выбрать файл теста
            </button>
          </div>
          <p className="status-text">Нет доступных вопросов для выбранного файла.</p>
        </section>
      </main>
    );
  }

  if (isFinished) {
    return (
      <main className="page-shell">
        {renderModal()}
        <section className="quiz-card result-card">
          <span className="badge">Результат</span>
          <h1>Тест завершен</h1>
          <p className="result-score">
            {score} из {questions.length}
          </p>
          <div className="result-actions">
            <button className="primary-button" type="button" onClick={handleRestart}>
              Пройти заново
            </button>
            <button className="ghost-button" type="button" onClick={() => setIsModalOpen(true)}>
              Сменить тест
            </button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="page-shell">
      {renderModal()}
      <section className="quiz-card">
        <div className="quiz-header">
          <div className="quiz-header-meta">
            <span className="badge">
              Вопрос {currentIndex + 1} из {questions.length}
            </span>
            <p className="active-file">Тест: {activeFilename || 'не выбран'}</p>
          </div>
          <div className="quiz-actions">
            <span className="score-text">Баллы: {score}</span>
            <button className="ghost-button" type="button" onClick={() => setIsModalOpen(true)}>
              Файлы тестов
            </button>
          </div>
        </div>

        <h1 className="question-title">{currentQuestion.text}</h1>

        <div className="options-list">
          {currentQuestion.options.map((option, optionIndex) => (
            <button
              key={`${currentIndex}-${optionIndex}`}
              className={getOptionClassName(option, optionIndex)}
              type="button"
              onClick={() => handleAnswer(optionIndex)}
              disabled={isAnswered}
            >
              {option.text}
            </button>
          ))}
        </div>

        <div className="quiz-footer">
          <p className="answer-state">
            {isAnswered
              ? currentQuestion.options[selectedOption]?.isCorrect
                ? 'Верно. Балл засчитан.'
                : 'Неверно. Вопрос пропущен без балла.'
              : 'Выберите один вариант ответа.'}
          </p>

          <button
            className="primary-button"
            type="button"
            onClick={handleNextQuestion}
            disabled={!isAnswered}
          >
            {currentIndex === questions.length - 1 ? 'Показать результат' : 'Следующий вопрос'}
          </button>
        </div>
      </section>
    </main>
  );
}

export default App;
