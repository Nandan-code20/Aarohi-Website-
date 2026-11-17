import { useState } from 'react';

// A labelled form field with help and error text (used by every form). Password fields get a Show/Hide button.
// In its own file so pages that only need a field (the reviews form on the home page) don't load the account pages.
export function Field({ id, label, error, help, ...props }) {
  const desc = [help && `${id}-help`, error && `${id}-err`].filter(Boolean).join(' ') || undefined;
  const [shown, setShown] = useState(false);   // password boxes get a Show/Hide button, so people can check what they typed
  const isPassword = props.type === 'password';
  const input = <input id={id} name={id} aria-invalid={error ? 'true' : undefined} aria-describedby={desc} {...props} type={isPassword && shown ? 'text' : props.type} />;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {isPassword ? (
        <div className="pw-wrap">
          {input}
          <button type="button" className="btn ghost small pw-toggle" aria-pressed={shown} aria-controls={id} onClick={() => setShown(!shown)}>
            {shown ? 'Hide' : 'Show'}<span className="visually-hidden"> {label.toLowerCase()}</span></button>
        </div>
      ) : input}
      {help && <span className="help" id={`${id}-help`}>{help}</span>}
      {error && <span className="err" id={`${id}-err`}>{error}</span>}
    </div>
  );
}
