// QtyPicker — + Add's quantity control (− n +), one component wherever a list row's quantity is picked: the + Add
// picker's row (one add, R5) and the item details on the host's list (E23 / E25, prompt c52f7c3). The look is the
// picker's own (.pick-step / .pick-step-btn / .pick-qty in App.js); data-op-qty-picker marks it for the walks.
export function QtyPicker({ value, onMinus, onPlus, onMouseDown, minusDisabled = false, minusLabel = "One fewer", plusLabel = "One more" }) {
  return (
    <span className="pick-step" data-op-qty-picker="">
      <button type="button" className="pick-step-btn" aria-label={minusLabel} onMouseDown={onMouseDown} onClick={onMinus} disabled={minusDisabled || undefined}>−</button>
      <span className="pick-qty">{value}</span>
      <button type="button" className="pick-step-btn" aria-label={plusLabel} onMouseDown={onMouseDown} onClick={onPlus}>+</button>
    </span>
  );
}
