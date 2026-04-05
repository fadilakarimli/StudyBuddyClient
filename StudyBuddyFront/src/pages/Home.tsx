import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import ReactMarkdown from "react-markdown";
import {
  useChatMutation,
  useGenerateLessonMutation,
  useGenerateQuizMutation,
  useSaveProgressMutation,
  useSubmitQuizMutation,
  type QuizQuestion,
  type QuizResult,
} from "../features/ai/aiApi";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

type PersistedHomeState = {
  topic: string;
  level: string;
  showChat: boolean;
  questionCount: number;
  lessonContent: string;
  chatHistory: ChatMessage[];
  quizId: number | null;
  quizQuestions: QuizQuestion[];
  selectedAnswers: Record<number, string>;
  quizResult: QuizResult | null;
};

const STORAGE_KEY = "studybuddy-home-state-v1";

function getActiveUserId(): number {
  const raw = localStorage.getItem("studybuddy-user-id");
  const parsed = Number(raw);
  if (Number.isFinite(parsed) && parsed > 0) {
    return parsed;
  }

  return 1;
}

export default function Home() {
  const hasHydratedRef = useRef(false);

  const [topic, setTopic] = useState("");
  const [level, setLevel] = useState("");
  const [showChat, setShowChat] = useState(false);
  const [message, setMessage] = useState("");
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);

  const [questionCount, setQuestionCount] = useState(10);
  const [lessonContent, setLessonContent] = useState("");
  const [quizId, setQuizId] = useState<number | null>(null);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, string>>({});
  const [quizResult, setQuizResult] = useState<QuizResult | null>(null);
  const [uiError, setUiError] = useState("");
  const [saveStatus, setSaveStatus] = useState("");

  const [generateLesson, { isLoading: isLessonLoading }] = useGenerateLessonMutation();
  const [generateQuiz, { isLoading: isQuizLoading }] = useGenerateQuizMutation();
  const [submitQuiz, { isLoading: isSubmitLoading }] = useSubmitQuizMutation();
  const [saveProgress, { isLoading: isProgressSaving }] = useSaveProgressMutation();
  const [sendChat, { isLoading: isChatLoading }] = useChatMutation();

  useEffect(() => {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      hasHydratedRef.current = true;
      return;
    }

    try {
      const saved = JSON.parse(raw) as Partial<PersistedHomeState>;
      if (typeof saved.topic === "string") {
        setTopic(saved.topic);
      }
      if (typeof saved.level === "string") {
        setLevel(saved.level);
      }
      if (typeof saved.showChat === "boolean") {
        setShowChat(saved.showChat);
      }
      if (typeof saved.questionCount === "number") {
        setQuestionCount(Math.min(30, Math.max(1, saved.questionCount)));
      }
      if (typeof saved.lessonContent === "string") {
        setLessonContent(saved.lessonContent);
      }
      if (Array.isArray(saved.chatHistory)) {
        setChatHistory(
          saved.chatHistory.filter(
            (item): item is ChatMessage =>
              typeof item?.content === "string" &&
              (item?.role === "user" || item?.role === "assistant"),
          ),
        );
      }
      if (typeof saved.quizId === "number" || saved.quizId === null) {
        setQuizId(saved.quizId ?? null);
      }
      if (Array.isArray(saved.quizQuestions)) {
        setQuizQuestions(saved.quizQuestions);
      }
      if (saved.selectedAnswers && typeof saved.selectedAnswers === "object") {
        setSelectedAnswers(saved.selectedAnswers as Record<number, string>);
      }
      if (saved.quizResult && typeof saved.quizResult === "object") {
        setQuizResult(saved.quizResult as QuizResult);
      }
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    } finally {
      hasHydratedRef.current = true;
    }
  }, []);

  useEffect(() => {
    if (!hasHydratedRef.current) {
      return;
    }

    const snapshot: PersistedHomeState = {
      topic,
      level,
      showChat,
      questionCount,
      lessonContent,
      chatHistory,
      quizId,
      quizQuestions,
      selectedAnswers,
      quizResult,
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  }, [
    topic,
    level,
    showChat,
    questionCount,
    lessonContent,
    chatHistory,
    quizId,
    quizQuestions,
    selectedAnswers,
    quizResult,
  ]);

  const onLessonClick = async () => {
    if (!topic.trim() || !level.trim()) {
      return;
    }

    setShowChat(false);
    setChatHistory([]);
    setLessonContent("");
    setQuizId(null);
    setQuizQuestions([]);
    setSelectedAnswers({});
    setQuizResult(null);
    setUiError("");
    setSaveStatus("");

    try {
      const lesson = await generateLesson({
        topic: topic.trim(),
        level: level.trim(),
      }).unwrap();
      setLessonContent(lesson);
    } catch {
      setUiError("Lesson yüklənmədi. Backend bağlantısını yoxla.");
    }
  };

  const onGenerateQuiz = async (requestText?: string) => {
    if (!topic.trim() || !level.trim()) {
      setUiError("Əvvəlcə topic və level seç.");
      return;
    }

    setUiError("");
    setSaveStatus("");

    try {
      const response = await generateQuiz({
        topic: topic.trim(),
        level: level.trim(),
        questionCount,
        request: requestText,
      }).unwrap();

      setQuizId(response.quizId);
      setQuizQuestions(response.questions ?? []);
      setSelectedAnswers({});
      setQuizResult(null);
      setChatHistory((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `${response.questions?.length ?? 0} suallıq quiz backenddən gəldi. Cavabları seçib Yoxla bas.`,
        },
      ]);
    } catch {
      setUiError("Quiz yaradıla bilmədi. Backend /api/AI/quiz endpoint-ni yoxla.");
    }
  };

  const onSubmitQuiz = async () => {
    if (!quizId || quizQuestions.length === 0) {
      setUiError("Yoxlama üçün əvvəlcə quiz yarat.");
      return;
    }

    setUiError("");

    try {
      const result = await submitQuiz({
        quizId,
        answers: quizQuestions.map((_, index) => ({
          questionIndex: index,
          selectedAnswer: selectedAnswers[index] ?? "",
        })),
      }).unwrap();

      setQuizResult(result);

      try {
        const progressResponse = await saveProgress({
          userId: getActiveUserId(),
          topic: topic.trim(),
          score: result.score,
          totalQuestions: result.total,
          level: level.trim(),
        }).unwrap();

        setSaveStatus(`Progress save olundu. ID: ${progressResponse.progressId}`);
      } catch {
        setSaveStatus("Quiz nəticəsi alındı, amma Progress save alınmadı.");
      }
    } catch {
      setUiError("Quiz submit alınmadı. Backend /api/AI/quiz/submit endpoint-ni yoxla.");
    }
  };

  const onChatSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleaned = message.trim();
    if (!cleaned) {
      return;
    }

    setMessage("");
    setUiError("");
    setChatHistory((prev) => [...prev, { role: "user", content: cleaned }]);

    try {
      const response = await sendChat({ message: cleaned }).unwrap();
      setChatHistory((prev) => [...prev, { role: "assistant", content: response }]);
    } catch {
      setUiError("Chat cavabı gəlmədi. Backend /api/AI/chat endpoint-ni yoxla.");
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 md:px-8">
        <div className="rounded-2xl border border-slate-800/80 bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 p-6 shadow-2xl">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="mb-2 text-3xl font-bold tracking-tight md:text-4xl">AI Study Buddy</h1>
              <p className="text-sm text-slate-300 md:text-base">
                Frontend yalnız UI-dir. Lesson, chat, quiz və nəticə backend endpoint-lərindən gəlir.
              </p>
            </div>
          </div>
        </div>

        <div className="grid gap-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-4 md:grid-cols-[1.4fr_1fr_auto] md:p-5">
          <input
            value={topic}
            className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm outline-none transition focus:border-cyan-500"
            placeholder="Mövzu"
            onChange={(e) => setTopic(e.target.value)}
          />

          <select
            value={level}
            className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm outline-none transition focus:border-cyan-500"
            onChange={(e) => setLevel(e.target.value)}
          >
            <option value="">Səviyyə seç</option>
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
          </select>

          <button
            onClick={onLessonClick}
            disabled={isLessonLoading || !topic.trim() || !level.trim()}
            className="rounded-xl bg-cyan-500 px-5 py-3 font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-300"
          >
            {isLessonLoading ? "Yuklenir..." : "Lesson baslat"}
          </button>
        </div>

        {uiError && (
          <p className="rounded-lg border border-rose-700 bg-rose-950/40 px-3 py-2 text-sm text-rose-200">
            {uiError}
          </p>
        )}

        {saveStatus && (
          <p className="rounded-lg border border-emerald-700 bg-emerald-950/40 px-3 py-2 text-sm text-emerald-200">
            {isProgressSaving ? "Progress save edilir..." : saveStatus}
          </p>
        )}

        {lessonContent && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
            <h2 className="mb-4 text-xl font-semibold">Lesson</h2>
            <div className="prose prose-invert max-w-none text-slate-100 prose-p:text-slate-200 prose-li:text-slate-200">
              <ReactMarkdown>{lessonContent}</ReactMarkdown>
            </div>

            <button
              onClick={() => setShowChat(true)}
              className="mt-6 rounded-xl border border-cyan-400/40 bg-cyan-500/20 px-4 py-2 font-medium text-cyan-200 transition hover:bg-cyan-500/30"
            >
              Oxudum, chat ac
            </button>
          </div>
        )}

        {showChat && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xl font-semibold">Chat + Quiz</h2>
              <p className="text-xs text-slate-400">Bütün məntiq backend endpoint-lərindədir.</p>
            </div>

            <div className="mb-4 flex flex-wrap items-center gap-2">
              <label className="text-sm text-slate-300">Sual sayı</label>
              <input
                type="number"
                min={1}
                max={30}
                value={questionCount}
                onChange={(e) => setQuestionCount(Math.min(30, Math.max(1, Number(e.target.value) || 1)))}
                className="w-24 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm outline-none transition focus:border-cyan-500"
              />
              <button
                onClick={() => void onGenerateQuiz(message.trim() || undefined)}
                disabled={isQuizLoading}
                className="rounded-lg bg-emerald-500 px-3 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-300"
              >
                {isQuizLoading ? "Quiz yaradilir..." : "Quiz yarat"}
              </button>
            </div>

            <div className="mb-4 max-h-72 space-y-3 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              {chatHistory.length === 0 && (
                <p className="text-sm text-slate-400">Mesaj yaz, cavab backend /api/AI/chat-dən gələcək.</p>
              )}
              {chatHistory.map((chatItem, index) => (
                <div
                  key={`${chatItem.role}-${index}`}
                  className={`rounded-lg px-3 py-2 text-sm ${
                    chatItem.role === "user"
                      ? "ml-10 bg-cyan-600/20 text-cyan-100"
                      : "mr-10 bg-slate-800 text-slate-100"
                  }`}
                >
                  <ReactMarkdown>{chatItem.content}</ReactMarkdown>
                </div>
              ))}
            </div>

            <form onSubmit={onChatSubmit} className="flex gap-2">
              <input
                value={message}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm outline-none transition focus:border-cyan-500"
                placeholder="Mesaj yaz..."
                onChange={(e) => setMessage(e.target.value)}
              />

              <button
                type="submit"
                disabled={isChatLoading || !message.trim()}
                className="rounded-xl bg-cyan-500 px-4 py-3 font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-300"
              >
                {isChatLoading ? "Gonderilir..." : "Gonder"}
              </button>
            </form>
          </div>
        )}

        {quizQuestions.length > 0 && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-semibold">Quiz</h2>
              {quizResult && (
                <span className="rounded-full bg-cyan-500/20 px-3 py-1 text-sm text-cyan-200">
                  Netice: {quizResult.score}/{quizResult.total}
                </span>
              )}
            </div>

            <div className="space-y-4">
              {quizQuestions.map((question, questionIndex) => {
                const selected = selectedAnswers[questionIndex] ?? "";
                const detail = quizResult?.details?.[questionIndex];

                return (
                  <div
                    key={`${question.question}-${questionIndex}`}
                    className="rounded-xl border border-slate-800 bg-slate-950/50 p-4"
                  >
                    <h3 className="mb-3 font-medium">
                      {questionIndex + 1}. {question.question}
                    </h3>

                    <div className="space-y-2">
                      {question.options.map((option, optionIndex) => (
                        <label
                          key={`${option}-${optionIndex}`}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm hover:border-cyan-600"
                        >
                          <input
                            type="radio"
                            name={`q-${questionIndex}`}
                            value={option}
                            checked={selected === option}
                            onChange={(e) => {
                              setSelectedAnswers((prev) => ({
                                ...prev,
                                [questionIndex]: e.target.value,
                              }));
                            }}
                          />
                          <span>{option}</span>
                        </label>
                      ))}
                    </div>

                    {detail && (
                      <p
                        className={`mt-3 rounded-md px-3 py-2 text-sm ${
                          detail.isCorrect
                            ? "bg-emerald-900/40 text-emerald-200"
                            : "bg-rose-900/40 text-rose-200"
                        }`}
                      >
                        {detail.isCorrect
                          ? "Duzgun cavab"
                          : `Sehv. Duzgun cavab: ${detail.correctAnswer}`}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-5 flex flex-wrap gap-3">
              <button
                onClick={onSubmitQuiz}
                disabled={isSubmitLoading}
                className="rounded-xl bg-emerald-500 px-4 py-2 font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-300"
              >
                {isSubmitLoading ? "Yoxlanir..." : "Yoxla"}
              </button>
              <button
                onClick={() => {
                  setSelectedAnswers({});
                  setQuizResult(null);
                }}
                className="rounded-xl border border-slate-700 px-4 py-2 font-medium text-slate-200 transition hover:border-cyan-500"
              >
                Cavablari sifirla
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
