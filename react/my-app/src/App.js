import { useState } from "react";
import logo from "./logo.svg";
import "./App.css";

function App() {
  const [count, setCount] = useState(0);

  return (
    <main className="App">
      <section className="exercise-card" aria-labelledby="exercise-title">
        <img className="App-logo" src={logo} alt="Reactの練習用ロゴ" />
        <h1 className="exercise-title" id="exercise-title">
          React課題 1-2
        </h1>
        <p className="exercise-help">
          ボタンを押すたびに、Stateで管理している数が1ずつ増えます。
        </p>
        <p className="counter" aria-live="polite">{count}</p>
        <button
          className="exercise-button"
          type="button"
          onClick={() => setCount((currentCount) => currentCount + 1)}
        >
          Count up
        </button>
      </section>
    </main>
  );
}

export default App;