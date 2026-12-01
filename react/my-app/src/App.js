import { useState } from "react";
import logo from "./logo.svg";
import "./App.css";

function App() {
  const [count, setCount] = useState(0);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");

  const handleSubmit = (event) => {
    event.preventDefault();
    console.log("onSubmit:", name, email);
  };

  return (
    <main className="App">
      <section className="exercise-card" aria-labelledby="exercise-title">
        <img className="App-logo" src={logo} alt="Reactの練習用ロゴ" />
        <h1 className="exercise-title" id="exercise-title">
          React課題 1-3
        </h1>
        <p className="exercise-help">
          名前とメールアドレスをStateで管理し、送信するとコンソールに表示します。
        </p>
        <p className="counter" aria-live="polite">{count}</p>
        <button
          className="exercise-button"
          type="button"
          onClick={() => setCount((currentCount) => currentCount + 1)}
        >
          Count up
        </button>
        <form className="exercise-form" onSubmit={handleSubmit}>
          <label htmlFor="name">Name</label>
          <input
            id="name"
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <label htmlFor="email">Email</label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <button className="exercise-button" type="submit">
            Submit
          </button>
        </form>
      </section>
    </main>
  );
}

export default App;