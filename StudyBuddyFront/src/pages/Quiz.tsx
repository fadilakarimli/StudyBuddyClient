import { useState } from "react";
import { useGenerateQuizMutation } from "../features/ai/aiApi";

export default function Quiz() {
  const [topic, setTopic] = useState("");
  const [generateQuiz, { data }] = useGenerateQuizMutation();

  return (
    <div className="p-10 text-white bg-gray-900 min-h-screen">
      <h1 className="text-3xl mb-4">Quiz Generator</h1>

      <input
        className="p-3 bg-gray-800 rounded"
        placeholder="Topic"
        onChange={(e) => setTopic(e.target.value)}
      />

      <button
        onClick={() =>
          generateQuiz({ topic, level: "medium", questionCount: 10 })
        }
        className="ml-4 bg-green-500 px-4 py-2 rounded"
      >
        Generate Quiz
      </button>

      {data && (
        <pre className="mt-6 bg-gray-800 p-4 rounded">
          {JSON.stringify(data, null, 2)}
        </pre>
      )}
    </div>
  );
}