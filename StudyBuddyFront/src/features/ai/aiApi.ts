import {
  createApi,
  fetchBaseQuery,
} from "@reduxjs/toolkit/query/react";
import type {
  BaseQueryFn,
  FetchArgs,
  FetchBaseQueryError,
} from "@reduxjs/toolkit/query";

export type QuizQuestion = {
  question: string;
  options: string[];
};

export type GenerateQuizResponse = {
  quizId: number;
  questions: QuizQuestion[];
};

export type SubmitQuizRequest = {
  quizId: number;
  answers: {
    questionIndex: number;
    selectedAnswer: string;
  }[];
};

export type QuizResultDetail = {
  question: string;
  selectedAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
};

export type QuizResult = {
  quizId: number;
  total: number;
  score: number;
  details: QuizResultDetail[];
};

export type SaveProgressRequest = {
  userId: number;
  topic: string;
  score: number;
  totalQuestions: number;
  level: string;
};

export type SaveProgressResponse = {
  progressId: number;
};

const rawBaseQuery = fetchBaseQuery({
  baseUrl: "https://localhost:7275/api/",
});

const baseQueryWithLogger: BaseQueryFn<
  string | FetchArgs,
  unknown,
  FetchBaseQueryError
> = async (args, api, extraOptions) => {
  const endpoint = typeof args === "string" ? args : args.url;
  const method = typeof args === "string" ? "GET" : (args.method ?? "GET");
  const body = typeof args === "string" ? undefined : args.body;

  console.groupCollapsed(`[AI API] ${method} ${endpoint}`);
  console.log("request", {
    endpoint,
    method,
    body,
  });

  const result = await rawBaseQuery(args, api, extraOptions);

  if (result.error) {
    console.error("response error", result.error);
  } else {
    console.log("response data", result.data);
  }

  console.groupEnd();

  return result;
};

export const aiApi = createApi({
  reducerPath: "aiApi",
  baseQuery: baseQueryWithLogger,
  endpoints: (builder) => ({
    generateLesson: builder.mutation<string, { topic: string; level: string }>({
      query: (body) => ({
        url: "AI/lesson",
        method: "POST",
        body,
      }),
    }),

    generateQuiz: builder.mutation<
      GenerateQuizResponse,
      { topic: string; level: string; questionCount: number; request?: string }
    >({
      query: (body) => ({
        url: "AI/quiz",
        method: "POST",
        body,
      }),
    }),

    submitQuiz: builder.mutation<QuizResult, SubmitQuizRequest>({
      query: (body) => ({
        url: "AI/quiz/submit",
        method: "POST",
        body,
      }),
    }),

    saveProgress: builder.mutation<SaveProgressResponse, SaveProgressRequest>({
      query: (body) => ({
        url: "Progress",
        method: "POST",
        body,
      }),
    }),

    chat: builder.mutation<string, { message: string }>({
      query: (body) => ({
        url: "AI/chat",
        method: "POST",
        body,
      }),
    }),
  }),
});

export const {
  useGenerateLessonMutation,
  useGenerateQuizMutation,
  useSubmitQuizMutation,
  useSaveProgressMutation,
  useChatMutation,
} = aiApi;