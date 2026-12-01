import logo from "./logo.svg";
import "./App.css";

function App() {
  return (
    <main className="App">
      <section className="exercise-card" aria-labelledby="exercise-title">
        <img className="App-logo" src={logo} alt="Reactの練習用ロゴ" />
        <button
          className="exercise-button"
          type="button"
          onClick={() => console.log("push")}
        >
          Button
        </button>
        <h1 className="exercise-title" id="exercise-title">
          React課題 1-1
        </h1>
        <p className="exercise-help">
          ボタンを押すと、ブラウザのコンソールに「push」と表示されます。
        </p>
      </section>
    </main>
  );
}

export default App;