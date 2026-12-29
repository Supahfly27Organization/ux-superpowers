import type { ReactNode } from 'react';
import './Frame.css';

interface Props {
  /** What the person decides and has. */
  panel: ReactNode;
  /** The rooms, or the closed plate. */
  door: ReactNode;
  /** The door is the closed plate, as large as the window allows. */
  isAlone: boolean;
}

/** One below the other, and beside each other where there is room. The two never change places. */
export function Frame({ panel, door, isAlone }: Props) {
  return (
    <div className={`frame ${isAlone ? 'frame-alone' : 'frame-list'}`}>
      <div className="frame-panel">
        <div className="frame-inside">{panel}</div>
      </div>
      <div className="frame-door">{door}</div>
    </div>
  );
}
