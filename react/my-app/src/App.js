import { useState } from "react";
import logo from "./logo.svg";
import Form from "./Form";
import "./App.css";

function App() {
  const [count, setCount] = useState(0);

  const handleSubmit = (name, email) => {
    console.log("onSubmit:", name, email);
  };

  return (
    <main className="App">
      <section className="exercise-card" aria-labelledby="exercise-title">
        <img className="App-logo" src={logo} alt="Reactの練習用ロゴ" />
        <h1 className="exercise-title" id="exercise-title">
          React課題 1-4
        </h1>
        <p className="exercise-help">
          フォームはFormコンポーネントに分け、入力値をPropsで親へ渡します。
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