import { useToggle } from './useToggle';

export interface ToggleProps {
  label: string;
  defaultOn?: boolean;
  onChange?: (on: boolean) => void;
}

export const Toggle = ({ label, defaultOn = false, onChange }: ToggleProps) => {
  const [on, toggle] = useToggle(defaultOn);
  return (
    <button role="switch" aria-checked={on} onClick={() => onChange?.(toggle())}>
      {label}
    </button>
  );
};
