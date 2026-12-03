interface SupportButtonProps {
  pressed: boolean;
  disabled: boolean;
  onClick: () => void;
}

// A toggle: pressed means "I already said Me too". Clicking again takes it back.
export const SupportButton = ({ pressed, disabled, onClick }: SupportButtonProps) => (
  <button type="button" className="support-button" aria-pressed={pressed} disabled={disabled} onClick={onClick}>
    Me too
  </button>
);
