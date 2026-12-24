import { useCallback, useRef, useState } from 'react';

export function useToggle(initial = false): readonly [boolean, () => boolean] {
  const [on, setOn] = useState(initial);
  const current = useRef(initial);
  const toggle = useCallback(() => {
    current.current = !current.current;
    setOn(current.current);
    return current.current;
  }, []);
  return [on, toggle] as const;
}
