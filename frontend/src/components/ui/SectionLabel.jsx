// Form/section label: the shared .ui-label (sentence case, 14px, semibold). `hint` reads as "(optional)"-style text.
export default function SectionLabel({ children, htmlFor, hint, style }) {
  return (
    <label htmlFor={htmlFor} className="ui-label" style={style}>
      {children}
      {hint && <span className="ui-label-optional"> {hint}</span>}
    </label>
  );
}
