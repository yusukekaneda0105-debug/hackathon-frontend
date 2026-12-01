import { useState } from "react";
import logo from "./logo.svg";
import Form from "./Form";
import "./App.css";

const DATABASE_URL =
  "https://react-example-e186a-default-rtdb.firebaseio.com/tweets.json";

function App() {
  const [count, setCount] = useState(0);

  const handleSubmit = async (name, email, age) => {
    try {
      const response = await fetch(DATABASE_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name,
          email,
          age,
        }),
      });

      if (!response.ok) {
        throw new Error(`送信に失敗しました: ${response.status}`);
      }

      console.log("response is...", response);
    } catch (error) {
      console.error("データの送信に失敗しました。", error);
    }
  };

  return (
    <main className="App">
      <section className="exercise-card" aria-labelledby="exercise-title">
        <img className="App-logo" src={logo} alt="Reactの練習用ロゴ" />
        <h1 className="exercise-title" id="exercise-title">
          React課題 1-5
        </h1>
        <p className="exercise-help">
          フォームをFirebase Realtime Databaseへ非同期送信します。
          動作確認では架空の名前・メールアドレス・年齢を使ってください。
        </p>
        <p className="counter" aria-live="polite">{count}</p>
        <button
          className="exercise-button"
          type="button"
          onClick={() => setCount((currentCount) => currentCount + 1)}
        >
          Count up
        </button>
        <Form onSubmit={handleSubmit} />
      </section>
    </main>
  );
}

export default App;