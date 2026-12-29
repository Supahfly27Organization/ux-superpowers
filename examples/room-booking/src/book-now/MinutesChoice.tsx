import type { Minutes } from '../api/server.ts';
import { texts } from './texts.ts';
import './MinutesChoice.css';

interface Props {
  chosen: Minutes;
  isOff: boolean;
  onChoose: (minutes: Minutes) => void;
}

const choices: Minutes[] = [30, 60];

export function MinutesChoice({ chosen, isOff, onChoose }: Props) {
  return (
    <fieldset className="minutes" disabled={isOff}>
      <legend className="visually-hidden">{texts.minutesQuestion}</legend>
      {choices.map((minutes) => (
        <label key={minutes} className="minutes-choice">
          <input
            type="radio"
            name="minutes"
            className="minutes-input"
            checked={minutes === chosen}
            data-focus={minutes === chosen ? 'minutes' : undefined}
            onChange={() => onChoose(minutes)}
          />
          <span className="minutes-plate">{texts.minutes(minutes)}</span>
        </label>
      ))}
    </fieldset>
  );
}
