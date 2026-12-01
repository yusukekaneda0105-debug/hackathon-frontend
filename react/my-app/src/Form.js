import { useState } from "react";

function Form({ onSubmit }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [age, setAge] = useState("");

  const handleSubmit = (event) => {
    event.preventDefault();
    onSubmit(name, email, Number(age));
  };

  return (
    <form className="exercise-form" onSubmit={handleSubmit}>
      <label htmlFor="name">Name</label>
      <input
        id="name"
        type="text"
        value={name}
        onChange={(event) => setName(event.target.value)}
        required
      />
      <label htmlFor="email">Email</label>
      <input
        id="email"
        type="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        required
      />
      <label htmlFor="age">Age</label>
      <input
        id="age"
        type="number"
        min="0"
        value={age}
        onChange={(event) => setAge(event.target.value)}
        required
      />
      <button className="exercise-button" type="submit">
        Submit
      </button>
    </form>
  );
}

export default Form;